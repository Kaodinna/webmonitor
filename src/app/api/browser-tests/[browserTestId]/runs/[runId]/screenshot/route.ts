import { readFile } from "node:fs/promises";
import path from "node:path";
import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(_: Request, { params }: { params: Promise<{ browserTestId: string; runId: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { browserTestId, runId } = await params;
  const run = await prisma.browserTestRun.findFirst({ where: { id: runId, browserTestId, browserTest: { workspace: { memberships: { some: { user: { email: session.user.email } } } } } } });
  if (!run?.screenshotRef) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const directory = process.env.SCREENSHOT_DIR ?? path.join(process.cwd(), ".data", "screenshots");
  try {
    const file = await readFile(path.join(directory, path.basename(run.screenshotRef)));
    return new NextResponse(new Uint8Array(file), { headers: { "Content-Type": "image/png", "Cache-Control": "private, max-age=31536000, immutable" } });
  } catch {
    return NextResponse.json({ error: "Screenshot unavailable" }, { status: 404 });
  }
}
