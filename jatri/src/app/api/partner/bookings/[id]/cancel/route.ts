import { NextRequest, NextResponse } from "next/server";
import connectDb from "@/lib/db";
import Booking from "@/models/booking.model";
import User from "@/models/user.model";
import Vehicle from "@/models/vehicle.model";
import { auth } from "@/auth";
import { sendPushToUser } from "@/lib/webPush";
import { canRematchBooking } from "@/lib/bookingStateMachine";
import { rematchBooking } from "@/lib/bookingRematch";

async function recordDriverCancellation(driverId: string) {
  // 0️⃣ Track driver cancellation accountability & trigger cooldown if limit exceeded
  const driverUser = await User.findById(driverId);
  let isCooldownTriggered = false;
  let cooldownMinutes = 0;

  if (driverUser) {
    const now = new Date();
    const lastCancel = driverUser.lastCancellationDate ? new Date(driverUser.lastCancellationDate) : null;
    const isSameDay =
      lastCancel &&
      lastCancel.getFullYear() === now.getFullYear() &&
      lastCancel.getMonth() === now.getMonth() &&
      lastCancel.getDate() === now.getDate();

    const currentDaily = isSameDay ? (driverUser.dailyCancellationCount || 0) : 0;
    const newDaily = currentDaily + 1;
    driverUser.dailyCancellationCount = newDaily;
    driverUser.cancellationCount = (driverUser.cancellationCount || 0) + 1;
    driverUser.lastCancellationDate = now;

    // Marketplace Policy: 3 or more cancellations in a single shift triggers an automatic 15-minute dispatch timeout
    if (newDaily >= 3) {
      cooldownMinutes = 15;
      driverUser.dispatchBlockedUntil = new Date(now.getTime() + cooldownMinutes * 60 * 1000);
      driverUser.isOnline = false; // Take driver offline during timeout
      isCooldownTriggered = true;
    }
    await driverUser.save();
  }

  return {
    dailyCancellationCount: driverUser?.dailyCancellationCount || 0,
    isCooldownTriggered,
    cooldownMinutes,
  };
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }
  const driverId = session.user.id;
  try {
    await connectDb();
    void Vehicle; // Register the model for the legacy vehicle-type fallback.
    const { id } = await context.params;
    const booking = await Booking.findById(id).populate("vehicle");
    if (!booking) {
      return NextResponse.json({ message: "Booking not found" }, { status: 404 });
    }
    if (booking.driver?.toString() !== driverId) {
      return NextResponse.json({ message: "You are not assigned to this booking" }, { status: 403 });
    }
    if (!canRematchBooking(booking.status, "driver")) {
      return NextResponse.json({ message: "This ride can no longer be rematched." }, { status: 409 });
    }

    const body = await req.json().catch(() => ({}));
    const reason = typeof body?.reason === "string" && body.reason.trim()
      ? body.reason.trim().slice(0, 500)
      : "Driver cancelled ride";
    const result = await rematchBooking(booking, { role: "driver", id: driverId, reason });
    if (!result) {
      return NextResponse.json({ message: "The ride changed. Refresh before trying again." }, { status: 409 });
    }

    // Count the cancellation only once the assigned driver's cancellation is committed.
    const accountability = await recordDriverCancellation(driverId).catch((error) => {
      console.warn("Failed to record driver cancellation:", error);
      return { dailyCancellationCount: 0, isCooldownTriggered: false, cooldownMinutes: 0 };
    });
    if (!result.replacement) {
      try {
        await sendPushToUser(booking.user.toString(), {
          title: "No replacement driver available",
          body: "Your driver cancelled. We couldn’t find another nearby driver.",
          url: `/ride/${booking._id.toString()}`,
          tag: `booking-driver-cancel-${booking._id.toString()}`,
        });
      } catch (error) {
        console.warn("Web Push on driver cancellation failed:", error);
      }
    }

    return NextResponse.json({
      success: true,
      status: result.booking.status,
      rematched: Boolean(result.replacement),
      newDriverId: result.replacement?.driverId,
      isAutoRematching: Boolean(result.replacement),
      ...accountability,
      message: accountability.isCooldownTriggered
        ? "Ride released. Driver dispatch is paused for 15 minutes."
        : result.replacement ? "Ride released and a replacement driver was found." : "Ride released; no replacement driver was available.",
    });
  } catch (error) {
    console.error("Driver rematch failed:", error);
    return NextResponse.json({ message: "Could not release the ride right now." }, { status: 500 });
  }
}
