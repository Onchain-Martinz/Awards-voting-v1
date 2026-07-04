"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import {
  type ActionState,
  errorState,
  successState,
  fromZodFlatten,
} from "@/lib/action-state";
import { categorySchema } from "@/validation/schemas";
import { slugify } from "@/lib/utils";
import { requireAdmin } from "@/server/admin-auth/guard";
import { getCanonicalEvent } from "@/server/event/queries";

/** Ensures the slug is unique within the event, appending -2, -3, … if needed. */
async function uniqueSlug(
  eventId: string,
  base: string,
  ignoreId?: string,
): Promise<string> {
  const root = slugify(base) || "category";
  let candidate = root;
  let n = 1;
  // Loop until we find a slug not used by another category.
  while (true) {
    const clash = await prisma.category.findFirst({
      where: { eventId, slug: candidate, ...(ignoreId ? { id: { not: ignoreId } } : {}) },
      select: { id: true },
    });
    if (!clash) return candidate;
    n += 1;
    candidate = `${root}-${n}`;
  }
}

function revalidateCategoryPaths() {
  revalidatePath("/admin/setup");
  revalidatePath("/admin");
  revalidatePath("/", "layout");
}

export async function createCategoryAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireAdmin();

  const parsed = categorySchema.safeParse({
    name: formData.get("name"),
    slug: formData.get("slug"),
    description: formData.get("description"),
    isActive: formData.get("isActive"),
    sortOrder: formData.get("sortOrder"),
  });
  if (!parsed.success) {
    return errorState(
      "Please fix the errors below.",
      fromZodFlatten(parsed.error.flatten().fieldErrors),
    );
  }

  // Single-event system: categories always belong to the one canonical event.
  const event = await getCanonicalEvent();
  const data = parsed.data;
  const slug = await uniqueSlug(event.id, data.slug ?? data.name);

  await prisma.category.create({
    data: {
      eventId: event.id,
      name: data.name,
      slug,
      description: data.description ?? null,
      isActive: data.isActive,
      sortOrder: data.sortOrder,
    },
  });

  revalidateCategoryPaths();
  return successState("Category created.");
}

export async function updateCategoryAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireAdmin();

  const id = String(formData.get("id") ?? "");
  if (!id) return errorState("Missing category id.");

  const existing = await prisma.category.findUnique({ where: { id } });
  if (!existing) return errorState("Category not found.");

  const parsed = categorySchema.safeParse({
    name: formData.get("name"),
    slug: formData.get("slug"),
    description: formData.get("description"),
    isActive: formData.get("isActive"),
    sortOrder: formData.get("sortOrder"),
  });
  if (!parsed.success) {
    return errorState(
      "Please fix the errors below.",
      fromZodFlatten(parsed.error.flatten().fieldErrors),
    );
  }

  const data = parsed.data;
  const slug = await uniqueSlug(
    existing.eventId,
    data.slug ?? data.name,
    existing.id,
  );

  await prisma.category.update({
    where: { id },
    data: {
      name: data.name,
      slug,
      description: data.description ?? null,
      isActive: data.isActive,
      sortOrder: data.sortOrder,
    },
  });

  revalidateCategoryPaths();
  return successState("Category updated.");
}

/**
 * Deletes a category, or archives it (isActive=false) when it already has
 * candidates/transactions so records are never lost. Server action bound to a
 * simple <form>.
 */
export async function deleteCategoryAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (!id) return;

  const counts = await prisma.category.findUnique({
    where: { id },
    select: {
      _count: { select: { candidates: true, transactions: true } },
    },
  });
  if (!counts) return;

  if (counts._count.candidates > 0 || counts._count.transactions > 0) {
    await prisma.category.update({ where: { id }, data: { isActive: false } });
  } else {
    await prisma.category.delete({ where: { id } });
  }

  revalidateCategoryPaths();
}
