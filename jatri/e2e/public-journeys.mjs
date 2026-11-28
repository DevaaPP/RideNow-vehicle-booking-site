// Local browser exercise; no messages, booking, or network outside the fixture.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { encode } from "next-auth/jwt";

const deps = createRequire(resolve(process.env.AUDIT_DEPS || "/tmp/jaatri-realtime", "package.json"));
const { chromium } = deps("playwright-core");
const axe = createRequire(import.meta.url)("axe-core");
const origin = `http://127.0.0.1:${process.env.AUDIT_PORT || "3970"}`;
const browser = await chromium.launch({
  executablePath: process.env.AUDIT_CHROMIUM,
  args: ["--no-sandbox", "--disable-gpu", "--no-proxy-server"],
});
const first = { title: "Fixture Market", place_id: "fixture1", lat: 26.15, lng: 91.73 };
const second = { title: "Fixture Station", place_id: "fixture2", lat: 26.16, lng: 91.74 };

try {
  for (const [width, theme] of [[320, "dark"], [1280, "light"]]) {
    const context = await browser.newContext({ viewport: { width, height: 820 }, colorScheme: theme, reducedMotion: "reduce", serviceWorkers: "block" });
    await context.addInitScript(() => {
      localStorage.setItem("ridenow_cookie_consent_v1", "{}");
      sessionStorage.setItem("jaatri_splash_seen", "true");
      Object.defineProperty(navigator, "geolocation", { value: {
        getCurrentPosition: (_, deny) => setTimeout(() => deny({ code: 1 }), 150),
      } });
    });
    let nearbyCalls = 0;
    await context.routeWebSocket(/.*/, socket => socket.close());
    await context.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname === "/api/places" && url.searchParams.get("action") === "autocomplete") {
        if (url.searchParams.get("input") === "Offline") return route.fulfill({ status: 503, json: {} });
        if (url.searchParams.get("input") === "Empty") return route.fulfill({ json: { predictions: [] } });
        return route.fulfill({ json: { predictions: [first, second] } });
      }
      if (url.pathname === "/api/route") return route.fulfill({ json: { success: true, primary: {
        engine: "fixture", distanceKm: 3.2, durationMinutes: 8, geojsonCoords: [[first.lng, first.lat], [second.lng, second.lat]],
      } } });
      if (url.pathname === "/api/vehicles/nearby") {
        nearbyCalls += 1;
        if (nearbyCalls === 1) return route.fulfill({ status: 503, json: {} });
        return route.fulfill({ json: { success: true, vehicles: [{ _id: "anon_fixture", type: "auto" }] } });
      }
      if (url.pathname.startsWith("/api/")) return route.fulfill({ json: {} });
      return route.continue();
    });
    const page = await context.newPage();
    async function heading(name) {
      await page.getByRole("heading", { level: 1, name }).waitFor();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    }
    async function scan(description) {
      await page.addScriptTag({ content: axe.source });
      const findings = await page.evaluate(async () => {
        const result = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] } });
        return result.violations.map(issue => [issue.id, issue.nodes.map(node => node.target)]);
      });
      assert.deepEqual(findings, [], `${description} at ${width}px in ${theme}`);
    }

    await page.goto(origin + "/explore");
    await heading("Where are you headed?");
    const search = page.getByRole("search", { name: "Find a destination" });
    const combo = search.getByRole("combobox", { name: "Destination" });
    await combo.fill("Empty");
    await page.getByText("Looking for destinations…", { exact: true }).waitFor({ timeout: 400 });
    await page.getByText(/No suggestions found/).waitFor();
    await combo.fill("Offline");
    await page.getByText(/Suggestions are unavailable/).waitFor();
    assert.equal(await combo.inputValue(), "Offline");

    await combo.fill("Fixture");
    const list = page.getByRole("listbox", { name: "Suggested destinations" });
    await list.waitFor();
    await combo.press("ArrowDown");
    await combo.press("ArrowDown");
    await list.getByRole("option", { name: "Fixture Station", selected: true }).waitFor();
    await scan("destination suggestions");
    await combo.press("Escape");
    await list.waitFor({ state: "hidden" });
    assert.equal(await combo.inputValue(), "Fixture");
    const locate = search.getByRole("button", { name: "Use current location as pickup" });
    await locate.focus();
    await page.keyboard.press("Enter");
    await page.getByText(/Finding your current location/).waitFor();
    await page.getByText(/enter your pickup manually/).waitFor();
    assert.equal(await combo.inputValue(), "Fixture");
    await combo.fill("Fixtures");
    await list.waitFor();
    await combo.press("ArrowDown");
    await combo.press("ArrowDown");
    await combo.press("Enter");
    await page.waitForURL(url => url.pathname === "/book" && url.searchParams.get("drop") === second.title && url.searchParams.get("dropLat") === String(second.lat));

    await page.goto(origin + "/search");
    await heading("Nearby rides");
    await page.getByText(/Add a pickup in the trip planner/).waitFor();
    assert.equal(nearbyCalls, 0);
    const trip = new URLSearchParams({ pickup: first.title, pickupLat: String(first.lat), pickupLng: String(first.lng), drop: second.title, dropLat: String(second.lat), dropLng: String(second.lng), vehicle: "auto", mobileNumber: "0000000000" });
    await page.goto(origin + "/search?" + trip);
    await page.getByText(/Nearby vehicles couldn’t be checked/).waitFor();
    const retry = page.getByRole("button", { name: "Check again" });
    await retry.focus();
    await retry.press("Enter");
    await page.getByText("1 nearby", { exact: true }).waitFor();
    const next = page.getByRole("link", { name: "Continue to trip planner" });
    const nextUrl = new URL(await next.getAttribute("href"), origin);
    assert.equal(nextUrl.pathname, "/book");
    assert.equal(nextUrl.searchParams.get("drop"), second.title);
    assert.equal(nextUrl.searchParams.get("vehicle"), "auto");
    assert.equal(nextUrl.searchParams.has("mobileNumber"), false);
    assert.equal(nextUrl.searchParams.has("vehicleId"), false);
    assert.equal(nearbyCalls, 2);
    await page.getByText("Estimated distance: 3.2 km").waitFor();
    await scan("nearby results");

    await page.goto(origin + "/");
    await page.getByRole("main").getByRole("heading", { level: 1 }).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, "home reflow");
    await scan("home");
    if (width === 320) {
      const sections = page.getByRole("region", { name: /Popular destinations|Meet the fleet/ });
      await sections.first().waitFor();
      assert.equal(await sections.count(), 2);
      for (const section of await sections.all()) {
        assert.equal(await section.evaluate(el => [...el.querySelectorAll("div")].some(item => item.scrollWidth > item.clientWidth + 2)), false);
      }
      assert.equal(await page.getByRole("link", { name: /Drive with Jaatri/ }).filter({ visible: true }).last().isVisible(), true);
    }
    await page.goto(origin + "/fleet");
    await heading("A ride for the road ahead.");
    const cargo = page.getByRole("region", { name: "Parcel & freight" });
    for (const link of await cargo.getByRole("link", { name: /See fare/ }).all()) {
      assert.match(await link.getAttribute("href"), /^\/book\?vehicle=(loading|truck)&fresh=true$/);
    }
    assert.equal(await cargo.getByRole("link", { name: /See fare/ }).count(), 2);
    assert.equal(await page.getByText(/₹\d+\/km/).count(), 0);
    await scan("fleet fare links");

    await page.goto(origin + "/safety");
    await heading("Safety & Emergency Standards");
    const emergency = page.getByRole("link", { name: "Call 112" });
    assert.equal(await emergency.getAttribute("href"), "tel:112");
    assert.equal(await emergency.evaluate((link) => Boolean(link.compareDocumentPosition(document.querySelector("article")) & Node.DOCUMENT_POSITION_FOLLOWING)), true);
    await scan("emergency help");

    for (const path of ["/faq", "/contact", "/photo-credits", "/terms", "/privacy", "/cookies", "/payment-terms", "/cancellation-refund", "/grievance", "/partner-terms"]) {
      await page.goto(origin + path);
      await page.getByRole("main").getByRole("heading", { level: 1 }).waitFor();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, path);
      await scan(path);
    }

    // The proxy redirects unknown guest paths to the homepage; the actual fallback is visible to a signed-in rider.
    const salt = "authjs.session-token";
    const user = { id: "fixture-user", role: "user", name: "Fixture Rider", lastRoleCheck: Date.now() };
    await context.addCookies([{ name: salt, url: origin, value: await encode({ salt, secret: "local-fixture-only", token: user }) }]);
    await page.goto(origin + "/not-a-jaatri-page");
    await page.getByRole("heading", { name: "This page could not be found." }).waitFor();
    assert.equal(await page.getByRole("link", { name: "Plan a ride" }).count(), 1);
    await scan("not found recovery");
    await context.close();
    console.log(`${width}px ${theme}: public destination keyboard/retry, nearby results/retry, route handoff, reflow and emergency order passed.`);
  }
} finally {
  await browser.close();
}
