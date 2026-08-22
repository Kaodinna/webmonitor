import assert from "node:assert/strict";
import test, { before, after } from "node:test";
import { checkMonitorUrl } from "../monitoring";
import { startFixtureServer, type FixtureServer } from "./fixture-server";

let fixture: FixtureServer;
before(async () => { fixture = await startFixtureServer(); });
after(async () => { await fixture.close(); });

test("records a real successful check against a live local target", async () => {
  const result = await checkMonitorUrl(fixture.url + "/");
  assert.equal(result.isUp, true);
  assert.equal(result.statusCode, 200);
  assert.equal(result.errorMessage, null);
});

test("records a real 500 response as down, not as a thrown error", async () => {
  const result = await checkMonitorUrl(fixture.url + "/500");
  assert.equal(result.isUp, false);
  assert.equal(result.statusCode, 500);
});

test("records elevated response time for a slow endpoint", async () => {
  const result = await checkMonitorUrl(fixture.url + "/slow?ms=300");
  assert.equal(result.isUp, true);
  assert.ok((result.responseTimeMs ?? 0) >= 300, `expected >=300ms, got ${result.responseTimeMs}`);
});

test("does not hang chasing a redirect loop — manual-redirect mode reports the 3xx once", async () => {
  const started = Date.now();
  const result = await checkMonitorUrl(fixture.url + "/redirect-loop");
  assert.ok(Date.now() - started < 2_000, "should return almost immediately, not follow the loop");
  assert.equal(result.statusCode, 302);
  assert.equal(result.isUp, true); // 3xx counts as reachable — the monitor doesn't chase it, it just reports it
});
