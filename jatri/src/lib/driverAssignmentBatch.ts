/**
 * Pure planner for a future, bounded multi-ride dispatch window.
 * Inputs must already satisfy the per-ride eligibility checks. The result is a
 * proposal, not an assignment: a worker must atomically reserve both the driver
 * and the observed booking attempt before delivering an offer.
 */
export type BatchRide = {
  rideId: string;
  requestedAt: number;
  candidates: readonly { driverId: string; etaSeconds: number }[];
};

export type BatchOffer = { rideId: string; driverId: string; etaSeconds: number };

export const MAX_BATCH_RIDES = 12;
export const MAX_CANDIDATES_PER_RIDE = 16;

type Edge = { to: number; reverse: number; capacity: 0 | 1; cost: number };
type Pair = { offer: BatchOffer; edge: Edge };
const orderId = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;

/** Maximize the number of distinct rides offered, then minimize total pickup ETA. */
export function planDriverAssignmentBatch(input: readonly BatchRide[]): {
  offers: BatchOffer[];
  unassignedRideIds: string[];
} {
  if (input.length > MAX_BATCH_RIDES) throw new RangeError("Too many ride requests in one dispatch window");
  const rides = [...input].sort((a, b) => a.requestedAt - b.requestedAt || orderId(a.rideId, b.rideId));
  const rideIds = new Set<string>();
  const driverIds = new Set<string>();

  const candidates = rides.map(ride => {
    if (!ride.rideId || !Number.isFinite(ride.requestedAt) || rideIds.has(ride.rideId)) {
      throw new TypeError("Each ride needs a unique ID and finite request time");
    }
    rideIds.add(ride.rideId);
    if (ride.candidates.length > MAX_CANDIDATES_PER_RIDE) throw new RangeError("Too many candidates for one ride");
    const bestByDriver = new Map<string, number>();
    for (const { driverId, etaSeconds } of ride.candidates) {
      if (!driverId || !Number.isFinite(etaSeconds) || etaSeconds < 0 || etaSeconds > 24 * 3600) continue;
      bestByDriver.set(driverId, Math.min(bestByDriver.get(driverId) ?? Infinity, etaSeconds));
      driverIds.add(driverId);
    }
    return [...bestByDriver].sort(([a, x], [b, y]) => x - y || orderId(a, b));
  });

  const drivers = [...driverIds].sort(orderId);
  const source = 0;
  const driverStart = rides.length + 1;
  const sink = driverStart + drivers.length;
  const graph: Edge[][] = Array.from({ length: sink + 1 }, () => []);
  const driverNodes = new Map(drivers.map((id, i) => [id, driverStart + i]));

  function connect(from: number, to: number, cost: number) {
    const edge: Edge = { to, reverse: graph[to].length, cost, capacity: 1 };
    graph[to].push({ to: from, reverse: graph[from].length, cost: -cost, capacity: 0 });
    graph[from].push(edge);
    return edge;
  }

  const pairs: Pair[] = [];
  rides.forEach((ride, index) => {
    connect(source, index + 1, 0);
    for (const [driverId, etaSeconds] of candidates[index]) {
      // Integer milliseconds avoid instability from cumulative float rounding.
      const edge = connect(index + 1, driverNodes.get(driverId)!, Math.round(etaSeconds * 1000));
      pairs.push({ edge, offer: { rideId: ride.rideId, driverId, etaSeconds } });
    }
  });
  for (const node of driverNodes.values()) connect(node, sink, 0);

  // Unit-capacity min-cost max flow: reverse edges allow a previously chosen
  // driver to be reassigned if that serves another ride or improves the total.
  // Bounds above keep the worst case small; deterministic ordering breaks ties.
  for (let flow = 0; flow < rides.length; flow++) {
    const distance = graph.map(() => Infinity);
    const predecessor: { node: number; edge: Edge }[] = [];
    distance[source] = 0;
    for (let pass = 0; pass < graph.length - 1; pass++) {
      let updated = false;
      graph.forEach((edges, node) => {
        if (distance[node] === Infinity || node === sink) return;
        for (const edge of edges) {
          if (!edge.capacity || edge.to === source || distance[node] + edge.cost >= distance[edge.to]) continue;
          distance[edge.to] = distance[node] + edge.cost;
          predecessor[edge.to] = { node, edge };
          updated = true;
        }
      });
      if (!updated) break;
    }
    if (!predecessor[sink]) break;
    for (let node = sink; node !== source;) {
      const { node: from, edge } = predecessor[node];
      edge.capacity = 0;
      graph[node][edge.reverse].capacity = 1;
      node = from;
    }
  }

  const offers = pairs.filter(({ edge }) => !edge.capacity).map(({ offer }) => offer);
  const offered = new Set(offers.map(({ rideId }) => rideId));
  return { offers, unassignedRideIds: rides.map(({ rideId }) => rideId).filter(id => !offered.has(id)) };
}
