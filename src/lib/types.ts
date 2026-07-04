import type { FormFieldKey } from "@prisma/client";

// Re-export Prisma enums for convenient importing from a single place.
export type {
  EventStatus,
  PaymentStatus,
  PaymentProvider,
  FormFieldKey,
} from "@prisma/client";

/**
 * The fixed set of configurable voter fields (PRD 10.6 / 13.5).
 * Order here drives display order in the admin config and public vote form.
 */
export const FORM_FIELD_KEYS = [
  "fullName",
  "phone",
  "email",
  "department",
  "level",
  "matricNumber",
] as const satisfies readonly FormFieldKey[];

export interface FormFieldMeta {
  key: FormFieldKey;
  label: string;
  /** HTML input type for the public form. */
  inputType: "text" | "tel" | "email";
  placeholder: string;
  /** Maps the field key to its column on VoteTransaction. */
  transactionColumn:
    | "voterFullName"
    | "voterPhone"
    | "voterEmail"
    | "voterDepartment"
    | "voterLevel"
    | "voterMatricNumber";
}

export const FORM_FIELD_META: Record<FormFieldKey, FormFieldMeta> = {
  fullName: {
    key: "fullName",
    label: "Full name",
    inputType: "text",
    placeholder: "e.g. Jane Doe",
    transactionColumn: "voterFullName",
  },
  phone: {
    key: "phone",
    label: "Phone number",
    inputType: "tel",
    placeholder: "e.g. 08012345678",
    transactionColumn: "voterPhone",
  },
  email: {
    key: "email",
    label: "Email address",
    inputType: "email",
    placeholder: "e.g. you@example.com",
    transactionColumn: "voterEmail",
  },
  department: {
    key: "department",
    label: "Department",
    inputType: "text",
    placeholder: "e.g. Psychology",
    transactionColumn: "voterDepartment",
  },
  level: {
    key: "level",
    label: "Level",
    inputType: "text",
    placeholder: "e.g. 300",
    transactionColumn: "voterLevel",
  },
  matricNumber: {
    key: "matricNumber",
    label: "Matric number",
    inputType: "text",
    placeholder: "e.g. PSY/2021/001",
    transactionColumn: "voterMatricNumber",
  },
};
