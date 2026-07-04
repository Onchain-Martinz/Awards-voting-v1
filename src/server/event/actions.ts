"use server";

import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/db";
import {
  type ActionState,
  errorState,
  successState,
  fromZodFlatten,
} from "@/lib/action-state";
import { eventSettingsSchema } from "@/validation/schemas";
import { requireAdmin } from "@/server/admin-auth/guard";
import { getCanonicalEvent, createEvent } from "./queries";

export async function updateEventAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireAdmin();

  const parsed = eventSettingsSchema.safeParse({
    title: formData.get("title"),
    subtitle: formData.get("subtitle"),
    description: formData.get("description"),
    bannerImageUrl: formData.get("bannerImageUrl"),
    votePrice: formData.get("votePrice"),
    status: formData.get("status"),
    showLeaderboardDuringVoting: formData.get("showLeaderboardDuringVoting"),
    showResultsAfterClose: formData.get("showResultsAfterClose"),
    startAt: formData.get("startAt"),
    endAt: formData.get("endAt"),
  });

  if (!parsed.success) {
    return errorState(
      "Please fix the errors below.",
      fromZodFlatten(parsed.error.flatten().fieldErrors),
    );
  }

  const data = parsed.data;
  if (data.startAt && data.endAt && data.endAt < data.startAt) {
    return errorState("End date cannot be before the start date.", {
      endAt: ["End date cannot be before the start date."],
    });
  }

  // Single-event system: always edit the one canonical event. Never touches
  // isPublicActive — the event stays the public event.
  const event = await getCanonicalEvent();

  await prisma.event.update({
    where: { id: event.id },
    data: {
      title: data.title,
      subtitle: data.subtitle ?? null,
      description: data.description ?? null,
      bannerImageUrl: data.bannerImageUrl ?? null,
      votePrice: data.votePrice,
      status: data.status,
      showLeaderboardDuringVoting: data.showLeaderboardDuringVoting,
      showResultsAfterClose: data.showResultsAfterClose,
      startAt: data.startAt ?? null,
      endAt: data.endAt ?? null,
    },
  });

  revalidatePath("/admin/setup");
  revalidatePath("/admin");
  revalidatePath("/", "layout");
  return successState("Event settings saved.");
}

/** Quick status toggle from the dashboard (open/close voting). */
export async function setEventStatusAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const status = formData.get("status");
  if (status !== "DRAFT" && status !== "LIVE" && status !== "CLOSED") return;

  const event = await getCanonicalEvent();
  await prisma.event.update({ where: { id: event.id }, data: { status } });
  revalidatePath("/admin");
  revalidatePath("/admin/setup");
  revalidatePath("/", "layout");
}

const resetSchema = z.object({
  password: z.string().min(1, "Enter your password to confirm."),
});

/**
 * Resets the working event for fresh testing WITHOUT losing history. Verifies
 * the admin's current password, then archives the current event (its
 * transactions/categories/candidates stay in the DB, viewable under
 * Transactions → archived) and creates a fresh public-active event carrying the
 * title + vote price but zero categories, candidates and votes.
 */
export async function resetEventAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const admin = await requireAdmin();

  const parsed = resetSchema.safeParse({ password: formData.get("password") });
  if (!parsed.success) {
    return errorState(
      "Please fix the errors below.",
      fromZodFlatten(parsed.error.flatten().fieldErrors),
    );
  }

  const record = await prisma.adminUser.findUnique({
    where: { id: admin.id },
    select: { passwordHash: true },
  });
  const passwordOk = record
    ? await bcrypt.compare(parsed.data.password, record.passwordHash)
    : false;
  if (!passwordOk) {
    return errorState("Your password is incorrect.", {
      password: ["Your password is incorrect."],
    });
  }

  const current = await getCanonicalEvent();
  // Old event is left untouched (archived); the new one becomes canonical.
  await createEvent({
    title: current.title,
    subtitle: current.subtitle ?? undefined,
    votePrice: current.votePrice,
    makeActive: true,
  });

  revalidatePath("/admin");
  revalidatePath("/admin/setup");
  revalidatePath("/admin/transactions");
  revalidatePath("/admin/results");
  revalidatePath("/", "layout");
  return successState(
    "Event reset. You now have a fresh event (no categories, candidates or votes). The previous event is kept as archived history.",
  );
}
