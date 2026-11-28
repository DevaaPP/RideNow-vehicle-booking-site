// Loopback only. Real browser, real Socket.IO gateway feed, isolated fixture DB cursor.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { encode } from "next-auth/jwt";
import { makeRiderLiveFeed } from "../../socketServer/riderLiveFeed.js";
import { installLiveGpsHandler, createSocketRateLimiter, installSocketRateLimit } from "../../socketServer/rideEventPolicy.js";
import { fixtureCursor } from "../../socketServer/test/riderLiveFixtures.mjs";

const deps = createRequire(resolve(process.env.AUDIT_DEPS || "/tmp/jaatri-realtime", "package.json"));
const { chromium } = deps("playwright-core");
const { Server } = deps("socket.io");
const origin = "http://127.0.0.1:3950";
const gateway = "ws://127.0.0.1:3951";
const trip = "507f191e810c19729de860ea";
const rider = { id: "fixture-rider", _id: "fixture-rider", role: "user", isMobileVerified: true, email: "rider@example.invalid" };
const driver = { _id: "fixture-driver", id: "fixture-driver", name: "Driver Fixture", role: "vendor", email: "driver@example.invalid", isMobileVerified: true };
let inbound = [], forwarded = [], driverAuthed = false;
const limiter = createSocketRateLimiter();
const ride = { _id: trip, user: rider, driver, status: "confirmed", paymentStatus: "cash", fare: 250,
  pickupAddress: "Fixture pickup", dropAddress: "Fixture dropoff", pickupLocation: { coordinates: [91.73, 26.15] },
  dropLocation: { coordinates: [91.74, 26.16] } };
