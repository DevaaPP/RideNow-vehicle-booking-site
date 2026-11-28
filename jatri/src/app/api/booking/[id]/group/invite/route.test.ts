import { NextRequest } from "next/server";
import { expect, it, vi } from "vitest";
import { POST } from "./route";

const { findOne, save } = vi.hoisted(() => ({ findOne: vi.fn(), save: vi.fn() }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "fixture-owner" } }) }));
vi.mock("@/lib/db", () => ({ default: vi.fn() }));
vi.mock("@/models/booking.model", () => ({ default: { findOne } }));
vi.mock("@/lib/socketServerEmit", () => ({ emitSocketEvent: vi.fn() }));

it("scopes the lookup to the rider and returns only invite details", async () => {
  const booking = { _id: "fixture-booking", user: "fixture-owner", fare: 200, groupInviteCode: "FIXTURE", save };
  findOne.mockResolvedValue(booking);
  const response = await POST(new NextRequest("http://localhost/", { method: "POST", body: "{}" }), {
    params: Promise.resolve({ id: "fixture-booking" }),
  });
  expect(findOne).toHaveBeenCalledWith({ _id: "fixture-booking", user: "fixture-owner" });
  expect(save).toHaveBeenCalledOnce();
  expect(response.status).toBe(200);
  const body = await response.json();
  expect(body).toMatchObject({ success: true, groupInviteCode: "FIXTURE", splitFarePerPerson: 200 });
  expect(Object.keys(body.booking)).toEqual(["groupMembers"]);
});
