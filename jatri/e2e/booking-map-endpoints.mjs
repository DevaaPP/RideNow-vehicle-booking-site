// Local browser smoke test. Uses synthetic locations and no live bookings.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { encode } from "next-auth/jwt";

const deps = createRequire(resolve(process.env.AUDIT_DEPS || "/tmp/jaatri-realtime", "package.json"));
const { chromium } = deps("playwright-core");
const origin = "http://127.0.0.1:" + (process.env.AUDIT_PORT || "3960");
const browser = await chromium.launch({
  executablePath: process.env.AUDIT_CHROMIUM,
  args: ["--no-sandbox", "--no-proxy-server", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
const user = { id: "fixture-rider", name: "Map tester", role: "user", isMobileVerified: true };
const query = new URLSearchParams({ drop: "Fixture Station", dropLat: "26.165", dropLng: "91.745" });
try {
  for (const [width, theme] of [[390, "dark"], [1280, "light"]]) {
    const context = await browser.newContext({ viewport: { width, height: 820 }, colorScheme: theme, reducedMotion: "reduce", serviceWorkers: "block", permissions: ["geolocation"], geolocation: { latitude: 26.155, longitude: 91.735 } });
    await context.addInitScript(() => localStorage.setItem("ridenow_cookie_consent_v1", "{}"));
    const salt = "authjs.session-token";
    await context.addCookies([{ name: salt, url: origin, value: await encode({ salt, secret: "local-fixture-only", token: { ...user, lastRoleCheck: Date.now() } }) }]);
    await context.routeWebSocket(/.*/, ws => ws.close());
    await context.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (!url.pathname.startsWith("/api/")) return route.continue();
      let json = { success: true };
      if (url.pathname === "/api/auth/session") json = { user };
      if (url.pathname === "/api/me") json = { ...user, user };
      if (url.pathname === "/api/places") json = { results: [{ formatted_address: "Fixture Market" }] };
      return route.fulfill({ json });
    });
    const page = await context.newPage();
    await page.goto(origin + "/book?" + query);
    const pickup = page.getByRole("button", { name: /Adjust pickup location/ });
    const drop = page.getByRole("button", { name: /Adjust drop-off location/ });
    const blue = page.getByRole("img", { name: "Your location", exact: true });
    await Promise.all([pickup.waitFor(), drop.waitFor(), blue.waitFor()]);
    for (const marker of [pickup, drop]) {
      const box = await marker.boundingBox();
      assert.ok(box?.height >= 44 && box?.width >= 44);
      assert.equal(await marker.evaluate(el => el.children.length), 1, "endpoint must have just its labeled badge");
    }
    assert.equal(await blue.count(), 1, "the blue GPS location marker stays on the map");
    await drop.focus();
    await page.keyboard.press("Enter");
    await page.getByRole("button", { name: /confirm.*(?:drop|location)|set.*(?:drop|location)/i }).first().waitFor();
    console.log(`Booking map ${width}px ${theme}: one blue location marker, no black endpoint dot, pickup and drop buttons retained, keyboard pin editing works.`);
    await context.close();
  }
} finally {
  await browser.close();
}
