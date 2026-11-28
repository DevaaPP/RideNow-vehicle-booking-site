// Local browser fixture. Every API and cross-origin request is intercepted; never contact production.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { encode } from "next-auth/jwt";

const deps = createRequire(resolve(process.env.AUDIT_DEPS || "/tmp/jaatri-realtime", "package.json"));
const { chromium } = deps("playwright-core");
const axe = createRequire(import.meta.url)("axe-core");
const origin = "http://127.0.0.1:" + (process.env.AUDIT_PORT || "3970");
const browser = await chromium.launch({ executablePath: process.env.AUDIT_CHROMIUM, args: ["--no-sandbox", "--no-proxy-server", "--disable-gpu"] });
const baseRates = { baseFare: 100, pricePerKm: 15, platformFee: 10, taxRate: 0.05, multiplier: 1, minDistance: 0, maxDistance: 150 };
const version = "2026-11-28T05:30:00.000Z";
const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const admin = { id: "admin", _id: "admin", role: "admin", name: "Fixture Operator" };
const fixtureVendor = { _id: "vendor", name: "Fixture Vendor", email: "vendor@example.invalid" };

function pageUrl(path) { return origin + path; }

async function axeCheck(page, name) {
  if (!await page.evaluate(() => Boolean(window.axe))) await page.addScriptTag({ content: axe.source });
  const result = await page.evaluate(async(values) => {
    // Scan the next painted state after keyboard/click toggles, not the previous disabled state.
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    return (await window.axe.run(document, { runOnly: { type: "tag", values } })).violations
      .map(v => ({ id: v.id, targets: v.nodes.map(n => [n.target, n.failureSummary]) }));
  }, tags);
  assert.deepEqual(result, [], name + " axe results");
}

async function noOverflow(page, name) {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, name + " fits viewport");
}

