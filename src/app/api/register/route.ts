import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const schema = z.object({ name: z.string().trim().min(1).max(80).optional(), email: z.string().email(), password: z.string().min(12).max(128) });

export async function POST(request: Request) {
  const body = schema.safeParse(await request.json());
  if (!body.success) return NextResponse.json({ error: "Use a valid email and a password of at least 12 characters." }, { status: 400 });
  const email = body.data.email.toLowerCase();
  const exists = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (exists) return NextResponse.json({ error: "An account already exists for this email." }, { status: 409 });
  const name = body.data.name ?? email.split("@")[0];
  await prisma.user.create({
    data: {
      email,
      name,
      passwordHash: await bcrypt.hash(body.data.password, 12),
      memberships: { create: { role: "OWNER", workspace: { create: { name: `${name}'s workspace` } } } },
    },
  });
  return NextResponse.json({ ok: true }, { status: 201 });
}
