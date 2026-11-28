import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import connectDb from "@/lib/db";
import Booking from "@/models/booking.model";
import User from "@/models/user.model";
import Wallet from "@/models/wallet.model";
import {
  calculateDynamicCancellationFee,
  processRideCancellationSettlement,
} from "@/lib/cancellationEngine";
import { sendPushToUser } from "@/lib/webPush";
import { haversineDistance } from "@/lib/routeUtils";
import { emitSocketEvent } from "@/lib/socketServerEmit";
import { transitionBookingState } from "@/lib/bookingStateMachine";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  await connectDb();
  const id = (await context.params).id;

  const session = await auth();
  const sessionUser = session?.user?.email
    ? await User.findOne({ email: session.user.email }).select("_id role").lean()
    : null;

  if (!sessionUser) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const booking = await Booking.findById(id);
  if (!booking) {
    return NextResponse.json({ message: "Ride booking not found" }, { status: 404 });
  }

  // Cross-tenant access control: only the booking's rider, assigned driver, or an admin can inspect cancellation details
  const currentUserId = (sessionUser as any)._id.toString();
  const riderId = booking.user?.toString();
  const driverId = booking.driver?.toString();
  const isAdmin = (sessionUser as any).role === "admin";

  if (!isAdmin && driverId !== currentUserId && riderId !== currentUserId) {
    return NextResponse.json(
      { message: "Forbidden: You are not authorized to view cancellation details for this ride" },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(req.url);
  const reason = searchParams.get("reason") || "Cancelled by passenger";
  const cancelledBy = (searchParams.get("cancelledBy") as "user" | "driver" | "admin" | "system") || "user";

  let driverLocation: [number, number] | undefined = undefined;
  if (booking.driver) {
    const driverDoc = await User.findById(booking.driver).select("location").lean();
    if (driverDoc?.location?.coordinates && driverDoc.location.coordinates.length >= 2) {
      driverLocation = [driverDoc.location.coordinates[0], driverDoc.location.coordinates[1]];
    }
  }

  const feeAssessment = calculateDynamicCancellationFee({
    booking,
    cancelledBy,
    reason,
    driverLocation,
  });

  const walletDoc = await Wallet.findOne({ user: booking.user }).lean();
  const currentWalletBalance = walletDoc?.balance || 0;
  const currentOutstanding = walletDoc?.outstandingAmount || 0;

  let willDeductFromWallet = 0;
  let willAddToOutstanding = 0;

  if (feeAssessment.feeApplied && feeAssessment.fee > 0) {
    if (booking.paymentStatus === "paid") {
      willDeductFromWallet = 0;
      willAddToOutstanding = 0;
    } else {
      if (currentWalletBalance >= feeAssessment.fee) {
        willDeductFromWallet = feeAssessment.fee;
      } else {
        willDeductFromWallet = currentWalletBalance;
        willAddToOutstanding = feeAssessment.fee - currentWalletBalance;
      }
    }
  }

  return NextResponse.json({
    success: true,
    fee: feeAssessment.fee,
    feeApplied: feeAssessment.feeApplied,
    reason: feeAssessment.reason,
    driverCompensation: feeAssessment.driverCompensation,
    elapsedSeconds: feeAssessment.elapsedSeconds,
    currentWalletBalance,
    currentOutstanding,
    willDeductFromWallet,
    willAddToOutstanding,
    isPrepaid: booking.paymentStatus === "paid",
  });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  await connectDb();
  const id = (await context.params).id;

  const session = await auth();
  const sessionUser = session?.user?.email
    ? await User.findOne({ email: session.user.email }).select("_id role").lean()
    : null;

  const body = await req.json().catch(() => ({}));
  const reason = (body.reason as string) || "Ride cancelled by passenger";

  // ── Security: never trust client-supplied actor ────────────────────────
  // "system" is an internal-only actor; clients must not be able to set it.
  // Derive cancelledBy from the authenticated session, not the request body.
  if (!sessionUser) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const booking = await Booking.findById(id);

  if (!booking) {
    return NextResponse.json({ message: "Ride booking not found" }, { status: 404 });
  }

  const currentUserId = sessionUser._id.toString();
  const riderId = booking.user?.toString();
  const driverId = booking.driver?.toString();
  const isAdmin = (sessionUser as any).role === "admin";

  // Derive cancelledBy from session role — ignore any client-supplied value
  let cancelledBy: "user" | "driver" | "admin";
  if (isAdmin) {
    cancelledBy = "admin";
  } else if (driverId && driverId === currentUserId) {
    cancelledBy = "driver";
  } else if (riderId && riderId === currentUserId) {
    cancelledBy = "user";
  } else {
    return NextResponse.json(
      { message: "Forbidden: You are not authorized to cancel this ride" },
      { status: 403 }
    );
  }

  if (["completed", "cancelled", "rejected", "expired", "no_drivers_available", "payment_failed", "disputed"].includes(booking.status)) {
    return NextResponse.json(
      { success: true, alreadyCancelled: true, message: `Booking is already ${booking.status}`, status: booking.status },
      { status: 200 }
    );
  }

  // 1️⃣ Calculate elapsed time from driver acceptance
  const isDriverAssigned =
    booking.status === "confirmed" ||
    booking.status === "awaiting_payment" ||
    Boolean(booking.acceptedAt);

  const acceptedTime = booking.acceptedAt
    ? new Date(booking.acceptedAt).getTime()
    : booking.status === "confirmed"
    ? new Date(booking.updatedAt).getTime()
    : null;

  // 1️⃣ Dynamic Cancellation Assessment via authoritative cancellationEngine
  let driverLocation: [number, number] | undefined = undefined;
  if (booking.driver) {
    const driverDoc = await User.findById(booking.driver).select("location").lean();
    if (driverDoc?.location?.coordinates && driverDoc.location.coordinates.length >= 2) {
      driverLocation = [driverDoc.location.coordinates[0], driverDoc.location.coordinates[1]];
    }
  }

  const {
    fee: cancellationFee,
    feeApplied: cancellationFeeApplied,
    reason: penaltyReason,
    elapsedSeconds,
    driverCompensation,
  } = calculateDynamicCancellationFee({
    booking,
    cancelledBy,
    reason,
    driverLocation,
  });

  // Claim the cancellation before moving money. Rematch, expiry, and a duplicate
  // cancel must not all settle the same ride.
  const transitionRes = await transitionBookingState({
    bookingId: booking._id,
    targetStatus: "cancelled",
    actorId: currentUserId,
    actorRole: cancelledBy,
    expectedOffer: booking,
    payload: {
      cancelledBy,
      cancellationReason: reason,
      cancellationFee,
      cancellationFeeApplied,
      cancelledAt: new Date(),
    },
  });

  if (!transitionRes.success || !transitionRes.booking) {
    return NextResponse.json(
      { success: false, message: transitionRes.message || "The ride changed before it could be cancelled." },
      { status: 409 },
    );
  }
  if (transitionRes.isDuplicateCall) {
    return NextResponse.json({ success: true, alreadyCancelled: true, status: "cancelled" });
  }

  const cancelledBooking = transitionRes.booking;
  const isPrepaid = cancelledBooking.paymentStatus === "paid";
  const paidAmount = isPrepaid ? cancelledBooking.fare || 0 : 0;
  let refundAmount = 0;
  let walletDeducted = 0;
  let outstandingAccrued = 0;
  let driverCompCredited = 0;
  let settlementConfirmed = false;
  let isPlatformAdvance = false;

  try {
    const settlement = await processRideCancellationSettlement({
      bookingId: cancelledBooking._id,
      riderId: cancelledBooking.user,
      driverId: cancelledBooking.driver,
      cancellationFee,
      cancellationFeeApplied,
      reason,
      isPrepaid,
      paidAmount,
      driverCompensation,
    });

    await Booking.updateOne(
      { _id: cancelledBooking._id, status: "cancelled" },
      { $set: {
        driverCompensation: settlement.driverCompCredited,
        isPlatformAdvance: settlement.isPlatformAdvance,
        outstandingAccrued: settlement.outstandingAccrued,
        ...(settlement.refundAmount > 0 ? { paymentStatus: "refunded" } : {}),
      } },
    );

    refundAmount = settlement.refundAmount;
    walletDeducted = settlement.walletDeducted;
    outstandingAccrued = settlement.outstandingAccrued;
    driverCompCredited = settlement.driverCompCredited;
    isPlatformAdvance = settlement.isPlatformAdvance;
    settlementConfirmed = true;
  } catch (settleErr) {
    console.error("Cancellation ledger settlement error:", settleErr);
  }

  // 4️⃣ Emit real-time Socket events
  try {
    const payload = {
      bookingId: booking._id.toString(),
      status: "cancelled",
      cancelledBy,
      cancellationReason: reason,
      cancellationFee,
      cancellationFeeApplied,
      driverCompensation: driverCompCredited,
      isPlatformAdvance,
      refundAmount,
      settlementConfirmed,
      walletDeducted,
      outstandingAccrued,
      elapsedSeconds,
    };

    // Emit to driver socket
    if (booking.driver) {
      await emitSocketEvent({
        userId: booking.driver.toString(),
        event: "booking-updated",
        data: payload,
        directBookingId: booking._id.toString(),
      });
    }

    // Emit to passenger socket
    await emitSocketEvent({
      userId: booking.user.toString(),
      event: "booking-updated",
      data: payload,
      directBookingId: booking._id.toString(),
    });
  } catch (err) {
    console.error("Socket cancel emit failed:", err);
  }

  // 5️⃣ Send Web Push alerts
  try {
    if (cancelledBy === "user" && booking.driver) {
      // Notify driver that user cancelled
      await sendPushToUser(booking.driver.toString(), {
        title: "Ride Cancelled by Rider ❌",
        body: settlementConfirmed && driverCompCredited > 0
          ? `Ride #${booking._id.toString().slice(-6)} was cancelled. ₹${driverCompCredited} cancellation compensation credited to your earnings.`
          : `Ride #${booking._id.toString().slice(-6)} was cancelled by the passenger.`,
        url: "/partner",
        tag: `booking-cancelled-${booking._id.toString()}`,
      });
    } else if (cancelledBy === "driver") {
      // Notify passenger that driver cancelled
      await sendPushToUser(booking.user.toString(), {
        title: "Ride Cancelled by Driver ⚠️",
        body: `Your driver cancelled ride #${booking._id.toString().slice(-6)}. Reason: ${reason}. Tap to book another ride.`,
        url: `/ride/${booking._id.toString()}`,
        tag: `booking-cancelled-${booking._id.toString()}`,
      });
    }
  } catch (pushErr) {
    console.error("Web Push on cancellation failed:", pushErr);
  }

  return NextResponse.json({
    success: true,
    cancellationFee,
    cancellationFeeApplied,
    refundAmount,
    settlementConfirmed,
    walletDeducted,
    outstandingAccrued,
    driverCompCredited,
    isPlatformAdvance,
    elapsedSeconds,
    penaltyReason,
    reason,
  });
}
