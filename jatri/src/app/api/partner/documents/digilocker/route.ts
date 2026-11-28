export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { auth } from "@/auth";

/**
 * The previous placeholder did not contact DigiLocker. Never mark driver
 * documents as verified without a validated response from a real provider.
 */
export async function POST() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }

  return NextResponse.json(
    { success: false, message: "DigiLocker verification is unavailable. Upload your documents for manual review." },
    { status: 503 },
  );
}
