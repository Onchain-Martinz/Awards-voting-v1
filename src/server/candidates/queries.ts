import "server-only";
import { prisma } from "@/lib/db";

/** Admin candidate list, optionally filtered by category. */
export async function listCandidates(eventId: string, categoryId?: string) {
  return prisma.candidate.findMany({
    where: { eventId, ...(categoryId ? { categoryId } : {}) },
    orderBy: [{ createdAt: "desc" }],
    include: {
      category: { select: { id: true, name: true } },
      _count: { select: { transactions: true } },
    },
  });
}

export async function getCandidateById(id: string) {
  return prisma.candidate.findUnique({ where: { id } });
}

/**
 * Public, votable candidate: active + within an active category + belonging to
 * the current public-active event. Constraining to `event.isPublicActive`
 * prevents candidates from archived/non-public events being voted on (and paid
 * for) via a direct URL.
 */
export async function getVotableCandidate(id: string) {
  return prisma.candidate.findFirst({
    where: {
      id,
      isActive: true,
      category: { isActive: true },
      event: { isPublicActive: true },
    },
    include: {
      category: { select: { id: true, name: true, slug: true } },
      event: true,
    },
  });
}

/** Active candidates in a category (public grid). */
export async function listPublicCandidates(categoryId: string) {
  return prisma.candidate.findMany({
    where: { categoryId, isActive: true },
    orderBy: [{ totalVotes: "desc" }, { fullName: "asc" }],
  });
}
