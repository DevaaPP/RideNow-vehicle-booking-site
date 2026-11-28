import { describe, expect, it } from "vitest";
import { checkoutDispatchAttempt, checkoutStatusFromBooking, isCheckoutEventForRide, reduceCheckoutStatus } from "@/lib/checkoutBookingStatus";

describe("checkout booking lifecycle", () => {
  it("never revives the same ride after an authoritative terminal outcome", () => {
    for (const phase of ["requested", "auto_rematching", "confirmed", "awaiting_payment"] as const) {
      expect(reduceCheckoutStatus("cancelled", phase)).toBe("cancelled");
      expect(reduceCheckoutStatus("expired", phase)).toBe("expired");
      expect(reduceCheckoutStatus("completed", phase)).toBe("completed");
    }
  });
  it("preserves intentional rematching while the booking is still live", () => {
    expect(reduceCheckoutStatus("confirmed", "auto_rematching")).toBe("auto_rematching");
    expect(reduceCheckoutStatus("auto_rematching", "requested")).toBe("requested");
  });
  it("does not flicker back to payment loading while the rider chooses a method", () => {
    expect(reduceCheckoutStatus("payment", "awaiting_payment")).toBe("payment");
  });
  it("normalizes known authoritative status values without inventing a status", () => {
    expect(checkoutStatusFromBooking("no_drivers_available")).toBe("expired");
    expect(checkoutStatusFromBooking("driver_arriving")).toBe("confirmed");
    expect(checkoutStatusFromBooking("searching_driver")).toBe("requested");
    expect(checkoutStatusFromBooking("unknown")).toBeNull();
  });
  it("only treats messages with the current booking id as wake-up hints", () => {
    expect(isCheckoutEventForRide("here", { status: "requested" })).toBe(false);
    expect(isCheckoutEventForRide("here", { bookingId: "elsewhere", status: "cancelled" })).toBe(false);
    expect(isCheckoutEventForRide("here", { bookingId: "here", status: "requested" })).toBe(true);
  });
  it("does not restart the deadline for duplicates but recognizes the next driver attempt", () => {
    expect(checkoutDispatchAttempt({ driver: { _id: "first" }, currentDriverIndex: 0 })).toBe(checkoutDispatchAttempt({ driver: "first", currentDriverIndex: 0 }));
    expect(checkoutDispatchAttempt({ driver: "first", currentDriverIndex: 0 })).not.toBe(checkoutDispatchAttempt({ driver: "second", currentDriverIndex: 1 }));
  });
});
