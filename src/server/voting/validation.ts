import "server-only";
import type { ResolvedPublicField } from "@/server/form-fields/queries";
import { FORM_FIELD_META } from "@/lib/types";
import type { FormFieldMeta } from "@/lib/types";

/** amount = voteCount × votePrice (PRD 11.1). */
export function computeAmount(voteCount: number, votePrice: number): number {
  return voteCount * votePrice;
}

type VoterColumn = FormFieldMeta["transactionColumn"];

export interface VoterFieldResult {
  values: Partial<Record<VoterColumn, string | null>>;
  errors: Record<string, string[]>;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Validates the submitted voter fields against the resolved public field config.
 * Only visible fields are considered; required visible fields must be present;
 * the email field is format-checked when provided. Returns mapped column values
 * ready to persist on VoteTransaction, plus field-keyed errors.
 */
export function validateVoterFields(
  fields: ResolvedPublicField[],
  raw: Record<string, string>,
): VoterFieldResult {
  const values: Partial<Record<VoterColumn, string | null>> = {};
  const errors: Record<string, string[]> = {};

  for (const field of fields) {
    const meta = field.meta;
    const value = (raw[meta.key] ?? "").trim();

    if (!value) {
      if (field.isRequired) {
        errors[meta.key] = [`${meta.label} is required.`];
      }
      values[meta.transactionColumn] = null;
      continue;
    }

    if (meta.key === "email" && !EMAIL_RE.test(value)) {
      errors[meta.key] = ["Enter a valid email address."];
    }

    values[meta.transactionColumn] = value;
  }

  return { values, errors };
}

/** Convenience: pull the six possible field values out of a FormData. */
export function readVoterRaw(formData: FormData): Record<string, string> {
  const raw: Record<string, string> = {};
  for (const key of Object.keys(FORM_FIELD_META)) {
    const v = formData.get(key);
    if (typeof v === "string") raw[key] = v;
  }
  return raw;
}
