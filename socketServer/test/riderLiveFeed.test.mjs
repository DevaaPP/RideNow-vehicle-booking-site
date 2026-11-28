import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { makeRiderLiveFeed } from "../riderLiveFeed.js";
import { readRiderSnapshot } from "../riderSnapshot.js";

import { fixtureCursor } from "./riderLiveFixtures.mjs";
const pause = () => new Promise((done) => setTimeout(done, 5));
async function until(predicate) {
  for (let i = 0; i < 120 && !predicate(); i++) await pause();
  assert.ok(predicate());
}
function probe() {
  const e = new EventEmitter();
  const events = [];
  for (const event of ["ride-snapshot", "ride-driver-position", "ride-feed-ended", "ride-feed-waiting"]) {
    e.on(event, payload => events.push({ event, payload }));
  }
  return { socket: e, events, last: () => events.at(-1) };
}

test("one read fans out to the owner’s tabs; other users receive no states, codes or GPS", async () => {
  const stream = fixtureCursor();
  const owner = probe(), second = probe(), stranger = probe();
  let reads = 0;
  const booking = { ownerId: "customer", driverId: "driver", snapshot: { status: "confirmed", pickupOtp: "4321" } };
  const feed = makeRiderLiveFeed({ openStream: () => stream, readSnapshot: async () => (++reads, booking) });
  try {
    feed.start();
    feed.subscribe(owner.socket, "trip", "customer");
    feed.subscribe(second.socket, "trip", "customer");
    feed.subscribe(stranger.socket, "trip", "other");
    stream.change(null);
    await until(() => owner.last()?.event === "ride-snapshot");
    assert.equal(reads, 1);
    assert.equal(owner.last().payload.pickupOtp, "4321");
    assert.equal(second.last().event, "ride-snapshot");
    assert.equal(stranger.last().event, "ride-feed-ended");
    assert.ok(stranger.events.every(({ payload }) => !payload));
    feed.publishPosition("trip", { driver: "other driver", user: "customer", status: "confirmed" }, { latitude: 26, longitude: 91, timestamp: 1 });
    assert.equal(owner.last().event, "ride-snapshot");
    feed.publishPosition("trip", { driver: "driver", user: "customer", status: "confirmed" }, { latitude: 26, longitude: 91, timestamp: 2 });
    assert.equal(owner.last().event, "ride-driver-position");
    assert.equal(second.last().event, "ride-driver-position");
    assert.equal(reads, 1);
    booking.snapshot = { status: "cancelled" };
    stream.change({ operationType: "update", documentKey: { _id: "trip" } });
    await until(() => owner.last()?.payload?.status === "cancelled");
    feed.publishPosition("trip", { driver: "driver", user: "customer", status: "confirmed" }, { latitude: 27, longitude: 91, timestamp: 3 });
    assert.equal(owner.last().payload.status, "cancelled");
  } finally { await feed.stop(); }
});

test("a stream failure marks the feed stale and recovery reseeds even without a new event", async () => {
  const streams = [fixtureCursor(), fixtureCursor()];
  let opened = 0, status = "confirmed";
  const rider = probe();
  const feed = makeRiderLiveFeed({
    openStream: () => streams[opened++],
    readSnapshot: async () => ({ ownerId: "rider", driverId: "d", snapshot: { status } }),
    retryMs: 10, onError: () => {},
  });
  try {
    feed.start();
    feed.subscribe(rider.socket, "trip", "rider");
    streams[0].change(null);
    await until(() => rider.last()?.payload?.status === "confirmed");
    streams[0].fail();
    await until(() => rider.last()?.event === "ride-feed-waiting");
    status = "started";
    streams[1].change(null);
    await until(() => rider.last()?.payload?.status === "started");
    assert.equal(opened, 2);
  } finally { await feed.stop(); }
});

test("snapshot projection never carries raw driver documents, and skips enrichment for other users", async () => {
  const queries = [];
  const db = {
    collection(name) {
      return { async findOne() {
        queries.push(name);
        if (name === "bookings") return { _id: "ride", user: "rider", driver: "driver", vehicle: "car", status: "started", fare: 250, internal: "secret" };
        if (name === "users") return { _id: "driver", name: "Driver", password: "secret", location: { coordinates: [91, 26] } };
        return { vehicleModel: "Model", number: "REG", internal: "secret" };
      } };
    },
  };
  assert.equal(await readRiderSnapshot(db, "ride", new Set(["other"])), null);
  assert.deepEqual(queries, ["bookings"]);
  const { snapshot } = await readRiderSnapshot(db, "ride", new Set(["rider"]));
  assert.deepEqual(snapshot.driver, { _id: "driver", name: "Driver" });
  assert.deepEqual(snapshot.driverLocation, [26, 91]);
  assert.ok(!JSON.stringify(snapshot).includes("secret"));
});

test("the owner arriving during someone else's read still gets their snapshot", async () => {
  const stream = fixtureCursor();
  const owner = probe(), other = probe();
  let release;
  const firstRead = new Promise(resolve => { release = resolve; });
  let started = false;
  const feed = makeRiderLiveFeed({
    openStream: () => stream,
    readSnapshot: async (_, users) => {
      if (!users.has("owner")) {
        started = true;
        await firstRead;
        return null;
      }
      return { ownerId: "owner", driverId: null, snapshot: { status: "confirmed" } };
    },
  });
  try {
    feed.start();
    feed.subscribe(other.socket, "trip", "other");
    stream.change(null);
    await until(() => started);
    feed.subscribe(owner.socket, "trip", "owner");
    release();
    await until(() => owner.last()?.payload?.status === "confirmed");
    assert.equal(other.last()?.event, "ride-feed-ended");
    assert.ok(owner.events.every(({ event }) => event !== "ride-feed-ended"));
  } finally { await feed.stop(); }
});
