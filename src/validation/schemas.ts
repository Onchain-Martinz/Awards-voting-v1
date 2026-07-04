import { z } from "zod";
import { FORM_FIELD_KEYS } from "@/lib/types";

// ---------------------------------------------------------------------------
// Reusable helpers
// ---------------------------------------------------------------------------

/** Turns "" into undefined so optional text fields don't store empty strings. */
const optionalString = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v && v.length > 0 ? v : undefined));

const optionalUrl = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v && v.length > 0 ? v : undefined))
  .refine((v) => v === undefined || /^https?:\/\/.+/.test(v), {
    message: "Enter a valid URL starting with http:// or https://",
  });

const checkbox = z
  .union([z.literal("on"), z.literal("true"), z.literal("false"), z.null(), z.undefined()])
  .transform((v) => v === "on" || v === "true");

const optionalDate = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v && v.length > 0 ? new Date(v) : undefined))
  .refine((v) => v === undefined || !Number.isNaN(v.getTime()), {
    message: "Invalid date",
  });

// ---------------------------------------------------------------------------
// Event settings (PRD 10.3)
// ---------------------------------------------------------------------------

export const eventSettingsSchema = z.object({
  title: z.string().trim().min(1, "Event title is required."),
  subtitle: optionalString,
  description: optionalString,
  bannerImageUrl: optionalUrl,
  votePrice: z.coerce
    .number({ invalid_type_error: "Vote price must be a number." })
    .int("Vote price must be a whole number.")
    .min(1, "Vote price must be at least 1."),
  status: z.enum(["DRAFT", "LIVE", "CLOSED"]),
  showLeaderboardDuringVoting: checkbox,
  showResultsAfterClose: checkbox,
  startAt: optionalDate,
  endAt: optionalDate,
});

export type EventSettingsInput = z.infer<typeof eventSettingsSchema>;

/** Minimal input for creating a brand-new event from the admin events list. */
export const eventCreateSchema = z.object({
  title: z.string().trim().min(1, "Event title is required."),
  subtitle: optionalString,
  votePrice: z.coerce
    .number({ invalid_type_error: "Vote price must be a number." })
    .int("Vote price must be a whole number.")
    .min(1, "Vote price must be at least 1."),
  makeActive: checkbox,
});

export type EventCreateInput = z.infer<typeof eventCreateSchema>;

// ---------------------------------------------------------------------------
// Category (PRD 10.4)
// ---------------------------------------------------------------------------

export const categorySchema = z.object({
  name: z.string().trim().min(1, "Category name is required."),
  slug: optionalString, // auto-generated from name when blank
  description: optionalString,
  isActive: checkbox,
  sortOrder: z.coerce.number().int().min(0).default(0),
});

export type CategoryInput = z.infer<typeof categorySchema>;

// ---------------------------------------------------------------------------
// Candidate (PRD 10.5)
// ---------------------------------------------------------------------------

export const candidateSchema = z.object({
  categoryId: z.string().trim().min(1, "Please choose a category."),
  fullName: z.string().trim().min(1, "Candidate full name is required."),
  photoUrl: optionalUrl,
  level: optionalString,
  programme: optionalString,
  bio: optionalString,
  isActive: checkbox,
});

export type CandidateInput = z.infer<typeof candidateSchema>;

// ---------------------------------------------------------------------------
// Form field config (PRD 10.6) — fixed key list, no arbitrary fields.
// ---------------------------------------------------------------------------

export const formFieldConfigSchema = z.object({
  fields: z
    .array(
      z.object({
        fieldKey: z.enum(FORM_FIELD_KEYS),
        isVisible: z.boolean(),
        isRequired: z.boolean(),
      }),
    )
    .max(FORM_FIELD_KEYS.length),
});

// ---------------------------------------------------------------------------
// Public vote initialization (PRD 9.4 / 14.6) — voter-field validation is
// applied dynamically in the voting domain based on FormFieldConfig.
// ---------------------------------------------------------------------------

export const voteBaseSchema = z.object({
  candidateId: z.string().trim().min(1),
  voteCount: z.coerce
    .number({ invalid_type_error: "Enter a valid number of votes." })
    .int("Votes must be a whole number.")
    .min(1, "You must buy at least 1 vote.")
    .max(100000, "That's too many votes in one transaction."),
});
