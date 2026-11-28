// Loopback only: real Socket.IO transport, isolated HTTP fixtures. Never creates a live ride.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { encode } from "next-auth/jwt";

const deps = createRequire(resolve(process.env.AUDIT_DEPS || "/tmp/jaatri-realtime", "package.json"));
const { chromium } = deps("playwright-core");
const { Server } = deps("socket.io");
const origin = "http://127.0.0.1:3940";
const gateway = "ws://127.0.0.1:3941";
const server = createServer();
const io = new Server(server, { transports: ["websocket"] });
const first = "507f191e810c19729de860ea";
const second = "507f191e810c19729de860eb";
const unrelated = "507f191e810c19729de860ec";
io.on("connection", (socket) => {
  socket.on("authenticate", (_, ack) => { if (typeof ack === "function") ack({ success: true }); });
  socket.on("join-booking", ({ bookingId }) => socket.join("booking-" + bookingId));
  socket.on("leave-booking", (bookingId) => socket.leave("booking-" + bookingId));
});
await new Promise((done) => server.listen(3941, "127.0.0.1", done));

const user = { _id: "fixture-rider", id: "fixture-rider", role: "user", mobileNumber: "9999911111", isMobileVerified: true };
const query = { pickup: "Test market", drop: "Test station", pickupLat: "26.151", pickupLng: "91.731", dropLat: "26.177", dropLng: "91.745", vehicle: "car" };
const active = (id, status = "requested") => ({ _id: id, status, fare: 250, pickupAddress: query.pickup, dropAddress: query.drop });
const bookingPath = (id, operation) => "/api/booking/" + id + "/" + operation;
const quote = { breakdown: { totalFare: 250, baseFare: 100, distanceFare: 130, distanceKm: 3, pricePerKm: 13, platformFee: 10, taxes: 10, timeMinutes: 8, surgeAmount: 0, taxRate: 0.05 }, durationMinutes: 8 };
const pause = (ms) => new Promise((done) => setTimeout(done, ms));
async function waitFor(condition, message) {
  for (let i = 0; i < 150; i++) { if (await condition()) return; await pause(65); }
  assert.fail(message);
}

