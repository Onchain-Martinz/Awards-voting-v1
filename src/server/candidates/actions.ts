"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import {
  type ActionState,
  errorState,
  successState,
  fromZodFlatten,
} from "@/lib/action-state";
import { candidateSchema } from "@/validation/schemas";
import { requireAdmin } from "@/server/admin-auth/guard";
import { getCanonicalEvent } from "@/server/event/queries";

function revalidateCandidatePaths() {
  revalidatePath("/admin/setup");
  revalidatePath("/admin");
  revalidatePath("/", "layout");
}

/** Confirms the category belongs to the event before linking a candidate. */
async function assertCategory(eventId: string, categoryId: string) {
  const category = await prisma.category.findFirst({
    where: { id: categoryId, eventId },
    select: { id: true },
  });
  return Boolean(category);
}

export async function createCandidateAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireAdmin();

  const parsed = candidateSchema.safeParse({
    categoryId: formData.get("categoryId"),
    fullName: formData.get("fullName"),
    photoUrl: formData.get("photoUrl"),
    level: formData.get("level"),
    programme: formData.get("programme"),
    bio: formData.get("bio"),
    isActive: formData.get("isActive"),
  });
  if (!parsed.success) {
    return errorState(
      "Please fix the errors below.",
      fromZodFlatten(parsed.error.flatten().fieldErrors),
    );
  }

  // Single-event system: candidates always belong to the one canonical event.
  const event = await getCanonicalEvent();
  const data = parsed.data;
  if (!(await assertCategory(event.id, data.categoryId))) {
    return errorState("Selected category does not exist.", {
      categoryId: ["Selected category does not exist."],
    });
  }

  await prisma.candidate.create({
    data: {
      eventId: event.id,
      categoryId: data.categoryId,
      fullName: data.fullName,
      photoUrl: data.photoUrl ?? null,
      level: data.level ?? null,
      programme: data.programme ?? null,
      bio: data.bio ?? null,
      isActive: data.isActive,
    },
  });

  revalidateCandidatePaths();
  return successState("Candidate added.");
}

export async function updateCandidateAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireAdmin();

  const id = String(formData.get("id") ?? "");
  if (!id) return errorState("Missing candidate id.");

  const existing = await prisma.candidate.findUnique({ where: { id } });
  if (!existing) return errorState("Candidate not found.");

  const parsed = candidateSchema.safeParse({
    categoryId: formData.get("categoryId"),
    fullName: formData.get("fullName"),
    photoUrl: formData.get("photoUrl"),
    level: formData.get("level"),
    programme: formData.get("programme"),
    bio: formData.get("bio"),
    isActive: formData.get("isActive"),
  });
  if (!parsed.success) {
    return errorState(
      "Please fix the errors below.",
      fromZodFlatten(parsed.error.flatten().fieldErrors),
    );
  }

  const data = parsed.data;
  if (!(await assertCategory(existing.eventId, data.categoryId))) {
    return errorState("Selected category does not exist.", {
      categoryId: ["Selected category does not exist."],
    });
  }

  await prisma.candidate.update({
    where: { id },
    data: {
      categoryId: data.categoryId,
      fullName: data.fullName,
      photoUrl: data.photoUrl ?? null,
      level: data.level ?? null,
      programme: data.programme ?? null,
      bio: data.bio ?? null,
      isActive: data.isActive,
    },
  });

  revalidateCandidatePaths();
  return successState("Candidate updated.");
}

/** Deletes a candidate, or archives when payment records reference it. */
export async function deleteCandidateAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (!id) return;

  const counts = await prisma.candidate.findUnique({
    where: { id },
    select: { _count: { select: { transactions: true } } },
  });
  if (!counts) return;

  if (counts._count.transactions > 0) {
    await prisma.candidate.update({ where: { id }, data: { isActive: false } });
  } else {
    await prisma.candidate.delete({ where: { id } });
  }

  revalidateCandidatePaths();
}
