import assert from "node:assert/strict";
import test from "node:test";
import { executeBrowserTest, type BrowserLauncher } from "./browser-engine";
import { browserTestSchema } from "./browser-test-schema";

function fakeLauncher({ content = "Welcome to SitePulse", failClick = false, hangClick = false } = {}) {
  const closed = { context: false, browser: false };
  const page = {
    setDefaultTimeout() {}, setDefaultNavigationTimeout() {}, async route() {}, async goto() {}, url: () => "https://example.test/dashboard",
    locator: () => ({ async click() { if (hangClick) return new Promise<void>(() => undefined); if (failClick) throw new Error("Element not found"); }, async fill() {}, async textContent() { return content; } }),
    async screenshot() {},
  };
  const launcher: BrowserLauncher = {
    async launch() {
      return {
        async newContext() { return { async newPage() { return page; }, async close() { closed.context = true; } }; },
        async close() { closed.browser = true; },
      };
    },
  };
  return { launcher, closed };
}

const allowUrl = async (url: string) => url;
const rejectUrl = async () => { throw new Error("Private network URLs cannot be monitored."); };

function brokenLauncher(): BrowserLauncher {
  return { async launch() { throw new Error("browserType.launch: Executable doesn't exist"); } };
}

test("validates declarative browser-test definitions", () => {
  assert.equal(browserTestSchema.safeParse({ name: "Checkout", steps: [{ type: "click", selector: "button" }] }).success, false);
  assert.equal(browserTestSchema.safeParse({ name: "Checkout", steps: [{ type: "navigate", url: "https://example.test" }, { type: "assertText", text: "Welcome" }] }).success, true);
});

test("rejects malformed URLs without throwing", () => {
  assert.doesNotThrow(() => browserTestSchema.safeParse({ name: "Checkout", steps: [{ type: "navigate", url: "not-a-url" }] }));
  assert.equal(browserTestSchema.safeParse({ name: "Checkout", steps: [{ type: "navigate", url: "not-a-url" }] }).success, false);
});

test("executes safe declarative steps successfully", async () => {
  const { launcher, closed } = fakeLauncher();
  const result = await executeBrowserTest("test-1", [{ type: "navigate", url: "https://example.test" }, { type: "fill", selector: "#email", value: "user@example.test" }, { type: "assertText", text: "Welcome" }, { type: "assertUrl", url: "https://example.test/dashboard" }], launcher, allowUrl);
  assert.equal(result.success, true);
  assert.equal(result.error, null);
  assert.equal(result.reason, null);
  assert.equal(result.screenshotRef, null);
  assert.equal(closed.context, true);
  assert.equal(closed.browser, true);
});

test("returns a failure and screenshot reference when a step fails", async () => {
  const { launcher } = fakeLauncher({ failClick: true });
  const result = await executeBrowserTest("test-2", [{ type: "navigate", url: "https://example.test" }, { type: "click", selector: "#missing" }], launcher, allowUrl);
  assert.equal(result.success, false);
  assert.equal(result.reason, "TARGET");
  assert.match(result.error ?? "", /Element not found/);
  assert.match(result.screenshotRef ?? "", /^browser-test-test-2-/);
});

test("classifies a browser/infra startup failure as a WORKER failure, not a TARGET failure", async () => {
  const result = await executeBrowserTest("test-6", [{ type: "navigate", url: "https://example.test" }], brokenLauncher(), allowUrl);
  assert.equal(result.success, false);
  assert.equal(result.reason, "WORKER");
  assert.equal(result.screenshotRef, null);
});

test("fails the whole run once it exceeds its total execution budget, even if no single step timed out", async () => {
  const { launcher, closed } = fakeLauncher({ hangClick: true });
  const result = await executeBrowserTest("test-7", [{ type: "navigate", url: "https://example.test" }, { type: "click", selector: "#slow" }], launcher, allowUrl, 25);
  assert.equal(result.success, false);
  assert.equal(result.reason, "TARGET");
  assert.match(result.error ?? "", /execution budget/);
  assert.equal(closed.context, true);
  assert.equal(closed.browser, true);
});

test("fails when the rendered text does not match the assertion", async () => {
  const { launcher } = fakeLauncher({ content: "Something else entirely" });
  const result = await executeBrowserTest("test-3", [{ type: "navigate", url: "https://example.test" }, { type: "assertText", text: "Welcome" }], launcher, allowUrl);
  assert.equal(result.success, false);
  assert.match(result.error ?? "", /Expected text not found/);
});

test("fails when the final URL does not match the assertion", async () => {
  const { launcher } = fakeLauncher();
  const result = await executeBrowserTest("test-4", [{ type: "navigate", url: "https://example.test" }, { type: "assertUrl", url: "https://example.test/other" }], launcher, allowUrl);
  assert.equal(result.success, false);
  assert.match(result.error ?? "", /Expected URL/);
});

test("rejects navigation to disallowed URLs before touching the browser and still closes resources", async () => {
  const { launcher, closed } = fakeLauncher();
  const result = await executeBrowserTest("test-5", [{ type: "navigate", url: "https://169.254.169.254/latest/meta-data" }], launcher, rejectUrl);
  assert.equal(result.success, false);
  assert.match(result.error ?? "", /Private network URLs cannot be monitored/);
  assert.equal(closed.context, true);
  assert.equal(closed.browser, true);
});
