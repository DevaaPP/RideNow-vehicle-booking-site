// Loopback-only test using the actual Auth.js cookie and sign-out endpoint.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { encode } from "next-auth/jwt";

const origin = new URL(process.env.SIGNOUT_TEST_ORIGIN ?? "http://127.0.0.1:3968").origin;
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
const { chromium } = createRequire(resolve(process.env.AUDIT_DEPS || "/tmp/jaatri-dialog-test", "package.json"))("playwright-core");
const browser = await chromium.launch({ executablePath: process.env.AUDIT_CHROMIUM, args: ["--no-sandbox", "--no-proxy-server", "--disable-gpu"] });
const salt = "authjs.session-token";
const user = { id: "507f191e810c19729de860ea", _id: "507f191e810c19729de860ea", role: "user", name: "Fixture Rider",
  email: "fixture@example.invalid", mobileNumber: "9999911111", isMobileVerified: true };
const pause = (ms) => new Promise(resolve => setTimeout(resolve, ms));

async function test(width, height, mode) {
  const context = await browser.newContext({ viewport: { width, height }, colorScheme: width < 768 ? "dark" : "light", reducedMotion: "reduce", serviceWorkers: "block" });
  const value = await encode({ salt, secret: "local-fixture-only", token: { ...user, lastRoleCheck: Date.now() } });
  await context.addCookies([{ name: salt, url: origin, value }]);
  await context.addInitScript(() => localStorage.setItem("ridenow_cookie_consent_v1", "{}"));
  await context.routeWebSocket(/.*/, ws => ws.close());
  let started = 0;
  let cookieActions = [];
  let resolveStart;
  let requestStarted = new Promise(resolve => { resolveStart = resolve; });
  context.on("response", async res => {
    if (new URL(res.url()).pathname !== "/api/auth/signout") return;
    const h = await res.headersArray().catch(() => []);
    cookieActions = h.filter(a => a.name.toLowerCase() === "set-cookie" && a.value.startsWith(salt + "="))
      .map(a => a.value.startsWith(salt + "=;") ? "clear" : "set");
  });
  await context.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/api/auth/signout") {
      started++;
      resolveStart();
      if (mode === "retry" && started === 1) return route.fulfill({ status: 503, json: { url: origin } });
      await pause(1550);
      return route.continue().catch(() => {});
    }
    if (url.pathname.startsWith("/api/auth/") || url.pathname.startsWith("/api/admin/")) return route.continue();
    if (url.pathname === "/api/me") return route.fulfill({ json: { user, ...user } });
    if (url.pathname.startsWith("/api/")) return route.fulfill({ json: {} });
    return route.continue();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  await page.goto(origin + "/settings");
  const button = page.getByRole("button", { name: /^sign out$/i });
  await button.waitFor();
  await page.evaluate(() => sessionStorage.setItem("ridenow_booking_draft", "fixture-only"));
  assert.equal((await context.request.get(origin + "/api/admin/audit-logs")).status(), 403);
  await button.click();
  await requestStarted;
  if (mode === "baseline") {
    await page.waitForURL(origin + "/");
    const session = await (await context.request.get(origin + "/api/auth/session")).json();
    assert.equal(session.user?.id, user.id, "baseline retains the session after an early redirect");
    console.log(JSON.stringify({ baseline: true, restartedAtHomeStillSignedIn: true }));
    await context.close();
    return;
  }
  if (mode === "retry") {
    await page.getByRole("alert").filter({ hasText: "Couldn’t confirm sign-out" }).waitFor();
    assert.ok(page.url().endsWith("/settings"));
    assert.equal(await page.evaluate(() => sessionStorage.getItem("ridenow_booking_draft")), "fixture-only");
    assert.equal(await button.isEnabled(), true);
    requestStarted = new Promise(resolve => { resolveStart = resolve; });
    await button.click();
    await requestStarted;
  } else {
    await pause(950);
    assert.ok(page.url().endsWith("/settings"), "do not leave before the delayed sign-out");
    assert.equal(await page.getByRole("button", { name: /signing out/i }).isDisabled(), true);
    assert.equal(started, 1);
  }
  await page.waitForURL(origin + "/");
  const session = await (await context.request.get(origin + "/api/auth/session")).json();
  assert.deepEqual(session, null);
  assert.equal((await context.cookies()).some(c => c.name === salt), false);
  assert.deepEqual(cookieActions, ["clear"]);
  assert.equal(await page.evaluate(() => sessionStorage.getItem("ridenow_booking_draft")), null);
  assert.equal((await context.request.get(origin + "/api/admin/audit-logs")).status(), 401);
  assert.equal(started, mode === "retry" ? 2 : 1);
  console.log(JSON.stringify({ width, mode, signOutPosts: started, sessionCleared: true, cookieActions, protectedRouteAfter: 401 }));
  await context.close();
}

try {
  if (process.env.SIGNOUT_EXPECT_OLD_FAILURE === "true") await test(1280, 800, "baseline");
  else { await test(1280, 800, "once"); await test(390, 780, "retry"); }
} finally { await browser.close(); }