try {
  for (const [width, theme] of [[320, "dark"], [1280, "light"]]) {
    const context = await browser.newContext({ viewport: { width, height: 780 }, colorScheme: theme, reducedMotion: "reduce", serviceWorkers: "block" });
    const salt = "authjs.session-token";
    await context.addCookies([{ name: salt, url: origin,
      value: await encode({ salt, secret: "local-fixture-only", token: { ...admin, lastRoleCheck: Date.now() } }),
    }]);
    await context.addInitScript(() => {
      sessionStorage.setItem("jaatri_splash_seen", "true");
      localStorage.setItem("ridenow_cookie_consent_v1", "{}");
    });
    await context.routeWebSocket(/.*/, ws => ws.close());
    let kycLoads = 0, pricingWrites = 0, pricingLatest = false, studentWrites = 0, vehicleReads = 0, vehicleWrites = 0, verified = false;
    const unexpected = [];
    await context.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      const { pathname } = url;
      if (!pathname.startsWith("/api/")) return route.continue();
      const method = route.request().method();
      const reply = (json, status = 200) => route.fulfill({ status, json });
      if (pathname === "/api/auth/session") return reply({ user: admin });
      if (pathname === "/api/me") return reply({ ...admin, user: admin });
      if (pathname === "/api/admin/dashboard") return reply({
        stats: { totalVendors: 1, approved: 0, rejected: 0, pending: 1 }, pendingVendors: [fixtureVendor],
        pendingVehicles: [{ _id: "vehicle", ownerName: "Fixture Vehicle Owner", vehicleType: "car" }],
      });
      if (pathname === "/api/admin/vendors/video-kyc/pending") return ++kycLoads === 1
        ? reply({ message: "Fixture KYC unavailable" }, 503)
        : reply([{ ...fixtureVendor, videoKycStatus: "pending" }]);
      if (pathname === "/api/admin/earnings") return reply({ earnings: [{ date: "22 Nov", earnings: 250 }] });
      if (pathname === "/api/admin/pricing" && method === "GET") return reply({ configs: [
        { ...baseRates, vehicleType: "car", baseFare: pricingLatest ? 102 : 100, version: pricingLatest ? version : null },
        { ...baseRates, vehicleType: "auto", version: null },
      ] });
      if (pathname === "/api/admin/pricing" && method === "POST") {
        const payload = route.request().postDataJSON();
        pricingWrites++;
        if (pricingWrites === 1) {
          assert.equal(payload.version, null);
          pricingLatest = true;
          return reply({ message: "Fixture conflict" }, 409);
        }
        assert.deepEqual(payload, { vehicleType: "car", version, reason: "Fixture audit entry", changes: { baseFare: 105 } });
        return reply({ config: { ...baseRates, vehicleType: "car", version, baseFare: 105 }, auditRecorded: true });
      }
      if (pathname === "/api/admin/students" && method === "GET") return reply({ students: verified ? [] : [
        { _id: "student", name: "Fixture Student", studentVerification: { studentName: "Fixture Student", status: "pending", institutionName: "Fixture School" } },
      ] });
      if (pathname === "/api/admin/students/student/approve" && method === "POST") {
        assert.deepEqual(route.request().postDataJSON(), { reason: "Fixture enrollment record" });
        if (++studentWrites === 1) {
          await new Promise(resolve => setTimeout(resolve, 700));
          return reply({ message: "Fixture save failed. Try again." }, 503);
        }
        verified = true;
        return reply({ success: true, auditRecorded: true });
      }
      if (pathname === "/api/admin/vendors/vendor" && method === "GET") return reply({ vendor: {
        ...fixtureVendor, vendorStatus: "pending", driverVerificationStatus: { identity: "verified", address: "rejected" },
        safetyMatching: { driverCategory: "woman", driverVerificationStatus: "pending" },
      } });
      if (pathname === "/api/admin/vehicles/vehicle" && method === "GET") return ++vehicleReads === 1
        ? reply({ message: "Fixture record unavailable" }, 503)
        : reply({ vehicle: { model: "Fixture Car", number: "AS 00 ZZ 0010", status: "pending", type: "car" } });
      if (pathname === "/api/vehicles/pricing") return reply({ success: true, rates: {} });
      if (pathname === "/api/admin/vehicles/vehicle/reject" && method === "POST") {
        assert.deepEqual(route.request().postDataJSON(), { reason: "Fixture photo unreadable" });
        return ++vehicleWrites === 1 ? reply({ message: "Fixture rejection failed. Try again." }, 503) : reply({ message: "Vehicle pricing rejected" });
      }
      if (method !== "GET") unexpected.push([method, pathname]);
      return reply({ success: true });
    });
    try {
      const page = await context.newPage();
      await page.goto(pageUrl("/admin/dashboard"));
      const overview = page.getByRole("heading", { level: 1, name: "Operations dashboard" });
      await overview.waitFor();
      await page.keyboard.press("Tab");
      const skip = page.getByRole("link", { name: "Skip to content", exact: true });
      assert.equal(await skip.evaluate(el => el === document.activeElement), true);
      await page.keyboard.press("Enter");
      assert.equal(await page.getByRole("main").evaluate(el => el === document.activeElement), true);
      await page.getByRole("alert").filter({ hasText: "Couldn’t refresh video verification." }).waitFor();
      await page.getByRole("button", { name: "Vendors", exact: true }).click();
      await page.getByRole("link", { name: "Review Fixture Vendor" }).waitFor();
      assert.equal(await page.getByRole("link", { name: "Fixture Vendor" }).count(), 1, "one review link per row");
      await page.getByRole("button", { name: "Refresh queues" }).click();
      await page.getByRole("button", { name: "Video KYC", exact: true }).click();
      await page.getByRole("button", { name: "Start KYC for Fixture Vendor" }).waitFor();
      await noOverflow(page, "Overview");
      await axeCheck(page, "Dashboard queues");

      await page.getByRole("navigation", { name: "Admin sections" }).getByRole("link", { name: "Fare rules" }).click();
      await page.waitForURL("**/admin/pricing");
      const fare = page.getByRole("spinbutton", { name: "Base fare (₹)" });
      const classes = page.getByLabel("Vehicle class");
      await fare.fill("105");
      await classes.selectOption("auto");
      assert.equal(await fare.inputValue(), "100");
      await classes.selectOption("car");
      assert.equal(await fare.inputValue(), "105");
      const review = page.getByRole("button", { name: "Review changes" });
      await review.focus();
      await page.keyboard.press("Enter");
      let dialog = page.getByRole("dialog", { name: "Review Car fare changes" });
      await dialog.waitFor();
      let reason = dialog.getByRole("textbox", { name: "Reason for the audit log" });
      assert.match(await reason.getAttribute("aria-describedby"), /hint$/);
      assert.equal(await dialog.getByRole("button", { name: "Save rates" }).isDisabled(), true);
      await reason.fill("Fixture audit entry");
      await axeCheck(page, "Fare review dialog");
      await dialog.getByRole("button", { name: "Save rates" }).click();
      await dialog.getByRole("alert").filter({ hasText: "Someone changed the published rates." }).waitFor();
      await dialog.getByRole("button", { name: "Reload latest rates" }).click();
      await dialog.waitFor({ state: "hidden" });
      await page.getByRole("status").filter({ hasText: "Current rates loaded." }).waitFor();
      assert.equal(await fare.inputValue(), "105");
      await review.click();
      await dialog.getByText("Base fare (₹): 102 → 105").waitFor();
      assert.equal(await reason.inputValue(), "Fixture audit entry");
      await dialog.getByRole("button", { name: "Save rates" }).click();
      await page.getByRole("status").filter({ hasText: "Fare rules saved and recorded" }).waitFor();
      await noOverflow(page, "Fare rules");

      await page.getByRole("navigation", { name: "Admin sections" }).getByRole("link", { name: "Student reviews" }).click();
      await page.getByRole("button", { name: "Approve Fixture Student" }).click();
      dialog = page.getByRole("dialog", { name: "Approve Fixture Student" });
      await dialog.waitFor();
      reason = dialog.getByRole("textbox", { name: /Reason for this decision/ });
      await reason.fill("Fixture enrollment record");
      const approve = dialog.getByRole("button", { name: "Approve application" });
      assert.equal(await approve.isDisabled(), true);
      const check = dialog.getByRole("checkbox", { name: "I reviewed the enrollment evidence." });
      await check.focus();
      await page.keyboard.press("Space");
      assert.equal(await check.isChecked(), true);
      await axeCheck(page, "Student approval dialog");
      await approve.evaluate(button => {
        button.addEventListener("click", () => {
          const start = performance.now();
          const dialog = button.closest("dialog");
          const observer = new MutationObserver(() => {
            if (dialog.querySelector('[role="status"]')?.textContent?.includes("Saving")) {
              window.__adminFeedbackMs = performance.now() - start;
              observer.disconnect();
            }
          });
          observer.observe(dialog, { childList: true, characterData: true, subtree: true });
        }, { once: true });
      });
      await approve.click();
      await dialog.getByRole("alert").filter({ hasText: "Fixture save failed." }).waitFor();
      const feedbackMs = await page.evaluate(() => window.__adminFeedbackMs);
      assert.ok(Number.isFinite(feedbackMs) && feedbackMs < 400, "pending feedback appears within 400ms");
      assert.equal(await reason.inputValue(), "Fixture enrollment record");
      await approve.click();
      await page.getByRole("status").filter({ hasText: "Decision saved and recorded" }).waitFor();
      await page.getByText("No records match this filter.").waitFor();

      await page.goto(pageUrl("/admin/vendors/vendor"));
      await page.getByRole("heading", { level: 1, name: "Fixture Vendor" }).waitFor();
      await page.getByText("2 of 7 reviewed").waitFor();
      await noOverflow(page, "Vendor review");
      await axeCheck(page, "Vendor review");
      const verify = page.getByRole("button", { name: "Approve as Verified Woman Driver" });
      await verify.focus();
      await page.keyboard.press("Enter");
      const verifyDialog = page.getByRole("dialog", { name: "Approve woman driver status?" });
      await verifyDialog.waitFor();
      await page.keyboard.press("Escape");
      await verifyDialog.waitFor({ state: "hidden" });
      assert.equal(await verify.evaluate(el => el === document.activeElement), true);

      await page.goto(pageUrl("/admin/vehicles/vehicle"));
      await page.getByRole("alert").filter({ hasText: "This vehicle record couldn’t be loaded." }).waitFor();
      await page.getByRole("button", { name: "Retry loading review" }).click();
      await page.getByRole("heading", { level: 1, name: "Fixture Car" }).waitFor();
      await noOverflow(page, "Vehicle review");
      await axeCheck(page, "Vehicle review");
      await page.getByRole("button", { name: "Reject", exact: true }).click();
      dialog = page.getByRole("dialog", { name: "Reject vehicle" });
      reason = dialog.getByRole("textbox", { name: "Rejection reason" });
      await reason.fill("Fixture photo unreadable");
      await dialog.getByRole("button", { name: "Reject", exact: true }).click();
      await dialog.getByRole("alert").filter({ hasText: "Fixture rejection failed." }).waitFor();
      assert.equal(await reason.inputValue(), "Fixture photo unreadable");
      await dialog.getByRole("button", { name: "Reject", exact: true }).click();
      await page.waitForURL("**/admin/dashboard");
      await page.getByRole("status").filter({ hasText: "Vehicle rejected. Choose another application" }).waitFor();
      assert.deepEqual(unexpected, [], "fixture never attempts an unplanned mutation");
      assert.deepEqual([pricingWrites, studentWrites, vehicleWrites], [2, 2, 2]);
      console.log(`${width}px ${theme}: admin keyboard, reflow and tagged axe checks passed; dashboard partial failure; fare version conflict; student and vehicle errors/retries; success confirmations; slow-request feedback in ${Math.round(feedbackMs)}ms.`);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
