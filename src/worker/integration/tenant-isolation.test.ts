import assert from "node:assert/strict";
import test, { before, after } from "node:test";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";

// Exercises the real database with the exact query shape every monitors/browser-tests API route
// uses to scope data — `workspace: { memberships: { some: { user: { email } } } } }` — against real
// rows, rather than asserting the concept in the abstract. Requires DATABASE_URL (see .env);
// creates its own throwaway workspaces/users and always cleans them up, even on failure.
const prisma = new PrismaClient();
const suffix = randomUUID().slice(0, 8);
const emailA = `tenant-isolation-a-${suffix}@example.test`;
const emailB = `tenant-isolation-b-${suffix}@example.test`;
let monitorId: string;

before(async () => {
  const userA = await prisma.user.create({
    data: { email: emailA, name: "Tenant A", passwordHash: "not-a-real-hash", memberships: { create: { role: "OWNER", workspace: { create: { name: "Tenant A workspace" } } } } },
    include: { memberships: true },
  });
  await prisma.user.create({
    data: { email: emailB, name: "Tenant B", passwordHash: "not-a-real-hash", memberships: { create: { role: "OWNER", workspace: { create: { name: "Tenant B workspace" } } } } },
  });
  const monitor = await prisma.monitor.create({ data: { workspaceId: userA.memberships[0].workspaceId, name: "tenant-a-monitor", url: "https://example.test" } });
  monitorId = monitor.id;
});

after(async () => {
  await prisma.user.deleteMany({ where: { email: { in: [emailA, emailB] } } });
  await prisma.workspace.deleteMany({ where: { memberships: { none: {} } } });
  await prisma.$disconnect();
});

function isMember(email: string) { return { memberships: { some: { user: { email } } } } as const; }

test("a workspace member can see their own monitor", async () => {
  const found = await prisma.monitor.findFirst({ where: { id: monitorId, workspace: isMember(emailA) } });
  assert.ok(found, "the owning tenant should see its own monitor");
});

test("a different tenant's member cannot see it", async () => {
  const found = await prisma.monitor.findFirst({ where: { id: monitorId, workspace: isMember(emailB) } });
  assert.equal(found, null, "a different workspace must not resolve another workspace's monitor");
});

test("an email with no membership at all sees nothing", async () => {
  const found = await prisma.monitor.findFirst({ where: { id: monitorId, workspace: isMember(`nobody-${suffix}@example.test`) } });
  assert.equal(found, null);
});
