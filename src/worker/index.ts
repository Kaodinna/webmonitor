import { Queue, Worker } from "bullmq";
import { NotificationType, PrismaClient } from "@prisma/client";
import { Resend } from "resend";
import { BROWSER_TEST_QUEUE, CHECK_MONITOR_QUEUE, SEND_NOTIFICATION_QUEUE } from "../lib/queue";
import { prisma } from "../lib/prisma";
import { redis } from "../lib/redis";
import { assertSafeMonitoringUrl } from "../lib/url-security";
import { checkMonitorUrl, determineTransition, isDue } from "./monitoring";

// This process runs HTTP checks, sends notifications, and schedules due work — including enqueuing
// browser-test jobs. It never imports Playwright or executes untrusted third-party pages itself;
// that runs in the separate `browser-worker.ts` process (see `npm run worker:browser`) so a browser
// hang/crash/resource spike there can't affect uptime checks or alert delivery.
type CheckJob = { monitorId: string };
type NotificationJob = { notificationId: string };
type BrowserTestJob = { browserTestId: string };
const checkQueue = new Queue<CheckJob>(CHECK_MONITOR_QUEUE, { connection: redis });
const notificationQueue = new Queue<NotificationJob>(SEND_NOTIFICATION_QUEUE, { connection: redis });
const browserTestQueue = new Queue<BrowserTestJob>(BROWSER_TEST_QUEUE, { connection: redis });

async function persistCheck(client: PrismaClient, monitorId: string, failureThreshold: number, result: Awaited<ReturnType<typeof checkMonitorUrl>>) {
  return client.$transaction(async (tx) => {
    const monitor = await tx.monitor.findUniqueOrThrow({ where: { id: monitorId }, select: { consecutiveFailures: true } });
    const openIncident = await tx.incident.findFirst({ where: { monitorId, resolvedAt: null }, orderBy: { startedAt: "desc" } });
    await tx.monitorCheck.create({ data: { monitorId, ...result } });
    const consecutiveFailures = result.isUp ? 0 : monitor.consecutiveFailures + 1;
    await tx.monitor.update({ where: { id: monitorId }, data: { consecutiveFailures } });
    const transition = determineTransition(result.isUp, Boolean(openIncident), consecutiveFailures, failureThreshold);
    if (transition === "DOWN") {
      await tx.incident.create({ data: { monitorId, reason: result.errorMessage ?? `HTTP ${result.statusCode}` } });
      return tx.notification.create({ data: { monitorId, type: NotificationType.DOWN } });
    }
    if (transition === "RECOVERY" && openIncident) {
      await tx.incident.update({ where: { id: openIncident.id }, data: { resolvedAt: new Date() } });
      return tx.notification.create({ data: { monitorId, type: NotificationType.RECOVERY } });
    }
    return null;
  });
}

new Worker<CheckJob>(CHECK_MONITOR_QUEUE, async (job) => {
  const monitor = await prisma.monitor.findUnique({ where: { id: job.data.monitorId }, select: { id: true, url: true, isActive: true, failureThreshold: true } });
  if (!monitor?.isActive) return;
  let result;
  try { result = await checkMonitorUrl(await assertSafeMonitoringUrl(monitor.url)); }
  catch (error) { result = { statusCode: null, responseTimeMs: null, isUp: false, errorMessage: error instanceof Error ? error.message.slice(0, 500) : "Request failed" }; }
  const notification = await persistCheck(prisma, monitor.id, monitor.failureThreshold, result);
  if (notification) await notificationQueue.add("send", { notificationId: notification.id }, { jobId: `notification-${notification.id}`, attempts: 5, backoff: { type: "exponential", delay: 1_000 } });
}, { connection: redis, concurrency: 10 });

new Worker<NotificationJob>(SEND_NOTIFICATION_QUEUE, async (job) => {
  const notification = await prisma.notification.findUnique({
    where: { id: job.data.notificationId },
    include: {
      monitor: { include: { workspace: { include: { memberships: { include: { user: { select: { email: true } } } } } } } },
      browserTest: { include: { workspace: { include: { memberships: { include: { user: { select: { email: true } } } } } } } },
    },
  });
  if (!notification || notification.sentAt) return;
  const workspace = notification.monitor?.workspace ?? notification.browserTest?.workspace;
  if (!workspace) return;
  const recipients = workspace.memberships.map((membership) => membership.user.email);
  if (!recipients.length) return;
  if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) throw new Error("RESEND_API_KEY and EMAIL_FROM are required to send notifications");
  const isDown = notification.type === NotificationType.DOWN;
  const subject = notification.monitor
    ? `${isDown ? "Downtime detected" : "Recovered"}: ${notification.monitor.name}`
    : `${isDown ? "Failing" : "Recovered"}: ${notification.browserTest!.name}`;
  const text = notification.monitor
    ? `${notification.monitor.url} is ${isDown ? "not responding" : "responding again"}.`
    : `The "${notification.browserTest!.name}" browser test is ${isDown ? "now failing" : "passing again"}.`;
  await new Resend(process.env.RESEND_API_KEY).emails.send({ from: process.env.EMAIL_FROM, to: recipients, subject, text });
  await prisma.notification.update({ where: { id: notification.id }, data: { sentAt: new Date() } });
}, { connection: redis, concurrency: 5 });

async function enqueueDueMonitors() {
  const monitors = await prisma.monitor.findMany({ where: { isActive: true }, select: { id: true, intervalSeconds: true, checks: { orderBy: { checkedAt: "desc" }, take: 1, select: { checkedAt: true } } } });
  await Promise.all(monitors.filter((monitor) => isDue(monitor.checks[0]?.checkedAt ?? null, monitor.intervalSeconds)).map((monitor) => checkQueue.add("check", { monitorId: monitor.id }, { jobId: `check-${monitor.id}`, removeOnComplete: 1_000, removeOnFail: 1_000 })));
}

async function enqueueDueBrowserTests() {
  const tests = await prisma.browserTest.findMany({ where: { isActive: true }, select: { id: true, intervalSeconds: true, runs: { orderBy: { timestamp: "desc" }, take: 1, select: { timestamp: true } } } });
  await Promise.all(tests.filter((test) => isDue(test.runs[0]?.timestamp ?? null, test.intervalSeconds)).map((test) => browserTestQueue.add("run", { browserTestId: test.id }, { jobId: `browser-test-${test.id}`, removeOnComplete: 1_000, removeOnFail: 1_000 })));
}

async function enqueueDueJobs() { await Promise.all([enqueueDueMonitors(), enqueueDueBrowserTests()]); }
void enqueueDueJobs();
setInterval(() => void enqueueDueJobs(), 60_000);
