// Browser accessibility and keyboard regression checks for driver workflows.
// Run against the loopback build with AUTH_SECRET=local-fixture-only. All business actions are fixtures.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { encode } from "next-auth/jwt";

const deps = createRequire(resolve(process.env.AUDIT_DEPS || "/tmp/jaatri-realtime", "package.json"));
const { chromium } = deps("playwright-core");
const axe = createRequire(import.meta.url)("axe-core");
const origin = "http://127.0.0.1:" + (process.env.AUDIT_PORT || "3930");
const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const user = { id: "fixture-driver", _id: "fixture-driver", role: "vendor", name: "Test Driver", email: "driver@example.invalid", isMobileVerified: true };
const audit = async (page, selector, name) => {
  await page.addScriptTag({ content: axe.source });
  const results = await page.evaluate(async ({ selector, tags }) => {
    const { violations } = await window.axe.run(selector, { runOnly: { type: "tag", values: tags } });
    return { overflow: document.documentElement.scrollWidth > innerWidth, violations: violations.map((v) => [v.id, v.nodes.map((n) => n.target)]) };
  }, { selector, tags });
  assert.equal(results.overflow, false, name + ": page should not scroll horizontally");
  assert.deepEqual(results.violations, [], name + ": " + JSON.stringify(results.violations));
};

