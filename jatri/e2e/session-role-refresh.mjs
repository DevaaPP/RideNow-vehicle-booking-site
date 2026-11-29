// Local MongoDB + real Auth.js cookies only. Never point at a deployed app.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { encode } from "next-auth/jwt";
import mongoose from "mongoose";

const origin = "http://127.0.0.1:3976";
const uri = process.env.MONGODB_URI;
assert.match(uri ?? "", /^mongodb:\/\/127\.0\.0\.1:\d+\/jaatri_role_refresh_fixture$/);
const { chromium } = createRequire(resolve(process.env.AUDIT_DEPS || "/tmp/jaatri-dialog-test", "package.json"))("playwright-core");
const mongo = await new mongoose.mongo.MongoClient(uri).connect();
const browser = await chromium.launch({ executablePath: process.env.AUDIT_CHROMIUM,
  args: ["--no-sandbox", "--no-proxy-server", "--disable-gpu"] });
const salt = "authjs.session-token";
const users = mongo.db().collection("users");
const waitFor = async (condition) => {
  for (let i = 0; i < 75; i++) {
    if (await condition()) return;
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  assert.fail("Timed out waiting for the refreshed role");
};
async function contextFor(row, cachedRole) {
  const context = await browser.newContext({ serviceWorkers: "block" });
  await context.addInitScript(() => localStorage.setItem("ridenow_cookie_consent_v1", "{}"));
  await context.addCookies([{ name: salt, url: origin, value: await encode({ salt, secret: "local-fixture-only",
    token: { id: String(row._id), role: cachedRole, email: row.email, name: row.name, lastRoleCheck: Date.now() },
  }) }]);
  await context.routeWebSocket(/.*/, ws => ws.close());
  await context.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (!url.pathname.startsWith("/api/") || ["/api/me","/api/auth/session","/api/auth/csrf","/api/admin/audit-logs"].includes(url.pathname)) {
      return route.continue();
    }
    return route.fulfill({ json: {} });
  });
  return context;
}
const url = path => origin + path;
async function getRole(context) {
  return (await (await context.request.get(url("/api/auth/session"))).json())?.user?.role;
}
try {
  const [admin, rider] = ["admin","user"].map(role => ({
    _id: new mongoose.Types.ObjectId(), email: role+"@example.invalid", name: "Fixture "+role, role,
    isEmailVerified: true, isMobileVerified: true,
  }));
  await users.insertMany([admin,rider]);
  const changed = await contextFor(admin, "user");
  assert.equal(await getRole(changed), "user");
  assert.equal((await changed.request.get(url("/api/admin/audit-logs"))).status(), 403);
  let updates = 0;
  changed.on("request", req => {
    if (req.method() === "POST" && new URL(req.url()).pathname === "/api/auth/session") updates++;
  });
  const page = await changed.newPage();
  await page.goto(url("/settings"));
  await waitFor(async () => (await getRole(changed)) === "admin");
  const home = await changed.request.get(url("/"), { maxRedirects: 0 });
  assert.equal(home.status(), 307);
  assert.match(home.headers().location, /\/admin\/dashboard$/);
  assert.equal(updates, 1);
  console.log("An existing session changed from user to its MongoDB admin role; home opens admin, one refresh.");
  await changed.close();

  const ordinary = await contextFor(rider, "user");
  const csrf = await (await ordinary.request.get(url("/api/auth/csrf"))).json();
  const response = await ordinary.request.post(url("/api/auth/session"), {
    data: { csrfToken: csrf.csrfToken, data: { role: "admin", refreshRole: true } },
  });
  assert.equal(response.status(), 200);
  assert.equal((await response.json()).user.role, "user");
  assert.equal(await getRole(ordinary), "user");
  assert.equal((await ordinary.request.get(url("/api/admin/audit-logs"))).status(), 403);
  console.log("Submitting admin as a browser role did not change MongoDB authorization or unlock admin.");
  await ordinary.close();
} finally { await browser.close(); await mongo.close(); }
