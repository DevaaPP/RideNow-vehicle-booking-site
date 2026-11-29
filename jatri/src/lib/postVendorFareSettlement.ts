import { type Types, type ClientSession } from "mongoose";
import connectDb from "@/lib/db";
import Booking, { type IBooking } from "@/models/booking.model";
import User from "@/models/user.model";
import Wallet from "@/models/wallet.model";
import WalletTransaction, {
  type CleanWalletType, type TransactionCategory, type IWalletTransaction,
} from "@/models/wallet-transaction.model";
import { generateTransactionId } from "@/lib/walletLedger";
import {
  vendorCashCollected, reconcileVendorWallet, VENDOR_FARE_VERSION,
  vendorPaise, vendorRupees,
} from "@/lib/vendorFareSettlement";

async function recoverRiderDues(b: IBooking, session: ClientSession) {
  const included = b.vendorFareSplit?.riderDuesPaise ?? 0;
  if (!included || b.vendorFareRiderDuesReconciledAt || b.walletPaymentConfirmedAt) return;
  const rider = await User.findById(b.user).select("outstandingAmount").session(session);
  if (!rider) throw new Error("Rider account not found while reconciling included dues");
  const prior = vendorPaise(rider.outstandingAmount);
  const amount = Math.min(included, prior);
  if (amount) {
    await User.updateOne({ _id: b.user }, { outstandingAmount: vendorRupees(prior - amount) }, { session });
    const wallet = await Wallet.findOne({ userId: b.user }).session(session);
    if (wallet) {
      await Wallet.updateOne({ _id: wallet._id }, { outstandingAmount: vendorRupees(prior - amount) }, { session });
      await WalletTransaction.create([{
        transactionId: generateTransactionId("TXN_REC"),
        idempotencyKey: `vendor-fare:${b._id}:rider-dues`,
        userId: b.user, bookingId: b._id, walletId: wallet._id,
        type: "debit", transactionType: "OUTSTANDING_RECOVERY", category: "outstanding_recovery",
        amount: vendorRupees(amount), balanceBefore: wallet.balance, balanceAfter: wallet.balance,
        description: "Previous rider dues paid as part of this ride", status: "success",
      }], { session });
    }
  }
  await Booking.updateOne({ _id: b._id }, { vendorFareRiderDuesReconciledAt: new Date() }, { session });
}

export async function reconcileVendorFareRiderDues(bookingId: string | Types.ObjectId) {
  const db = await connectDb();
  if (!db) throw new Error("Rider dues settlement storage is unavailable");
  await db.transaction(async session => {
    const b = await Booking.findById(bookingId).session(session);
    if (b?.paymentStatus === "paid" && b.vendorFareSplit) await recoverRiderDues(b, session);
  });
}