let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.AUDIT_CHROMIUM, args: ["--no-sandbox", "--no-proxy-server", "--disable-gpu"] });
  const context = await browser.newContext({ viewport: { width: 390, height: 780 }, serviceWorkers: "block", reducedMotion: "reduce" });
  const salt = "authjs.session-token";
  await context.addCookies([{ name: salt, url: origin, value: await encode({
    salt, secret: "local-fixture-only", token: { ...user, email: "rider@example.invalid", lastRoleCheck: Date.now() },
  }) }]);
  await context.addInitScript(() => localStorage.setItem("ridenow_cookie_consent_v1", "{}"));
  await context.routeWebSocket(/.*/, (ws) => {
    const url = new URL(ws.url());
    if (url.origin === gateway || (url.host === new URL(origin).host && url.pathname.startsWith("/_next/"))) ws.connectToServer();
    else ws.close();
  });

  let creates = 0;
  let bootstrapReads = 0;
  let statusReads = 0;
  let observedTimeouts = 0;
  let cancelCalls = 0;
  let attemptDeadline = Date.now() + 60_000;
  let firstKey;
  let finishRestore;
  let finishStaleRead;
  let holdNextRead = false;
  let phase = "requested";
  await context.route("**/*", async (route) => {
    const u = new URL(route.request().url());
    if (u.origin !== origin) return route.abort();
    if (!u.pathname.startsWith("/api/")) return route.continue();
    let json = {};
    if (u.pathname === "/api/me") json = user;
    if (u.pathname === "/api/auth/session") json = { user };
    if (u.pathname === "/api/socket/token") json = { success: true, token: "fixture-token", userId: user.id };
    if (u.pathname === "/api/booking/quote") json = { success: true, quote };
    if (u.pathname === "/api/booking/my-active") {
      bootstrapReads++;
      await new Promise((done) => { finishRestore = done; });
      json = { booking: active(unrelated, "confirmed") };
    }
    if (u.pathname === "/api/booking/create") {
      creates++;
      const key = route.request().headers()["idempotency-key"];
      assert.ok(key && key.length > 10);
      if (creates === 1) {
        firstKey = key;
        return route.fulfill({ status: 503, json: { success: false, message: "Test retry" } });
      }
      if (creates === 2) assert.equal(key, firstKey);
      if (creates === 3) assert.notEqual(key, firstKey);
      json = { success: true, booking: active(creates === 2 ? first : second) };
    }
    if (u.pathname === bookingPath(first, "status") || u.pathname === bookingPath(second, "status")) {
      statusReads++;
      json = { status: phase, fare: 250, driver: { _id: "test-driver" }, currentDriverIndex: 0, updatedAt: new Date().toISOString(), timestamp: Date.now(), dispatchAttemptDeadline: attemptDeadline };
      if (holdNextRead) {
        holdNextRead = false;
        await new Promise((done) => { finishStaleRead = done; });
      }
    }
    if (u.pathname === bookingPath(first, "cancel")) {
      cancelCalls++;
      phase = "cancelled";
      json = { success: true };
    }
    if (u.pathname.endsWith("/timeout")) {
      observedTimeouts++;
      assert.equal(route.request().postDataJSON().dispatchAttemptDeadline, attemptDeadline);
      json = { success: true, status: "requested", currentDriverIndex: 0 };
    }
    return route.fulfill({ json }).catch(() => {});
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => console.error("Fixture browser:", error.message));
  await page.goto(origin + "/checkout?" + new URLSearchParams(query));
  const request = page.getByRole("button", { name: /^Request .*₹/ });
  const searching = page.getByRole("heading", { name: "Looking for a driver" });
  try {
    await waitFor(() => Boolean(finishRestore), "initial recovery was not requested");
  } catch (error) {
    console.error(new URL(page.url()).pathname, (await page.locator("body").innerText()).slice(0, 300));
    throw error;
  }
  await request.click();
  await page.getByRole("alert").filter({ hasText: "Test retry" }).waitFor();
  await request.click();
  await searching.waitFor();
  await waitFor(() => Boolean(io.sockets.adapter.rooms.get("booking-" + first)?.size), "booking socket room not reached");
  finishRestore();
  await pause(120);
  assert.equal(new URL(page.url()).pathname, "/checkout");
  assert.equal(await searching.count(), 1);
  const callsBeforeUnrelated = statusReads;
  io.emit("booking-updated", { bookingId: unrelated, status: "confirmed" });
  await pause(175);
  assert.ok(statusReads <= callsBeforeUnrelated + 1, "unexpected burst of snapshots for an unrelated booking");
  assert.equal(new URL(page.url()).pathname, "/checkout");

  phase = "auto_rematching";
  io.to("booking-" + first).emit("booking-updated", { bookingId: first, status: "cancelled" });
  await page.getByRole("heading", { name: "Looking for another driver" }).waitFor();
  assert.equal(await page.getByRole("heading", { name: "Booking Cancelled" }).count(), 0);
  phase = "requested";
  attemptDeadline = Date.now() + 1_600;
  io.to("booking-" + first).emit("auto-rematch-success", { bookingId: first, status: "requested" });
  await searching.waitFor();

  // Same driver attempt gets at most one timeout even after repeated hints.
  await waitFor(() => observedTimeouts === 1, "dispatch did not advance at the attempt deadline");
  io.to("booking-" + first).emit("booking-updated", { bookingId: first, status: "requested" });
  await pause(2_500);
  assert.equal(observedTimeouts, 1, "duplicate dispatch timeout for the same attempt");

  holdNextRead = true;
  io.to("booking-" + first).emit("booking-updated", { bookingId: first, status: "requested" });
  await waitFor(() => Boolean(finishStaleRead), "did not hold a stale snapshot");
  await page.getByRole("button", { name: "Cancel Search" }).click();
  await waitFor(() => cancelCalls === 1, "checkout did not submit the cancellation request");
  await page.getByRole("heading", { name: "Booking Cancelled" }).waitFor();
  finishStaleRead();
  io.emit("booking-updated", { bookingId: first, status: "confirmed" });
  await pause(175);
  assert.equal(await page.getByRole("heading", { name: "Booking Cancelled" }).count(), 1);
  assert.equal(new URL(page.url()).pathname, "/checkout");
  assert.equal(bootstrapReads, 1);

  await page.getByRole("button", { name: "Book Again" }).click();
  phase = "requested";
  attemptDeadline = Date.now() + 60_000;
  await request.click();
  await searching.waitFor();
  await waitFor(() => Boolean(io.sockets.adapter.rooms.get("booking-" + second)?.size), "new booking socket room not reached");
  phase = "awaiting_payment";
  io.to("booking-" + second).emit("booking-updated", { bookingId: second, status: "awaiting_payment" });
  await page.getByText(/payment method/i).first().waitFor({ timeout: 8_000 });
  phase = "confirmed";
  io.to("booking-" + second).emit("booking-updated", { bookingId: second, status: "confirmed" });
  await page.waitForURL((u) => u.pathname === "/ride/" + second);
  assert.equal(creates, 3);
  console.log("Checkout: same-key retry, delayed restore and other-booking isolation, rematch without false cancellation, one timeout per attempt, sticky cancellation, new booking payment/acceptance verified.");
} finally {
  await browser?.close();
  await new Promise((done) => io.close(done));
}
