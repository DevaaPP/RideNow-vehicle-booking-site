"use client";

import React, { useId, useState } from "react";
import Link from "next/link";
import AccessibleDialog from "@/shared/components/AccessibleDialog";
import TripIssueReport from "@/features/rides/components/TripIssueReport";
import {
  X,
  Share2,
  Receipt,
  FileText,
  Star,
  ShieldCheck,
  HelpCircle,
  Car,
  Clock,
  MapPin,
  CheckCircle2,
  Heart,
  ChevronRight,
  IndianRupee,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

export interface BookingDetailsData {
  _id: string;
  createdAt?: string;
  startedAt?: string;
  actualPickupTime?: string;
  completedAt?: string;
  pickupAddress: string;
  dropAddress: string;
  pickupLocation?: { coordinates: [number, number] };
  dropLocation?: { coordinates: [number, number] };
  routeCoordinates?: [number, number][];
  routeDistanceKm?: number;
  fare: number;
  status: string;
  paymentStatus?: string;
  tipAmount?: number;
  rating?: number;
  customerRating?: number;
  user?: {
    _id?: string;
    name?: string;
    phone?: string;
    mobileNumber?: string;
    image?: string;
    profilePicture?: string;
  };
  userMobileNumber?: string;
  driver?: {
    _id?: string;
    name?: string;
    mobileNumber?: string;
    phone?: string;
    image?: string;
    profilePicture?: string;
  };
  driverMobileNumber?: string;
  vehicle?: {
    vehicleModel?: string;
    number?: string;
    type?: string;
    imageUrl?: string;
  };
}

interface TripDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  booking: BookingDetailsData | null;
  onOpenInvoice?: (booking: BookingDetailsData) => void;
  perspective?: "rider" | "vendor";
}

