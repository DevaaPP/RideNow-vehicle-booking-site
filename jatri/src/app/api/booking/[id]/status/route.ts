export const dynamic = "force-dynamic";
export const revalidate = 0;

import { NextResponse } from "next/server";
import connectDb from "@/lib/db";
import Booking from "@/models/booking.model";
import User from "@/models/user.model";
import Vehicle from "@/models/vehicle.model";
import { auth } from "@/auth";
import { DISPATCH_ATTEMPT_MS, DISPATCH_SEARCH_MS, SEARCHING_BOOKING_STATUSES, dispatchSearchStartedAt } from "@/lib/bookingStateMachine";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    const currentUserId = session?.user?.id;
    if (!currentUserId) {
      return NextResponse.json({ error: "Sign in to view this ride." }, { status: 401 });
    }
    await connectDb();

    const id = (await context.params).id;
    if (!id) {
      return NextResponse.json({ error: "Booking ID required" }, { status: 400 });
    }

    const booking = await Booking.findById(id)
      .select(
        "status paymentStatus fare user driver vehicle pickupLocation dropLocation pickupOtp dropOtp isPanicActive safetyStatus updatedAt createdAt currentDriverIndex dispatchSearchStartedAt dispatchAttemptStartedAt"
      )
      .lean();

    if (!booking) {
      return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    }
    const isRider = booking.user?.toString() === currentUserId;
    const isDriver = booking.driver?.toString() === currentUserId;
    if (!isRider && !isDriver && session.user.role !== "admin") {
      return NextResponse.json({ error: "You are not a participant in this ride." }, { status: 403 });
    }
    const isSearching = SEARCHING_BOOKING_STATUSES.includes(booking.status);
    const searchStartedAt = dispatchSearchStartedAt(booking);
    const searchDeadline = searchStartedAt + DISPATCH_SEARCH_MS;
    const attemptStartedAt = booking.dispatchAttemptStartedAt?.getTime() || searchStartedAt;

    // Fetch driver details and live coordinates if assigned
    let driverData: any = null;
    let driverLocation: [number, number] | null = null;

    if (booking.driver) {
      const driver = await User.findById(booking.driver)
        .select("name mobileNumber rating location profilePicture")
        .lean();

      if (driver) {
        if (
          driver.location?.coordinates &&
          Array.isArray(driver.location.coordinates) &&
          driver.location.coordinates.length >= 2
        ) {
          // [lat, lng]
          driverLocation = [
            Number(driver.location.coordinates[1]),
            Number(driver.location.coordinates[0]),
          ];
        }

        driverData = {
          _id: driver._id,
          name: driver.name,
          mobileNumber: driver.mobileNumber,
          rating: driver.rating,
          profilePicture: driver.profilePicture,
          location: driverLocation,
        };
      }
    }

    let vehicleData: any = null;
    if (booking.vehicle) {
      const vehicle = await Vehicle.findById(booking.vehicle)
        .select("vehicleModel plateNumber type number")
        .lean();

      if (vehicle) {
        vehicleData = {
          vehicleModel: vehicle.vehicleModel,
          number: vehicle.number || vehicle.plateNumber,
          type: vehicle.type,
        };
      }
    }

    return NextResponse.json({
      success: true,
      status: booking.status,
      paymentStatus: booking.paymentStatus,
      fare: booking.fare,
      driver: driverData,
      vehicle: vehicleData,
      driverLocation,
      pickupOtp: isRider ? booking.pickupOtp : undefined,
      dropOtp: isRider ? booking.dropOtp : undefined,
      isPanicActive: Boolean(booking.isPanicActive),
      safetyStatus: (booking as any).safetyStatus || "normal",
      updatedAt: booking.updatedAt,
      currentDriverIndex: booking.currentDriverIndex || 0,
      dispatchSearchDeadline: isSearching ? searchDeadline : undefined,
      dispatchAttemptDeadline: isSearching ? Math.min(searchDeadline, attemptStartedAt + DISPATCH_ATTEMPT_MS) : undefined,
      timestamp: Date.now(),
    });
  } catch (err: any) {
    console.error("GET /api/booking/[id]/status error:", err);
    return NextResponse.json({ message: "Internal server error" }, { status: 500 });
  }
}
