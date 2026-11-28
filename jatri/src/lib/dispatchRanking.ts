import { gridDiskDistances, latLngToCell } from "h3-js";
import { haversineDistance } from "@/lib/routeUtils";

export const H3_DISPATCH_POLICY = "h3-v1";
export const H3_RESOLUTION = 7;
export const DISPATCH_OFFER_BATCH_SIZE = 3;
export const H3_SEARCH_QUEUE_LIMIT = 6;
export const MAX_ETA_SOURCES = 18;
export const DISPATCH_FRESHNESS_MS = 5 * 60_000;
export const FALLBACK_RADIUS_KM = 25;
const MAX_H3_RINGS = 28;
const ETA_TIMEOUT_MS = 1_000;

export type DispatchPoint = [longitude: number, latitude: number];

export function validDispatchPoint(point: unknown): point is DispatchPoint {
  if (!Array.isArray(point) || point.length !== 2) return false;
  const [lng, lat] = point;
  return Number.isFinite(lng) && Number.isFinite(lat) && Math.abs(lng) <= 180 && Math.abs(lat) <= 90;
}

type DriverPoint = { id: string; point: DispatchPoint };

/**
 * Rings are only a pruning heuristic. Exact kilometres enforce the service radius.
 * Disks safely handle the H3 pentagon cases. A driver outside the bounded grid
 * still remains available as a fallback rather than being silently dropped.
 */
export function shortlistPickup<T extends DriverPoint>(
  pickup: DispatchPoint,
  rows: readonly T[],
  requestedKm: number,
  limit = MAX_ETA_SOURCES,
) {
  const distances = rows.filter((row) => validDispatchPoint(row.point)).map((row) => ({
    ...row,
    distanceKm: haversineDistance(pickup, row.point),
    cell: latLngToCell(row.point[1], row.point[0], H3_RESOLUTION),
  }));
  const primary = distances.filter((row) => row.distanceKm <= requestedKm);
  const radiusKm = primary.length === 0 ? Math.max(requestedKm, FALLBACK_RADIUS_KM) : requestedKm;
  const eligible = primary.length ? primary : distances.filter((row) => row.distanceKm <= radiusKm);
  if (eligible.length === 0) return { rows: [], radiusKm, eligibleCount: 0 };
  const pickupCell = latLngToCell(pickup[1], pickup[0], H3_RESOLUTION);
  const shortlist = new Map<string, (typeof eligible)[number][]>();
  for (const item of eligible) {
    const bucket = shortlist.get(item.cell) ?? [];
    bucket.push(item);
    shortlist.set(item.cell, bucket);
  }
  const byDistance = (a: typeof eligible[number], b: typeof eligible[number]) =>
    a.distanceKm - b.distanceKm || a.id.localeCompare(b.id);
  const selected: typeof eligible = [];
  for (const ring of gridDiskDistances(pickupCell, MAX_H3_RINGS)) {
    const inRing: typeof eligible = [];
    for (const cell of ring) {
      const candidates = shortlist.get(cell);
      if (candidates) {
        inRing.push(...candidates);
        shortlist.delete(cell);
      }
    }
    inRing.sort(byDistance);
    selected.push(...inRing.slice(0, limit - selected.length));
    if (selected.length === limit || shortlist.size === 0) break;
  }
  if (selected.length < limit) {
    const outside = [...shortlist.values()].flat().sort(byDistance);
    selected.push(...outside.slice(0, limit - selected.length));
  }
  return { rows: selected, radiusKm, eligibleCount: eligible.length };
}

/** Private operator-configured OSRM only. No public-service default or per-driver calls. */
export async function pickupTableDurations(
  pickup: DispatchPoint,
  sources: readonly DispatchPoint[],
  endpoint = process.env.DISPATCH_OSRM_TABLE_BASE_URL,
  request: typeof fetch = fetch,
): Promise<(number | null)[]> {
  const missing = sources.map(() => null);
  if (!endpoint || !validDispatchPoint(pickup) || !sources.length || sources.length > MAX_ETA_SOURCES || !sources.every(validDispatchPoint)) return missing;
  try {
    const url = new URL(endpoint);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.search || url.hash) return missing;
    url.pathname = `${url.pathname.replace(/\/$/, "")}/table/v1/driving/${[...sources, pickup].map(([lng, lat]) => `${lng.toFixed(6)},${lat.toFixed(6)}`).join(";")}`;
    url.searchParams.set("sources", sources.map((_, index) => index).join(";"));
    url.searchParams.set("destinations", String(sources.length));
    url.searchParams.set("annotations", "duration");
    const response = await request(url, { cache: "no-store", signal: AbortSignal.timeout(ETA_TIMEOUT_MS), redirect: "error" });
    if (!response.ok) return missing;
    const body = await response.json();
    if (body?.code !== "Ok" || !Array.isArray(body.durations) || body.durations.length !== sources.length) return missing;
    return body.durations.map((row: unknown) => {
      const eta = Array.isArray(row) && row.length === 1 ? row[0] : null;
      return typeof eta === "number" && Number.isFinite(eta) && eta >= 0 ? eta : null;
    });
  } catch {
    return missing;
  }
}

export async function rankPickup<T extends DriverPoint & { distanceKm: number }>(
  pickup: DispatchPoint,
  rows: readonly T[],
  etaTable: typeof pickupTableDurations = pickupTableDurations,
) {
  const durations = await etaTable(pickup, rows.map((row) => row.point));
  return rows.map((row, index) => {
    const road = durations[index];
    const hasRoad = typeof road === "number" && Number.isFinite(road) && road >= 0;
    const seconds = hasRoad ? road : Math.max(120, row.distanceKm * 150);
    return { ...row, etaSeconds: seconds, etaSource: hasRoad ? "road_matrix" as const : "distance_estimate" as const };
  }).sort((a, b) => Number(a.etaSource !== "road_matrix") - Number(b.etaSource !== "road_matrix") ||
    a.etaSeconds - b.etaSeconds || a.distanceKm - b.distanceKm || a.id.localeCompare(b.id));
}
