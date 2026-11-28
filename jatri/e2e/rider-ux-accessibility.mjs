// Synthetic rider flows only. Intercept APIs and abort all external requests.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { encode } from "next-auth/jwt";

const from = directory => createRequire(resolve(directory, "package.json"));
const { chromium } = from(process.env.AUDIT_DEPS || "/tmp/jaatri-realtime")("playwright-core");
const axe = process.env.AUDIT_AXE_DEPS ? from(process.env.AUDIT_AXE_DEPS)("axe-core") : createRequire(import.meta.url)("axe-core");
const origin = `http://127.0.0.1:${process.env.AUDIT_PORT || "3970"}`;
const browser = await chromium.launch({
  executablePath: process.env.AUDIT_CHROMIUM,
  args: ["--no-sandbox", "--no-proxy-server", "--disable-gpu"],
});
const axeTags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const id = "507f191e810c19729de860ea";
const user = { id: "rider", _id: "rider", role: "user", name: "Fixture Rider", email: "rider@example.invalid", isMobileVerified: true, mobileNumber: "9999911111", createdAt: "2026-01-01" };
const ride = { _id: id, bookingId: id, status: "confirmed", fare: 250, paymentStatus: "cash", user, vehicle: { vehicleModel: "Fixture car" }, pickupAddress: "Fixture market", dropAddress: "Fixture station", pickupLocation: { coordinates: [91.73, 26.15] }, dropLocation: { coordinates: [91.74, 26.16] }, shareToken: "fixture", createdAt: "2026-01-01" };
const violations = [];
try {
  for (const [width, theme] of [[320, "dark"], [1280, "light"]]) {
    const ctx = await browser.newContext({ viewport: { width, height: 820 }, colorScheme: theme, reducedMotion: "reduce", serviceWorkers: "block" });
    await ctx.addInitScript(() => {
      sessionStorage.setItem("jaatri_splash_seen", "true");
      localStorage.setItem("ridenow_cookie_consent_v1", "{}");
    });
    const salt = "authjs.session-token";
    await ctx.addCookies([{ name: salt, url: origin, value: await encode({ salt, secret: "local-fixture-only", token: { ...user, lastRoleCheck: Date.now() } }) }]);
    await ctx.routeWebSocket(/.*/, ws => ws.close());
    let groupWrites = 0, feeChecks = 0, cancelWrites = 0, paymentWrites = 0, trackAttempts = 0;
    await ctx.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      const path = url.pathname;
      if (!path.startsWith("/api/")) return route.continue();
      if (path === "/api/me") return route.fulfill({ json: { ...user, user } });
      if (path === "/api/auth/session") return route.fulfill({ json: { user } });
      if (path === "/api/user/family") return route.fulfill({ json: { success: true, family: null } });
      if (path === "/api/user/verify-student" || path === "/api/user/safety-matching" || path === "/api/user/referral")
        return route.fulfill({ status: 503, json: { success: false } });
      if (path === "/api/wallet") return route.fulfill({ json: { success: true, balance: 250, summary: { totalAdded: 250, totalSpent: 0, transactionCount: 0 }, transactions: [] } });
      if (path.startsWith("/api/wallet/topup")) { paymentWrites++; return route.fulfill({ status: 503, json: { success: false } }); }
      if (path === "/api/booking/group/join") {
        groupWrites++;
        assert.equal(route.request().postDataJSON().inviteCode, "AB12CD");
        if (groupWrites === 1) return route.fulfill({ status: 409, json: { success: false, message: "Try the invite again." } });
        return route.fulfill({ json: { success: true, booking: ride, splitFarePerPerson: 125, memberCount: 2 } });
      }
      if (path === `/api/booking/${id}`) return route.fulfill({ json: ride });
      if (path === `/api/booking/${id}/status`) return route.fulfill({ json: { success: true, status: "confirmed" } });
      if (path === `/api/booking/${id}/cancel`) {
        if (route.request().method() === "POST") { cancelWrites++; return route.fulfill({ status: 503, json: { message: "Test ride not cancelled." } }); }
        feeChecks++;
        if (feeChecks === 1) return route.fulfill({ status: 503, json: { success: false } });
        return route.fulfill({ json: { success: true, feeApplied: false, fee: 0, reason: "Fixture fee: ₹0." } });
      }
      if (path === "/api/track/fixture") {
        trackAttempts++;
        if (trackAttempts === 1) return route.fulfill({ status: 503, json: { success: false } });
        return route.fulfill({ json: { success: true, booking: { ...ride, status: "payment_failed" } } });
      }
      return route.fulfill({ json: { success: false } });
    });
    const page = await ctx.newPage();
    page.setDefaultTimeout(8000);
    async function scan(label) {
      await page.addScriptTag({ content: axe.source });
      const result = await page.evaluate(async tags => {
        const audit = await window.axe.run(document, { runOnly: { type: "tag", values: tags } });
        return { ids: audit.violations.map(issue => [issue.id, issue.nodes.map(node => node.target)]),
          overflow: document.documentElement.scrollWidth > innerWidth };
      }, axeTags);
      if (result.ids.length || result.overflow) violations.push({ width, theme, label, ...result });
    }

    await page.goto(origin + "/group/join?code=ab-12-cd");
    const inviteCode = page.getByLabel("6-character invite code");
    assert.equal(await inviteCode.inputValue(), "AB12CD");
    assert.equal(groupWrites, 0, "opening an invite cannot commit to fare sharing");
    await page.getByRole("button", { name: "Join Ride & Split Fare" }).press("Enter");
    await page.getByRole("alert").getByText("Try the invite again.").waitFor();
    assert.equal(await inviteCode.inputValue(), "AB12CD");
    await scan("group join failure");
    await page.getByRole("button", { name: "Join Ride & Split Fare" }).press("Enter");
    await page.getByRole("heading", { name: "You've Joined the Group!" }).waitFor();
    await page.getByRole("button", { name: "Track Group Ride Live" }).waitFor();
    await scan("group join success");

    await page.goto(origin + "/track/fixture");
    await page.getByRole("heading", { name: "This trip is unavailable" }).waitFor();
    assert.equal(await page.getByRole("main").count(), 1);
    await page.getByRole("button", { name: "Try again" }).press("Enter");
    await page.getByRole("heading", { name: "Payment Failed" }).waitFor();
    await scan("tracking retry and terminal");

    await page.goto(origin + "/wallet");
    const addMoney = page.getByRole("button", { name: /^add money$/i });
    await page.waitForFunction(() => [...document.querySelectorAll("button")].some(button => /^add money$/i.test(button.textContent.trim()) && !button.disabled));
    await addMoney.press("Enter");
    const topUp = page.getByRole("region", { name: /top-up.*wallet|add money to wallet/i });
    await topUp.waitFor();
    const heading = topUp.getByRole("heading");
    assert.equal(await heading.evaluate(el => el === document.activeElement), true);
    await topUp.getByRole("spinbutton", { name: /enter amount/i }).fill("1");
    assert.equal(await topUp.getByRole("button", { name: /proceed to pay|confirm & add money/i }).isDisabled(), true);
    assert.equal(paymentWrites, 0);
    await scan("wallet preparation");
    await topUp.getByRole("button", { name: "Cancel", exact: true }).press("Enter");
    assert.equal(await addMoney.evaluate(el => el === document.activeElement), true);

    await page.goto(origin + "/profile");
    await page.getByLabel("Display Name").waitFor();
    const apply = page.getByRole("button", { name: "Apply for Student Discount" });
    await apply.press("Enter");
    const student = page.getByRole("dialog", { name: /student benefits/i });
    await student.waitFor();
    const choices = student.getByRole("radio");
    await choices.first().focus();
    await page.keyboard.press("ArrowDown");
    assert.equal(await choices.nth(1).isChecked(), true);
    await scan("student verification dialog");
    await page.keyboard.press("Escape");
    await student.waitFor({ state: "hidden" });
    assert.equal(await apply.evaluate(el => el === document.activeElement), true);

    await page.goto(origin + `/ride/${id}`);
    const trigger = page.getByRole("button", { name: "Cancel Ride", exact: true });
    await trigger.press("Enter");
    const cancellation = page.getByRole("dialog", { name: "Cancel Ride" });
    await cancellation.getByText("Cancellation fee unavailable").waitFor();
    assert.equal(await cancellation.getByRole("button", { name: "Confirm Cancellation" }).isDisabled(), true);
    await cancellation.getByRole("button", { name: "Check fee again" }).press("Enter");
    await cancellation.getByText("Fixture fee: ₹0.").waitFor();
    const reasons = cancellation.getByRole("radio");
    await reasons.last().check();
    await cancellation.getByLabel("Additional detail (optional)").fill("Fixture reason");
    await cancellation.getByRole("button", { name: "Confirm Cancellation" }).press("Enter");
    await cancellation.getByRole("alert").getByText("Test ride not cancelled.").waitFor();
    assert.equal(await cancellation.getByLabel("Additional detail (optional)").inputValue(), "Fixture reason");
    assert.equal(cancelWrites, 1);
    await scan("cancellation retry and keyboard");
    await page.keyboard.press("Escape");
    await cancellation.waitFor({ state: "hidden" });
    assert.equal(await trigger.evaluate(el => el === document.activeElement), true);
    console.log(`${width}px ${theme}: explicit group join/recovery, tracking retry, wallet bounds/focus, native student selection and ride cancellation recovery.`);
    await ctx.close();
  }
} finally {
  await browser.close();
  if (violations.length) console.error(JSON.stringify(violations));
}
assert.deepEqual(violations, []);
