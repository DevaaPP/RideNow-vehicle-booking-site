import { isTerminalBookingStatus } from "./trackingSecurity.js";

// One stream per gateway, not one timer, database watch or HTTP poll per rider.
// Lifecycle reads are serialized per booking so reconnect snapshots cannot
// overtake a newer state on the same socket. GPS goes straight to subscribers.
export const riderLiveFields = [
  "status", "paymentStatus", "fare", "driver", "vehicle", "driverMobileNumber",
  "pickupOtp", "dropOtp", "safetyStatus", "isPanicActive", "panicActivatedAt",
  "acceptedAt", "startedAt", "completedAt", "estimatedDropoffTime", "actualDropoffTime",
  "cancelledAt", "cancelledBy", "cancellationReason", "cancellationFee",
  "cancellationFeeApplied", "walletAmountPaid", "cashAmountDue", "stops",
];
const fieldPattern = new RegExp(`^(?:${[...riderLiveFields, "user"].join("|")})(?:\\.|$)`);
export const riderLivePipeline = [{
  $match: {
    $or: [
      { operationType: { $in: ["delete", "replace", "insert", "invalidate", "drop", "rename"] } },
      {
        operationType: "update",
        $expr: { $anyElementTrue: [{ $map: {
          input: { $concatArrays: [
            { $map: { input: { $objectToArray: "$updateDescription.updatedFields" }, as: "field", in: "$$field.k" } },
            { $ifNull: ["$updateDescription.removedFields", []] },
          ] },
          as: "field",
          in: { $regexMatch: { input: "$$field", regex: fieldPattern } },
        } }] },
      },
    ],
  },
}, { $project: { documentKey: 1, operationType: 1 } }];

export function makeRiderLiveFeed({ readSnapshot, openStream, retryMs = 3_000, onError = console.error }) {
  const tracks = new Map();
  let ready = false;
  let stopped = false;
  let cursor;
  let timer;
  let generation = 0;
  let started = false;
  let failures = 0;

  function untrack(entry, socket) {
    entry.subscriptions.delete(socket);
    if (entry.subscriptions.size === 0 && tracks.get(entry.id) === entry) tracks.delete(entry.id);
  }

  function queueRefresh(entry) {
    // Coalesce events before the read starts, never during it: another write
    // while the read is in flight must be checked on the next pass.
    if (entry.queued) return entry.work;
    entry.queued = true;
    entry.work = entry.work.then(async () => {
      entry.queued = false;
      if (stopped || !ready || !entry.subscriptions.size) return;
      const epoch = generation;
      // New arrivals are seeded by the next queued read, not by one that
      // began before their ownership could be considered.
      const subscribers = [...entry.subscriptions];
      try {
        const booking = await readSnapshot(entry.id, new Set(subscribers.map(([, userId]) => userId)));
        if (stopped || !ready || epoch !== generation) return;
        for (const [socket, userId] of subscribers) {
          if (entry.subscriptions.get(socket) !== userId) continue;
          if (!booking || booking.ownerId !== userId) {
            socket.emit("ride-feed-ended");
            untrack(entry, socket);
            continue;
          }
          socket.emit("ride-snapshot", booking.snapshot);
          if (isTerminalBookingStatus(booking.snapshot.status)) untrack(entry, socket);
        }
        entry.driverId = booking?.driverId ?? null;
        if (entry.lastGps?.driverId === entry.driverId && !isTerminalBookingStatus(booking?.snapshot.status)) {
          for (const [socket, userId] of entry.subscriptions) {
            if (booking?.ownerId === userId) socket.emit("ride-driver-position", entry.lastGps.point);
          }
        }
      } catch (error) {
        onError("[rider-live] snapshot read failed", error?.name);
        // A failed read could hide a terminal event. Reopen the stream
        // and reseed all riders instead of claiming the old state is current.
        if (epoch === generation) {
          setWaiting();
          void cursor?.close().catch(() => {});
        }
      }
    });
    return entry.work;
  }

  function setWaiting() {
    generation++;
    ready = false;
    for (const entry of tracks.values()) {
      entry.driverId = null;
      entry.lastGps = null;
      for (const socket of entry.subscriptions.keys()) socket.emit("ride-feed-waiting");
    }
  }

  async function run() {
    if (stopped) return;
    try {
      cursor = openStream();
      // Establish the cursor before declaring the feed healthy, then seed
      // subscriptions. Re-seeding covers stream resets and oplog gaps.
      let change = await cursor.tryNext();
      if (stopped || cursor.closed) return;
      ready = true;
      failures = 0;
      for (const entry of tracks.values()) void queueRefresh(entry);
      while (!stopped && ready) {
        if (change?.operationType && !change.documentKey?._id) break;
        const entry = change?.documentKey?._id && tracks.get(String(change.documentKey._id));
        if (entry) void queueRefresh(entry);
        change = await cursor.tryNext();
        if (cursor.closed) break;
      }
    } catch (error) {
      if (!stopped) onError("[rider-live] stream interrupted", error?.name);
    } finally {
      if (!stopped) setWaiting();
      try { await cursor?.close(); } catch {}
      cursor = undefined;
      if (!stopped) {
        timer = setTimeout(run, Math.min(30_000, retryMs * 2 ** Math.min(failures++, 4)));
        timer.unref?.();
      }
    }
  }

  return {
    get isReady() { return ready && !stopped; },
    start() { if (!started) { started = true; void run(); } },
    async stop() {
      stopped = true;
      clearTimeout(timer);
      await cursor?.close().catch(() => {});
      tracks.clear();
    },
    subscribe(socket, id, userId) {
      let entry = tracks.get(id);
      if (!entry) {
        entry = { id, subscriptions: new Map(), work: Promise.resolve(), queued: false, driverId: null, lastGps: null };
        tracks.set(id, entry);
      }
      entry.subscriptions.set(socket, userId);
      socket.once("disconnect", () => untrack(entry, socket));
      socket.emit("ride-feed-waiting");
      if (ready) void queueRefresh(entry);
    },
    publishPosition(id, booking, point) {
      const entry = tracks.get(id);
      const driverId = booking?.driver ? String(booking.driver) : null;
      if (!ready || !entry || !driverId || isTerminalBookingStatus(booking.status)) return;
      if (entry.lastGps && point.timestamp < entry.lastGps.point.timestamp) return;
      const payload = { bookingId: id, latitude: point.latitude, longitude: point.longitude, timestamp: point.timestamp };
      entry.lastGps = { driverId, point: payload };
      if (entry.driverId !== driverId) return;
      for (const [socket, userId] of entry.subscriptions) {
        if (String(booking.user) === userId) socket.emit("ride-driver-position", payload);
      }
    },
  };
}
