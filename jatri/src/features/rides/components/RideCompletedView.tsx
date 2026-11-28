"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  CheckCircle2,
  IndianRupee,
  Clock,
  Navigation,
  MapPin,

  AlertTriangle,


  Loader2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import TripIssueReport from "@/features/rides/components/TripIssueReport";
import FareCollectionModal from "@/features/rides/components/FareCollectionModal";

interface RideCompletedViewProps {
  booking: any;
}

export default function RideCompletedView({ booking }: RideCompletedViewProps) {
  const router = useRouter();
  const [showFarePopup, setShowFarePopup] = useState(true);
  const [selectedRating, setSelectedRating] = useState(booking.rating || 0);
  const [submitted, setSubmitted] = useState(Boolean(booking.rating));
  const [submittingRating, setSubmittingRating] = useState(false);
  const [ratingFeedback, setRatingFeedback] = useState(booking.feedback || "");
  const [ratingError, setRatingError] = useState<string | null>(null);

  const handleRatingSubmit = async () => {
    if (!selectedRating || submitted || submittingRating) return;
    try {
      setSubmittingRating(true);
      setRatingError(null);
      const res = await fetch(`/api/booking/${booking._id}/rate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rating: selectedRating,
          feedback: ratingFeedback.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to submit rating");
      }
      setSubmitted(true);
    } catch (err: any) {
      setRatingError(err.message || "Could not submit rating. Please try again.");
    } finally {
      setSubmittingRating(false);
    }
  };

  return (
    <>
      <FareCollectionModal
        isOpen={showFarePopup}
        onClose={() => setShowFarePopup(false)}
        booking={booking}
        perspective="rider"
      />
      <motion.main tabIndex={-1}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.5 }}
        className="min-h-screen w-full bg-[var(--background)] flex flex-col items-center justify-center px-4 py-8 relative"
      >
      <div className="w-full max-w-md text-center">
        <div className="mb-5 flex flex-col items-center">
          <div className="mb-3 grid size-12 place-items-center rounded-[10px] bg-[var(--surface-subtle)] text-[var(--text-primary)]">
            <CheckCircle2 size={23} aria-hidden="true" />
          </div>
          <h1 className="text-3xl font-semibold tracking-tight">Ride complete</h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">Thanks for riding with Jaatri.</p>
        </div>

        {/* Fare Receipt Card */}
        <div className="bg-[var(--surface-raised)] border border-[var(--border-default)] rounded-[16px] p-5 mb-5 text-left shadow-sm">
          <div className="flex items-center justify-between pb-4 border-b border-[var(--border-default)]">
            <div>
              <span className="text-[10px] font-bold text-[var(--text-secondary)] uppercase tracking-widest block">
                Total Paid
              </span>
              <span className="text-2xl font-black text-[var(--text-primary)] flex items-center font-mono">
                <IndianRupee size={20} className="stroke-[2.5]" />
                {booking.fare}
              </span>
            </div>
            <span
              className={`text-[10px] font-bold px-3 py-1.5 rounded-full uppercase tracking-wider ${
                booking.paymentStatus === "paid"
                  ? "bg-emerald-500/10 text-emerald-800 dark:text-emerald-400 border border-emerald-500/30"
                  : booking.paymentStatus === "cash"
                  ? "bg-amber-500/10 text-amber-800 dark:text-amber-400 border border-amber-500/30"
                  : "bg-[var(--surface-subtle)] text-[#142238] dark:text-[#D7AC62]"
              }`}
            >
              {booking.paymentStatus === "cash" ? "Paid in Cash" : "Paid Online"}
            </span>
          </div>

          {/* Trip Summary Details */}
          <div className="py-3 grid grid-cols-2 gap-3 text-xs border-b border-[var(--border-default)]">
            {booking.tripDurationMinutes && (
              <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                <Clock size={14} className="text-[#142238] dark:text-[#D7AC62]" />
                <span>{booking.tripDurationMinutes} mins</span>
              </div>
            )}
            {booking.actualDropoffTime && (
              <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                <Navigation size={14} className="text-[#142238] dark:text-[#D7AC62]" />
                <span>
                  Drop: {new Date(booking.actualDropoffTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </span>
              </div>
            )}
          </div>

          {/* Route Summary */}
          <div className="pt-3 space-y-2">
            <div className="flex items-start gap-2.5">
              <div className="w-2 h-2 rounded-full bg-[#142238] dark:bg-[#365671] mt-1 flex-shrink-0" />
              <p className="text-xs text-[var(--text-primary)] leading-snug break-words"><strong>Pickup:</strong> {booking.pickupAddress}</p>
            </div>
            <div className="flex items-start gap-2.5">
              <div className="w-2 h-2 rounded-sm bg-[#E34222] dark:bg-[#E06A50] mt-1 flex-shrink-0" />
              <p className="text-xs text-[var(--text-primary)] leading-snug break-words"><strong>Destination:</strong> {booking.dropAddress}</p>
            </div>
          </div>
        </div>

        {/* Rating Card */}
        <div className="bg-[var(--surface-raised)] border border-[var(--border-default)] rounded-[16px] p-5 mb-5 shadow-sm">
          <p className="text-[var(--text-primary)] text-xs font-bold mb-3">Rate your Driver</p>

          <div role="group" aria-label="Rate your driver" className="mb-3 flex flex-wrap justify-center gap-1.5">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                aria-label={`${star} ${star === 1 ? "star" : "stars"}`}
                aria-pressed={selectedRating === star}
                disabled={submitted || submittingRating}
                onClick={() => setSelectedRating(star)}
                className={`w-11 h-11 rounded-[8px] text-lg font-bold transition-all active:scale-90 cursor-pointer ${
                  selectedRating >= star
                    ? "bg-amber-400 text-[#142238] shadow-md shadow-amber-400/20"
                    : "bg-[var(--surface-raised)] border border-[var(--border-default)] text-[#929D93] hover:text-amber-500"
                }`}
              >
                ★
              </button>
            ))}
          </div>

          <AnimatePresence>
            {selectedRating > 0 && !submitted && (
              <motion.div
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="space-y-2 mt-3"
              >
                <label htmlFor="ride-rating-feedback" className="block text-left text-sm font-medium">Feedback (optional)</label>
                <input id="ride-rating-feedback"
                  type="text"
                  placeholder="Leave brief feedback (optional)..."
                  value={ratingFeedback}
                  onChange={(e) => setRatingFeedback(e.target.value)}
                  maxLength={200}
                  className="w-full bg-[var(--surface-raised)] border border-[var(--border-default)] rounded-[8px] px-3 py-2 text-xs text-[var(--text-primary)] placeholder-[#929D93] focus:outline-none focus:border-[#142238] dark:focus:border-[#365671]"
                />
                {ratingError && (
                  <p role="alert" className="text-[#a03226] dark:text-[#ff9d89] text-sm font-medium">{ratingError}</p>
                )}
                <button
                  type="button"
                  disabled={submittingRating}
                  onClick={handleRatingSubmit}
                  className="w-full bg-[#142238] hover:bg-[#101c2f] dark:bg-[#365671] dark:hover:bg-[#406780] text-white py-3 rounded-[8px] text-xs font-bold transition-colors flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  {submittingRating ? (
                    <>
                      <Loader2 size={14} className="animate-spin" />
                      Submitting Rating...
                    </>
                  ) : (
                    "Submit Rating"
                  )}
                </button>
              </motion.div>
            )}

            {submitted && (
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="flex items-center justify-center gap-2 py-2"
              >
                <CheckCircle2 size={16} className="text-emerald-700 dark:text-emerald-400" />
                <p role="status" className="text-emerald-700 dark:text-emerald-400 text-xs font-semibold">Thank you for rating your driver!</p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Book Another Ride */}
        <button
          type="button"
          onClick={() => router.push("/book")}
          className="w-full bg-[#142238] hover:bg-[#101c2f] dark:bg-[#365671] dark:hover:bg-[#406780] text-white font-bold py-3.5 rounded-[8px] text-xs transition-colors cursor-pointer"
        >
          Book Another Ride
        </button>

        <div className="mt-3">
          <TripIssueReport bookingId={booking._id} triggerClassName="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-[8px] border border-[var(--border-interactive)] px-3 text-sm font-semibold text-[var(--text-secondary)]" />
        </div>
      </div>
    </motion.main>
    </>
  );
}
