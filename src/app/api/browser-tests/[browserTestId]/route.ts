import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

async function ownedBrowserTest(browserTestId: string) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) return null;
  return prisma.browserTest.findFirst({ where: { id: browserTestId, workspace: { memberships: { some: { user: { email: session.user.email } } } } } });
}

export async function PATCH(request: Request, { params }: { params: Promise<{ browserTestId: string }> }) {
  const { browserTestId } = await params;
  const test = await ownedBrowserTest(browserTestId);
  if (!test) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const body = await request.json();
  if (typeof body.isActive !== "boolean") return NextResponse.json({ error: "isActive must be a boolean." }, { status: 400 });
  return NextResponse.json(await prisma.browserTest.update({ where: { id: test.id }, data: { isActive: body.isActive } }));
}

export async function DELETE(_: Request, { params }: { params: Promise<{ browserTestId: string }> }) {
  const { browserTestId } = await params;
  const test = await ownedBrowserTest(browserTestId);
  if (!test) return NextResponse.json({ error: "Not found" }, { status: 404 });
  await prisma.browserTest.delete({ where: { id: test.id } });
  return new NextResponse(null, { status: 204 });
}
