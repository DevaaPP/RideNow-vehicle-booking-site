// Loopback only. Synthetic sessions and API responses, with all remote browser traffic blocked.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { encode } from "next-auth/jwt";
const requireAudit = createRequire(resolve(process.env.AUDIT_DEPS || "/tmp/jaatri-realtime", "package.json"));
const { chromium } = requireAudit("playwright-core");
let axe;
try { axe = requireAudit("axe-core"); } catch { axe = createRequire(import.meta.url)("axe-core"); }
const origin = "http://127.0.0.1:" + (process.env.AUDIT_PORT || "3993");
const id = "507f191e810c19729de860ea";
const salt = "authjs.session-token";
const trip = {
  _id: id, status: "completed", createdAt: "2026-10-01T03:00:00Z", completedAt: "2026-10-01T03:30:00Z",
  pickupAddress: "Fixture Market", dropAddress: "Fixture Station", fare: 250, paymentStatus: "paid",
  vehicle: { vehicleModel: "Fixture sedan", number: "AS 00 XX 0000", type: "car" },
};
const stops = new URLSearchParams({
  pickup: trip.pickupAddress, drop: trip.dropAddress, pickupLat: "26.151", pickupLng: "91.731",
  dropLat: "26.177", dropLng: "91.745", vehicle: "car",
});
const quote = { totalFare: 250, baseFare: 100, distanceKm: 3, timeMinutes: 8, distanceFare: 130, pricePerKm: 13, platformFee: 10, taxRate: 0.05, taxes: 10, surgeAmount: 0 };
const browser = await chromium.launch({ executablePath: process.env.AUDIT_CHROMIUM, args: ["--no-sandbox", "--no-proxy-server", "--disable-gpu"] });
const selection = new RegExp(process.env.AUDIT_FILTER || ".");
const profiles = (process.env.AUDIT_FAST ? [[320, "dark"], [1280, "light"]] : [[320, "light"], [320, "dark"], [1280, "light"], [1280, "dark"]]);
const cases = [
  ...["/", "/explore", "/fleet", "/search?" + stops, "/faq", "/contact", "/grievance", "/safety", "/photo-credits",
    "/privacy", "/terms", "/cookies", "/payment-terms", "/cancellation-refund", "/partner-terms", "/partner/onboard",
    "/track/fixture", "/track/expired"].map(path => ["guest", path]),
  ...["/book?" + stops, "/book", "/checkout?" + stops, "/bookings", "/booking", "/settings", "/profile", "/wallet", "/referral",
    "/group/join", "/group/join?code=FIXTURE", "/audit-page-not-found", "/ride/" + id].map(path => ["user", path]),
  ...["/partner/onboard", "/partner/onboard/vehicle", "/partner/onboard/documents", "/partner/onboard/bank",
    "/partner/bookings", "/partner/wallet", "/partner/pending-requests", "/partner/active-ride", "/video-kyc/fixture"].map(path => ["vendor", path]),
  ...["/admin", "/admin/dashboard", "/admin/pricing", "/admin/students", "/admin/safety", "/admin/withdrawals", "/admin/activity",
    "/admin/vendors/" + id, "/admin/vehicles/" + id].map(path => ["admin", path]),
];
const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22a", "wcag22aa"];

