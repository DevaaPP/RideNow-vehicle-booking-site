import { afterAll, beforeAll, expect, test, vi } from "vitest";
import mongoose, { Types } from "mongoose";
import { createHmac } from "node:crypto";
import connectDb from "@/lib/db";
import Booking from "@/models/booking.model";
import Payment from "@/models/payment.model";
import User from "@/models/user.model";
import Wallet from "@/models/wallet.model";
import WalletTransaction from "@/models/wallet-transaction.model";
import { freezeVendorFare } from "@/lib/vendorFareSettlement";
import { settleCompletedRidePayment } from "@/lib/settlePayment";
import { createPaymentOrder, verifyPayment } from "@/lib/paymentService";
import { confirmRideWalletPayment } from "@/lib/rideWalletPayment";

vi.mock("@/lib/razorpay", () => ({ default: { orders: {
  create: async ({ amount }: { amount: number }) => ({ amount, id: "fixtureGateway_" + new Types.ObjectId(), currency: "INR" }),
} } }));

const uri = process.env.VENDOR_FARE_FIXTURE_MONGO;
if (uri && !/^mongodb:\/\/127\.0\.0\.1:\d+\/vendor_fare_fixture\?replicaSet=jafare$/.test(uri)) {
  throw new Error("Vendor fare tests need a local disposable replica set");
}
const it = uri ? test : test.skip;
beforeAll(async () => {
  if (!uri) return;
  vi.stubEnv("MONGODB_URI", uri);
  // The pre-existing legacy ledger index mixes sparse and partial options,
  // which MongoDB rejects. Explicitly build the valid indexes this test relies on.
  mongoose.set("autoIndex", false);
  expect(await connectDb()).toBeTruthy();
  await Promise.all([Booking.init(), Payment.init(), Wallet.init(), WalletTransaction.init(), User.init()]);
  await Promise.all([
    Wallet.collection.createIndex({ userId: 1 }, { unique: true }),
    WalletTransaction.collection.createIndex({ idempotencyKey: 1 }, { unique: true, sparse: true }),
    WalletTransaction.collection.createIndex({ transactionId: 1 }, { unique: true, sparse: true }),
    Payment.collection.createIndex({ orderId: 1 }, { unique: true }),
  ]);
});
afterAll(async () => {
  if (uri) await (await connectDb())?.close();
  vi.unstubAllEnvs();
});

const split = freezeVendorFare(200, { platformFee: 15, taxes: 5, cancellationDues: 10 });
async function makeDriver(balance = 25, platformDues = 0) {
  const _id = new Types.ObjectId();
  await User.collection.insertOne({ _id, email: `${_id}@example.invalid`, name: "Vendor fixture", role: "vendor", walletBalance: balance });
  await Wallet.create({ userId: _id, balance, platformDues });
  return _id;
}
async function makeRide(driver: Types.ObjectId, cash: number | null, status = "completed") {
  const _id = new Types.ObjectId();
  const user = new Types.ObjectId();
  await User.collection.insertOne({ _id: user, email: `${user}@example.invalid`, name: "Rider fixture", role: "user", outstandingAmount: 30 });
  await Wallet.create({ userId: user, balance: 300, outstandingAmount: 30 });
  await Booking.create({
    _id, driver, user, fare: 200, userMobileNumber: "9000000000",
    pickupAddress: "Fixture pickup", dropAddress: "Fixture drop",
    pickupLocation: { type: "Point", coordinates: [91.75, 26.15] },
    dropLocation: { type: "Point", coordinates: [91.77, 26.17] }, fareBreakdown: { platformFee: 15 }, vendorFareSplit: split,
    adminCommission: 17, partnerAmount: 153, settlementStatus: "pending", cancellationDuesIncluded: 10, status,
    paymentStatus: status === "awaiting_payment" ? "pending" : cash === null ? "paid" : "cash",
    ...(cash === null ? {} : { cashAmountDue: cash, walletAmountPaid: 200 - cash }),
  });
  return { _id, user };
}

it("Razorpay order: the commission, booking fee, tax, arrears, and driver amounts reconcile", async () => {
  const ride = await makeRide(await makeDriver(), null, "awaiting_payment");
  const result = await createPaymentOrder({ bookingId: String(ride._id), userId: String(ride.user) });
  const payment = await Payment.findOne({ orderId: result.orderId }).lean();
  expect(result.amount).toBe(20000);
  expect(payment).toMatchObject({ platformRevenue: 32, riderTax: 5, riderDues: 10, vendorCommission: 17,
    riderBookingFee: 15, driverEarnings: 153, vendorFareVersion: 1 });
  expect(payment!.platformRevenue + payment!.riderTax! + payment!.riderDues! + payment!.driverEarnings).toBe(200);
  const fixtureSecret = "disposable-payment-fixture";
  vi.stubEnv("RAZORPAY_KEY_SECRET", fixtureSecret);
  const paymentId = "fixturePay_" + new Types.ObjectId();
  const signature = createHmac("sha256", fixtureSecret).update(`${result.orderId}|${paymentId}`).digest("hex");
  const verifyArgs = { bookingId: String(ride._id), userId: String(ride.user), orderId: result.orderId, paymentId, signature };
  expect((await verifyPayment(verifyArgs)).success).toBe(true);
  expect((await verifyPayment(verifyArgs)).isDuplicate).toBe(true);
  expect(await Booking.findById(ride._id).lean()).toMatchObject({ adminCommission: 17, partnerAmount: 153, paymentStatus: "paid" });
  expect((await User.findById(ride.user))?.outstandingAmount).toBe(20);
});

