import { describe, expect, it, vi } from "vitest";
import { cellToLatLng, getPentagons, gridDiskDistances, latLngToCell } from "h3-js";
import {
  H3_RESOLUTION, MAX_ETA_SOURCES, pickupTableDurations, rankPickup, shortlistPickup,
  type DispatchPoint,
} from "@/lib/dispatchRanking";

const p: DispatchPoint = [91.74105, 26.1655];
const cell = latLngToCell(p[1], p[0], H3_RESOLUTION);
const point = (id: string) => cellToLatLng(id).reverse() as DispatchPoint;

describe("H3 dispatch shortlist", () => {
  it("visits the pickup cell before neighbouring rings and then caps the shortlist", () => {
    const rings = gridDiskDistances(cell, 3);
    const result = shortlistPickup(point(cell), [
      { id: "outer", point: point(rings[2][0]) },
      { id: "next", point: point(rings[1][1]) },
      { id: "pickup", point: point(cell) },
      { id: "far-outside", point: [95, 28] },
    ], 12, 2);
    expect(result.rows.map((row) => row.id)).toEqual(["pickup", "next"]);
    expect(result.eligibleCount).toBe(3);
  });

  it("uses a physically bounded fallback only when the primary radius is empty", () => {
    const medium: { id: string; point: DispatchPoint } = { id: "medium", point: [p[0], p[1] + 0.14] };
    const outside: { id: string; point: DispatchPoint } = { id: "outside", point: [p[0], p[1] + 0.24] };
    const fallback = shortlistPickup(p, [outside, medium], 10);
    expect(fallback.radiusKm).toBe(25);
    expect(fallback.rows.map((driver) => driver.id)).toEqual(["medium"]);
    const primary = shortlistPickup(p, [medium, { id: "near", point: p }], 10);
    expect(primary.radiusKm).toBe(10);
    expect(primary.rows.map((driver) => driver.id)).toEqual(["near"]);
  });

  it("handles pentagon topology and filters invalid GPS", () => {
    const pent = getPentagons(H3_RESOLUTION)[0];
    expect(shortlistPickup(point(pent), [
      { id: "bad", point: [120, 100] },
      { id: "good", point: point(gridDiskDistances(pent, 1)[1][0]) },
    ], 7).rows.map((r) => r.id)).toEqual(["good"]);
  });

  it("never sends more than the bounded ETA shortlist", () => {
    const rows = Array.from({ length: 100 }, (_, i) => ({ id: String(i), point: p }));
    expect(shortlistPickup(p, rows, 10).rows).toHaveLength(MAX_ETA_SOURCES);
  });
});

describe("pickup ETA batching", () => {
  const two: DispatchPoint[] = [[91.75, 26.17], [91.758, 26.20]];
  it("makes one directed OSRM table request with each driver as a source and pickup as destination", async () => {
    const request = vi.fn().mockResolvedValue(Response.json({ code: "Ok", durations: [[300], [120]] }));
    expect(await pickupTableDurations(p, two, "https://osrm.example.test/router", request)).toEqual([300, 120]);
    expect(request).toHaveBeenCalledTimes(1);
    const [url, options] = request.mock.calls[0];
    expect(url.pathname).toBe("/router/table/v1/driving/91.750000,26.170000;91.758000,26.200000;91.741050,26.165500");
    expect(url.searchParams.get("sources")).toBe("0;1");
    expect(url.searchParams.get("destinations")).toBe("2");
    expect(options.signal).toBeInstanceOf(AbortSignal);
  });

  it("does not call a default public router and handles rejected or malformed service results", async () => {
    const request = vi.fn();
    expect(await pickupTableDurations(p, two, "", request)).toEqual([null, null]);
    expect(request).not.toHaveBeenCalled();
    request.mockRejectedValueOnce(new Error("offline"));
    expect(await pickupTableDurations(p, two, "https://osrm.example.test", request)).toEqual([null, null]);
    request.mockResolvedValueOnce(Response.json({ code: "Ok", durations: [[-5], [null]] }));
    expect(await pickupTableDurations(p, two, "https://osrm.example.test", request)).toEqual([null, null]);
  });

  it("orders by road ETA, deprioritises unknown routes, and uses estimates when all routes are unknown", async () => {
    const rows = [
      { id: "near-unknown", point: p, distanceKm: 0.1 },
      { id: "near-slow", point: two[0], distanceKm: 1 },
      { id: "far-fast", point: two[1], distanceKm: 3 },
    ];
    const mixed = await rankPickup(p, rows, async () => [NaN, 500, 200]);
    expect(mixed.map(({ id, etaSource }) => [id, etaSource])).toEqual([
      ["far-fast", "road_matrix"], ["near-slow", "road_matrix"], ["near-unknown", "distance_estimate"],
    ]);
    const failed = await rankPickup(p, rows, async () => [null, null, null]);
    expect(failed.map((row) => row.id)).toEqual(["near-unknown", "near-slow", "far-fast"]);
  });
});