async function session(role, width, theme) {
  const context = await browser.newContext({ viewport: { width, height: 870 }, colorScheme: theme, reducedMotion: "reduce", serviceWorkers: "block" });
  await context.addInitScript(() => {
    sessionStorage.setItem("jaatri_splash_seen", "true");
    localStorage.setItem("ridenow_cookie_consent_v1", "{}");
  });
  const user = { id, _id: id, role, name: "Fixture Account", email: "test@example.invalid", mobileNumber: "9999911111", isMobileVerified: true };
  if (role !== "guest") await context.addCookies([{ name: salt, url: origin, value: await encode({
    salt, secret: "local-fixture-only", token: { ...user, lastRoleCheck: Date.now() },
  }) }]);
  await context.routeWebSocket(/.*/, socket => socket.close());
  await context.route("**/*", async route => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (url.origin !== origin) return route.abort();
    if (!path.startsWith("/api/")) return route.continue();
    const data = {
      "/api/auth/session": role === "guest" ? {} : { user },
      "/api/me": { ...user, user },
      "/api/user/bookings": { bookings: [trip] },
      "/api/partner/bookings": { bookings: [trip] },
      "/api/partner/bookings/pending": { bookings: [] },
      "/api/partner/bookings/counts": { pending: 0, active: 0 },
      "/api/partner/wallet": { balance: 125, transactions: [] },
      "/api/wallet": { balance: 125, transactions: [] },
      "/api/user/family": { success: true, family: null },
      "/api/user/verify-student": { success: false },
      "/api/user/safety-matching": { success: false },
      "/api/booking/active": { booking: null },
      "/api/user/referral": {
        success: true, referralCode: "FIXTURE", shareUrl: origin + "/referral?code=FIXTURE",
        stats: { totalReferrals: 1, successfulReferrals: 0, totalEarnings: 0, rewardPerReferral: 50, refereeDiscount: 30, minFareRequired: 100 },
        monthlyAllowance: { completedThisMonth: 0, maxMonthly: 5, remainingThisMonth: 5 },
        referralsList: [],
      },
      "/api/booking/quote": { success: true, quote: { breakdown: quote, durationMinutes: 8, estimatedRoute: false } },
      ["/api/booking/" + id]: trip,
      ["/api/booking/" + id + "/status"]: { status: trip.status },
      "/api/track/fixture": { success: true, booking: trip },
      "/api/admin/students": { students: [{ _id: id, name: "Fixture Student", studentVerification: { status: "pending", institutionName: "Fixture College" } }] },
      "/api/admin/safety/incidents": { incidents: [{ _id: id, type: "other", severity: "medium", status: "active", incidentId: "INC_FIXTURE", description: "Fixture report" }] },
      "/api/admin/withdrawals": { withdrawals: [] },
      "/api/admin/audit-logs": { logs: [] },
      "/api/admin/vendors/video-kyc/pending": [],
      "/api/admin/dashboard": { stats: { totalVendors: 3, approved: 1, pending: 1, rejected: 1 },
        pendingVendors: [{ _id: id, name: "Fixture Driver", email: "test@example.invalid" }],
        pendingVehicles: [{ _id: id, ownerName: "Fixture Driver", vehicleType: "car" }] },
      "/api/admin/pricing": { success: true, configs: [
        { vehicleType: "car", version: null, baseFare: 70, pricePerKm: 12, pricePerMin: 1, waitingCharge: 2, minFare: 80, maxDistanceKm: 200, taxRate: 0.05 },
      ] },
      ["/api/admin/vendors/" + id]: { vendor: { _id: id, name: "Fixture Driver", email: "test@example.invalid", vendorStatus: "pending" } },
      ["/api/admin/vehicles/" + id]: { vehicle: { _id: id, status: "pending", model: "Fixture sedan", number: "AS 00 XX 0000", type: "car", owner: { name: "Fixture Driver" } } },
    };
    if (path === "/api/track/expired") return route.fulfill({ status: 410, json: {} });
    if (path === "/api/zego/token") return route.fulfill({ status: 404, json: {} });
    return route.fulfill({ json: Object.hasOwn(data, path) ? data[path] : { success: true } });
  });
  return context;
}

async function audit(page) {
  await page.addScriptTag({ content: axe.source });
  return page.evaluate(async tags => {
    const { violations, incomplete } = await window.axe.run({ runOnly: { type: "tag", values: tags } });
    const visible = (element) => element.getClientRects().length && getComputedStyle(element).visibility !== "hidden";
    const width = document.documentElement.clientWidth;
    const overflow = document.documentElement.scrollWidth > width + 1;
    const tooWide = overflow ? [...document.querySelectorAll("h1,main,section,input,button,nav,[role=main]")]
      .filter(node => visible(node) && node.getBoundingClientRect().right > width + 1)
      .slice(0, 6).map(node => [node.tagName, node.getAttribute("class")?.slice(0, 100), node.textContent?.trim().slice(0, 45)]) : [];
    return {
      title: document.title,
      headings: [...document.querySelectorAll("h1")].filter(visible).map(node => node.textContent?.trim()),
      landmarkCount: [...document.querySelectorAll("main,[role=main]")].filter(visible).length,
      overflow, tooWide,
      violations: violations.map(item => [item.id, item.nodes.map(node => [node.target, node.failureSummary])]),
      manual: incomplete.map(item => [item.id, item.nodes.length, item.nodes.map(node => [node.target, node.failureSummary, node.any?.map(check => check.data)])]),
    };
  }, tags);
}

