import { NextRequest, NextResponse } from "next/server";
import connectDb from "@/lib/db";
import { auth } from "@/auth";
import { escalateToNextCandidate } from "@/lib/driverMatchingEngine";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  await connectDb();
  const id = (await context.params).id;
  const session = await auth();
  if (!session?.user?.id)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  if (session.user.role !== "vendor" && session.user.role !== "driver") {
    return NextResponse.json({ message: "Driver privileges required." }, { status: 403 });
  }

  const result = await escalateToNextCandidate(id, "rejected", { role: "driver", id: session.user.id });

  return NextResponse.json({
    success: result.success,
    status: result.status,
    currentDriverIndex: result.currentDriverIndex,
    message: result.message,
  }, { status: result.status === "forbidden" ? 403 : result.status === "not_found" ? 404 : 200 });
}
