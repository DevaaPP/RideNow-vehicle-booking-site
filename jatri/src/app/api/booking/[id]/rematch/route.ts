import { NextRequest, NextResponse } from "next/server";
import connectDb from "@/lib/db";
import Booking from "@/models/booking.model";
import Vehicle from "@/models/vehicle.model";
import { auth } from "@/auth";
import { canRematchBooking } from "@/lib/bookingStateMachine";
import { rematchBooking } from "@/lib/bookingRematch";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  try {
    await connectDb();
    void Vehicle; // Register the model for the legacy vehicle-type fallback.
    const { id } = await context.params;
    const booking = await Booking.findById(id).populate("vehicle");
    if (!booking) {
      return NextResponse.json({ message: "Booking not found" }, { status: 404 });
    }
    if (booking.user.toString() !== session.user.id) {
      return NextResponse.json({ message: "Access denied" }, { status: 403 });
    }
    if (!canRematchBooking(booking.status, "user")) {
      return NextResponse.json({ message: "This ride can no longer be rematched." }, { status: 409 });
    }

    const result = await rematchBooking(booking, { role: "user", id: session.user.id });
    if (!result) {
      return NextResponse.json({ message: "The ride changed. Refresh before trying again." }, { status: 409 });
    }

    return NextResponse.json({
      success: true,
      status: result.booking.status,
      rematched: Boolean(result.replacement),
      newDriverId: result.replacement?.driverId,
      isAutoRematching: Boolean(result.replacement),
      message: result.replacement ? "Found a new driver." : "No other nearby drivers are available.",
    });
  } catch (error) {
    console.error("Passenger rematch failed:", error);
    return NextResponse.json({ message: "Could not find a replacement right now." }, { status: 500 });
  }
}
