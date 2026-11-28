import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const { auth } = vi.hoisted(() => ({ auth: vi.fn() }));
vi.mock("@/auth", () => ({ auth }));

describe("unavailable driver identity provider", () => {
  beforeEach(() => auth.mockReset());

  it("does not offer document verification to a signed-out request", async () => {
    auth.mockResolvedValue(null);
    expect((await POST()).status).toBe(401);
  });

  it("directs signed-in users to the real manual path", async () => {
    auth.mockResolvedValue({ user: { id: "fixture" } });
    const response = await POST();
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      success: false,
      message: "DigiLocker verification is unavailable. Upload your documents for manual review.",
    });
  });
});
