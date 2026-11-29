// Read-only deployment smoke check. Does not request indexing or send a consent choice.
import assert from "node:assert/strict";
const origin = new URL(process.env.FAVICON_TEST_ORIGIN || "http://127.0.0.1:3991");
async function read(path) {
  const res = await fetch(new URL(path, origin), { redirect: "manual", signal: AbortSignal.timeout(20_000) });
  assert.equal(res.status, 200, path);
  return res;
}
const home = await (await read("/")).text();
const icons = home.match(/<link\s+rel="icon"[^>]*>/g) || [];
assert.equal(icons.length, 1, "Only one primary favicon should appear in the rendered page");
assert.match(icons[0], /href="\/favicon\.png"/);
assert.match(icons[0], /sizes="96x96"/);
async function png(path, size) {
  const response = await read(path);
  assert.match(response.headers.get("content-type"), /^image\/png/i);
  const bytes = Buffer.from(await response.arrayBuffer());
  assert.equal(bytes.toString("hex", 0, 8), "89504e470d0a1a0a");
  assert.equal(bytes.readUInt32BE(16), size);
  assert.equal(bytes.readUInt32BE(20), size);
}
const ico = Buffer.from(await (await read("/favicon.ico")).arrayBuffer());
assert.equal(ico.toString("hex", 0, 4), "00000100");
await Promise.all([png("/favicon.png", 96), png("/icon.png", 512), png("/icon-192.png", 192)]);
const manifest = await (await read("/manifest.webmanifest")).json();
assert.equal(manifest.icons.find(icon => icon.purpose === "maskable").src, "/icon.png");
const robots = await (await read("/robots.txt")).text();
assert.doesNotMatch(robots, /^Disallow: (\/favicon|\/$)/m);
console.log("Verified a single 96px PNG search icon, a real ICO fallback, square install icons, and crawler access.");
