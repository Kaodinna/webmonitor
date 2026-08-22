import { Queue } from "bullmq";
import { redis } from "@/lib/redis";

export const CHECK_MONITOR_QUEUE = "check-monitor";
export const SEND_NOTIFICATION_QUEUE = "send-notification";
export const BROWSER_TEST_QUEUE = "browser-test";

export const monitorQueue = new Queue(CHECK_MONITOR_QUEUE, { connection: redis });
export const notificationQueue = new Queue(SEND_NOTIFICATION_QUEUE, { connection: redis });
export const browserTestQueue = new Queue(BROWSER_TEST_QUEUE, { connection: redis });
