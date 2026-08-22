import assert from "node:assert/strict";
import test, { before, after } from "node:test";
import { chromium } from "playwright";
import { executeBrowserTest } from "../browser-engine";
import { startFixtureServer, type FixtureServer } from "./fixture-server";

let fixture: FixtureServer;
let chromiumUnavailable: string | false = false;
const allowUrl = async (url: string) => url;

before(async () => {
  fixture = await startFixtureServer();
  try {
    const browser = await chromium.launch({ headless: true });
    await browser.close();
  } catch (error) {
    chromiumUnavailable = `Chromium could not launch in this environment (${error instanceof Error ? error.message.split("\n")[0] : "unknown error"}) — skipping real-browser fixture tests.`;
  }
});
after(async () => { await fixture.close(); });

test("passes a real working checkout journey end to end", async (t) => {
  if (chromiumUnavailable) return t.skip(chromiumUnavailable);
  const result = await executeBrowserTest("fixture-working", [
    { type: "navigate", url: fixture.url + "/checkout/working" },
    { type: "click", selector: "#confirm" },
    { type: "assertText", text: "Thank you for your order" },
  ], undefined, allowUrl);
  assert.equal(result.success, true);
  assert.equal(result.reason, null);
});

test("fails a broken checkout — the button exists but never confirms", async (t) => {
  if (chromiumUnavailable) return t.skip(chromiumUnavailable);
  const result = await executeBrowserTest("fixture-broken", [
    { type: "navigate", url: fixture.url + "/checkout/broken" },
    { type: "click", selector: "#confirm" },
    { type: "assertText", text: "Thank you for your order" },
  ], undefined, allowUrl);
  assert.equal(result.success, false);
  assert.equal(result.reason, "TARGET");
  assert.ok(result.screenshotRef, "a failure screenshot should have been captured as evidence");
});

test("fails with a clear error when the expected button is missing", async (t) => {
  if (chromiumUnavailable) return t.skip(chromiumUnavailable);
  const result = await executeBrowserTest("fixture-missing", [
    { type: "navigate", url: fixture.url + "/checkout/missing-button" },
    { type: "click", selector: "#confirm" },
  ], undefined, allowUrl);
  assert.equal(result.success, false);
  assert.equal(result.reason, "TARGET");
});

test("fails when the site's markup changed and the recorded selector no longer matches", async (t) => {
  if (chromiumUnavailable) return t.skip(chromiumUnavailable);
  const result = await executeBrowserTest("fixture-changed-selector", [
    { type: "navigate", url: fixture.url + "/checkout/changed-selector" },
    { type: "click", selector: "#confirm" },
  ], undefined, allowUrl);
  assert.equal(result.success, false);
  assert.equal(result.reason, "TARGET");
});

test("fails when a client-side JS error silently prevents the expected confirmation", async (t) => {
  if (chromiumUnavailable) return t.skip(chromiumUnavailable);
  const result = await executeBrowserTest("fixture-js-error", [
    { type: "navigate", url: fixture.url + "/checkout/js-error" },
    { type: "click", selector: "#confirm" },
    { type: "assertText", text: "Thank you for your order" },
  ], undefined, allowUrl);
  assert.equal(result.success, false);
});
