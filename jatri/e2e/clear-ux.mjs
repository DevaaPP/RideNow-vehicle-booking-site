// Loopback browser test for rider, driver, and admin UX. All API writes are fixture-only.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { mkdir } from "node:fs/promises";
import { encode } from "next-auth/jwt";

const deps = createRequire(resolve(process.env.AUDIT_DEPS || "/tmp/jaatri-a11y", "package.json"));
const { chromium } = deps("playwright-core");
const axe = createRequire(import.meta.url)("axe-core");
const origin = "http://127.0.0.1:" + (process.env.AUDIT_PORT || "3930");
const salt = "authjs.session-token";
const pathForOffer = (action) => "/api/booking/" + fixtureId + "/" + action;
const fixtureId = "507f191e810c19729de860ea";
const stops = { pickup: "Fixture Market", drop: "Fixture Station", pickupLat: "26.151", pickupLng: "91.731", dropLat: "26.177", dropLng: "91.745" };
const trip = {
  _id: fixtureId, status: "completed", createdAt: "2025-11-01T03:00:00Z", completedAt: "2025-11-01T03:30:00Z",
  pickupAddress: stops.pickup, dropAddress: stops.drop, paymentStatus: "cash", fare: 250,
  vehicle: { vehicleModel: "Fixture sedan", number: "AS 00 XX 0000" },
};
const breakdown = {
  totalFare: 250, baseFare: 100, distanceKm: 3, timeMinutes: 8, distanceFare: 130,
  pricePerKm: 13, platformFee: 10, taxRate: 0.05, taxes: 10, surgeAmount: 0,
};
const browser = await chromium.launch({ executablePath: process.env.AUDIT_CHROMIUM, args: ["--no-sandbox", "--no-proxy-server", "--disable-gpu"] });

async function fixture(role, width, theme) {
  const context = await browser.newContext({ viewport: { width, height: 850 }, colorScheme: theme, reducedMotion: "reduce", serviceWorkers: "block" });
  const user = { id: role, _id: role, name: "Test Account", role, email: "fixture@example.invalid", isMobileVerified: true };
  await context.addCookies([{ name: salt, url: origin, value: await encode({ salt, secret: "local-fixture-only", token: { ...user, lastRoleCheck: Date.now() } }) }]);
  let reportAttempts = 0;
  let offerFixture = false;
  let declineCalls = 0;
  let acceptCalls = 0;
  let finishAccept;
  await context.addInitScript(() => {
    sessionStorage.setItem("jaatri_splash_seen", "true");
    localStorage.setItem("ridenow_cookie_consent_v1", "{}");
  });
  await context.routeWebSocket(/.*/, (ws) => ws.close());
  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (!url.pathname.startsWith("/api/")) return route.continue();
    let json = { success: true };
    if (url.pathname === "/api/auth/session") json = { user };
    if (url.pathname === "/api/user/bookings") json = { bookings: [trip] };
    if (url.pathname === "/api/partner/bookings/pending") json = { bookings: offerFixture ? [{ ...trip, status: "requested" }] : [] };
    if (url.pathname === pathForOffer("accept")) {
      acceptCalls++;
      await new Promise((done) => { finishAccept = done; });
      return route.fulfill({ status: 409, json: { success: false } });
    }
    if (url.pathname === "/api/partner/bookings/dispatch-next") declineCalls++;
    if (url.pathname === "/api/booking/quote") json = { success: true, quote: { breakdown, durationMinutes: 8, estimatedRoute: false } };
    if (url.pathname === "/api/booking/create" || (url.pathname === "/api/booking" && route.request().method() === "POST")) {
      return route.fulfill({ status: 503, json: { success: false, message: "Couldn’t request this ride. Try again." } });
    }
    if (url.pathname === "/api/me") json = { ...user, user };
    if (url.pathname === "/api/admin/safety/incidents") json = { incidents: [{ _id: "fixture", type: "other", severity: "medium", status: "active", incidentId: "INC_FIXTURE", description: "Test report" }] };
    if (url.pathname === "/api/safety/incident") {
      reportAttempts++;
      const payload = route.request().postDataJSON();
      assert.equal(payload.bookingId, fixtureId);
      assert.equal(payload.description, "I left a blue bag on the back seat.");
      if (reportAttempts === 1) return route.fulfill({ status: 503, json: { success: false } });
      json = { success: true, incidentId: "INC_TEST_123" };
    }
    return route.fulfill({ json });
  });
  const page = await context.newPage();
  return {
    context, page,
    withOffer: () => { offerFixture = true; },
    respond: () => finishAccept?.(),
    offerRequests: () => ({ acceptCalls, declineCalls }),
  };
}

