import { expect, test } from "vitest";
import { freezeVendorFare, reconcileVendorWallet, vendorCashCollected, vendorFareForNewBooking } from "@/lib/vendorFareSettlement";
import { walletRowAmount, walletRowHint } from "@/lib/vendorWalletPresentation";

const split = freezeVendorFare(200, { platformFee: 15, taxes: 5, cancellationDues: 10 });
test("10% applies only to the transport fare and all amounts reconcile", () => {
  expect(split).toMatchObject({
    grossPaise: 20000, transportPaise: 17000, commissionPaise: 1700, netPaise: 15300,
    riderBookingFeePaise: 1500, riderTaxPaise: 500, riderDuesPaise: 1000,
  });
  expect(split.netPaise + split.commissionPaise + split.riderTaxPaise +
    split.riderBookingFeePaise + split.riderDuesPaise).toBe(split.grossPaise);
});
test("zero fee, paise rounding, and near-zero discounted fares", () => {
  expect(freezeVendorFare(31.25, { platformFee: 0 }).commissionPaise).toBe(313);
  expect(freezeVendorFare(3, { platformFee: 15, taxes: 5 }).netPaise).toBe(0);
  expect(freezeVendorFare(0, { platformFee: 15, taxes: 5 }).grossPaise).toBe(0);
});
test.each([0, 10, 47, 65, 200])("net fare is method independent (rider wallet ₹%s)", (walletPaid) => {
  const cash = vendorCashCollected(split, walletPaid);
  const posting = reconcileVendorWallet(split, cash, 2500, 2000);
  expect(cash + posting.walletCreditAfterDuesPaise - posting.walletDebitPaise -
    posting.accruedDuesPaise + posting.priorDuesRecoveredPaise).toBe(split.netPaise);
  expect(posting.balanceAfterPaise).toBeGreaterThanOrEqual(0);
  expect(posting.duesAfterPaise).toBeGreaterThanOrEqual(0);
});
test("cash collections and already-applied commission don't display as wallet movements", () => {
  const row = { transactionType: "COMMISSION", amount: 17, metadata: { walletEffect: "informational" } };
  expect(walletRowAmount(row)).toBe("₹17");
  expect(walletRowHint(row)).toBe("No wallet balance change");
  expect(walletRowAmount({ transactionType: "CASH_COLLECTION", amount: 190 })).toBe("₹190");
  expect(walletRowAmount({ transactionType: "SETTLE_DUES", type: "debit", amount: 5 })).toBe("−₹5");
  expect(walletRowHint({ transactionType: "RIDE_REMITTANCE", amount: 20,
    metadata: { walletDebit: 15, duesAccrued: 5 } })).toContain("₹15 debited");
});

test.each([undefined, "", "false", "TRUE", "1"])("new bookings stay on legacy when the rollout flag is %s", flag => {
  expect(vendorFareForNewBooking(flag, 200, { platformFee: 15 })).toBeUndefined();
});
test("explicit opt-in stores the same stable 10% vendor split", () => {
  expect(vendorFareForNewBooking("true", 200, { platformFee: 15, taxes: 5, cancellationDues: 10 })).toEqual(split);
});
