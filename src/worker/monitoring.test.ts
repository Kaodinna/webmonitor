import assert from "node:assert/strict";
import test from "node:test";
import { checkMonitorUrl, determineTransition, isDue, isSuccessfulStatus } from "./monitoring";

test("accepts 2xx and 3xx responses", () => {
  assert.equal(isSuccessfulStatus(200), true);
  assert.equal(isSuccessfulStatus(302), true);
  assert.equal(isSuccessfulStatus(199), false);
  assert.equal(isSuccessfulStatus(400), false);
  assert.equal(isSuccessfulStatus(500), false);
});

test("records a successful HTTP check", async () => {
  const result = await checkMonitorUrl("https://example.test", async () => new Response(null, { status: 204 }));
  assert.equal(result.statusCode, 204);
  assert.equal(result.isUp, true);
  assert.equal(result.errorMessage, null);
  assert.notEqual(result.responseTimeMs, null);
});

test("records a DNS failure without throwing", async () => {
  const failure = Object.assign(new Error("fetch failed"), { cause: { code: "ENOTFOUND" } });
  const result = await checkMonitorUrl("https://example.test", async () => { throw failure; });
  assert.deepEqual({ statusCode: result.statusCode, isUp: result.isUp, errorMessage: result.errorMessage }, { statusCode: null, isUp: false, errorMessage: "DNS lookup failed" });
});

test("records timeout and TLS failures without throwing", async () => {
  const timeout = await checkMonitorUrl("https://example.test", async () => { throw new DOMException("Timed out", "TimeoutError"); });
  const tlsError = Object.assign(new Error("certificate error"), { cause: { code: "CERT_HAS_EXPIRED" } });
  const tls = await checkMonitorUrl("https://example.test", async () => { throw tlsError; });
  assert.equal(timeout.errorMessage, "Request timed out");
  assert.equal(tls.errorMessage, "TLS/SSL validation failed");
});

test("only opens an incident once the consecutive-failure threshold is reached", () => {
  assert.equal(determineTransition(false, false, 1, 2), "NONE", "first failure is degraded, not down, at threshold 2");
  assert.equal(determineTransition(false, false, 2, 2), "DOWN", "second consecutive failure reaches the threshold");
  assert.equal(determineTransition(false, true, 3, 2), "NONE", "already down — do not re-open or re-alert");
  assert.equal(determineTransition(true, true, 0, 2), "RECOVERY", "a single success closes an open incident immediately");
  assert.equal(determineTransition(true, false, 0, 2), "NONE", "healthy and no incident: nothing happens");
});

test("schedules only monitors whose interval has elapsed", () => {
  const now = Date.parse("2026-08-22T12:00:00.000Z");
  assert.equal(isDue(null, 300, now), true);
  assert.equal(isDue(new Date(now - 299_000), 300, now), false);
  assert.equal(isDue(new Date(now - 300_000), 300, now), true);
});
