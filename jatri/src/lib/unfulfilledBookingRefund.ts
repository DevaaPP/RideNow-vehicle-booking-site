import type { ClientSession, Connection } from "mongoose";
import type { IBooking } from "@/models/booking.model";
import User from "@/models/user.model";
import Wallet from "@/models/wallet.model";
import WalletTransaction from "@/models/wallet-transaction.model";
import { generateTransactionId } from "@/lib/walletLedger";

/** Claim an unfulfilled trip and apply the existing full wallet refund in the same transaction. */
export async function settleUnfulfilledBooking<T extends IBooking>(
  connection: Connection,
  claim: (session: ClientSession) => Promise<T | null>,
) {
  return connection.transaction(async (session) => {
    const booking = await claim(session);
    if (!booking || booking.paymentStatus !== "paid" || !booking.user || booking.fare <= 0) {
      return booking;
    }

    const rider = await User.findById(booking.user).session(session).select("walletBalance");
    if (!rider) throw new Error("Rider account missing for refund.");
    const existingWallet = await Wallet.findOne({ userId: booking.user }).session(session);
    const previousBalance = existingWallet?.balance ?? rider.walletBalance ?? 0;
    const wallet = existingWallet ?? new Wallet({ userId: booking.user, balance: previousBalance });
    wallet.balance = previousBalance + booking.fare;
    await wallet.save({ session });
    rider.walletBalance = wallet.balance;
    await rider.save({ session, validateModifiedOnly: true });

    await WalletTransaction.create([{
      transactionId: generateTransactionId("TXN_REF_EXP"),
      idempotencyKey: `RIDE_EXPIRY_REFUND_${booking._id}`,
      walletId: wallet._id,
      userId: booking.user,
      rideId: booking._id,
      bookingId: booking._id,
      type: "credit",
      transactionType: "REFUND",
      category: "ride_refund",
      amount: booking.fare,
      balanceBefore: previousBalance,
      balanceAfter: wallet.balance,
      description: "Refund for an unfulfilled expired ride",
      status: "success",
    }], { session });

    booking.paymentStatus = "refunded";
    await booking.save({ session });
    return booking;
  });
}