const browser = await chromium.launch({ executablePath: process.env.AUDIT_CHROMIUM, args: ["--no-sandbox", "--no-proxy-server", "--disable-gpu"] });
try {
  for (const [width, theme] of [[320, "dark"], [1280, "light"]]) {
    const context = await browser.newContext({ viewport: { width, height: 820 }, colorScheme: theme, reducedMotion: "reduce", serviceWorkers: "block" });
    const salt = "authjs.session-token";
    await context.addCookies([{ name: salt, url: origin, value: await encode({ salt, secret: "local-fixture-only", token: { ...user, lastRoleCheck: Date.now() } }) }]);
    await context.addInitScript(() => {
      sessionStorage.setItem("jaatri_splash_seen", "true");
      localStorage.setItem("ridenow_cookie_consent_v1", "{}");
    });
    await context.routeWebSocket(/.*/, ws => ws.close());
    const activeRide = {
      _id: "507f191e810c19729de860ea", status: "confirmed", paymentStatus: "cash", fare: 300, partnerAmount: 270,
      pickupAddress: "Fixture Market", dropAddress: "Fixture Station",
      pickupLocation: { type: "Point", coordinates: [91.730, 26.150] },
      dropLocation: { type: "Point", coordinates: [91.735, 26.160] },
      user: { _id: "fixture-rider", name: "Test Rider" }, driver: user, vehicle: { type: "car" },
      createdAt: "2026-10-10T07:00:00Z", updatedAt: "2026-10-10T07:10:00Z",
    };
    let showLiveRide = false;
    let pinRequests = 0;
    let pinVerifications = 0;
    let tokenRequests = 0;
    let vehicleAttempts = 0;
    let walletAttempts = 0;
    let activeAttempts = 0;
    let pendingAttempts = 0;
    let bookingAttempts = 0;
    const fakeWallet = { success: true, availableEarnings: 1700, withdrawableBalance: 1200, bankDetails: { accountHolderName: "Test Driver", maskedAccount: "••••0012", ifsc: "TEST0001234", status: "verified" }, transactions: [] };
    await context.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (!url.pathname.startsWith("/api/")) return route.continue();
      const method = route.request().method();
      if (url.pathname === "/api/auth/session") return route.fulfill({ json: { user } });
      if (url.pathname === "/api/me") return route.fulfill({ json: { ...user, user } });
      if (url.pathname === "/api/partner/vehicle") {
        if (method === "GET") {
          return route.fulfill({ json: { vehicle: { number: "AS01AB1234" } } });
        }
        vehicleAttempts++;
        assert.equal(route.request().postDataJSON().number, "AS01AB1234");
        assert.equal(route.request().postDataJSON().type, "bike");
        return route.fulfill({ status: 409, json: { message: "This registration is already on file." } });
      }
      if (url.pathname === "/api/partner/documents") return route.fulfill({ json: {} });
      if (url.pathname === "/api/partner/bank") {
        if (method === "GET") return route.fulfill({ json: {} });
        return route.fulfill({ status: 503, json: { message: "Couldn’t save bank details. Try again." } });
      }
      if (url.pathname === "/api/partner/wallet") return ++walletAttempts === 1
        ? route.fulfill({ status: 503, json: { success: false } })
        : route.fulfill({ json: fakeWallet });
      if (url.pathname === "/api/partner/bookings/active") return ++activeAttempts === 1
        ? route.fulfill({ status: 503, json: { success: false } })
        : route.fulfill({ json: showLiveRide ? activeRide : null });
      if (url.pathname === "/api/booking/" + activeRide._id) return route.fulfill({ json: activeRide });
      if (url.pathname === "/api/partner/bookings/send-pickup-otp") {
        pinRequests++;
        return route.fulfill({ status: 503, json: { success: false } });
      }
      if (url.pathname === "/api/partner/bookings/verify-pickup-otp") {
        pinVerifications++;
        assert.equal(route.request().postDataJSON().otp, "1234");
        return route.fulfill({ status: 400, json: { message: "That PIN did not match." } });
      }
      if (url.pathname === "/api/zego/token") {
        tokenRequests++;
        return route.fulfill({ status: 503, json: { error: "Fixture verification service unavailable" } });
      }
      if (url.pathname === "/api/partner/bookings/pending") return ++pendingAttempts === 1
        ? route.fulfill({ status: 503, json: { success: false } })
        : route.fulfill({ json: { bookings: [] }});
      if (url.pathname === "/api/partner/bookings") return ++bookingAttempts === 1
        ? route.fulfill({ status: 503, json: { success: false } })
        : route.fulfill({ json: { bookings: [] }});
      assert.notEqual(url.pathname, "/api/partner/wallet/withdraw", "do not submit a payout");
      assert.notEqual(url.pathname, "/api/partner/documents/digilocker", "do not invoke placeholder verification");
      return route.fulfill({ json: { success: true } });
    });

    const page = await context.newPage();
    await page.goto(origin + "/partner/onboard");
    await page.getByRole("heading", { name: "Drive with Jaatri." }).waitFor();
    await audit(page, "main", "Driver registration introduction");
    await Promise.all([
      page.waitForResponse(response => new URL(response.url()).pathname === "/api/partner/vehicle"),
      page.getByRole("link", { name: "Start registration" }).click(),
    ]);
    const vehicleType = page.getByRole("group", { name: "Vehicle type" });
    await vehicleType.getByRole("radio", { name: "Scooty" }).focus();
    await page.keyboard.press("ArrowRight");
    assert.equal(await vehicleType.getByRole("radio", { name: "Bike / Moto" }).isChecked(), true);
    const rc = page.getByLabel("Registration Certificate (RC) Number");
    await rc.fill("as 01-ab-1234");
    await page.getByLabel("Vehicle model").fill("Fixture motorcycle");
    await page.getByLabel("Vehicle model").press("Enter");
    await page.getByRole("alert").filter({ hasText: "This registration is already on file." }).waitFor();
    assert.equal(vehicleAttempts, 1);
    assert.equal(await page.getByLabel("Vehicle model").inputValue(), "Fixture motorcycle");
    await audit(page, "main", "Driver vehicle step");

    await Promise.all([
      page.waitForResponse(response => new URL(response.url()).pathname === "/api/partner/vehicle"),
      page.goto(origin + "/partner/onboard/documents"),
    ]);
    await page.getByRole("heading", { name: "Verify your documents" }).waitFor();
    const licence = page.getByLabel("Driving Licence (DL) *", { exact: true });
    await licence.focus();
    await page.keyboard.press("Tab");
    assert.equal(await page.getByLabel("Aadhaar / Identity Proof *", { exact: true }).evaluate(input => input === document.activeElement), true);
    await page.getByLabel("Vehicle Registration Number (RC)").waitFor();
    assert.equal(await page.getByLabel("Vehicle Registration Number (RC)").inputValue(), "AS01AB1234");
    await page.getByRole("button", { name: "Save documents and continue" }).click();
    await page.getByRole("alert").filter({ hasText: "profile picture" }).waitFor();
    await audit(page, "main", "Driver document step");

    await page.goto(origin + "/partner/onboard/bank");
    await page.getByLabel("Account holder name").fill("Test Driver");
    await page.getByLabel("Bank account number").fill("1234567890");
    await page.getByLabel("IFSC code").fill("TEST0001234");
    const bankPhone = page.getByLabel("Mobile number registered with your bank");
    await bankPhone.fill("9999911111");
    await bankPhone.press("Enter");
    await page.getByRole("alert").filter({ hasText: "Couldn’t save bank details." }).waitFor();
    assert.equal(await bankPhone.inputValue(), "9999911111");
    await audit(page, "main", "Driver bank step");

    await page.goto(origin + "/partner/pending-requests");
    await page.getByRole("alert").filter({ hasText: "Couldn’t refresh ride requests" }).waitFor();
    assert.equal(await page.getByRole("heading", { name: "No requests right now" }).count(), 0);
    await page.getByRole("button", { name: "Refresh requests" }).click();
    await page.getByRole("heading", { name: "No requests right now" }).waitFor();
    await audit(page, "main", "Driver requests");

    await page.goto(origin + "/partner/bookings");
    await page.getByRole("alert").filter({ hasText: "Couldn’t load your trips" }).waitFor();
    await page.getByRole("button", { name: "Retry", exact: true }).click();
    await page.getByRole("heading", { name: "No trips yet" }).waitFor();
    await page.getByRole("combobox", { name: "Filter trips by status" }).selectOption("Completed");
    await page.getByRole("heading", { name: "No trips match this filter" }).waitFor();
    await page.getByRole("button", { name: "Show all trips" }).click();
    await page.getByRole("heading", { name: "No trips yet" }).waitFor();
    await audit(page, "main", "Driver trip history");

    await page.goto(origin + "/partner/active-ride");
    await page.getByRole("heading", { name: "Couldn’t check your active ride" }).waitFor();
    await page.getByRole("button", { name: "Retry", exact: true }).click();
    await page.getByRole("main").getByRole("heading", { name: "No active ride" }).waitFor();
    showLiveRide = true;
    await page.reload();
    await page.getByRole("heading", { name: "Active ride", exact: true }).waitFor();
    await page.getByRole("button", { name: "I’ve arrived at pickup" }).click();
    await page.getByRole("status").filter({ hasText: "Couldn’t request the PIN." }).waitFor();
    const pin = page.getByRole("textbox", { name: "Pickup PIN" });
    await pin.fill("1234");
    await pin.press("Enter");
    await page.getByRole("alert").filter({ hasText: "That PIN did not match." }).waitFor();
    assert.equal(await pin.getAttribute("aria-invalid"), "true");
    assert.equal(await pin.inputValue(), "1234");
    assert.equal(pinRequests, 1);
    assert.equal(pinVerifications, 1);

    await page.goto(origin + "/partner/wallet");
    await page.getByRole("alert").filter({ hasText: "Couldn’t refresh your wallet" }).waitFor();
    await page.getByRole("button", { name: "Refresh", exact: true }).click();
    const withdraw = page.getByRole("button", { name: "Withdraw", exact: true }).first();
    await withdraw.click();
    const dialog = page.getByRole("dialog", { name: "Withdraw Available Earnings" });
    await dialog.getByRole("spinbutton", { name: "Withdrawal amount (₹)" }).waitFor();
    await dialog.getByRole("button", { name: "Max (₹1200)" }).click();
    assert.equal(await dialog.getByRole("spinbutton").inputValue(), "1200");
    await audit(page, '[aria-labelledby="driver-withdraw-title"]', "Driver withdrawal dialog");
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    assert.equal(await withdraw.evaluate(node => node === document.activeElement), true);
    await audit(page, "main", "Driver wallet");

    await page.addInitScript(() => {
      if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("Fixture permissions denied", "NotAllowedError"));
    });
    await page.goto(origin + "/video-kyc/fixture-review-room");
    await page.getByRole("heading", { name: "Ready for verification?" }).waitFor();
    await page.getByRole("button", { name: "Retry preview" }).waitFor();
    await page.getByRole("button", { name: "Join verification call" }).click();
    await page.getByRole("main").getByRole("alert").waitFor();
    assert.equal(tokenRequests, 1);
    await audit(page, "main", "Video verification preflight");

    await context.close();
    console.log(`${width}px ${theme}: Keyboard vehicle selection and submit; recoverable network errors; RC prefilling; focusable uploads; labeled payouts, withdrawal max and focus restoration; fixture ride PIN and video hand-off failure tested; WCAG-tagged scans completed.`);
  }
} finally {
  await browser.close();
}
