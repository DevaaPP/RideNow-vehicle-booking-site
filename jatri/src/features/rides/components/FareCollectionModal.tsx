"use client";

import React from "react";
import {
  IndianRupee,
  CheckCircle2,
  Banknote,
  CreditCard,
  X,
  ArrowRight,
  ShieldCheck,
  User,
  Wallet,
} from "lucide-react";
import AccessibleDialog from "@/shared/components/AccessibleDialog";
import VendorFareBreakdown from "@/features/partner/components/VendorFareBreakdown";
import { vendorCashCollected, vendorRupees, type VendorFareSplit } from "@/lib/vendorFareSettlement";

interface FareCollectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  booking: {
    _id: string;
    fare: number;
    partnerAmount?: number;
    adminCommission?: number;
    vendorFareSplit?: VendorFareSplit;
    paymentStatus: string;
    paymentMethod?: string;
    walletAmountPaid?: number;
    cashAmountDue?: number;
    user?: any;
    driver?: any;
    pickupAddress?: string;
    dropAddress?: string;
  };
  perspective: "vendor" | "rider";
}

export default function FareCollectionModal({
  isOpen,
  onClose,
  booking,
  perspective,
}: FareCollectionModalProps) {
  if (!isOpen || !booking) return null;

  const split = booking.vendorFareSplit;
  const grossFare = split ? vendorRupees(split.grossPaise) : Math.round(Number(booking.fare)) || 0;
  const adminCommission =
    typeof booking.adminCommission === "number" && booking.adminCommission >= 0
      ? Math.round(booking.adminCommission)
      : Math.round(grossFare * 0.15);
  const netPartnerPayout = split ? vendorRupees(split.netPaise) :
    typeof booking.partnerAmount === "number" && booking.partnerAmount >= 0
      ? Math.round(booking.partnerAmount)
      : Math.max(0, grossFare - adminCommission);

  const isCash = booking.paymentStatus === "cash" || (!split && booking.paymentMethod === "cash");
  const walletPaid = split ? (booking.walletAmountPaid ?? 0) : Math.round(Number(booking.walletAmountPaid || 0));
  const cashAmountDue = !isCash ? 0 : split
    ? vendorRupees(vendorCashCollected(split, walletPaid))
    : typeof booking.cashAmountDue === "number" && booking.cashAmountDue >= 0
      ? Math.round(booking.cashAmountDue)
      : Math.max(0, grossFare - walletPaid);

  const customerName = booking.user?.name || "Customer";
  const driverName = booking.driver?.name || "Driver Partner";

  return (
    <AccessibleDialog labelledBy="fare-collection-title" onClose={onClose}
      className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-1.5rem)] max-w-md overflow-y-auto rounded-[16px] border border-[var(--border-interactive)] bg-[var(--surface-raised)] p-0 text-[var(--text-primary)] shadow-2xl backdrop:bg-black/75">
          {/* Top Header Strip */}
          <div className="bg-[#142238] dark:bg-[#101c2f] px-5 py-3.5 flex items-center justify-between text-white">
            <div className="flex items-center gap-2">
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  isCash && cashAmountDue > 0 ? "bg-amber-400" : "bg-emerald-400"
                }`}
              />
              <h2 id="fare-collection-title" data-dialog-heading tabIndex={-1} className="text-xs sm:text-sm font-bold uppercase tracking-wider font-sans">
                {perspective === "vendor"
                  ? "Drop-off Completed • Payment Summary"
                  : "Trip Completed • Payment Summary"}
              </h2>
            </div>
            <button
              onClick={onClose}
              className="size-11 shrink-0 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition cursor-pointer"
              aria-label="Close"
            >
              <X size={15} />
            </button>
          </div>

          <div className="p-4 sm:p-6 space-y-4">
            {/* Focal Big Fare Callout Box */}
            <div className="bg-white dark:bg-[#263d54] border border-[#b3c8ca] dark:border-[#4e697f] rounded-[12px] p-4 text-center space-y-1 relative shadow-2xs">
              <span className="text-[10.5px] font-bold uppercase tracking-widest text-[#4d6374] dark:text-[#b3cbd1] block">
                {isCash && cashAmountDue > 0
                  ? perspective === "vendor"
                    ? "Cash Amount to Collect"
                    : "Amount to Pay in Cash"
                  : "Total Paid Digitally"}
              </span>

              <div className="flex items-center justify-center text-3xl sm:text-4xl font-extrabold text-[#142238] dark:text-[#f3f8f6] font-mono tracking-tight">
                <IndianRupee size={28} className="stroke-[2.5] mr-0.5" />
                <span>{isCash && cashAmountDue > 0 ? cashAmountDue : grossFare}</span>
              </div>

              <p className="text-[11px] text-[#4d6374] dark:text-[#b3cbd1] font-medium">
                {walletPaid > 0 && cashAmountDue > 0
                  ? `Total Trip Fare: ₹${grossFare} (₹${walletPaid} paid via Wallet)`
                  : "Total charged to the rider"}
              </p>
            </div>

            {/* Directive Cash / Online Alert Banner */}
            {isCash && cashAmountDue > 0 ? (
              <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 rounded-[10px] p-3.5 text-left space-y-1 shadow-2xs">
                <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200 font-bold text-xs uppercase tracking-tight">
                  <Banknote size={17} className="text-amber-700 dark:text-amber-400 shrink-0" />
                  <span>
                    {perspective === "vendor"
                      ? `Collect ₹${cashAmountDue} Cash from Rider`
                      : `Please Pay ₹${cashAmountDue} Cash to Driver`}
                  </span>
                </div>
                <p className="text-[11px] text-amber-900/90 dark:text-amber-300/90 font-medium leading-relaxed">
                  {walletPaid > 0 && (
                    <span className="block font-bold text-emerald-800 dark:text-emerald-400 mb-0.5">
                      ✓ ₹{walletPaid} already paid via Jaatri Wallet.
                    </span>
                  )}
                  {perspective === "vendor"
                    ? `Payment mode is ${
                        walletPaid > 0 ? "PARTIAL CASH" : "CASH"
                      }. Please collect ₹${cashAmountDue} from ${customerName}. Your Driver Wallet shows how this cash payment was reconciled.`
                    : `Please hand over ₹${cashAmountDue} cash directly to ${driverName}. No additional tip or fees are required.`}
                </p>
              </div>
            ) : (
              <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 rounded-[10px] p-3.5 text-left space-y-1 shadow-2xs">
                <div className="flex items-center gap-2 text-emerald-950 dark:text-emerald-200 font-bold text-xs uppercase tracking-tight">
                  <CheckCircle2 size={17} className="text-emerald-700 dark:text-emerald-400 shrink-0" />
                  <span>
                    {perspective === "vendor"
                      ? "Do Not Collect Cash — Paid Digitally"
                      : "Paid Digitally — No Cash Required"}
                  </span>
                </div>
                <p className="text-[11px] text-emerald-900/90 dark:text-emerald-300/90 font-medium leading-relaxed">
                  {perspective === "vendor"
                    ? `Customer paid ₹${grossFare} digitally. Your net fare is ₹${netPartnerPayout} before any older wallet dues.`
                    : `Your payment of ₹${grossFare} was successfully processed digitally. You are all set!`}
                </p>
              </div>
            )}

            {/* Reconciliation Breakdown */}
            {perspective === "vendor" ? (
              <div className="bg-[#e8f2ef] dark:bg-[#263d54] border border-[#b3c8ca] dark:border-[#4e697f] rounded-[10px] p-3.5 space-y-1.5 text-xs">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#4d6374] dark:text-[#b3cbd1]">
                  Driver Earnings Breakdown
                </p>
                {booking.vendorFareSplit ? <VendorFareBreakdown split={booking.vendorFareSplit} /> : <>
                <div className="flex justify-between text-[#142238] dark:text-[#f3f8f6]">
                  <span className="text-[#4d6374] dark:text-[#b3cbd1]">Customer Gross Fare:</span>
                  <span className="font-mono font-bold">₹{grossFare}</span>
                </div>
                {walletPaid > 0 && (
                  <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                    <span>Paid via Customer Wallet:</span>
                    <span className="font-mono font-bold">₹{walletPaid}</span>
                  </div>
                )}
                <div className="flex justify-between text-[#E34222] dark:text-[#E06A50]">
                  <span>Recorded platform deduction:</span>
                  <span className="font-mono font-bold">-₹{adminCommission}</span>
                </div>
                <div className="pt-2 border-t border-[#b3c8ca] dark:border-[#4e697f] flex justify-between text-[#213650] dark:text-[#91f2ce] font-extrabold text-sm">
                  <span>Net Driver Earnings:</span>
                  <span className="font-mono text-sm">₹{netPartnerPayout}</span>
                </div>
                </>}
              </div>
            ) : (
              <div className="bg-[#e8f2ef] dark:bg-[#263d54] border border-[#b3c8ca] dark:border-[#4e697f] rounded-[10px] p-3.5 space-y-1.5 text-xs text-[#142238] dark:text-[#f3f8f6]">
                <div className="flex items-center justify-between">
                  <span className="text-[#4d6374] dark:text-[#b3cbd1]">Driver Partner:</span>
                  <span className="font-bold">{driverName}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#4d6374] dark:text-[#b3cbd1]">Payment Method:</span>
                  <span className="font-mono font-bold uppercase text-xs">
                    {walletPaid > 0 && cashAmountDue > 0
                      ? "Wallet + Cash"
                      : isCash
                      ? "Cash to Driver"
                      : "Paid Online"}
                  </span>
                </div>
              </div>
            )}

            {/* Confirmation CTA Button */}
            <button
              onClick={onClose}
              className="w-full py-3 sm:py-3.5 bg-[#213650] hover:bg-[#142238] dark:bg-[#354f68] dark:hover:bg-[#213650] text-white font-bold text-xs sm:text-sm uppercase tracking-wider rounded-[8px] flex items-center justify-center gap-2 transition active:scale-[0.98] cursor-pointer shadow-xs"
            >
              <span>{perspective === "vendor" ? "Confirm & Continue" : "Acknowledge & Rate Ride"}</span>
              <ArrowRight size={15} />
            </button>
          </div>
    </AccessibleDialog>
  );
}
