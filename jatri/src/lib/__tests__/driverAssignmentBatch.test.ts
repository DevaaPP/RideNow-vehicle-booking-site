import { describe, expect, it } from "vitest";
import { MAX_BATCH_RIDES, MAX_CANDIDATES_PER_RIDE, planDriverAssignmentBatch, type BatchRide } from "../driverAssignmentBatch";

const ride = (rideId: string, requestedAt: number, ...choices: [string, number][]): BatchRide => ({
  rideId, requestedAt, candidates: choices.map(([driverId, etaSeconds]) => ({ driverId, etaSeconds })),
});

describe("multi-ride assignment planner", () => {
  it("cedes a common closest driver to a rider with no other eligible candidate", () => {
    expect(planDriverAssignmentBatch([ride("r1", 1, ["a", 45], ["b", 62]), ride("r2", 2, ["a", 49])])).toEqual({
      offers: [{ rideId: "r1", driverId: "b", etaSeconds: 62 }, { rideId: "r2", driverId: "a", etaSeconds: 49 }],
      unassignedRideIds: [],
    });
  });

  it("minimizes combined pickup ETA rather than independently picking nearest first", () => {
    const rides = [ride("r1", 1, ["a", 180], ["b", 210]), ride("r2", 2, ["a", 200], ["b", 700])];
    const plan = planDriverAssignmentBatch(rides);
    expect(plan.offers.map(o => [o.rideId, o.driverId])).toEqual([["r1", "b"], ["r2", "a"]]);
    expect(plan.offers.reduce((value, o) => value + o.etaSeconds, 0)).toBe(410);
  });

  it("resolves equal costs deterministically and does not duplicate a driver", () => {
    const a = ride("old", 1, ["d", 60], ["d", 65]);
    const b = ride("new", 2, ["d", 60]);
    const c = ride("none", 3, ["bad", NaN], ["bad", -1]);
    const plan = planDriverAssignmentBatch([b, c, a]);
    expect(plan).toEqual({ offers: [{ rideId: "old", driverId: "d", etaSeconds: 60 }], unassignedRideIds: ["new", "none"] });
    expect(planDriverAssignmentBatch([a, b, c])).toEqual(plan);
  });

  it("rejects duplicate rides and oversize inputs; handles empty batches", () => {
    expect(planDriverAssignmentBatch([])).toEqual({ offers: [], unassignedRideIds: [] });
    expect(() => planDriverAssignmentBatch([ride("a", 0), ride("a", 1)])).toThrow(TypeError);
    expect(() => planDriverAssignmentBatch(Array.from({ length: MAX_BATCH_RIDES + 1 }, (_, i) => ride(String(i), i)))).toThrow(RangeError);
    expect(() => planDriverAssignmentBatch([ride("a", 0, ...Array.from({ length: MAX_CANDIDATES_PER_RIDE + 1 }, (_, i): [string, number] => [String(i), i]))])).toThrow(RangeError);
  });

  it("agrees with brute force on deterministic sparse test windows", () => {
    let seed = 37;
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0);
    function best(rides: BatchRide[], index: number, used: Set<string>): [number, number] {
      if (index === rides.length) return [0, 0];
      let result = best(rides, index + 1, used);
      for (const { driverId, etaSeconds } of rides[index].candidates) {
        if (used.has(driverId)) continue;
        used.add(driverId);
        const [count, cost] = best(rides, index + 1, used);
        used.delete(driverId);
        if (count + 1 > result[0] || (count + 1 === result[0] && cost + etaSeconds < result[1])) {
          result = [count + 1, cost + etaSeconds];
        }
      }
      return result;
    }
    for (let i = 0; i < 80; i++) {
      const rides = Array.from({ length: 4 }, (_, rider) => ride("r" + rider, rider,
        ...Array.from({ length: 4 }, (_, d): [string, number] => ["d" + d, random() % 160]).filter(([, duration]) => duration % 3 > 0),
      ));
      const plan = planDriverAssignmentBatch(rides);
      expect(new Set(plan.offers.map(o => o.driverId)).size).toBe(plan.offers.length);
      expect([plan.offers.length, plan.offers.reduce((n, o) => n + o.etaSeconds, 0)]).toEqual(best(rides, 0, new Set()));
    }
  });
});
