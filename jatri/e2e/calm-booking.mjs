// Local browser tests: no external OTP messages, real rides or account writes.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { encode } from "next-auth/jwt";
const deps = createRequire(resolve(process.env.AUDIT_DEPS || "/tmp/jaatri-realtime", "package.json"));
const { chromium } = deps("playwright-core");
const origin = "http://127.0.0.1:" + (process.env.AUDIT_PORT || "3970");
const routeData = { pickup: "Fixture Market", drop: "Fixture Station", pickupLat: "26.155", pickupLng: "91.735", dropLat: "26.165", dropLng: "91.745" };
const query = new URLSearchParams(routeData);
const quote = { breakdown: { totalFare: 250, baseFare: 100, distanceFare: 130, distanceKm: 3, pricePerKm: 13, platformFee: 10, taxes: 10, timeMinutes: 8, surgeAmount: 0, taxRate: 0.05 }, durationMinutes: 8 };
const browser = await chromium.launch({ executablePath: process.env.AUDIT_CHROMIUM, args: ["--no-sandbox", "--no-proxy-server", "--disable-gpu"] });
try {
  const guest = await browser.newContext({ viewport: { width: 1280, height: 820 }, reducedMotion: "reduce", serviceWorkers: "block" });
  await guest.addInitScript(() => localStorage.setItem("ridenow_cookie_consent_v1", "{}"));
  await guest.routeWebSocket(/.*/, ws => ws.close());
  await guest.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/api/auth/phone/send-otp") {
      assert.equal(route.request().postDataJSON().channel, "whatsapp");
      return route.fulfill({ json: { success: true, channel: "sms" } });
    }
    if (url.pathname === "/api/auth/session") return route.fulfill({ json: {} });
    if (url.pathname.startsWith("/api/")) return route.fulfill({ status: 401, json: {} });
    return route.continue();
  });
  const signIn = await guest.newPage();
  await signIn.goto(origin + "/");
  await signIn.getByRole("button", { name: /^sign in$/i }).click();
  const auth = signIn.getByRole("dialog", { name: /^sign in$/i });
  await auth.getByLabel("Mobile number", { exact: true }).fill("9999911111");
  await auth.getByRole("button", { name: "WhatsApp", exact: true }).click();
  await auth.getByText("SMS OTP Sent", { exact: true }).waitFor();
  await auth.getByText(/6-digit code sent via SMS/).waitFor();
  assert.equal(await auth.getByText("WhatsApp OTP Sent", { exact: true }).count(), 0);
  console.log("Sign-in: choosing WhatsApp and receiving an SMS fallback directs the rider to SMS.");
  await guest.close();

  for (const [width, theme, initiallyVerified] of [[390, "dark", false], [1280, "light", true]]) {
    let user = { id: "rider", _id: "rider", role: "user", name: "Test Rider", isMobileVerified: initiallyVerified, mobileNumber: initiallyVerified ? "9999911111" : "" };
    const context = await browser.newContext({ viewport: { width, height: 820 }, colorScheme: theme, reducedMotion: "reduce", serviceWorkers: "block" });
    await context.addInitScript(() => localStorage.setItem("ridenow_cookie_consent_v1", "{}"));
    const salt = "authjs.session-token";
    await context.addCookies([{ name: salt, url: origin, value: await encode({ salt, secret: "local-fixture-only", token: { ...user, lastRoleCheck: Date.now() } }) }]);
    await context.routeWebSocket(/.*/, ws => ws.close());
    let sends = 0, creates = 0;
    await context.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (!url.pathname.startsWith("/api/")) return route.continue();
      let json = { success: true };
      if (url.pathname === "/api/auth/session") json = { user };
      if (url.pathname === "/api/me") json = { ...user, user };
      if (url.pathname === "/api/booking/quote") json = { success: true, quote };
      if (url.pathname === "/api/user/family") json = { success: true, family: null };
      if (url.pathname === "/api/user/verify-student" || url.pathname === "/api/user/safety-matching") json = { success: false };
      if (url.pathname === "/api/auth/phone/send-otp") {
        sends++;
        assert.equal(route.request().postDataJSON().mobileNumber, "9999911111");
        if (sends === 1) {
          return route.fulfill({ status: 503, json: { error: "We couldn’t send a verification code. Check your number and try again." } });
        }
        json = { success: true, channel: "sms" };
      }
      if (url.pathname === "/api/auth/phone/link") {
        assert.equal(route.request().postDataJSON().otp, "123456");
        user = { ...user, mobileNumber: "9999911111", isMobileVerified: true };
      }
      if (url.pathname === "/api/booking/create") {
        creates++;
        assert.ok(user.isMobileVerified, "verification must happen before requesting");
        assert.ok(!Object.hasOwn(route.request().postDataJSON(), "mobileNumber"), "the ride must use the verified account number");
        return route.fulfill({ status: 503, json: { message: "Test ride not submitted" } });
      }
      return route.fulfill({ json });
    });
    const page = await context.newPage();
    if (!initiallyVerified) {
      await page.goto(origin + "/profile");
      await page.getByText("Display Name", { exact: true }).waitFor();
      assert.equal(await page.getByRole("dialog", { name: "Verify your WhatsApp number" }).count(), 0);
      assert.equal(await page.getByPlaceholder("Enter your phone number").count(), 0);
    }
    if (!initiallyVerified) {
      // Simulate the return from sign-in with the same one-shot marker AuthModal sets.
      await page.evaluate(() => sessionStorage.setItem("jaatri_phone_prompt_after_sign_in", String(Date.now())));
      await page.goto(origin + "/book?" + query);
      const signInPrompt = page.getByRole("dialog", { name: "Verify your WhatsApp number" });
      await signInPrompt.waitFor();
      await page.keyboard.press("Escape");
      await signInPrompt.waitFor({ state: "hidden" });
      assert.equal(await page.evaluate(() => sessionStorage.getItem("jaatri_phone_prompt_after_sign_in")), null);
    }
    if (width < 768) await page.goto(origin + "/settings");
    await page.goto(origin + "/book?" + query);
    const rides = page.getByRole("region", { name: "Choose a trip" });
    await rides.waitFor();
    if (width < 768) {
      assert.equal(await page.getByRole("button", { name: "Go back" }).count(), 0);
      assert.equal(await page.getByRole("link", { name: "Home", exact: true }).count(), 0);
      await page.goBack();
      await page.waitForURL(u => u.pathname === "/settings");
      await page.goto(origin + "/book?" + query);
      await rides.waitFor();
      console.log("Mobile map: no floating navigation buttons; browser Back returns to the previous page.");
    }
    assert.equal(await rides.getByRole("radio").count(), 4);
    const more = rides.getByRole("button", { name: "More ride options" });
    await more.click();
    assert.equal(await rides.getByRole("radio").count(), 7);
    await rides.getByRole("button", { name: "Fewer ride options" }).click();
    assert.equal(await rides.getByRole("radio").count(), 4);
    const options = page.locator("summary:visible").filter({ hasText: "Ride preferences" });
    await options.focus();
    await options.press("Enter");
    await page.getByRole("button", { name: "Help me choose" }).waitFor();
    await options.press("Enter");
    assert.equal(await page.getByRole("textbox", { name: "Contact number" }).count(), 0);
    await page.getByRole("button", { name: /^Review Jaatri/ }).click();
    await page.waitForURL(u => u.pathname === "/checkout");
    const request = page.getByRole("button", { name: /^Request .*₹/ });
    await request.waitFor();
    const verification = page.getByRole("dialog", { name: "Verify your WhatsApp number" });
    assert.equal(await verification.count(), 0);
    await request.click();
    if (!initiallyVerified) {
      await verification.waitFor();
      assert.equal(creates, 0);
      await verification.getByLabel("Mobile Number", { exact: true }).fill("+91 99999 11111");
      await verification.getByRole("button", { name: "Send Code" }).click();
      await verification.getByRole("alert").filter({ hasText: "Check your number and try again" }).waitFor();
      assert.equal(await verification.getByLabel("Mobile Number", { exact: true }).inputValue(), "9999911111");
      assert.equal(creates, 0, "failed delivery does not submit a ride");
      await verification.getByRole("button", { name: "Send Code" }).click();
      await verification.getByText(/verification code sent via SMS/).waitFor();
      for (let i = 1; i <= 6; i++) await verification.getByLabel(`Verification code digit ${i} of 6`).fill(String(i));
      await verification.getByRole("button", { name: "Verify & Link Number" }).click();
      await verification.waitFor({ state: "hidden" });
      assert.equal(creates, 0, "linking the number does not silently request a ride");
      await request.click();
    }
    await page.getByText("Test ride not submitted", { exact: true }).waitFor();
    assert.equal(creates, 1);
    assert.equal(sends, initiallyVerified ? 0 : 2);
    assert.equal(await verification.count(), 0);
    assert.equal(await page.getByRole("textbox", { name: "Contact number" }).count(), 0);
    console.log(`${width}px ${theme}: four quiet initial ride options, expanded inventory, no repeated phone field; verification only when prompted; retry and SMS fallback preserve checkout.`);
    await context.close();
  }
} finally {
  await browser.close();
}
