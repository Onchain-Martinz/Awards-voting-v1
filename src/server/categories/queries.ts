import "server-only";
import { prisma } from "@/lib/db";

/** All categories for an event (admin view), ordered for display. */
export async function listCategories(eventId: string) {
  return prisma.category.findMany({
    where: { eventId },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    include: { _count: { select: { candidates: true } } },
  });
}

/** Active categories with at least the info needed for public listing. */
export async function listPublicCategories(eventId: string) {
  return prisma.category.findMany({
    where: { eventId, isActive: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    include: {
      _count: { select: { candidates: { where: { isActive: true } } } },
    },
  });
}

export async function getCategoryBySlug(eventId: string, slug: string) {
  return prisma.category.findFirst({ where: { eventId, slug, isActive: true } });
}

export async function getCategoryById(id: string) {
  return prisma.category.findUnique({ where: { id } });
}
