import { prisma } from "@/lib/prisma";

// Every account gets exactly one workspace today (created at signup). This resolves
// to that workspace. When multi-workspace membership/switching ships, this becomes
// "the active workspace for this session" instead of "the first membership".
export async function currentWorkspaceId(email: string) {
  const membership = await prisma.membership.findFirst({ where: { user: { email } }, orderBy: { createdAt: "asc" }, select: { workspaceId: true } });
  return membership?.workspaceId;
}
