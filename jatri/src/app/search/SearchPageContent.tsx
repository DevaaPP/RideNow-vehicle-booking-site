"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowRight, MapPin, RefreshCw } from "lucide-react";
import { VEHICLE_OPTIONS, type VehicleType } from "@/lib/vehicleConfig";

const RouteMap = dynamic(() => import("@/features/maps/components/RouteMap"), {
  ssr: false,
  loading: () => <p role="status" className="p-4 text-sm text-[var(--text-secondary)]">Loading route map…</p>,
});

type Coordinates = [number, number];
type Route = { pickup: string; drop: string; pickupCoords: Coordinates | null; dropCoords: Coordinates | null };
type NearbyVehicle = { _id: string; type: VehicleType; location?: { coordinates: [number, number] } | null };
type Results = { key: string; vehicles: NearbyVehicle[]; failed: boolean };

function readCoordinates(lat: string | null, lng: string | null): Coordinates | null {
  if (!lat?.trim() || !lng?.trim()) return null;
  const point: Coordinates = [Number(lat), Number(lng)];
  return point.every(Number.isFinite) && Math.abs(point[0]) <= 90 && Math.abs(point[1]) <= 180 ? point : null;
}

const primary = "inline-flex min-h-11 flex-wrap items-center justify-center gap-2 rounded-lg bg-[var(--action-bg)] px-4 py-2.5 text-sm font-semibold text-[var(--action-fg)]";

export default function SearchPageContent() {
  const params = useSearchParams();
  const routeKey = params.toString();
  return <TripSearch key={routeKey} params={params} />;
}

