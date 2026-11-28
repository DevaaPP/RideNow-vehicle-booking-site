// Loopback only. Real browser, real Socket.IO gateway feed, isolated fixture DB cursor.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { encode } from "next-auth/jwt";
import { makeRiderLiveFeed } from "../../socketServer/riderLiveFeed.js";
import { fixtureCursor } from "../../socketServer/test/riderLiveFixtures.mjs";

const deps = createRequire(resolve(process.env.AUDIT_DEPS || "/tmp/jaatri-realtime", "package.json"));
const { chromium } = deps("playwright-core");
const { Server } = deps("socket.io");
const origin = "http://127.0.0.1:3950";
const gateway = "ws://127.0.0.1:3951";
const trip = "507f191e810c19729de860ea";
const rider = { id: "fixture-rider", _id: "fixture-rider", role: "user", isMobileVerified: true, email: "rider@example.invalid" };
const driver = { _id: "fixture-driver", name: "Driver Fixture" };
const ride = { _id: trip, user: rider, driver, status: "confirmed", paymentStatus: "cash", fare: 250,
  pickupAddress: "Fixture pickup", dropAddress: "Fixture dropoff", pickupLocation: { coordinates: [91.73, 26.15] },
  dropLocation: { coordinates: [91.74, 26.16] } };
const port = 3951;
const server = createServer();
const io = new Server(server, { transports: ["websocket"] });
const ns = io.of("/rider-live");
let stream;
let feedsOpened = 0;
let gatewayReads = 0;
let joins = 0;
let phase = "confirmed";
const feed = makeRiderLiveFeed({
  readSnapshot: async (bookingId) => {
    gatewayReads++;
    return { ownerId: rider.id, driverId: driver._id, snapshot: { bookingId, status: phase, driver, driverLocation: null } };
  },
  openStream: () => {
    feedsOpened++;
    stream = fixtureCursor();
    stream.change(null);
    return stream;
  },
  onError: () => {},
  retryMs: 650,
});
io.on("connection", (socket) => {
  socket.on("authenticate", (_, ack) => { if (typeof ack === "function") ack({ success: true }); });
  socket.on("join-booking", ({ bookingId }) => socket.join("booking-" + bookingId));
  socket.on("leave-booking", (id) => socket.leave("booking-" + id));
});
ns.use((socket, next) => {
  assert.equal(socket.conn.transport.name, "websocket");
  if (socket.handshake.auth?.token !== "fixture-token" || socket.handshake.auth?.bookingId !== trip) {
    return next(new Error("invalid fixture credentials"));
  }
  next();
});
ns.on("connection", (socket) => {
  joins++;
  feed.subscribe(socket, trip, rider.id);
});
await new Promise((done) => server.listen(port, "127.0.0.1", done));
feed.start();
let browser;
const wait = async (test, message) => {
  for (let i = 0; i < 150; i++) {
    if (await test()) return;
    await new Promise((done) => setTimeout(done, 50));
  }
  assert.fail(message);
};
try {
  browser = await chromium.launch({ executablePath: process.env.AUDIT_CHROMIUM, args: ["--no-sandbox", "--no-proxy-server", "--disable-gpu"] });
  const context = await browser.newContext({ viewport: { width: 390, height: 780 }, serviceWorkers: "block", reducedMotion: "reduce" });
  await context.routeWebSocket(/.*/, (ws) => new URL(ws.url()).origin === gateway ? ws.connectToServer() : ws.close());
  const salt = "authjs.session-token";
  await context.addCookies([{ name: salt, url: origin, value: await encode({
    salt, secret: "local-fixture-only", token: { ...rider, lastRoleCheck: Date.now() },
  }) }]);
  await context.addInitScript(() => localStorage.setItem("ridenow_cookie_consent_v1", "{}"));
  let statusRequests = 0;
  let detailRequests = 0;
  let tokenRequests = 0;
  let gpsReachedMap = false;
  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === "router.project-osrm.org" && url.pathname.includes("91.735,26.155")) {
      gpsReachedMap = true;
      return route.fulfill({ json: { routes: [{ geometry: { coordinates: [[91.735, 26.155], [91.74, 26.16]] } }] } });
    }
    if (url.origin !== origin) return route.abort();
    if (!url.pathname.startsWith("/api/")) return route.continue();
    let json = {};
    if (url.pathname === "/api/booking/" + trip) { detailRequests++; json = ride; }
    if (url.pathname === "/api/booking/" + trip + "/status") { statusRequests++; json = { status: phase }; }
    if (url.pathname === "/api/socket/token") {
      tokenRequests++;
      json = { success: true, token: "fixture-token", userId: rider.id, expiresAt: Date.now() + 24 * 60 * 60 * 1000 };
    }
    if (url.pathname === "/api/auth/session") json = { user: rider };
    return route.fulfill({ json });
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.clock.install();
  await page.goto(origin + "/ride/" + trip);
  await wait(() => joins === 1 && gatewayReads === 1, "gateway never seeded tracking");
  await wait(async () => !(await page.getByText("Live tracking reconnecting…").count()), "first snapshot did not mark live");
  io.to("booking-" + trip).emit("booking-updated", { bookingId: trip, status: "cancelled" });
  await page.clock.fastForward(95_000);
  assert.equal(statusRequests, 0);
  assert.equal(detailRequests, 1);
  assert.equal(gatewayReads, 1, "idle tracking repeatedly read the database");
  assert.equal(await page.getByText("Ride Cancelled", { exact: true }).count(), 0);

  phase = "started";
  stream.change({ operationType: "update", documentKey: { _id: trip } });
  await page.getByText("On the Way", { exact: true }).first().waitFor();
  const readsBeforeGps = gatewayReads;
  feed.publishPosition(trip, { driver: driver._id, user: rider.id, status: phase }, { latitude: 26.155, longitude: 91.735, timestamp: Date.now() });
  await wait(() => gpsReachedMap, "driver GPS did not update the map");
  assert.equal(gatewayReads, readsBeforeGps);

  // Drop only the dedicated transport, change the stored status without a
  // matching event, and verify that reconnect supplies the current snapshot.
  phase = "auto_rematching";
  for (const s of ns.sockets.values()) s.conn.close();
  await page.getByText("Live tracking reconnecting…").waitFor();
  await page.clock.runFor(3_500);
  await wait(() => joins > 1, "rider did not reconnect");
  await page.getByText("Auto Re-matching", { exact: true }).first().waitFor();

  // Lose the change stream while the socket is still healthy. Gateway
  // recovery, not a rider request, sends the missing terminal state.
  stream.fail();
  await page.getByText("Live tracking reconnecting…").waitFor();
  phase = "cancelled";
  await wait(() => feedsOpened > 1, "gateway change stream did not recover");
  await page.getByText("Ride Cancelled", { exact: true }).first().waitFor();
  await wait(() => ns.sockets.size === 0, "finished rider subscription still open");
  await page.clock.fastForward(75_000);
  assert.equal(statusRequests, 0);
  assert.equal(detailRequests, 1);
  assert.equal(tokenRequests, 1);
  assert.deepEqual(errors, []);
  console.log("WebSocket-only rider feed: zero HTTP status reads across idle, GPS, reconnect, stream recovery and cancellation; one initial detail read and one auth token read.");
} finally {
  await browser?.close();
  await feed.stop();
  await new Promise((done) => io.close(done));
}
