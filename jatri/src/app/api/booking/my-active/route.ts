export const dynamic = "force-dynamic";
export const revalidate = 0;

import { NextResponse } from "next/server";
import connectDb from "@/lib/db";
import Booking from "@/models/booking.model";
import User from "@/models/user.model";
import Vehicle from "@/models/vehicle.model";
import { auth } from "@/auth";
import { ACTIVE_BOOKING_STATUSES, SEARCHING_BOOKING_STATUSES, STALE_SEARCH_MS } from "@/lib/bookingStateMachine";

export async function GET() {
  try {
    await connectDb();

    // Ensure models are registered in Mongoose
    void User;
    void Vehicle;

    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ success: true, booking: null });
    }

    const booking = await Booking.findOne({
      user: session.user.id,
      status: { $in: ACTIVE_BOOKING_STATUSES },
      $or: [
        { status: { $nin: SEARCHING_BOOKING_STATUSES } },
        { dispatchSearchStartedAt: { $gte: new Date(Date.now() - STALE_SEARCH_MS) } },
        { dispatchSearchStartedAt: null, createdAt: { $gte: new Date(Date.now() - STALE_SEARCH_MS) } },
      ],
    })
      .sort({ createdAt: -1 })
      .populate("vehicle", "number vehicleModel type")
      .populate("driver", "name phone profilePhoto rating totalRides");

    return NextResponse.json({ success: true, booking });
  } catch (error) {
    console.error("my-active API error:", error);
    return NextResponse.json({ success: true, booking: null });
  }
}
