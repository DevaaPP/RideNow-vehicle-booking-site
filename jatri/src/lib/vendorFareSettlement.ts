/** All split and wallet arithmetic is in paise; only the ledger boundary uses rupees. */
export const VENDOR_COMMISSION_BPS = 1_000;
export const VENDOR_FARE_VERSION = 1;

export type VendorFareSplit = {
  version: number;
  commissionBps: number;
  grossPaise: number;
  transportPaise: number;
  riderBookingFeePaise: number;
  riderTaxPaise: number;
  riderDuesPaise: number;
  commissionPaise: number;
  netPaise: number;
};

export const vendorPaise = (rupees: number | null | undefined): number =>
  Number.isFinite(rupees) ? Math.max(0, Math.round(rupees! * 100)) : 0;
export const vendorRupees = (paise: number): number => paise / 100;

export function freezeVendorFare(
  gross: number,
  breakdown: { platformFee?: number; taxes?: number; cancellationDues?: number },
): VendorFareSplit {
  const grossPaise = vendorPaise(gross);
  const riderDuesPaise = Math.min(grossPaise, vendorPaise(breakdown.cancellationDues));
  const available = grossPaise - riderDuesPaise;
  // Use the amount actually collected. When a rider discount exhausts the
  // transport portion, do not fabricate a driver payout or over-allocate the charge.
  const riderBookingFeePaise = Math.min(available, vendorPaise(breakdown.platformFee));
  const riderTaxPaise = Math.min(available - riderBookingFeePaise, vendorPaise(breakdown.taxes));
  const transportPaise = available - riderBookingFeePaise - riderTaxPaise;
  const commissionPaise = Math.round(transportPaise * VENDOR_COMMISSION_BPS / 10_000);
  return {
    version: VENDOR_FARE_VERSION,
    commissionBps: VENDOR_COMMISSION_BPS,
    grossPaise,
    transportPaise,
    riderBookingFeePaise,
    riderTaxPaise,
    riderDuesPaise,
    commissionPaise,
    netPaise: transportPaise - commissionPaise,
  };
}

/** Only new bookings may acquire a snapshot. Do not consult the flag at settlement:
 * an already-quoted split must survive both rollout and rollback. */
export function vendorFareForNewBooking(
  flag: string | undefined,
  gross: number,
  breakdown: Parameters<typeof freezeVendorFare>[1],
): VendorFareSplit | undefined {
  return flag === "true" ? freezeVendorFare(gross, breakdown) : undefined;
}

export function vendorCashCollected(split: VendorFareSplit, walletPaid: number | undefined) {
  return split.grossPaise - Math.min(split.grossPaise, vendorPaise(walletPaid));
}

export function reconcileVendorWallet(
  split: VendorFareSplit,
  cashCollectedPaise: number,
  balancePaise: number,
  priorDuesPaise: number,
) {
  const cashPaise = Math.min(split.grossPaise, Math.max(0, cashCollectedPaise));
  const creditPaise = Math.max(0, split.netPaise - cashPaise);
  const dueThisRidePaise = Math.max(0, cashPaise - split.netPaise);
  const walletDebitPaise = Math.min(balancePaise, dueThisRidePaise);
  const accruedDuesPaise = dueThisRidePaise - walletDebitPaise;
  const priorDuesRecoveredPaise = Math.min(priorDuesPaise, creditPaise);
  return {
    cashPaise,
    creditPaise,
    dueThisRidePaise,
    walletDebitPaise,
    accruedDuesPaise,
    priorDuesRecoveredPaise,
    walletCreditAfterDuesPaise: creditPaise - priorDuesRecoveredPaise,
    balanceAfterPaise: balancePaise + creditPaise - walletDebitPaise - priorDuesRecoveredPaise,
    duesAfterPaise: priorDuesPaise + accruedDuesPaise - priorDuesRecoveredPaise,
  };
}
