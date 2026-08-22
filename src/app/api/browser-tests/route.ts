import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { browserTestQueue } from "@/lib/queue";
import { browserTestSchema } from "@/worker/browser-test-schema";
import { currentWorkspaceId } from "@/lib/workspace";

async function workspaceId() {
  const session = await getServerSession(authOptions);
  return session?.user?.email ? currentWorkspaceId(session.user.email) : undefined;
}

export async function GET() {
  const id = await workspaceId();
  if (!id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const tests = await prisma.browserTest.findMany({ where: { workspaceId: id }, include: { runs: { orderBy: { timestamp: "desc" }, take: 1 } }, orderBy: { createdAt: "desc" } });
  return NextResponse.json(tests);
}

export async function POST(request: Request) {
  const id = await workspaceId();
  if (!id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = browserTestSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid browser test definition.", details: parsed.error.flatten() }, { status: 400 });
  const test = await prisma.browserTest.create({ data: { workspaceId: id, name: parsed.data.name, steps: parsed.data.steps, intervalSeconds: parsed.data.intervalSeconds, failureThreshold: parsed.data.failureThreshold } });
  await browserTestQueue.add("run", { browserTestId: test.id }, { jobId: `browser-test-${test.id}`, removeOnComplete: 1_000, removeOnFail: 1_000 });
  return NextResponse.json(test, { status: 201 });
}
