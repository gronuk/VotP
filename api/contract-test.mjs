// Run: node api/contract-test.mjs   (Node 18+). Uses made-up video IDs and cleans up.
import assert from "node:assert/strict";
const BASE = process.env.API_BASE ?? "http://localhost:52773/votp";
const A = "/videos/zzTEST_case", B = "/videos/zzTEST_CASE";

async function call(method, path, body, type = "application/json") {
  const headers = body ? { "Content-Type": type } : {};
  if (process.env.TOKEN) headers.Authorization = `Bearer ${process.env.TOKEN}`;
  const res = await fetch(BASE + path, { method, body, headers });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch {}
  return { status: res.status, json };
}
const put = (video, score) => call("PUT", `${video}/rating`, JSON.stringify({ score }));

await call("DELETE", `${A}/rating`);
await call("DELETE", `${B}/rating`);

let r = await call("GET", A);
assert.equal(r.status, 200, "GET failed with HTTP " + r.status);
assert.equal(r.json.total, 0);
assert.equal(r.json.counts.length, 6);
assert.equal((await call("GET", `${A}/rating`)).json.score, null);

r = await put(A, 4);
assert.equal(r.json.score, 4);
assert.equal(r.json.counts[4], 1);

r = await put(A, 0); // changing a vote moves it
assert.equal(r.json.score, 0);
assert.equal(r.json.counts[4], 0);
assert.equal(r.json.counts[0], 1);
assert.equal(r.json.total, 1);

assert.equal((await call("GET", B)).json.total, 0, "video IDs must be case sensitive");

for (const bad of [6, -1, 2.5, "4", null]) assert.equal((await put(A, bad)).status, 400, `accepted ${bad}`);
assert.equal((await call("PUT", `${A}/rating`, '{"score":5}', "text/plain")).status, 415);
assert.equal((await call("GET", "/videos/short")).status, 400);

r = await call("DELETE", `${A}/rating`);
assert.equal(r.json.total, 0);
assert.equal(r.json.score, null);
console.log("All contract tests passed");