async function target(locator) {
  await locator.waitFor({ timeout: 10_000 });
  const rect = await locator.evaluate((node) => ({ height: node.offsetHeight, width: node.offsetWidth, text: node.textContent }));
  assert.ok(rect.height >= 44 && rect.width >= 44, "expected a 44×44 CSS px control: " + JSON.stringify(rect));
}
const screenshotDir = process.env.UX_SCREENSHOTS;
if (screenshotDir) await mkdir(screenshotDir, { recursive: true });
async function capture(page, name) {
  if (screenshotDir) await page.screenshot({ path: resolve(screenshotDir, name + ".png"), animations: "disabled" });
}

const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
async function audit(page, selector) {
  await page.addScriptTag({ content: axe.source });
  const result = await page.evaluate(async ({ selector, tags }) => {
    const { violations } = await window.axe.run(selector, { runOnly: { type: "tag", values: tags } });
    return { overflow: document.documentElement.scrollWidth > innerWidth, violations: violations.map((v) => [v.id, v.nodes.map((n) => [n.target, n.failureSummary])]) };
  }, { selector, tags });
  assert.equal(result.overflow, false);
  return result.violations;
}

try {
  for (const [width, theme] of [[360, "dark"], [1280, "light"]]) {
    const { context, page } = await fixture("user", width, theme);
    const observations = {};
    await page.goto(origin + "/settings");
    const settings = page.getByRole("region", { name: "Saved places", exact: true });
    await settings.getByRole("button", { name: /^Home/ }).click();
    const dialog = page.getByRole("dialog", { name: "Home address" });
    await target(dialog.getByRole("button", { name: "Save address" }));
    await dialog.getByLabel("Address or landmark").fill("Fixture Home, Guwahati");
    await dialog.getByLabel("Address or landmark").press("Enter");
    await page.getByRole("status").filter({ hasText: "Home address saved on this device." }).waitFor();
    assert.equal(await page.evaluate(() => localStorage.getItem("jaatri_home_address")), "Fixture Home, Guwahati");
    observations.settings = await audit(page, "main");

    await page.goto(origin);
    await page.getByRole("group", { name: "Quick destinations" }).getByRole("button", { name: "Home", exact: true }).click();
    await page.waitForURL((u) => u.pathname === "/book" && u.searchParams.get("drop") === "Fixture Home, Guwahati");

    await page.goto(origin + "/book?" + new URLSearchParams(stops));
    const plan = page.getByRole("list", { name: "Booking progress" });
    await plan.locator('[aria-current="step"]').waitFor();
    assert.match(await plan.locator('[aria-current="step"]').innerText(), /Plan trip/);
    const contact = page.getByRole("textbox", { name: "Contact number" });
    await contact.fill("+91 99999 11111");
    assert.equal(await contact.inputValue(), "9999911111");
    const prefs = page.locator("summary:visible").filter({ hasText: "Ride preferences" });
    await target(prefs);
    await prefs.focus();
    await prefs.press("Space");
    assert.equal(await prefs.evaluate((n) => n.parentElement.open), true);
    observations.book = await audit(page, "main");

    await page.goto(origin + "/checkout?" + new URLSearchParams({ ...stops, vehicle: "car" }));
    const review = page.getByRole("list", { name: "Booking progress" }).locator('[aria-current="step"]');
    await review.waitFor();
    assert.match(await review.innerText(), /Review ride/);
    const fare = page.locator("summary:visible").filter({ hasText: "Fare breakdown" });
    await target(fare);
    assert.equal(await fare.evaluate((n) => n.parentElement.open), false);
    await fare.focus();
    await fare.press("Space");
    await page.getByText("Final Fare", { exact: true }).waitFor();
    observations.checkout = await audit(page, "main");
    await fare.press("Space");
    await target(page.getByRole("button", { name: /^Request .*₹/ }));
    await capture(page, "checkout-" + width);

    await page.goto(origin + "/wallet");
    const add = page.getByRole("button", { name: /^add money$/i });
    await target(add);
    await add.click();
    await page.getByLabel(/enter amount/i).fill("5");
    assert.equal(await page.getByRole("button", { name: /Confirm & Add Money|Proceed to Pay/i }).isDisabled(), true);
    await page.getByLabel(/enter amount/i).fill("200");
    await target(page.getByRole("button", { name: /Confirm & Add Money|Proceed to Pay/i }));
    assert.equal(await page.getByRole("button", { name: /Confirm & Add Money|Proceed to Pay/i }).isEnabled(), true);
    await page.getByRole("button", { name: "Close add money" }).click();

    await page.goto(origin + "/bookings");
    await page.getByRole("button", { name: "View trip" }).click();
    await target(page.getByRole("button", { name: "Report a trip issue" }));
    await page.getByRole("button", { name: "Report a trip issue" }).click();
    const report = page.getByRole("dialog", { name: "Report a trip issue" });
    await report.getByLabel("What happened?").selectOption("other");
    await report.getByLabel("Describe the issue").fill("I left a blue bag on the back seat.");
    await target(report.getByRole("button", { name: "Submit report" }));
    await report.getByRole("button", { name: "Submit report" }).click();
    await report.getByRole("alert").waitFor();
    assert.equal(await report.getByLabel("Describe the issue").inputValue(), "I left a blue bag on the back seat.");
    await report.getByRole("button", { name: "Try again" }).click();
    await report.getByText("INC_TEST_123", { exact: false }).waitFor();
    assert.equal(await page.evaluate(() => document.activeElement?.textContent), "Report recorded");
    observations.report = await audit(page, "dialog[open]");
    await capture(page, "report-" + width);
    await report.getByRole("button", { name: "Done" }).click();
    assert.equal(await page.getByRole("button", { name: "Report a trip issue" }).evaluate((n) => n === document.activeElement), true);
    console.log(JSON.stringify({ width, theme, rider: "passed", axe: observations }));
    await context.close();
  }

  const driver = await fixture("vendor", 360, "dark");
  await driver.page.goto(origin + "/partner/onboard/vehicle");
  await driver.page.getByRole("list", { name: "Driver setup progress" }).locator('[aria-current="step"]').waitFor();
  await target(driver.page.getByRole("button", { name: /continue to documents/i }));
  console.log("Driver setup: progress and primary action verified.");
  driver.withOffer();
  await driver.page.clock.install();
  await driver.page.goto(origin + "/partner/pending-requests");
  const offer = driver.page.getByRole("dialog", { name: "Incoming ride offer" });
  await offer.waitFor();
  await target(offer.getByRole("button", { name: "Accept ride" }));
  await driver.page.clock.fastForward(43_000);
  await offer.getByRole("button", { name: "Accept ride" }).click();
  await offer.getByText("Accepting…", { exact: true }).waitFor({ timeout: 8_000 });
  await driver.page.clock.fastForward(3_100);
  assert.deepEqual(driver.offerRequests(), { acceptCalls: 1, declineCalls: 0 });
  assert.equal(new URL(driver.page.url()).pathname, "/partner/pending-requests");
  driver.respond();
  await offer.getByRole("alert").filter({ hasText: "Couldn’t confirm acceptance." }).waitFor({ timeout: 8_000 });
  await offer.getByRole("link", { name: "Check active ride" }).waitFor();
  console.log("Driver offer: pending state survives countdown and rejection without auto-decline or navigation.");
  await driver.context.close();

  const admin = await fixture("admin", 1280, "light");
  await admin.page.goto(origin + "/admin/safety");
  await admin.page.getByRole("status").filter({ hasText: "1 record shown" }).waitFor();
  await admin.page.getByRole("button", { name: "Mark investigating" }).click();
  const confirmation = admin.page.getByRole("dialog");
  await confirmation.getByText("Enter at least 8 characters.").waitFor();
  assert.equal(await confirmation.getByRole("button", { name: "Mark investigating" }).isDisabled(), true);
  await admin.page.keyboard.press("Escape");
  await confirmation.waitFor({ state: "hidden" });
  console.log("Admin queue: populated result count, reason guidance, and safe cancel verified.");
  await admin.context.close();
} finally {
  await browser.close();
}
