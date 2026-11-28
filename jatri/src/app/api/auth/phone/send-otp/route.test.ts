import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const { sendWhatsAppOtp, smsFetch } = vi.hoisted(() => ({
  sendWhatsAppOtp: vi.fn(),
  smsFetch: vi.fn(),
}));
vi.mock("@/lib/whatsapp", () => ({ sendWhatsAppOtp }));
vi.mock("@/lib/db", () => ({ default: async () => ({}) }));
vi.mock("@/models/user.model", () => ({
  default: { findOne: async () => ({ _id: "test-user" }), findByIdAndUpdate: async () => ({}) },
}));
vi.mock("@/lib/cryptoOtp", () => ({
  generateSecureOtp: () => "123456",
  hashOtpCode: async () => "mock-hash",
}));
vi.mock("@/lib/rateLimit", () => ({
  getClientIp: () => "127.0.0.1",
  rateLimiter: { check: () => ({ allowed: true }) },
}));

const send = (channel: "whatsapp" | "sms" = "whatsapp") =>
  POST(new NextRequest("http://localhost/api/auth/phone/send-otp", {
    method: "POST",
    body: JSON.stringify({ mobileNumber: "9999911111", channel }),
  }));

describe("verification code transport", () => {
  beforeEach(() => {
    sendWhatsAppOtp.mockReset();
    smsFetch.mockReset();
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("TWILIO_ACCOUNT_SID", "");
    vi.stubEnv("FAST2SMS_API_KEY", "mock-api-key");
    vi.stubGlobal("fetch", smsFetch);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("identifies WhatsApp when WhatsApp succeeds", async () => {
    sendWhatsAppOtp.mockResolvedValue({ success: true, messageId: "whatsapp-fixture" });
    const result = await send();
    expect(result.status).toBe(200);
    expect(await result.json()).toMatchObject({
      success: true,
      channel: "whatsapp",
      message: expect.stringContaining("via WhatsApp"),
    });
    expect(smsFetch).not.toHaveBeenCalled();
  });

  it("identifies SMS when WhatsApp fails and SMS succeeds", async () => {
    sendWhatsAppOtp.mockResolvedValue({ success: false, error: "provider note" });
    smsFetch.mockResolvedValue(Response.json({ return: true, request_id: "sms-fixture" }));
    const result = await send();
    expect(result.status).toBe(200);
    const body = await result.json();
    expect(body).toMatchObject({
      success: true,
      channel: "sms",
      message: expect.stringContaining("via SMS"),
    });
    expect(body).not.toHaveProperty("devOtp");
    expect(smsFetch).toHaveBeenCalledTimes(1);
  });

  it("still supports explicitly requested SMS without trying WhatsApp", async () => {
    smsFetch.mockResolvedValue(Response.json({ return: true, request_id: "sms-fixture" }));
    const result = await send("sms");
    expect(result.status).toBe(200);
    expect(await result.json()).toMatchObject({ success: true, channel: "sms" });
    expect(sendWhatsAppOtp).not.toHaveBeenCalled();
  });

  it("offers a retry without claiming either channel sent a code", async () => {
    sendWhatsAppOtp.mockResolvedValue({ success: false, error: "private provider note" });
    smsFetch.mockResolvedValue(Response.json({ return: false }, { status: 503 }));
    const result = await send();
    expect(result.status).toBe(503);
    expect(await result.json()).toEqual({
      error: "We couldn’t send a verification code. Check your number and try again.",
    });
    expect(smsFetch).toHaveBeenCalledTimes(1);
  });
});