function TripSearch({ params }: { params: URLSearchParams }) {
  const [route, setRoute] = useState<Route>(() => ({
    pickup: params.get("pickup") || "",
    drop: params.get("drop") || "",
    pickupCoords: readCoordinates(params.get("pickupLat"), params.get("pickupLng")),
    dropCoords: readCoordinates(params.get("dropLat"), params.get("dropLng")),
  }));
  const { pickup, drop, pickupCoords, dropCoords } = route;
  const requestedType = params.get("vehicle");
  const vehicleType = requestedType && Object.hasOwn(VEHICLE_OPTIONS, requestedType) ? requestedType as VehicleType : null;
  const [retry, setRetry] = useState(0);
  const [results, setResults] = useState<Results>();
  const [km, setKm] = useState(0);
  const latitude = pickupCoords?.[0];
  const longitude = pickupCoords?.[1];
  const requestKey = `${latitude}:${longitude}:${vehicleType}:${retry}`;
  const current = results?.key === requestKey ? results : undefined;
  const loading = Boolean(pickupCoords && !current);
  const vehicles = current?.vehicles;
  const counts = useMemo(() => {
    const grouped = new Map<VehicleType, number>();
    for (const { type } of vehicles ?? []) grouped.set(type, (grouped.get(type) ?? 0) + 1);
    return Array.from(grouped.entries());
  }, [vehicles]);

  useEffect(() => {
    if (latitude === undefined || longitude === undefined) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch("/api/vehicles/nearby", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ latitude, longitude, ...(vehicleType ? { vehicleType } : {}) }),
          signal: controller.signal,
        });
        const data = await response.json();
        if (!response.ok || !data.success || !Array.isArray(data.vehicles)) throw new Error();
        if (!controller.signal.aborted) setResults({
          key: requestKey, failed: false,
          vehicles: data.vehicles.filter((v: NearbyVehicle) => v && Object.hasOwn(VEHICLE_OPTIONS, v.type)),
        });
      } catch {
        if (!controller.signal.aborted) setResults({ key: requestKey, failed: true, vehicles: [] });
      }
    })();
    return () => controller.abort();
  }, [latitude, longitude, vehicleType, requestKey]);

  const handleMapChange = useCallback((p: string, d: string, from?: Coordinates | null, to?: Coordinates | null) => {
    setRoute({ pickup: p, drop: d, pickupCoords: from ?? null, dropCoords: to ?? null });
  }, []);

  const next = new URLSearchParams({ fresh: "true" });
  if (pickup) next.set("pickup", pickup);
  if (drop) next.set("drop", drop);
  for (const [kind, point] of [["pickup", pickupCoords], ["drop", dropCoords]] as const) {
    if (!point) continue;
    next.set(`${kind}Lat`, String(point[0]));
    next.set(`${kind}Lng`, String(point[1]));
    if (!next.has(kind)) next.set(kind, kind === "pickup" ? "Pickup pin" : "Destination pin");
  }
  if (vehicleType) {
    next.set("vehicle", vehicleType);
    if (VEHICLE_OPTIONS[vehicleType].serviceMode === "logistics") next.set("category", "trucks");
  }

  return (
    <main tabIndex={-1} className="min-h-dvh bg-[var(--background)] text-[var(--text-primary)]">
      <div className="mx-auto max-w-[76rem] px-4 py-6 sm:px-7 sm:py-9">
        <header className="mb-6">
          <p className="text-sm text-[var(--text-secondary)]">Plan your trip</p>
          <h1 className="text-3xl font-semibold tracking-tight">Nearby rides</h1>
        </header>
        <div className="grid min-w-0 gap-6 lg:grid-cols-2">
          <section aria-labelledby="search-journey" className="min-w-0">
            <h2 id="search-journey" className="text-lg font-semibold">Your route</h2>
            <dl className="mt-2 divide-y divide-[var(--border-default)] rounded-lg border border-[var(--border-default)] bg-[var(--surface-raised)] px-4 text-sm">
              <div className="py-3"><dt className="text-[var(--text-secondary)]">Pickup</dt><dd className="[overflow-wrap:anywhere] font-semibold">{pickup || (pickupCoords ? "Pickup pin" : "Not entered")}</dd></div>
              <div className="py-3"><dt className="text-[var(--text-secondary)]">Destination</dt><dd className="[overflow-wrap:anywhere] font-semibold">{drop || (dropCoords ? "Destination pin" : "Not entered")}</dd></div>
            </dl>
            <p role="status" className="mt-2 text-sm text-[var(--text-secondary)]">{km > 0 ? `Estimated distance: ${km.toFixed(1)} km` : ""}</p>
            {pickupCoords && (
              <div className="relative isolate mt-4 h-[35dvh] min-h-52 overflow-hidden rounded-lg border border-[var(--border-default)]" aria-label="Route map" role="region">
                <RouteMap showRouteSummary={false} pickup={pickup} drop={drop} pickupCoords={pickupCoords} dropCoords={dropCoords} onDistance={setKm} onChange={handleMapChange} vehicles={vehicles} />
              </div>
            )}
          </section>
          <section aria-labelledby="nearby-heading" className="min-w-0">
            <h2 id="nearby-heading" className="text-lg font-semibold">Vehicles near your pickup</h2>
            <p role="status" className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
              {!pickupCoords ? "Add a pickup in the trip planner to check nearby vehicles."
                : loading ? "Checking nearby vehicles…"
                  : current?.failed ? "Nearby vehicles couldn’t be checked. Try again or continue to the trip planner."
                    : counts.length === 0 ? "No matching vehicles found right now. Try again or check other ride types in the trip planner."
                      : `${vehicles?.length} nearby ${vehicles?.length === 1 ? "vehicle" : "vehicles"} found. Availability can change before you book.`}
            </p>
            {counts.length > 0 && (
              <ul className="mt-3 divide-y divide-[var(--border-default)] rounded-lg border border-[var(--border-default)] bg-[var(--surface-raised)] px-4 text-sm">
                {counts.map(([type, count]) => (
                  <li key={type} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <span className="font-semibold">{VEHICLE_OPTIONS[type].label}</span>
                    <span className="text-[var(--text-secondary)]">{count} nearby</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Link href={`/book?${next.toString()}`} className={primary}>
                {!pickupCoords ? "Open trip planner" : "Continue to trip planner"} <ArrowRight size={16} aria-hidden="true" />
              </Link>
              {pickupCoords && (
                <button
                  type="button"
                  aria-disabled={loading}
                  onClick={() => { if (!loading) setRetry((previous) => previous + 1); }}
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--border-interactive)] px-4 py-2.5 text-sm font-semibold aria-disabled:opacity-70"
                >
                  <RefreshCw size={15} aria-hidden="true" /> {loading ? "Checking…" : "Check again"}
                </button>
              )}
            </div>
            {pickupCoords && <p className="mt-3 flex items-start gap-2 text-sm text-[var(--text-secondary)]"><MapPin size={17} className="mt-0.5 shrink-0" aria-hidden="true" /> Edit your route and see the fare in the trip planner before you request a ride.</p>}
          </section>
        </div>
      </div>
    </main>
  );
}
