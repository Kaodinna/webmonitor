-- CreateTable
CREATE TABLE "BrowserTest" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "steps" JSONB NOT NULL,
    "intervalSeconds" INTEGER NOT NULL DEFAULT 900,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BrowserTest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BrowserTestRun" (
    "id" TEXT NOT NULL,
    "browserTestId" TEXT NOT NULL,
    "success" BOOLEAN NOT NULL,
    "durationMs" INTEGER NOT NULL,
    "error" TEXT,
    "screenshotRef" TEXT,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BrowserTestRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BrowserTest_userId_isActive_idx" ON "BrowserTest"("userId", "isActive");

-- CreateIndex
CREATE INDEX "BrowserTestRun_browserTestId_timestamp_idx" ON "BrowserTestRun"("browserTestId", "timestamp");

-- AddForeignKey
ALTER TABLE "BrowserTest" ADD CONSTRAINT "BrowserTest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BrowserTestRun" ADD CONSTRAINT "BrowserTestRun_browserTestId_fkey" FOREIGN KEY ("browserTestId") REFERENCES "BrowserTest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