it("full rider wallet confirmation preserves the snapshot and does not collect dues twice at completion", async () => {
  const driver = await makeDriver(0);
  const ride = await makeRide(driver, null, "awaiting_payment");
  const result = await confirmRideWalletPayment({ bookingId: String(ride._id), actorId: String(ride.user), mode: "wallet" });
  expect(result).toHaveProperty("booking");
  expect(await Booking.findById(ride._id).lean()).toMatchObject({
    adminCommission: 17, partnerAmount: 153, paymentStatus: "paid", walletAmountPaid: 200,
  });
  await Booking.collection.updateOne({ _id: ride._id }, { $set: { status: "completed" } });
  expect((await settleCompletedRidePayment(ride._id)).success).toBe(true);
  expect(await Wallet.findOne({ userId: driver }).lean()).toMatchObject({ balance: 153, totalCommission: 17 });
  expect((await User.findById(ride.user))?.outstandingAmount).toBe(0);
  expect(await WalletTransaction.countDocuments({ bookingId: ride._id, userId: ride.user, transactionType: "OUTSTANDING_RECOVERY" })).toBe(1);
});

it.each([
  [null, 20, 158, 0, 0, 153, 0],
  [200, 0, 0, 22, 200, 0, 47],
  [190, 20, 0, 32, 190, 0, 37],
  [153, 0, 25, 0, 153, 0, 0],
  [100, 0, 78, 0, 100, 53, 0],
])("settles real Mongo wallet once (cash ₹%s)", async (cash, oldDues, balance, dues, cashRow, credit, remittance) => {
  const driver = await makeDriver(25, oldDues);
  const ride = await makeRide(driver, cash);
  const outcomes = await Promise.all([settleCompletedRidePayment(ride._id), settleCompletedRidePayment(ride._id)]);
  expect(outcomes.every(o => o.success)).toBe(true);
  expect(await Booking.findById(ride._id).select("settlementStatus vendorFareRiderDuesReconciledAt").lean())
    .toMatchObject({ settlementStatus: "success", vendorFareRiderDuesReconciledAt: expect.any(Date) });
  expect((await User.findById(ride.user).select("outstandingAmount"))?.outstandingAmount).toBe(20);
  expect(await Wallet.findOne({ userId: driver }).lean()).toMatchObject({ balance, platformDues: dues, totalCommission: 17 });
  const rows = await WalletTransaction.find({ bookingId: ride._id, userId: driver }).lean();
  const amounts = (type: string) => rows.filter(x => x.transactionType === type).map(x => x.amount);
  expect(amounts("COMMISSION")).toEqual([17]);
  expect(amounts("CASH_COLLECTION")).toEqual(cashRow ? [cashRow] : []);
  expect(amounts("EARNING")).toEqual(credit ? [credit] : []);
  expect(amounts("RIDE_REMITTANCE")).toEqual(remittance ? [remittance] : []);
  expect(rows.find(x => x.transactionType === "COMMISSION")?.metadata?.walletEffect).toBe("informational");
});

it("uncompleted rides cannot post vendor money and booking fare splits cannot be overwritten", async () => {
  const driver = await makeDriver();
  const ride = await makeRide(driver, null, "awaiting_payment");
  const outcome = await settleCompletedRidePayment(ride._id);
  expect(outcome.success).toBe(false);
  expect(await WalletTransaction.countDocuments({ bookingId: ride._id })).toBe(0);
  expect(await Wallet.findOne({ userId: driver }).lean()).toMatchObject({ balance: 25, totalCommission: 0 });
  const stored = await Booking.findById(ride._id);
  stored!.vendorFareSplit = freezeVendorFare(200, { platformFee: 1 });
  await stored!.save();
  expect((await Booking.findById(ride._id).lean())!.vendorFareSplit!.commissionPaise).toBe(1700);
});

it("two rides settling simultaneously retain both credits on the same vendor wallet", async () => {
  const driver = await makeDriver();
  const a = await makeRide(driver, null);
  const b = await makeRide(driver, null);
  expect((await Promise.all([settleCompletedRidePayment(a._id), settleCompletedRidePayment(b._id)])).every(r => r.success)).toBe(true);
  expect(await Wallet.findOne({ userId: driver }).lean()).toMatchObject({ balance: 331, platformDues: 0, totalCommission: 34 });
});
