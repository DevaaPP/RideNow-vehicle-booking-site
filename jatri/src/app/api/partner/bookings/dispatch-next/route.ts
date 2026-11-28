import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import connectDb from "@/lib/db";
import { escalateToNextCandidate } from "@/lib/driverMatchingEngine";

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ message: "Sign in to manage this offer." }, { status: 401 });
    }
    await connectDb();
    const { bookingId, dispatchAttemptDeadline } = await req.json();

    if (!bookingId) {
      return NextResponse.json({ message: "Booking ID is required" }, { status: 400 });
    }

    const isDriver = session.user.role === "vendor" || session.user.role === "driver";
    const result = await escalateToNextCandidate(bookingId, isDriver ? "rejected" : "timeout", {
      role: isDriver ? "driver" : "user",
      id: session.user.id,
      dispatchAttemptDeadline: typeof dispatchAttemptDeadline === "number" ? dispatchAttemptDeadline : undefined,
    });

    return NextResponse.json({
      success: result.success,
      status: result.status,
      currentDriverIndex: result.currentDriverIndex,
      message: result.message,
    }, { status: result.status === "forbidden" ? 403 : result.status === "not_found" ? 404 : 200 });
  } catch (err: any) {
    console.error("Dispatch escalation error:", err);
    return NextResponse.json({ message: err?.message || "Internal Server Error" }, { status: 500 });
  }
}
