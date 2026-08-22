-- Incident and Notification become dual-target: exactly one of monitorId/browserTestId is set,
-- enforced by a CHECK constraint (Prisma has no native polymorphic relation).

-- AlterTable: Incident
ALTER TABLE "Incident" ALTER COLUMN "monitorId" DROP NOT NULL;
ALTER TABLE "Incident" ADD COLUMN "browserTestId" TEXT;
ALTER TABLE "Incident" ADD CONSTRAINT "Incident_browserTestId_fkey" FOREIGN KEY ("browserTestId") REFERENCES "BrowserTest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Incident" ADD CONSTRAINT "Incident_exactly_one_target" CHECK (num_nonnulls("monitorId", "browserTestId") = 1);
CREATE INDEX "Incident_browserTestId_resolvedAt_idx" ON "Incident"("browserTestId", "resolvedAt");

-- AlterTable: Notification
ALTER TABLE "Notification" ALTER COLUMN "monitorId" DROP NOT NULL;
ALTER TABLE "Notification" ADD COLUMN "browserTestId" TEXT;
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_browserTestId_fkey" FOREIGN KEY ("browserTestId") REFERENCES "BrowserTest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_exactly_one_target" CHECK (num_nonnulls("monitorId", "browserTestId") = 1);
CREATE INDEX "Notification_browserTestId_type_sentAt_idx" ON "Notification"("browserTestId", "type", "sentAt");
