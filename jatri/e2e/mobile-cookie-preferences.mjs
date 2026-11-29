// Loopback-only browser coverage; run against the local Next app.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";

const require = createRequire(import.meta.url);
const deps = process.env.AUDIT_DEPS ? createRequire(resolve(process.env.AUDIT_DEPS, "package.json")) : require;
const { chromium } = deps("playwright-core");
const { source: axeSource } = require("axe-core");
const origin = "http://127.0.0.1:" + (process.env.AUDIT_PORT || "3987");
const storageKey = "ridenow_cookie_consent_v1";
const browser = await chromium.launch({ executablePath: process.env.AUDIT_CHROMIUM, args: ["--no-sandbox", "--no-proxy-server", "--disable-gpu"] });
const screens = process.env.UX_SCREENSHOTS;
if (screens) await mkdir(screens, { recursive: true });

async function fixture(width, height, colorScheme, hasSavedChoice = false) {
  const context = await browser.newContext({ viewport: { width, height }, colorScheme, reducedMotion: "reduce", serviceWorkers: "block" });
  await context.addInitScript(({ storageKey, hasSavedChoice }) => {
    sessionStorage.setItem("jaatri_splash_seen", "true");
    if (hasSavedChoice) localStorage.setItem(storageKey, '{"necessary":true,"analytics":false,"marketing":false,"timestamp":1}');
  }, { storageKey, hasSavedChoice });
  await context.routeWebSocket(/.*/, (ws) => ws.close());
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/api/auth/session") return route.fulfill({ json: null });
    if (url.pathname.startsWith("/api/")) return route.fulfill({ status: 404, json: { success: false } });
    return route.continue();
  });
  const page = await context.newPage();
  return { context, page, popup: page.getByRole("region", { name: "Cookie preferences" }) };
}

function consent(page) {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key)), storageKey);
}

async function audit(page, popup) {
  await page.addScriptTag({ content: axeSource });
  const violations = await popup.evaluate(async (root) => (await window.axe.run(root, {
    runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] },
  })).violations.map(({ id, nodes }) => ({ id, nodes: nodes.map(({ target }) => target) })));
  assert.deepEqual(violations, []);
}

