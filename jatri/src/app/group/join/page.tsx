"use client";

import { useState, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import {
  Users, MapPin, Navigation, IndianRupee,
  CheckCircle2, ArrowRight, Loader2, AlertCircle, Share2
} from "lucide-react";

function normalizeInviteCode(value: string) {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
}

function GroupJoinContent() {
  const params = useSearchParams();
  const router = useRouter();

  const [code, setCode] = useState(() => normalizeInviteCode(params.get("code") || ""));
  const [loading, setLoading] = useState(false);
  const [joined, setJoined] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [joinResult, setJoinResult] = useState<any>(null);

  const handleJoinGroup = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (loading) return;
    if (code.length !== 6) {
      setError("Please enter a valid 6-character invite code");
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const res = await fetch("/api/booking/group/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inviteCode: code, action: "accept" }),
      });

      const data = await res.json();
      if (data.success && data.booking) {
        setJoinResult(data);
        setJoined(true);
      } else {
        throw new Error(data.message || "Failed to join group ride");
      }
    } catch (err: any) {
      setError(err.message || "Invalid invite code or network error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main tabIndex={-1} className="min-h-screen bg-[var(--background)] text-[var(--text-primary)] flex items-center justify-center p-4">
      <div
        className="bg-[var(--surface-raised)] border border-[var(--border-default)] w-full max-w-md rounded-[14px] p-6 sm:p-8  relative overflow-hidden"
      >
        {/* Header Icon */}
        <div className="w-14 h-14 rounded-[10px] bg-[var(--surface-subtle)] border border-[var(--border-default)] flex items-center justify-center text-[var(--text-primary)] mx-auto mb-4">
          <Users size={28} />
        </div>

        <div className="text-center mb-6">
          <h1 className="text-3xl tracking-tight font-semibold text-[var(--text-primary)]">Join Group Ride</h1>
          <p className="text-[var(--text-secondary)] text-xs sm:text-sm mt-1">Joining adds you to the group and gives you a share of the trip fare.</p>
        </div>

        {!joined ? (
          <form onSubmit={handleJoinGroup} className="space-y-4">
            <div>
              <label htmlFor="group-invite-code" className="block text-[var(--text-primary)] text-[11px] uppercase tracking-wider font-bold mb-2 text-center">
                6-character invite code
              </label>
              <input
                id="group-invite-code"
                autoComplete="off"
                type="text"
                autoCapitalize="characters"
                spellCheck={false}
                aria-describedby="group-invite-help"
                value={code}
                onChange={(e) => { setCode(normalizeInviteCode(e.target.value)); setError(null); }}
                placeholder="e.g. AB12CD"
                className="w-full bg-[var(--surface-raised)] border border-[var(--border-default)] focus:border-[#142238] text-[var(--text-primary)] font-mono font-bold text-center text-2xl tracking-widest uppercase py-3 rounded-[8px] outline-none transition shadow-2xs"
              />
              <p id="group-invite-help" className="mt-2 text-center text-xs text-[var(--text-secondary)]">Use the invite code shared by the trip organizer.</p>
            </div>

            {error && (
              <div role="alert" className="flex items-center gap-2 bg-[#faebe8] border border-[#f0c8c1] text-[#782313] p-3 rounded-[8px] text-xs font-semibold">
                <AlertCircle size={15} className="flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading || code.length !== 6}
              className="w-full bg-[var(--brand-primary)] hover:bg-[var(--brand-strong)] active:scale-95 disabled:opacity-50 text-[var(--on-primary)] font-bold py-3.5 rounded-[8px] text-sm transition shadow-xs flex items-center justify-center gap-2"
            >
              {loading ? (
                <><Loader2 className="animate-spin motion-reduce:animate-none w-5 h-5" aria-hidden="true" /> Joining ride…</>
              ) : (
                <>
                  <span>Join Ride & Split Fare</span>
                  <ArrowRight size={16} />
                </>
              )}
            </button>
          </form>
        ) : (
          <div className="space-y-4">
            <div role="status" className="bg-[var(--surface-subtle)] border border-[var(--border-default)] p-4 rounded-[10px] text-center">
              <CheckCircle2 size={32} className="text-[var(--text-primary)] mx-auto mb-1.5" />
              <h2 className="text-[var(--text-primary)] font-bold text-base">You&apos;ve Joined the Group!</h2>
              <p className="text-[var(--text-primary)] text-xs mt-0.5">Your share of the fare has been updated.</p>
            </div>

            {/* Split Fare Card */}
            <div className="bg-[var(--surface-raised)] border border-[var(--border-default)] rounded-[10px] p-5 text-center shadow-2xs">
              <p className="text-[var(--text-secondary)] text-[10px] uppercase tracking-wider font-bold mb-1">Your Split Share</p>
              <div className="text-3xl font-bold text-[var(--text-primary)] flex items-center justify-center gap-1 font-mono">
                <IndianRupee size={24} /> {joinResult.splitFarePerPerson}
              </div>
              <p className="text-[var(--text-secondary)] text-xs mt-1.5 font-medium">
                Total trip fare: ₹{joinResult.booking.fare} ÷ {joinResult.memberCount} people
              </p>
            </div>

            {/* Route Summary */}
            <div className="bg-[var(--surface-raised)] border border-[var(--border-default)] rounded-[10px] p-4 space-y-2.5 shadow-2xs">
              <div className="flex gap-2.5 items-center">
                <MapPin size={15} className="text-[var(--text-primary)] flex-shrink-0" />
                <p className="text-xs text-[var(--text-primary)] break-words min-w-0"><strong>Pickup:</strong> {joinResult.booking.pickupAddress}</p>
              </div>
              <div className="h-px bg-[#b3c8ca]/60" />
              <div className="flex gap-2.5 items-center">
                <Navigation size={15} className="text-[#E34222] flex-shrink-0" />
                <p className="text-xs text-[var(--text-primary)] break-words min-w-0"><strong>Destination:</strong> {joinResult.booking.dropAddress}</p>
              </div>
            </div>

            <button
              type="button"
              disabled={!joinResult.booking.shareToken}
              onClick={() => {
                const token = joinResult.booking.shareToken;
                if (typeof token === "string" && token.trim()) {
                  router.push(`/track/${token}`);
                }
              }}
              className="w-full bg-[var(--brand-primary)] hover:bg-[var(--brand-strong)] disabled:opacity-50 disabled:cursor-not-allowed text-[var(--on-primary)] font-bold py-3.5 rounded-[8px] text-sm transition flex items-center justify-center gap-2 shadow-xs"
            >
              <span>{joinResult.booking.shareToken ? "Track Group Ride Live" : "Live tracking unavailable"}</span>
              <Share2 size={15} />
            </button>
          </div>
        )}
      </div>
    </main>
  );
}

export default function GroupJoinPage() {
  return (
    <Suspense fallback={
      <div className="h-screen w-full bg-[var(--background)] flex items-center justify-center text-[var(--text-primary)] text-xs uppercase font-semibold">
        Loading Group Join…
      </div>
    }>
      <GroupJoinContent />
    </Suspense>
  );
}
