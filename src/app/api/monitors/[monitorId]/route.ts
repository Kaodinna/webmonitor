import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

async function ownedMonitor(monitorId: string) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) return null;
  return prisma.monitor.findFirst({ where: { id: monitorId, workspace: { memberships: { some: { user: { email: session.user.email } } } } } });
}

export async function PATCH(request: Request, { params }: { params: Promise<{ monitorId: string }> }) {
  const { monitorId } = await params;
  const monitor = await ownedMonitor(monitorId);
  if (!monitor) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const body = await request.json();
  if (typeof body.isActive !== "boolean") return NextResponse.json({ error: "isActive must be a boolean." }, { status: 400 });
  return NextResponse.json(await prisma.monitor.update({ where: { id: monitor.id }, data: { isActive: body.isActive } }));
}

export async function DELETE(_: Request, { params }: { params: Promise<{ monitorId: string }> }) {
  const { monitorId } = await params;
  const monitor = await ownedMonitor(monitorId);
  if (!monitor) return NextResponse.json({ error: "Not found" }, { status: 404 });
  await prisma.monitor.delete({ where: { id: monitor.id } });
  return new NextResponse(null, { status: 204 });
}
