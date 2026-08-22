-- CreateEnum
CREATE TYPE "MembershipRole" AS ENUM ('OWNER', 'MEMBER');

-- CreateTable
CREATE TABLE "Workspace" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Workspace_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Membership" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "role" "MembershipRole" NOT NULL DEFAULT 'OWNER',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Membership_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Membership_userId_workspaceId_key" ON "Membership"("userId", "workspaceId");
CREATE INDEX "Membership_workspaceId_idx" ON "Membership"("workspaceId");

-- AddForeignKey
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- DataMigration: give every existing user their own workspace as OWNER (no-op on an empty User table)
DO $$
DECLARE
  existing_user RECORD;
  new_workspace_id TEXT;
BEGIN
  FOR existing_user IN SELECT "id", "name" FROM "User" LOOP
    new_workspace_id := md5(random()::text || clock_timestamp()::text);
    INSERT INTO "Workspace" ("id", "name", "createdAt") VALUES (new_workspace_id, existing_user."name" || '''s workspace', CURRENT_TIMESTAMP);
    INSERT INTO "Membership" ("id", "userId", "workspaceId", "role", "createdAt")
      VALUES (md5(random()::text || clock_timestamp()::text), existing_user."id", new_workspace_id, 'OWNER', CURRENT_TIMESTAMP);
  END LOOP;
END $$;

-- AlterTable: Monitor moves from userId to workspaceId
ALTER TABLE "Monitor" ADD COLUMN "workspaceId" TEXT;
UPDATE "Monitor" m SET "workspaceId" = mb."workspaceId" FROM "Membership" mb WHERE mb."userId" = m."userId";
ALTER TABLE "Monitor" ALTER COLUMN "workspaceId" SET NOT NULL;
ALTER TABLE "Monitor" DROP CONSTRAINT "Monitor_userId_fkey";
DROP INDEX "Monitor_userId_isActive_idx";
ALTER TABLE "Monitor" DROP COLUMN "userId";
CREATE INDEX "Monitor_workspaceId_isActive_idx" ON "Monitor"("workspaceId", "isActive");
ALTER TABLE "Monitor" ADD CONSTRAINT "Monitor_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AlterTable: BrowserTest moves from userId to workspaceId
ALTER TABLE "BrowserTest" ADD COLUMN "workspaceId" TEXT;
UPDATE "BrowserTest" bt SET "workspaceId" = mb."workspaceId" FROM "Membership" mb WHERE mb."userId" = bt."userId";
ALTER TABLE "BrowserTest" ALTER COLUMN "workspaceId" SET NOT NULL;
ALTER TABLE "BrowserTest" DROP CONSTRAINT "BrowserTest_userId_fkey";
DROP INDEX "BrowserTest_userId_isActive_idx";
ALTER TABLE "BrowserTest" DROP COLUMN "userId";
CREATE INDEX "BrowserTest_workspaceId_isActive_idx" ON "BrowserTest"("workspaceId", "isActive");
ALTER TABLE "BrowserTest" ADD CONSTRAINT "BrowserTest_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
