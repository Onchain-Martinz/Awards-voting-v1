"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { type ActionState, successState, errorState } from "@/lib/action-state";
import { FORM_FIELD_KEYS } from "@/lib/types";
import { requireAdmin } from "@/server/admin-auth/guard";
import { getCanonicalEvent } from "@/server/event/queries";

/**
 * Saves the voter-field configuration. For each fixed key we read two
 * checkboxes: `visible_<key>` and `required_<key>`. Business rule: a field that
 * is not visible cannot be required (PRD 10.6).
 */
export async function updateFormFieldsAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireAdmin();
  const event = await getCanonicalEvent();

  try {
    await prisma.$transaction(
      FORM_FIELD_KEYS.map((fieldKey) => {
        const isVisible = formData.get(`visible_${fieldKey}`) === "on";
        const isRequired =
          isVisible && formData.get(`required_${fieldKey}`) === "on";
        return prisma.formFieldConfig.upsert({
          where: { eventId_fieldKey: { eventId: event.id, fieldKey } },
          update: { isVisible, isRequired },
          create: { eventId: event.id, fieldKey, isVisible, isRequired },
        });
      }),
    );
  } catch {
    return errorState("Could not save voter field settings. Please try again.");
  }

  revalidatePath("/admin/setup");
  revalidatePath("/", "layout");
  return successState("Voter field settings saved.");
}