export default function TripDetailsModal({
  isOpen,
  onClose,
  booking,
  onOpenInvoice,
  perspective = "rider",
}: TripDetailsModalProps) {
  const isVendor = perspective === "vendor";
  const titleId = useId();
  const [ratingBusy, setRatingBusy] = useState(false);
  const [ratingError, setRatingError] = useState("");
  const initialRating = isVendor ? (booking?.customerRating || 0) : (booking?.rating || 0);
  const initialRated = isVendor ? Boolean(booking?.customerRating) : Boolean(booking?.rating);
  const [userRating, setUserRating] = useState<number>(initialRating);
  const [rated, setRated] = useState(initialRated);
  const [showReceiptDetails, setShowReceiptDetails] = useState(false);

  // Sync state when booking changes
  React.useEffect(() => {
    if (booking) {
      const initial = isVendor ? (booking.customerRating || 0) : (booking.rating || 0);
      const hasRated = isVendor ? Boolean(booking.customerRating) : Boolean(booking.rating);
      setUserRating(initial);
      setRated(hasRated);
    }
  }, [booking?._id, isVendor, booking?.rating, booking?.customerRating]);

  if (!isOpen || !booking) return null;

  const counterpartName = isVendor
    ? (booking.user?.name || "Customer")
    : (booking.driver?.name || "RideNow Partner");
  const counterpartPhone = isVendor
    ? (booking.user?.phone || booking.user?.mobileNumber || booking.userMobileNumber)
    : (booking.driver?.phone || booking.driver?.mobileNumber || booking.driverMobileNumber);
  const counterpartImage = isVendor
    ? (booking.user?.image || booking.user?.profilePicture)
    : (booking.driver?.image || booking.driver?.profilePicture);

  const vehicleModel = booking.vehicle?.vehicleModel || "Economy Vehicle";
  const vehicleNumber = booking.vehicle?.number || "";
  const vehicleType = booking.vehicle?.type
    ? booking.vehicle.type.charAt(0).toUpperCase() + booking.vehicle.type.slice(1)
    : "Ride";

  // Format dates & times
  const createdDate = booking.createdAt ? new Date(booking.createdAt) : new Date();
  const formattedDate = createdDate.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const pickupTimeStr = (booking.actualPickupTime || booking.startedAt || booking.createdAt)
    ? new Date(booking.actualPickupTime || booking.startedAt || booking.createdAt!).toLocaleTimeString("en-IN", {
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      })
    : "—";

  const dropoffTimeStr = booking.completedAt
    ? new Date(booking.completedAt).toLocaleTimeString("en-IN", {
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      })
    : (booking.actualPickupTime || booking.startedAt)
    ? new Date(new Date(booking.actualPickupTime || booking.startedAt!).getTime() + 25 * 60000).toLocaleTimeString("en-IN", {
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      })
    : "—";

  // Coordinate projection for vector route map
  const rawCoords: [number, number][] =
    booking.routeCoordinates && booking.routeCoordinates.length > 1
      ? booking.routeCoordinates
      : [
          booking.pickupLocation?.coordinates || [91.7362, 26.1445],
          booking.dropLocation?.coordinates || [91.7500, 26.1800],
        ];

  // Calculate SVG bounds
  let minLng = Infinity, maxLng = -Infinity, minLat = Infinity, maxLat = -Infinity;
  rawCoords.forEach(([lng, lat]) => {
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  });

  const padding = 20;
  const svgWidth = 360;
  const svgHeight = 170;

  const lngRange = maxLng - minLng || 0.001;
  const latRange = maxLat - minLat || 0.001;

  const projectPoint = ([lng, lat]: [number, number]) => {
    const x = padding + ((lng - minLng) / lngRange) * (svgWidth - 2 * padding);
    // Invert y since svg 0 is top
    const y = svgHeight - (padding + ((lat - minLat) / latRange) * (svgHeight - 2 * padding));
    return [x, y];
  };

  const projectedPoints = rawCoords.map(projectPoint);
  const pathD = projectedPoints.reduce((acc, [x, y], idx) => {
    return idx === 0 ? `M ${x.toFixed(1)} ${y.toFixed(1)}` : `${acc} L ${x.toFixed(1)} ${y.toFixed(1)}`;
  }, "");

  const startPoint = projectedPoints[0] || [padding, svgHeight - padding];
  const endPoint = projectedPoints[projectedPoints.length - 1] || [svgWidth - padding, padding];

  const handleRate = async (stars: number) => {
    if (ratingBusy || rated) return;
    setRatingBusy(true);
    setRatingError("");
    try {
      const response = await fetch(`/api/booking/${booking._id}/rate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating: stars }),
      });
      const data = await response.json();
      if (!response.ok || data.success !== true) throw new Error("Rating not confirmed");
      setUserRating(stars);
      setRated(true);
    } catch {
      setRatingError("We couldn’t confirm your rating. Choose a rating to try again.");
    } finally {
      setRatingBusy(false);
    }
  };

  return (
    <AccessibleDialog labelledBy={titleId} onClose={onClose}
      className="fixed inset-0 m-auto max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-lg overflow-hidden rounded-[14px] border border-[var(--border-default)] bg-[var(--surface-raised)] text-[var(--text-primary)] shadow-2xl backdrop:bg-black/70">
      <div className="flex max-h-[calc(100dvh-1rem)] flex-col">
        {/* ══ HEADER ══ */}
        <div className="sticky top-0 bg-[var(--surface-raised)] border-b border-[var(--border-default)] px-4 py-3.5 flex items-center justify-between z-20">
          <div className="flex items-center gap-3">

            <h2 id={titleId} data-dialog-heading tabIndex={-1} className="text-base sm:text-lg font-semibold text-[var(--text-primary)] tracking-tight">
              Trip Details
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="size-11 rounded-[8px] border border-[var(--border-default)] bg-white dark:bg-[#10352C] hover:bg-[#F7F1E5] dark:hover:bg-[#143D32] flex items-center justify-center text-[var(--text-secondary)] hover:text-[#10251C] dark:hover:text-[#F3F1E8] transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </div>

        {/* ══ SCROLLABLE CONTENT ══ */}
        <div className="min-h-0 overflow-y-auto flex-1 divide-y divide-[var(--border-default)]">
          
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm text-[var(--text-secondary)]">
            <span>Need help with this trip?</span>
            {!isVendor && booking.status === "completed"
              ? <TripIssueReport bookingId={booking._id} />
              : <Link href="/contact" className="inline-flex min-h-11 items-center rounded-[8px] px-2 font-semibold underline underline-offset-4">Contact options</Link>}
          </div>

          {/* 2. VECTOR ROUTE PREVIEW MAP */}
          <div className="relative bg-[#101713] px-4 py-4 overflow-hidden border-y border-[#34443A]/40">
            {/* Street Grid pattern background */}
            <div className="absolute inset-0 opacity-15 bg-[linear-gradient(to_right,#ffffff_1px,transparent_1px),linear-gradient(to_bottom,#ffffff_1px,transparent_1px)] bg-[size:24px_24px]" />
            
            <div className="relative z-10 flex flex-col items-center">
              <svg
                viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                className="w-full max-h-[170px] drop-shadow-md"
              >
                {/* Route glow / halo */}
                <path
                  d={pathD}
                  fill="none"
                  stroke="#22c55e"
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity="0.25"
                />
                {/* Route core line */}
                <path
                  d={pathD}
                  fill="none"
                  stroke="#22c55e"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />

                {/* Pickup marker */}
                <circle
                  cx={startPoint[0]}
                  cy={startPoint[1]}
                  r="7"
                  fill="#FAF7F0"
                  stroke="#123D32"
                  strokeWidth="3.5"
                />

                {/* Drop marker */}
                <rect
                  x={endPoint[0] - 6}
                  y={endPoint[1] - 6}
                  width="12"
                  height="12"
                  rx="3"
                  fill="#E34222"
                  stroke="#FAF7F0"
                  strokeWidth="2"
                />
              </svg>

              {/* Distance badge overlay */}
              <div className="absolute bottom-2 right-2 bg-[#101713]/90 border border-[#34443A] px-2 py-0.5 text-[10px] font-mono font-bold text-[#B8C2B8] rounded-[4px]">
                {booking.routeDistanceKm ? `${booking.routeDistanceKm.toFixed(1)} KM` : "ROUTE TRACKED"}
              </div>
            </div>
          </div>

          {/* 3. PARTICIPANT & RIDE CARD */}
          <div className="p-4 bg-[var(--surface-raised)] flex items-center justify-between">
            <div className="min-w-0 pr-2">
              <h3 className="text-base sm:text-lg font-semibold text-[var(--text-primary)] tracking-tight leading-snug">
                {isVendor ? `${vehicleType} trip with ${counterpartName}` : `${vehicleType} ride with ${counterpartName}`}
              </h3>
              <p className="text-xs text-[var(--text-secondary)] font-medium mt-0.5">
                {formattedDate}, {pickupTimeStr}
              </p>
              <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                <span className="text-sm font-semibold text-[var(--text-primary)]">
                  ₹{booking.fare}
                </span>
                <span className="text-xs text-[#696B64]/50 dark:text-[#B9C8BF]/40">•</span>
                <span className="text-xs text-[var(--text-secondary)] font-semibold truncate">
                  {vehicleModel} {vehicleNumber ? `(${vehicleNumber})` : ""}
                </span>
                {counterpartPhone && (
                  <>
                    <span className="text-xs text-[#696B64]/50 dark:text-[#B9C8BF]/40">•</span>
                    <span className="text-xs text-[var(--text-secondary)] font-mono font-medium">
                      {counterpartPhone}
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* Avatar */}
            <div className="w-13 h-13 sm:w-14 sm:h-14 rounded-[10px] bg-[#E5EBDD] dark:bg-[#1D3428] border-2 border-[#123D32] dark:border-[#28664D] flex-shrink-0 flex items-center justify-center overflow-hidden">
              {counterpartImage ? (
                <img
                  src={counterpartImage}
                  alt={counterpartName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-base font-semibold text-[#123D32] dark:text-[#A3E635]">
                  {counterpartName.charAt(0).toUpperCase()}
                </span>
              )}
            </div>
          </div>

          {/* 4. ACTION BUTTONS: [Receipt] & [Invoice] */}
          <div className="px-4 py-3 bg-[var(--surface-subtle)] flex items-center gap-2.5">
            <button
              onClick={() => setShowReceiptDetails(!showReceiptDetails)}
              className="flex-1 py-2 px-3 border border-[var(--border-default)] bg-white dark:bg-[#10352C] hover:bg-[#FAF7F0] dark:hover:bg-[#143D32] text-[var(--text-primary)] font-bold text-xs rounded-[8px] flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Receipt size={14} />
              <span>{showReceiptDetails ? "Hide Receipt" : "Receipt"}</span>
            </button>

            <button
              onClick={() => onOpenInvoice && onOpenInvoice(booking)}
              className="flex-1 py-2 px-3 bg-[var(--action-bg)] text-[var(--action-fg)] hover:brightness-95 font-bold text-xs rounded-[8px] flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <FileText size={14} />
              <span>Tax Invoice</span>
            </button>
          </div>

          {/* Expandable Receipt Breakdown */}
          <AnimatePresence>
            {showReceiptDetails && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="overflow-hidden bg-[var(--surface-raised)] border-b border-[var(--border-default)] px-4 py-3 space-y-2 text-xs"
              >
                <div className="flex justify-between text-[var(--text-secondary)]">
                  <span>Trip Fare</span>
                  <span>₹{(booking.fare * 0.952).toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-[var(--text-secondary)]">
                  <span>5% GST (CGST 2.5% + SGST 2.5%)</span>
                  <span>₹{(booking.fare * 0.048).toFixed(2)}</span>
                </div>
                <div className="pt-2 border-t border-[var(--border-default)] flex justify-between font-bold text-[var(--text-primary)] text-sm">
                  {["cancelled", "expired", "rejected"].includes(booking.status) ? (
                    <>
                      <span className="text-[var(--text-secondary)]">Trip Status</span>
                      <span className="capitalize text-[#E34222] dark:text-[#E06A50] font-bold">{booking.status} (No Charge)</span>
                    </>
                  ) : (
                    <>
                      <span>Total Paid ({booking.paymentStatus === "paid" ? "Online" : booking.paymentStatus === "cash" ? "Cash" : booking.paymentStatus || "Cash"})</span>
                      <span>₹{booking.fare}</span>
                    </>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* 5. TRIP TIMELINE & WAYPOINTS */}
          <div className="p-4 bg-[var(--surface-raised)] space-y-4">
            {/* Pickup Node */}
            <div className="flex items-start gap-3">
              <div className="w-16 flex-shrink-0 text-right pt-0.5">
                <span className="text-xs font-bold font-mono text-[var(--text-secondary)] tabular-nums">
                  {pickupTimeStr}
                </span>
              </div>
              <div className="flex flex-col items-center flex-shrink-0 pt-1">
                <div className="w-3.5 h-3.5 rounded-full border-2 border-[#123D32] dark:border-[#A3E635] bg-white dark:bg-[#061A16]" />
                <div className="w-0.5 h-9 bg-[#DED7CA] dark:bg-[#34443A] my-0.5" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)] leading-tight">
                  {booking.pickupAddress}
                </p>
                <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">Pick-up spot</p>
              </div>
            </div>

            {/* Drop Node */}
            <div className="flex items-start gap-3">
              <div className="w-16 flex-shrink-0 text-right pt-0.5">
                <span className="text-xs font-bold font-mono text-[var(--text-secondary)] tabular-nums">
                  {dropoffTimeStr}
                </span>
              </div>
              <div className="flex flex-col items-center flex-shrink-0 pt-1">
                <div className="w-3.5 h-3.5 rounded-[2px] bg-[#E34222] dark:bg-[#E06A50] border border-[#E34222] dark:border-[#E06A50]" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)] leading-tight">
                  {booking.dropAddress}
                </p>
                <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">Drop-off destination</p>
              </div>
            </div>
          </div>

          {/* 6. RATE TRIP / PASSENGER SECTION - ONLY FOR COMPLETED TRIPS */}
          {booking.status === "completed" && (
            <div className="p-4 bg-[var(--surface-raised)] flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-default)]">
              <div>
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  {isVendor ? "Rate your passenger" : "Rate your trip"}
                </p>
                <p role="status" className="text-[11px] text-[var(--text-secondary)] font-medium">
                  {ratingBusy ? "Submitting rating…" : rated ? "Feedback submitted" : isVendor ? `How was ${counterpartName}?` : "How was your driver?"}
                </p>
              </div>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => handleRate(star)}
                    disabled={ratingBusy || rated}
                    className="grid size-11 shrink-0 place-items-center rounded-[8px] transition cursor-pointer disabled:cursor-default"
                    aria-label={`Submit ${star} ${star === 1 ? "star" : "stars"}`}
                  >
                    <Star
                      size={22}
                      className={`${
                        star <= userRating
                          ? "text-[#D7AC62] fill-[#D7AC62]"
                          : "text-[#DED7CA] dark:text-[#34443A]"
                      }`}
                    />
                  </button>
                ))}
              </div>
              {ratingError && <p role="alert" className="w-full text-sm font-medium">{ratingError}</p>}
            </div>
          )}

          {/* 7. PRIVACY NOTE */}
          <div className="p-4 bg-[var(--surface-subtle)] flex items-start gap-3 text-[var(--text-secondary)] border-t border-[var(--border-default)]">
            <ShieldCheck size={18} className="text-[#123D32] dark:text-[#A3E635] flex-shrink-0 mt-0.5" />
            <p className="text-[11px] leading-relaxed">
              {isVendor
                ? "Trip record is archived in your partner dashboard. Rider personal details are protected under Jaatri privacy safeguards."
                : "After your trip, the driver cannot see your exact pick-up or drop-off address details. Your personal location data is strictly protected under Jaatri privacy safeguards."}
            </p>
          </div>

        </div>

        {/* ══ FOOTER ══ */}
        <div className="p-3 bg-[var(--surface-raised)] border-t border-[var(--border-default)] flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-6 py-3 min-h-[44px] bg-[var(--action-bg)] text-[var(--action-fg)] hover:brightness-95 text-xs font-bold rounded-[8px] transition cursor-pointer flex items-center justify-center"
          >
            Done
          </button>
        </div>
      </div>
    </AccessibleDialog>
  );
}