try {
  for (const [width, height, theme] of [[320, 568, "light"], [390, 844, "dark"]]) {
    const { context, page, popup } = await fixture(width, height, theme);
    await page.goto(origin);
    await popup.waitFor();
    const nav = page.getByRole("navigation", { name: "Mobile navigation", exact: true });
    const rect = await popup.boundingBox();
    const navRect = await nav.boundingBox();
    assert.equal(await popup.evaluate((el) => getComputedStyle(el).position), "fixed");
    assert.ok(rect.x >= 0 && rect.x + rect.width <= width && rect.y >= 0);
    assert.ok(rect.y + rect.height < navRect.y, "bottom tabs must not be covered");
    assert.ok(navRect.y - rect.y - rect.height <= 20, "keep the popup near the bottom");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    assert.equal(await popup.evaluate((node) => node.contains(document.activeElement)), false);
    for (const control of await popup.getByRole("button").or(popup.getByRole("link")).all()) {
      const { width, height } = await control.boundingBox();
      assert.ok(width >= 44 && height >= 44, `expected at least 44×44: ${await control.textContent()}`);
    }
    await audit(page, popup);
    if (screens) await page.screenshot({ path: resolve(screens, `cookie-popup-${width}-${theme}.png`), animations: "disabled" });
    const mobileSearch = page.getByRole("link", { name: "Where are you going?", exact: true });
    assert.ok(await mobileSearch.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    }), "the popup must leave the main booking CTA usable");
    const options = popup.getByRole("button", { name: "Cookie options" });
    if (await options.count()) {
      await options.focus();
      await page.keyboard.press("Enter");
      await page.waitForFunction(() => document.activeElement?.textContent === "Cookie preferences");
      await audit(page, popup);
    }
    const customize = popup.getByRole("button", { name: "Customize settings" });
    await customize.focus();
    await page.keyboard.press("Enter");
    assert.equal(await customize.getAttribute("aria-expanded"), "true");
    const analytics = popup.getByRole("checkbox", { name: "Performance and telemetry" });
    const marketing = popup.getByRole("checkbox", { name: "Personalization and saved places" });
    assert.equal(await analytics.isChecked(), false);
    assert.equal(await marketing.isChecked(), false);
    for (const input of [analytics, marketing]) {
      assert.ok(await input.evaluate((el) => {
        const target = el.closest("label").getBoundingClientRect();
        return target.width >= 44 && target.height >= 44;
      }));
    }
    await audit(page, popup);
    await analytics.check();
    const save = popup.getByRole("button", { name: "Save choice" });
    await save.focus();
    await page.keyboard.press("Enter");
    await popup.waitFor({ state: "hidden" });
    assert.equal(await page.evaluate(() => document.activeElement?.id), "main-content");
    const { necessary, analytics: allowed, marketing: personalization, timestamp } = await consent(page);
    assert.deepEqual([necessary, allowed, personalization], [true, true, false]);
    assert.ok(Number.isFinite(timestamp));
    await page.reload();
    assert.equal(await popup.count(), 0, "a previously saved choice does not prompt again");
    await context.close();
  }

  {
    const { context, page, popup } = await fixture(320, 568, "light");
    await page.goto(origin);
    await popup.waitFor();
    await page.getByRole("navigation", { name: "Mobile navigation", exact: true }).getByRole("link", { name: "Book", exact: true }).click();
    await page.waitForURL((url) => url.pathname === "/book");
    await popup.waitFor({ state: "hidden" });
    assert.equal(await consent(page), null, "opening booking must not imply consent");
    await page.goBack();
    await popup.waitFor();
    await popup.getByRole("button", { name: "Not now" }).click();
    await popup.waitFor({ state: "hidden" });
    assert.equal(await consent(page), null, "dismissing must not save a choice");
    await context.close();
  }

  {
    const { context, page, popup } = await fixture(320, 568, "light");
    await page.goto(origin);
    const options = popup.getByRole("button", { name: "Cookie options" });
    await options.focus();
    await page.keyboard.press("Enter");
    await popup.getByRole("button", { name: "Essential only" }).waitFor();
    const mobileSearch = page.getByRole("link", { name: "Where are you going?", exact: true });
    await mobileSearch.focus();
    await popup.waitFor({ state: "hidden" });
    assert.equal(await mobileSearch.evaluate((el) => document.activeElement === el), true);
    assert.equal(await consent(page), null);
    await context.close();
  }

  for (const [label, expected] of [["Essential only", false], ["Accept all", true]]) {
    const { context, page, popup } = await fixture(360, 800, "light");
    await page.goto(origin);
    await popup.getByRole("button", { name: label }).click();
    const { necessary, analytics, marketing } = await consent(page);
    assert.deepEqual([necessary, analytics, marketing], [true, expected, expected]);
    await context.close();
  }

  {
    const { context, page, popup } = await fixture(360, 800, "dark");
    await page.goto(origin);
    await popup.getByRole("button", { name: "Essential only" }).focus();
    await page.keyboard.press("Escape");
    await popup.waitFor({ state: "hidden" });
    assert.equal(await page.evaluate(() => document.activeElement?.id), "main-content");
    assert.equal(await consent(page), null);
    await context.close();
  }

  {
    const { context, page, popup } = await fixture(1280, 800, "light");
    await page.goto(origin);
    await popup.waitFor();
    assert.equal(await popup.evaluate((el) => getComputedStyle(el).position), "relative");
    assert.equal(await popup.getByRole("button", { name: "Not now" }).count(), 0);
    await context.close();
  }

  {
    const { context, page, popup } = await fixture(320, 568, "dark", true);
    await page.goto(origin);
    await page.getByRole("navigation", { name: "Mobile navigation", exact: true }).waitFor();
    assert.equal(await popup.count(), 0);
    await context.close();
  }
  console.log("Verified cookie popup: 320px light, 390px dark, keyboard dismissal/custom controls, 44px targets, visible home booking CTA, no scoped axe violations, booking navigation, consent persistence, and unchanged desktop placement.");
} finally {
  await browser.close();
}
