import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import connectDb from "@/lib/db";
import { auth } from "@/auth";
import { escalateToNextCandidate } from "@/lib/driverMatchingEngine";

function timingSafeCheck(provided?: string | null, expected?: string | null): boolean {
  if (!provided || !expected) return false;
  const bufA = Buffer.from(provided);
  const bufB = Buffer.from(expected);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const id = (await context.params).id;

    // 1. Check CRON_SECRET authorization for automated dispatch timers
    const authHeader = req.headers.get("authorization");
    const bearerToken = authHeader?.startsWith("Bearer ")
      ? authHeader.slice(7)
      : null;
    const cronSecret = process.env.CRON_SECRET;
    const isCronAuthorized =
      Boolean(cronSecret) && timingSafeCheck(bearerToken, cronSecret);

    const session = await auth();
    const isAdmin = session?.user?.role === "admin";
    const sessionUserId = session?.user?.id?.toString();

    if (!isCronAuthorized && !isAdmin && !sessionUserId) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => null);
    const expected = body?.dispatchAttemptDeadline;
    await connectDb();
    const result = await escalateToNextCandidate(id, "timeout", !isCronAuthorized && !isAdmin && sessionUserId ? {
      role: session?.user?.role === "vendor" ? "driver" : "user",
      id: sessionUserId,
      dispatchAttemptDeadline: typeof expected === "number" && Number.isFinite(expected) ? expected : undefined,
    } : undefined);

    return NextResponse.json({
      success: result.success,
      status: result.status,
      currentDriverIndex: result.currentDriverIndex,
      retryable: result.retryable === true,
      message: result.message,
    }, { status: result.status === "forbidden" ? 403 : result.status === "not_found" ? 404 : 200 });
  } catch (error: any) {
    return NextResponse.json(
      { message: error?.message || "Internal server error" },
      { status: 500 }
    );
  }
}
