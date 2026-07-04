import "server-only";
import type { FormFieldConfig } from "@prisma/client";
import { prisma } from "@/lib/db";
import { FORM_FIELD_KEYS, FORM_FIELD_META } from "@/lib/types";
import type { FormFieldMeta } from "@/lib/types";
import { DEFAULT_FIELD_CONFIG } from "./defaults";

/**
 * Returns the config rows for all fixed field keys, ordered for display,
 * creating any missing rows from defaults so the admin always sees the full
 * set of 6 fields.
 */
export async function getFormFieldConfig(
  eventId: string,
): Promise<FormFieldConfig[]> {
  const existing = await prisma.formFieldConfig.findMany({ where: { eventId } });
  const byKey = new Map(existing.map((row) => [row.fieldKey, row]));

  const missing = FORM_FIELD_KEYS.filter((key) => !byKey.has(key));
  if (missing.length > 0) {
    await prisma.formFieldConfig.createMany({
      data: missing.map((fieldKey) => ({
        eventId,
        fieldKey,
        isVisible: DEFAULT_FIELD_CONFIG[fieldKey].isVisible,
        isRequired: DEFAULT_FIELD_CONFIG[fieldKey].isRequired,
      })),
      skipDuplicates: true,
    });
    const refetched = await prisma.formFieldConfig.findMany({
      where: { eventId },
    });
    refetched.forEach((row) => byKey.set(row.fieldKey, row));
  }

  // Preserve the canonical key order.
  return FORM_FIELD_KEYS.map((key) => byKey.get(key)).filter(
    (row): row is FormFieldConfig => Boolean(row),
  );
}

export interface ResolvedPublicField {
  meta: FormFieldMeta;
  isRequired: boolean;
}

/**
 * Resolves the voter fields that should appear on the public vote form:
 * only visible fields, with their required flag and display metadata.
 */
export async function getPublicVoteFields(
  eventId: string,
): Promise<ResolvedPublicField[]> {
  const config = await getFormFieldConfig(eventId);
  return config
    .filter((row) => row.isVisible)
    .map((row) => ({
      meta: FORM_FIELD_META[row.fieldKey],
      isRequired: row.isRequired,
    }));
}