const port = 3951;
const server = createServer();
const io = new Server(server, { transports: ["websocket"] });
const legacy = process.env.AUDIT_EXPECT_LEGACY === "true";
const ns = legacy ? null : io.of("/rider-live");
let stream;
let feedsOpened = 0;
let gatewayReads = 0;
let joins = 0;
let phase = "confirmed";
let vehicle = {type: "car", vehicleModel: "Test sedan", number: "TEST"};
const feed = makeRiderLiveFeed({
  readSnapshot: async (bookingId) => {
    gatewayReads++;
    return { ownerId: rider.id, driverId: driver._id, snapshot: { bookingId, status: phase, driver, vehicle, driverLocation: null } };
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
  installSocketRateLimit(socket, limiter);
  const identify = token => {
    socket.userId = token === "fixture-driver-token" ? driver.id : token === "fixture-token" ? rider.id : null;
    if (socket.userId === driver.id) driverAuthed = true;
  };
  identify(socket.handshake.auth?.token);
  socket.on("authenticate", (data, ack) => { identify(data?.token); if (typeof ack === "function") ack({ success: true }); });
  socket.on("driver-location-update", (data) => inbound.push({ data, at: Date.now(), user: socket.userId }));
  installLiveGpsHandler(socket, {
    canonicalBookingId: id => id === trip ? id : null,
    findBooking: async () => ({ user: rider.id, driver: driver.id, status: phase }),
    publish: (id, event, data, exclude, booking) => {
      forwarded.push({ ...data, at: Date.now() });
      feed.publishPosition(id, booking, data);
    },
    revokeObservers: async () => {},
  });
  socket.on("join-booking", ({ bookingId }) => socket.join("booking-" + bookingId));
  socket.on("leave-booking", (id) => socket.leave("booking-" + id));
});
ns?.use((socket, next) => {
  assert.equal(socket.conn.transport.name, "websocket");
  if (socket.handshake.auth?.token !== "fixture-token" || socket.handshake.auth?.bookingId !== trip) {
    return next(new Error("invalid fixture credentials"));
  }
  next();
});
ns?.on("connection", (socket) => {
  joins++;
  feed.subscribe(socket, trip, rider.id);
});
await new Promise((done) => server.listen(port, "127.0.0.1", done));
if (!legacy) feed.start();
let browser;
const wait = async (test, message) => {
  for (let i = 0; i < 150; i++) {
    if (await test()) return;
    await new Promise((done) => setTimeout(done, 50));
  }
  assert.fail(message);
};
try {
  browser = await chromium.launch({ executablePath: process.env.AUDIT_CHROMIUM, args: ["--no-sandbox", "--no-proxy-server", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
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
  const routeOrigins = new Set();
  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === "router.project-osrm.org") {
      const path = url.pathname.split("/").at(-1);
      const points = path.split(";").map(p => p.split(",").map(Number));
      routeOrigins.add(path.split(";")[0]);
      return route.fulfill({ json: { routes: [{ distance: 500, duration: 100, geometry: { coordinates: points } }] } });
    }
    if (url.origin !== origin) return route.abort();
    if (!url.pathname.startsWith("/api/")) return route.continue();
    let json = {};
    if (url.pathname === "/api/booking/" + trip) { detailRequests++; json = ride; }
    if (url.pathname === "/api/booking/" + trip + "/status") { statusRequests++; json = { status: phase, paymentStatus: ride.paymentStatus, fare: ride.fare, driver, vehicle, driverLocation: null }; }
    if (url.pathname === "/api/socket/token") {
      tokenRequests++;
      json = { success: true, token: "fixture-token", userId: rider.id, expiresAt: Date.now() + 24 * 60 * 60 * 1000 };
    }
    if (url.pathname === "/api/auth/session") json = { user: rider };
    return route.fulfill({ json });
  });
  const page = await context.newPage();
  let pointFrames = [];
  page.on("websocket", ws => ws.on("framereceived", ({payload}) => {
    if (typeof payload === "string" && payload.includes('"ride-driver-position"')) pointFrames.push({frame: payload, at: Date.now()});
  }));
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.clock.install();
  await page.goto(origin + "/ride/" + trip);
  if (legacy) {
    await wait(() => statusRequests > 0 && io.sockets.adapter.rooms.get("booking-" + trip)?.size === 1, "legacy ride did not join the existing gateway");
    const marker = page.getByLabel("Driver location: Car", { exact: true });
    io.to("booking-" + trip).emit("driver-location", { bookingId: trip, latitude: 26.155, longitude: 91.735, timestamp: Date.now() });
    await marker.waitFor({state:"attached"});
    phase = "started";
    await page.getByText("On the Way", {exact:true}).first().waitFor({timeout:7000});
    phase = "cancelled";
    await page.getByText("Ride Cancelled", {exact:true}).first().waitFor({timeout:7000});
    const stoppedAt = statusRequests;
    await page.clock.fastForward(10_000);
    assert.equal(statusRequests, stoppedAt);
    assert.equal(gatewayReads, 0);
    assert.deepEqual(errors, []);
    console.log("Rollout flag off: old gateway worked, new vehicle artwork and legacy GPS rendered, and the existing status refresh stopped on cancellation.");
  } else {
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
  // Start the real driver app in another browsing context. The browser GPS
  // fixture dispatches watchPosition callbacks using Playwright geolocation.
  const driverContext = await browser.newContext({viewport: {width: 390, height: 780}, permissions: ["geolocation"], geolocation: {latitude: 26.155, longitude: 91.735, accuracy: 6}, serviceWorkers: "block"});
  await driverContext.routeWebSocket(/.*/, ws => new URL(ws.url()).origin === gateway ? ws.connectToServer() : ws.close());
  await driverContext.addCookies([{ name: salt, url: origin, value: await encode({
    salt, secret: "local-fixture-only", token: { ...driver, lastRoleCheck: Date.now() },
  }) }]);
  await driverContext.addInitScript(() => localStorage.setItem("ridenow_cookie_consent_v1", "{}"));
  await driverContext.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (!url.pathname.startsWith("/api/")) return route.continue();
    let json = {};
    if (url.pathname === "/api/partner/bookings/active" || url.pathname === "/api/booking/" + trip) json = {...ride, status: phase};
    if (url.pathname === "/api/booking/" + trip + "/status") json = {status: phase};
    if (url.pathname === "/api/socket/token") json = {success: true, token: "fixture-driver-token", userId: driver.id, expiresAt: Date.now() + 86_400_000};
    if (url.pathname === "/api/auth/session") json = {user: driver};
    if (url.pathname === "/api/partner/profile" || url.pathname === "/api/me") json = driver;
    return route.fulfill({json});
  });
  const dp = await driverContext.newPage();
  await dp.goto(origin + "/partner/active-ride");
  await wait(() => driverAuthed, "driver did not authenticate");
  await wait(() => forwarded.some(p => p.longitude === 91.735), "first browser GPS fix did not reach the rider publisher");
  await wait(() => routeOrigins.has("91.735,26.155"), "first point did not reach map routing");
  const marker = page.locator('[aria-label^="Driver location:"]').first();
  await marker.waitFor({state: "attached", timeout: 7500});
  const initial = await marker.evaluate(el => el.style.transform);
  const readsBeforeGps = gatewayReads;

  async function moveDriver(latitude, longitude) {
    await new Promise(done => setTimeout(done, 2200));
    const movedAt = Date.now();
    const prior = await marker.count() ? await marker.evaluate(el => el.style.transform) : null;
    await driverContext.setGeolocation({latitude, longitude, accuracy: 6});
    await wait(() => forwarded.some(p => p.longitude === longitude && p.latitude === latitude), "next GPS point did not get through the driver gateway");
    await wait(() => pointFrames.some(p => p.frame.includes(String(longitude))), "next GPS point never reached the rider browser");
    await wait(async () => (await marker.count()) && (await marker.evaluate(el => el.style.transform)) !== prior, "visible driver marker did not move");
    const timing = pointFrames.find(p => p.frame.includes(String(longitude))).at - movedAt;
    console.log("Driver point -> rider marker moved", latitude, longitude, "socket latency ms (local fixture):", timing);
  }
  await moveDriver(26.159, 91.739);
  assert.notEqual(await marker.evaluate(el => el.style.transform), initial);
  assert.equal(gatewayReads, readsBeforeGps);

  for (const s of ns.sockets.values()) s.conn.close();
  await page.getByText("Live tracking reconnecting…").waitFor();
  await page.clock.runFor(3_500);
  await wait(() => joins > 1, "rider did not reconnect");
  await wait(async () => !(await page.getByText("Live tracking reconnecting…").count()), "reconnect did not restore current snapshot");
  assert.equal(await marker.count(), 1, "same driver lost their last marker on reconnect");
  await moveDriver(26.162, 91.743);
  assert.equal(statusRequests, 0);
  console.log("GPS from real driver browser", JSON.stringify({inbound: inbound.length, forwarded: forwarded.length, frames: pointFrames.length, requests: statusRequests}));
  // Simulate no sensor callbacks without disabling the rider transport.
  const framesBeforePause = pointFrames.length;
  const priorMarker = await marker.evaluate(el => el.style.transform);
  const joinsBeforePause = joins;
  const beforePause = Date.now();
  await page.getByText("Last known location", {exact:true}).waitFor({timeout:27000});
  assert.equal(pointFrames.length, framesBeforePause, "driver emitted without a browser location callback");
  assert.equal(joins, joinsBeforePause);
  assert.equal(ns.sockets.size, 1);
  assert.equal(await page.getByText("Live tracking reconnecting…").count(), 0);
  assert.equal(await marker.evaluate(el => el.style.transform), priorMarker);
  assert.equal(statusRequests, 0);
  console.log("No driver callbacks for", Date.now()-beforePause, "ms: healthy rider socket, unchanged marker, visible Last known location label and zero status polling.");
  await moveDriver(26.166, 91.747);
  await page.getByText("Last known location", {exact:true}).waitFor({state:"hidden"});
  const art = new Set();
  for (const [input, name, shape] of [["suv", "SUV", "suv"], ["bike", "Motorbike", "bike"], ["scooty", "Scooter", "scooter"], ["auto","Auto-rickshaw","auto"], ["e-rickshaw","Electric rickshaw","erickshaw"], ["mini","Compact car","mini"], ["loading","Cargo truck","truck"], ["car","Car","car"]]) {
    vehicle = { ...vehicle, type: input === "suv" ? "car" : input, vehicleModel: input === "suv" ? "Toyota Innova" : "Fixture model" };
    stream.change({ operationType: "update", documentKey: { _id: trip } });
    await page.getByLabel("Driver location: " + name, {exact:true}).waitFor({state:"attached"});
    const glyph = marker.locator(`[data-vehicle="${shape}"]`);
    const svg = await glyph.innerHTML();
    assert.ok(svg.includes("viewBox"));
    assert.ok(!art.has(svg));
    art.add(svg);
  }
  const heading = await marker.locator("[data-vehicle]").evaluate(el => parseFloat(el.style.getPropertyValue("--vehicle-bearing")));
  assert.ok(Number.isFinite(heading) && Math.abs(heading) > 1, "vehicle should point along movement");
  console.log("Eight distinct vehicle markers verified; marker points along motion");
  assert.equal(statusRequests, 0);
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
  }
} finally {
  await browser?.close();
  await feed.stop();
  await new Promise((done) => io.close(done));
}
