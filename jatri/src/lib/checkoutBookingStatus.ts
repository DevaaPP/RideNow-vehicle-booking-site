export type CheckoutStatus =
  | "idle" | "requested" | "awaiting_payment" | "payment"
  | "rejected" | "expired" | "cancelled" | "completed" | "confirmed" | "auto_rematching";

const TERMINAL = new Set<CheckoutStatus>(["cancelled", "rejected", "expired", "completed"]);

export function isTerminalCheckoutStatus(status: CheckoutStatus): boolean {
  return TERMINAL.has(status);
}

export function checkoutStatusFromBooking(status?: unknown): CheckoutStatus | null {
  if (typeof status !== "string") return null;
  switch (status) {
    case "requested":
    case "searching_driver":
    case "scheduled": return "requested";
    case "awaiting_payment":
    case "auto_rematching":
    case "completed":
    case "cancelled":
    case "rejected": return status;
    case "confirmed":
    case "driver_assigned":
    case "driver_arriving":
    case "driver_arrived":
    case "started":
    case "ride_started":
    case "ride_in_progress": return "confirmed";
    case "expired":
    case "no_drivers_available": return "expired";
    case "payment_failed":
    case "disputed": return "rejected";
    default: return null;
  }
}

/** Once this booking ends, no delayed response can reopen it in checkout. */
export function reduceCheckoutStatus(current: CheckoutStatus, status: CheckoutStatus): CheckoutStatus {
  if (isTerminalCheckoutStatus(current)) return current;
  if (current === "payment" && status === "awaiting_payment") return current;
  return status;
}

export function isCheckoutEventForRide(bookingId: string, data: unknown) {
  if (!data || typeof data !== "object") return false;
  const event = data as { bookingId?: unknown; _id?: unknown };
  return (event.bookingId ?? event._id) === bookingId;
}

export function checkoutDispatchAttempt(data: { driver?: string | { _id?: string } | null; currentDriverIndex?: unknown }) {
  const driver = typeof data.driver === "string" ? data.driver : data.driver?._id;
  const index = Number.isInteger(data.currentDriverIndex) ? String(data.currentDriverIndex) : "";
  return `${driver ?? "search"}:${index}`;
}
