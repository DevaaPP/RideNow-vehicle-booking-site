// Loopback-only layout and keyboard checks. No real booking, GPS or provider traffic.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
const deps = createRequire(resolve(process.env.AUDIT_DEPS || "/tmp/jaatri-dialog-test", "package.json"));
const { chromium } = deps("playwright-core");
const origin = "http://127.0.0.1:" + (process.env.AUDIT_PORT || "3960");
const browser = await chromium.launch({ executablePath: process.env.AUDIT_CHROMIUM,
  args: ["--no-sandbox", "--no-proxy-server", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const scenario = [
  { width: 1903, height: 943, theme: "dark" },
  { width: 1280, height: 700, theme: "light" },
  { width: 390, height: 780, theme: "dark" },
  { width: 320, height: 568, theme: "light" },
];
try {
  for (const {width, height, theme} of scenario) {
    const context = await browser.newContext({ viewport: {width, height}, colorScheme: theme, reducedMotion: "reduce", serviceWorkers: "block" });
    await context.routeWebSocket(/.*/, ws => ws.close());
    await context.route("**/*", async req => {
      const url = new URL(req.request().url());
      if (url.origin !== origin) return req.abort();
      if (!url.pathname.startsWith("/api/")) return req.continue();
      if (url.pathname === "/api/route") return req.fulfill({ json: { success: true, primary: { engine: "fixture", distanceKm: 3, durationMinutes: 8, geojsonCoords: [[91.735, 26.155], [91.745, 26.165]] } } });
      if (url.pathname === "/api/places") return req.fulfill({ json: { results: [{ formatted_address: "Fixture Market" }], status: "OK" } });
      return req.fulfill({ json: {} });
    });
    const page = await context.newPage();
    await page.goto(origin + "/book?fresh=true", { waitUntil: "domcontentloaded", timeout: 60000 });
    const consent = page.getByRole("region", { name: "Cookie preferences" });
    const book = page.locator("[data-booking-workspace]");
    const pickup = page.getByRole("button", {name: "Choose pickup on map", exact: true});
    const drop = page.getByRole("button", {name: "Choose destination on map", exact: true});
    await consent.waitFor();
    await drop.waitFor();
    const consentBox = await consent.boundingBox();
    const bookBox = await book.boundingBox();
    assert.ok(consentBox.y < 16, JSON.stringify(consentBox));
    assert.ok(bookBox.y >= consentBox.y + consentBox.height - 1 && bookBox.y < consentBox.y + consentBox.height + 14);
    assert.equal(await page.getByRole("button", {name: "Go back", exact: true}).count(), 0);
    assert.equal(await page.getByRole("button", {name: /^Pin (Pickup|Drop)$/}).count(), 0);
    assert.equal(await page.getByRole("button", {name: "Swap pickup and destination"}).count(), 0);
    for (const action of [pickup, drop, page.getByRole("button", {name: "Use current location", exact: true})]) {
      const rect = await action.boundingBox();
      assert.ok(rect.width >= 44 && rect.height >= 44, JSON.stringify(rect));
    }
    const visibleMap = async () => {
      const nodes = await page.locator(".maplibregl-map:visible").all();
      assert.ok(nodes.length > 0);
      return await nodes[0].boundingBox();
    };
    const firstMap = await visibleMap();
    assert.ok(firstMap.height >= 140, JSON.stringify({width, firstMap}));
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    assert.equal(overflow, false);
    if (width >= 768) assert.ok(Math.abs(bookBox.y + bookBox.height - height) < 2, JSON.stringify(bookBox));
    await consent.getByRole("button", {name: "Customize settings"}).click();
    await consent.getByRole("checkbox", {name: "Performance and telemetry"}).waitFor();
    await consent.getByRole("button", {name: "Essential only"}).click();
    await consent.waitFor({state: "hidden"});
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("ridenow_cookie_consent_v1")).analytics), false);
    assert.ok((await book.boundingBox()).y < 1);
    await drop.focus();
    await page.keyboard.press("Enter");
    await page.getByRole("button", {name: "Cancel", exact: true}).waitFor();
    await page.getByRole("button", {name: "Cancel", exact: true}).click();
    await drop.waitFor();
    const addStop = page.getByRole("button", {name: "Add stop", exact: true});
    await addStop.click();
    await page.getByRole("textbox", {name: /stop/i}).first().waitFor();
    const populated = new URLSearchParams({ fresh: "true", pickup: "Fixture Market", drop: "Fixture Station",
      pickupLat: "26.155", pickupLng: "91.735", dropLat: "26.165", dropLng: "91.745", vehicle: "car" });
    await page.goto(origin + "/book?" + populated, { waitUntil: "domcontentloaded" });
    const review = page.getByRole("button", {name: /^Review .*Estimated fare/});
    await review.waitFor();
    assert.equal(await review.isEnabled(), true);
    const reviewBox = await review.boundingBox();
    assert.ok(reviewBox.y >= 0 && reviewBox.y + reviewBox.height <= height + 1, JSON.stringify(reviewBox));
    console.log(JSON.stringify({width, height, theme, consentTop: consentBox.y, bookingTop: bookBox.y, mapHeight: firstMap.height,
      noXOverflow: true, pins44: true, consentSaves: true, pinAndStopAccessible: true, populatedReviewVisible: true}));
    await context.close();
  }
} finally { await browser.close(); }