async function settle(bookingId: string | Types.ObjectId, session: ClientSession) {
  const b = await Booking.findById(bookingId).session(session);
  const split = b?.vendorFareSplit;
  if (!b?.driver || !split || split.version !== VENDOR_FARE_VERSION ||
      b.status !== "completed" || !["paid", "cash"].includes(b.paymentStatus)) {
    throw new Error("Vendor settlement requires a completed paid or cash ride");
  }
  if (b.settlementStatus === "success") return;
  if (vendorPaise(b.fare) !== split.grossPaise) {
    throw new Error("Ride total differs from its stored vendor fare split");
  }
  const driver = await User.findById(b.driver).select("walletBalance").session(session);
  if (!driver) throw new Error("Vendor account not found");

  // Updating the completed booking and wallet in one transaction prevents repeat
  // callbacks and concurrent rides from posting the same or a stale balance.
  const wallet = await Wallet.findOneAndUpdate({ userId: b.driver }, {
    $setOnInsert: { userId: b.driver, balance: driver.walletBalance ?? 0 },
  }, { upsert: true, returnDocument: "after", session });
  if (!wallet || wallet.balance < 0 || wallet.platformDues < 0) {
    throw new Error("Invalid vendor wallet balance; review before settlement");
  }
  const balance = vendorPaise(wallet.balance);
  const dues = vendorPaise(wallet.platformDues);
  const actualCash = b.paymentStatus === "cash" ? vendorCashCollected(split, b.walletAmountPaid) : 0;
  const posting = reconcileVendorWallet(split, actualCash, balance, dues);
  const rows: Partial<IWalletTransaction>[] = [];
  function add(
    transactionType: CleanWalletType, category: TransactionCategory,
    type: "credit" | "debit", amount: number, before: number, after: number,
    dueBefore: number, dueAfter: number, description: string, walletEffect: string,
  ) {
    if (amount === 0) return;
    rows.push({
      bookingId: b!._id, rideId: b!._id, walletId: wallet!._id, userId: b!.driver,
      transactionId: generateTransactionId("TXN_VF"),
      idempotencyKey: `vendor-fare:${b!._id}:${transactionType}`,
      type, transactionType, category, amount: vendorRupees(amount),
      balanceBefore: vendorRupees(before), balanceAfter: vendorRupees(after),
      platformDuesBefore: vendorRupees(dueBefore), platformDuesAfter: vendorRupees(dueAfter),
      status: "success", description,
      metadata: { vendorFareVersion: split!.version, walletEffect,
        walletDebit: vendorRupees(posting.walletDebitPaise),
        duesAccrued: vendorRupees(posting.accruedDuesPaise),
      },
    });
  }
  add("CASH_COLLECTION", "cash_collection", "credit", posting.cashPaise,
    balance, balance, dues, dues, "Cash received from rider; not a wallet credit", "informational");
  add("COMMISSION", "commission_deduct", "debit", split.commissionPaise,
    balance, balance, dues, dues, "Vendor commission for this ride; already included in settlement", "informational");
  add("EARNING", "partner_earning", "credit", posting.creditPaise,
    balance, balance + posting.creditPaise, dues, dues, "Ride earnings credited to vendor wallet", "balance");
  add("RIDE_REMITTANCE", "ride_remittance", "debit", posting.dueThisRidePaise,
    balance, balance - posting.walletDebitPaise, dues, dues + posting.accruedDuesPaise,
    "Platform amounts to remit from cash already collected", "wallet_and_dues");
  add("SETTLE_DUES", "settle_dues", "debit", posting.priorDuesRecoveredPaise,
    balance + posting.creditPaise, posting.balanceAfterPaise, dues, posting.duesAfterPaise,
    "Previous vendor dues repaid from this ride’s wallet credit", "balance");

  if (rows.length) await WalletTransaction.insertMany(rows, { session });
  // Cash and digital retries share the same single-use rider receivable marker.
  await recoverRiderDues(b, session);
  await Wallet.updateOne({ _id: wallet._id }, {
    $set: { balance: vendorRupees(posting.balanceAfterPaise), platformDues: vendorRupees(posting.duesAfterPaise) },
    $inc: { totalEarnings: vendorRupees(posting.creditPaise), totalCommission: vendorRupees(split.commissionPaise) },
  }, { session });
  await User.updateOne({ _id: b.driver }, { walletBalance: vendorRupees(posting.balanceAfterPaise) }, { session });
  await Booking.updateOne({ _id: b._id }, { settlementStatus: "success", settledAt: new Date(),
    settlementError: null, settlementFailedAt: null }, { session });
}

export async function postVendorFareSettlement(bookingId: string | Types.ObjectId) {
  const db = await connectDb();
  if (!db) throw new Error("Vendor settlement storage is unavailable");
  // Another booking can create this vendor's first wallet at the same time.
  // A duplicate key aborts the transaction, so these bounded retries cannot double-post.
  for (let attempt = 0; ; ++attempt) {
    try {
      await db.transaction(session => settle(bookingId, session));
      return;
    } catch (error) {
      if ((error as { code?: number })?.code !== 11000 || attempt >= 2) throw error;
    }
  }
}
