import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { monitorQueue } from "@/lib/queue";
import { assertSafeMonitoringUrl } from "@/lib/url-security";
import { monitorSchema } from "@/lib/validation";
import { currentWorkspaceId } from "@/lib/workspace";

async function workspaceId() {
  const session = await getServerSession(authOptions);
  return session?.user?.email ? currentWorkspaceId(session.user.email) : undefined;
}

export async function GET() {
  const id = await workspaceId();
  if (!id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const monitors = await prisma.monitor.findMany({ where: { workspaceId: id }, include: { checks: { orderBy: { checkedAt: "desc" }, take: 1 } }, orderBy: { createdAt: "desc" } });
  return NextResponse.json(monitors);
}

export async function POST(request: Request) {
  const id = await workspaceId();
  if (!id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = monitorSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid monitor details." }, { status: 400 });
  try {
    const url = await assertSafeMonitoringUrl(parsed.data.url);
    const monitor = await prisma.monitor.create({ data: { ...parsed.data, url, workspaceId: id } });
    await monitorQueue.add("check", { monitorId: monitor.id }, { jobId: `check-${monitor.id}`, removeOnComplete: 1000, removeOnFail: 1000 });
    return NextResponse.json(monitor, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to create monitor." }, { status: 400 });
  }
}
