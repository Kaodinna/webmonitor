-- CreateEnum
CREATE TYPE "FailureReason" AS ENUM ('TARGET', 'WORKER');

-- AlterTable: consecutive-failure threshold + running streak counter
ALTER TABLE "Monitor" ADD COLUMN "failureThreshold" INTEGER NOT NULL DEFAULT 2;
ALTER TABLE "Monitor" ADD COLUMN "consecutiveFailures" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "BrowserTest" ADD COLUMN "failureThreshold" INTEGER NOT NULL DEFAULT 2;
ALTER TABLE "BrowserTest" ADD COLUMN "consecutiveFailures" INTEGER NOT NULL DEFAULT 0;

-- AlterTable: classify a failed run as a real target failure vs a SitePulse-side worker failure
ALTER TABLE "BrowserTestRun" ADD COLUMN "reason" "FailureReason";
