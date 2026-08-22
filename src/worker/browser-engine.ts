import { mkdir } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";
import { assertSafeMonitoringUrl } from "../lib/url-security";
import type { BrowserTestStep } from "./browser-test-schema";

type LocatorLike = { click(): Promise<void>; fill(value: string): Promise<void>; textContent(): Promise<string | null> };
type PageLike = { setDefaultTimeout(timeout: number): void; setDefaultNavigationTimeout(timeout: number): void; route(pattern: string, handler: (route: { request(): { url(): string }; abort(): Promise<void>; continue(): Promise<void> }) => Promise<void>): Promise<void>; goto(url: string, options: { waitUntil: "domcontentloaded" }): Promise<unknown>; locator(selector: string): LocatorLike; url(): string; screenshot(options: { path: string; fullPage: boolean }): Promise<unknown> };
type ContextLike = { newPage(): Promise<PageLike>; close(): Promise<void> };
type BrowserLike = { newContext(options: { acceptDownloads: boolean; serviceWorkers: "block" }): Promise<ContextLike>; close(): Promise<void> };
export type BrowserLauncher = { launch(options: { headless: boolean; args: string[] }): Promise<BrowserLike> };

export type FailureReason = "TARGET" | "WORKER";
export type BrowserExecutionResult = { success: boolean; durationMs: number; error: string | null; reason: FailureReason | null; screenshotRef: string | null };
const STEP_TIMEOUT_MS = 10_000;
// Bounds the whole run, not just one step — a slow-but-not-timed-out target (or a long step list)
// can't tie up worker resources indefinitely. Independent of any single step's own timeout.
const TOTAL_TIMEOUT_MS = 60_000;

export async function executeBrowserTest(testId: string, steps: BrowserTestStep[], launcher: BrowserLauncher = chromium as unknown as BrowserLauncher, validateUrl = assertSafeMonitoringUrl, totalTimeoutMs = TOTAL_TIMEOUT_MS): Promise<BrowserExecutionResult> {
  const started = performance.now();
  let browser: BrowserLike | undefined; let context: ContextLike | undefined; let page: PageLike | undefined;
  let stepsDone: Promise<void> | undefined;
  let budgetTimer: ReturnType<typeof setTimeout> | undefined;
  try {
    browser = await launcher.launch({ headless: true, args: ["--disable-dev-shm-usage", "--no-first-run", "--no-default-browser-check"] });
    context = await browser.newContext({ acceptDownloads: false, serviceWorkers: "block" });
    page = await context.newPage();
    page.setDefaultTimeout(STEP_TIMEOUT_MS); page.setDefaultNavigationTimeout(STEP_TIMEOUT_MS);
    await page.route("**/*", async (route) => {
      try { await validateUrl(route.request().url()); await route.continue(); }
      catch { await route.abort(); }
    });
    const pageForSteps = page;
    stepsDone = (async () => { for (const step of steps) await executeStep(pageForSteps, step, validateUrl); })();
    await Promise.race([
      stepsDone,
      new Promise<never>((_, reject) => { budgetTimer = setTimeout(() => reject(new Error(`Browser test exceeded its ${totalTimeoutMs}ms execution budget`)), totalTimeoutMs); }),
    ]);
    return { success: true, durationMs: Math.round(performance.now() - started), error: null, reason: null, screenshotRef: null };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message.slice(0, 1_000) : "Browser test failed";
    const screenshotRef = page ? await saveFailureScreenshot(page, testId) : null;
    // A page never came up means browser/context startup itself failed — that's our infrastructure,
    // not the target site. Once a page exists, any failure is about what happened on the target's page.
    const reason: FailureReason = page ? "TARGET" : "WORKER";
    return { success: false, durationMs: Math.round(performance.now() - started), error: errorMessage, reason, screenshotRef };
  } finally {
    // Whichever side of the race won, the timer must be cleared — otherwise it dangles for the full
    // budget on every successful run, which is both a resource leak and (in tests) a process hang.
    clearTimeout(budgetTimer);
    // If the total-timeout race cut this short, the step loop is still running against a page we're
    // about to close — swallow whatever it eventually throws instead of an unhandled rejection.
    stepsDone?.catch(() => undefined);
    await context?.close().catch(() => undefined);
    await browser?.close().catch(() => undefined);
  }
}

async function executeStep(page: PageLike, step: BrowserTestStep, validateUrl: (url: string) => Promise<unknown>) {
  if (step.type === "navigate") { await validateUrl(step.url); await page.goto(step.url, { waitUntil: "domcontentloaded" }); return; }
  if (step.type === "click") { await page.locator(step.selector).click(); return; }
  if (step.type === "fill") { await page.locator(step.selector).fill(step.value); return; }
  if (step.type === "assertText") {
    const content = await page.locator(step.selector ?? "body").textContent();
    if (!content?.includes(step.text)) throw new Error(`Expected text not found: ${step.text}`);
    return;
  }
  if (page.url() !== step.url) throw new Error(`Expected URL ${step.url}, received ${page.url()}`);
}

async function saveFailureScreenshot(page: PageLike, testId: string) {
  try {
    const directory = process.env.SCREENSHOT_DIR ?? path.join(process.cwd(), ".data", "screenshots");
    await mkdir(directory, { recursive: true });
    const reference = `browser-test-${testId}-${Date.now()}.png`;
    await page.screenshot({ path: path.join(directory, reference), fullPage: true });
    return reference;
  } catch { return null; }
}