async function scan([role, path, width, theme]) {
  const context = await session(role, width, theme);
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(String(error).slice(0, 350)));
  try {
    const response = await page.goto(origin + path, { waitUntil: "domcontentloaded", timeout: 12000 });
    await page.waitForLoadState("networkidle", { timeout: 2000 }).catch(() => {});
    if (process.env.AUDIT_TEXT_SPACING) {
      await page.addStyleTag({ content: `* { line-height: 1.5 !important; letter-spacing: .12em !important; word-spacing: .16em !important; } p { margin-block-end: 2em !important; }` });
    }
    const detail = await audit(page);
    return { role, path, width, theme, reached: new URL(page.url()).pathname, http: response?.status(), pageErrors, ...detail };
  } catch (error) {
    return { role, path, width, theme, error: String(error).slice(0, 600) };
  } finally { await context.close(); }
}

async function sharedInteractions() {
  for (const width of [320, 1280]) {
    const context = await session("user", width, "light");
    const page = await context.newPage();
    try {
      await page.goto(origin + "/");
      await page.keyboard.press("Tab");
      const skip = page.getByRole("link", { name: "Skip to content" });
      assert.equal(await skip.evaluate(node => document.activeElement === node), true);
      await page.keyboard.press("Enter");
      assert.match(await page.evaluate(() => document.activeElement.tagName), /^(MAIN|H1)$/);
      const account = page.getByRole("button", { name: width < 1024 ? "Open Profile Details" : "Account options" });
      await account.focus();
      await page.keyboard.press("Enter");
      if (width < 1024) {
        const dialog = page.getByRole("dialog", { name: "Account options" });
        await dialog.waitFor();
        assert.equal(await dialog.evaluate(node => node.matches(":modal")), true);
      } else assert.equal(await account.getAttribute("aria-expanded"), "true");
      await page.keyboard.press("Escape");
      assert.equal(await account.evaluate(node => node === document.activeElement), true);
      if (width < 1024) await page.getByRole("button", { name: "Open navigation menu" }).click();
      const appearance = page.getByRole("button", { name: /change appearance/ });
      await appearance.focus();
      const feedbackMs = await appearance.evaluate(button => new Promise((resolve, reject) => {
        const start = performance.now();
        const observer = new MutationObserver(() => {
          if ([...document.querySelectorAll("dialog[open]")].some(dialog => dialog.textContent.includes("Choose appearance"))) {
            observer.disconnect();
            clearTimeout(timeout);
            resolve(performance.now() - start);
          }
        });
        const timeout = setTimeout(() => { observer.disconnect(); reject(new Error("No appearance feedback")); }, 400);
        observer.observe(document.body, { subtree: true, childList: true, attributes: true });
        button.click();
      }));
      assert.ok(feedbackMs < 400, `Appearance required ${feedbackMs}ms for local feedback`);
      const appearanceDialog = page.getByRole("dialog", { name: "Choose appearance" });
      await appearanceDialog.getByRole("button", { name: "Dark" }).click();
      assert.equal(await page.locator("html").evaluate(html => html.classList.contains("dark")), true);
      assert.equal(await appearance.evaluate(node => node === document.activeElement), true);
      if (width < 1024) {
        await page.keyboard.press("Escape");
        assert.equal(await page.getByRole("dialog", { name: "Site navigation" }).count(), 0);
      }
      await page.evaluate(() => sessionStorage.setItem("ridenow_booking_draft", JSON.stringify({ pickup: "Fixture Market" })));
      await page.getByRole("banner").getByRole("link", { name: "Jaatri Home" }).click();
      assert.equal(await page.evaluate(() => JSON.parse(sessionStorage.getItem("ridenow_booking_draft")).pickup), "Fixture Market");
      console.log(JSON.stringify({ sharedInteractions: "passed", width, feedbackMs: Math.round(feedbackMs) }));
    } finally { await context.close(); }
  }
  const guest = await session("guest", 320, "dark");
  try {
    const page = await guest.newPage();
    await page.goto(origin + "/");
    await page.getByRole("contentinfo").getByRole("link", { name: /become a partner/i }).click();
    await page.waitForURL(url => url.pathname === "/partner/onboard");
    await page.getByRole("button", { name: "Sign in to start" }).press("Enter");
    await page.getByRole("dialog", { name: /^sign in$/i }).waitFor();
    console.log(JSON.stringify({ driverRegistrationEntry: "passed", role: "guest" }));
  } finally { await guest.close(); }
}

try {
  if (process.env.AUDIT_SHARED) await sharedInteractions();
  else {
    const jobs = cases.flatMap(([role, path]) => profiles.map(([width, theme]) => [role, path, width, theme])).filter(([role, path]) => selection.test(role + " " + path));
    let i = 0;
    await Promise.all(Array.from({ length: Math.min(5, jobs.length) }, async () => {
      while (i < jobs.length) console.log(JSON.stringify(await scan(jobs[i++])));
    }));
  }
} finally { await browser.close(); }
