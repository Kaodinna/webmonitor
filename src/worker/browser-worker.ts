import { Queue, Worker } from "bullmq";
import { NotificationType, PrismaClient } from "@prisma/client";
import { BROWSER_TEST_QUEUE, SEND_NOTIFICATION_QUEUE } from "../lib/queue";
import { prisma } from "../lib/prisma";
import { redis } from "../lib/redis";
import { determineTransition } from "./monitoring";
import { executeBrowserTest } from "./browser-engine";
import { browserTestSchema } from "./browser-test-schema";

// The only process that imports Playwright and executes untrusted third-party pages. Kept as its
// own deployable unit — separate from `index.ts` (HTTP checks, notifications, scheduling) — so a
// browser hang, crash, or resource spike here can never affect uptime checks or alert delivery.
// Run with `npm run worker:browser`, independently scalable/restartable from the core worker.
type BrowserTestJob = { browserTestId: string };
const notificationQueue = new Queue<{ notificationId: string }>(SEND_NOTIFICATION_QUEUE, { connection: redis });

async function persistBrowserTestRun(client: PrismaClient, browserTestId: string, failureThreshold: number, result: Awaited<ReturnType<typeof executeBrowserTest>>) {
  if (result.reason === "WORKER") {
    // SitePulse's own execution failed (e.g. the browser couldn't launch) — record it for our own
    // debugging, but never treat it as evidence the customer's journey is broken: it never touches
    // the failure streak, never opens an incident, and never sends a customer-facing alert.
    await client.browserTestRun.create({ data: { browserTestId, success: result.success, durationMs: result.durationMs, error: result.error, reason: result.reason, screenshotRef: result.screenshotRef } });
    return null;
  }
  return client.$transaction(async (tx) => {
    const test = await tx.browserTest.findUniqueOrThrow({ where: { id: browserTestId }, select: { consecutiveFailures: true } });
    const openIncident = await tx.incident.findFirst({ where: { browserTestId, resolvedAt: null }, orderBy: { startedAt: "desc" } });
    await tx.browserTestRun.create({ data: { browserTestId, success: result.success, durationMs: result.durationMs, error: result.error, reason: result.reason, screenshotRef: result.screenshotRef } });
    const consecutiveFailures = result.success ? 0 : test.consecutiveFailures + 1;
    await tx.browserTest.update({ where: { id: browserTestId }, data: { consecutiveFailures } });
    const transition = determineTransition(result.success, Boolean(openIncident), consecutiveFailures, failureThreshold);
    if (transition === "DOWN") {
      await tx.incident.create({ data: { browserTestId, reason: result.error ?? "Browser test failed" } });
      return tx.notification.create({ data: { browserTestId, type: NotificationType.DOWN } });
    }
    if (transition === "RECOVERY" && openIncident) {
      await tx.incident.update({ where: { id: openIncident.id }, data: { resolvedAt: new Date() } });
      return tx.notification.create({ data: { browserTestId, type: NotificationType.RECOVERY } });
    }
    return null;
  });
}

new Worker<BrowserTestJob>(BROWSER_TEST_QUEUE, async (job) => {
  const test = await prisma.browserTest.findUnique({ where: { id: job.data.browserTestId }, select: { id: true, isActive: true, steps: true, failureThreshold: true } });
  if (!test?.isActive) return;
  const definition = browserTestSchema.parse({ name: "stored-test", steps: test.steps });
  const result = await executeBrowserTest(test.id, definition.steps);
  const notification = await persistBrowserTestRun(prisma, test.id, test.failureThreshold, result);
  if (notification) await notificationQueue.add("send", { notificationId: notification.id }, { jobId: `notification-${notification.id}`, attempts: 5, backoff: { type: "exponential", delay: 1_000 } });
}, { connection: redis, concurrency: 2 });
