"use client";

import { Navigation } from "lucide-react";

interface DriverSearchRadarProps {
  countdown: number;
  pickup: string;
  drop: string;
  vehicle: string;
  onCancel: () => void;
  cancelling?: boolean;
}

export default function DriverSearchRadar({
  countdown,
  pickup,
  drop,
  vehicle,
  onCancel,
  cancelling,
}: DriverSearchRadarProps) {
  const vehicleLabel = vehicle.charAt(0).toUpperCase() + vehicle.slice(1);

  return (
    <section aria-labelledby="driver-search-title" className="mx-auto w-full max-w-md rounded-[16px] border border-[var(--border-default)] bg-[var(--surface-subtle)] p-4 text-center sm:p-6">
      <div className="mx-auto mb-3 grid size-12 place-items-center rounded-[12px] bg-[var(--action-bg)] text-[var(--action-fg)]">
        <Navigation size={23} aria-hidden="true" />
      </div>
      <h2 id="driver-search-title" className="text-lg font-semibold">Looking for a driver</h2>
      <p className="mt-1 text-sm text-[var(--text-secondary)]">We’re sending your {vehicleLabel} request to available drivers.</p>
      <p className="mt-3 text-sm font-semibold tabular-nums">Search time remaining: {Math.max(0, countdown)}s</p>
      <dl className="my-4 space-y-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--surface-raised)] p-3 text-left">
        <div>
          <dt className="text-xs font-semibold text-[var(--text-secondary)]">Pickup</dt>
          <dd className="break-words text-sm">{pickup}</dd>
        </div>
        <div>
          <dt className="text-xs font-semibold text-[var(--text-secondary)]">Destination</dt>
          <dd className="break-words text-sm">{drop}</dd>
        </div>
      </dl>
      <button
        type="button"
        disabled={cancelling}
        onClick={onCancel}
        className="min-h-11 w-full border border-[var(--border-default)] hover:border-[#10251C] dark:hover:border-[#F3F1E8] text-[var(--text-primary)] font-bold py-3 rounded-[8px] text-xs transition-colors disabled:opacity-50 cursor-pointer"
      >
        {cancelling ? "Cancelling..." : "Cancel Search"}
      </button>
    </section>
  );
}
