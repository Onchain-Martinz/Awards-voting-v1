"use server";

import { prisma } from "@/lib/db";
import { APP_BASE_URL } from "@/lib/env";
import {
  type ActionState,
  errorState,
  fromZodFlatten,
} from "@/lib/action-state";
import { generatePaymentReference } from "@/lib/reference";
import { voteBaseSchema } from "@/validation/schemas";
import { getVotableCandidate } from "@/server/candidates/queries";
import { getPublicVoteFields } from "@/server/form-fields/queries";
import {
  computeAmount,
  validateVoterFields,
  readVoterRaw,
} from "@/server/voting/validation";
import { initializePayment } from "./flutterwave";

/**
 * Validates a public vote submission, creates a PENDING VoteTransaction, and
 * initializes a Flutterwave checkout. Returns the checkout URL in
 * state.redirectUrl for the client to navigate to (PRD 14.6 / 15.1).
 *
 * Votes are NOT credited here — only after verified payment (see verify.ts).
 */
export async function initializeVoteAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  // 1) Base fields.
  const parsed = voteBaseSchema.safeParse({
    candidateId: formData.get("candidateId"),
    voteCount: formData.get("voteCount"),
  });
  if (!parsed.success) {
    return errorState(
      "Please fix the errors below.",
      fromZodFlatten(parsed.error.flatten().fieldErrors),
    );
  }
  const { candidateId, voteCount } = parsed.data;

  // Bank-transfer-first: the primary CTA sends "banktransfer"; the secondary
  // card CTA sends "card". Anything else defaults to bank transfer.
  const paymentOptions =
    formData.get("paymentMethod") === "card" ? "card" : "banktransfer";

  // 2) Candidate must exist, be active, and belong to an active category.
  const candidate = await getVotableCandidate(candidateId);
  if (!candidate) {
    return errorState("This candidate is not available for voting.");
  }
  const event = candidate.event;

  // 3) Event must be live.
  if (event.status !== "LIVE") {
    return errorState(
      event.status === "CLOSED"
        ? "Voting for this event is now closed."
        : "Voting has not opened yet.",
    );
  }

  // 4) Dynamic voter-field validation based on admin config.
  const fields = await getPublicVoteFields(event.id);
  const raw = readVoterRaw(formData);
  const { values, errors } = validateVoterFields(fields, raw);
  if (Object.keys(errors).length > 0) {
    return errorState("Please complete the required voter details.", errors);
  }

  // 5) Server-authoritative amount.
  const amount = computeAmount(voteCount, event.votePrice);
  if (amount <= 0) {
    return errorState("The total amount must be greater than zero.");
  }

  // 6) Create the pending transaction (reference doubles as idempotency key).
  const reference = generatePaymentReference();
  await prisma.voteTransaction.create({
    data: {
      eventId: event.id,
      categoryId: candidate.categoryId,
      candidateId: candidate.id,
      voterFullName: values.voterFullName ?? null,
      voterPhone: values.voterPhone ?? null,
      voterEmail: values.voterEmail ?? null,
      voterDepartment: values.voterDepartment ?? null,
      voterLevel: values.voterLevel ?? null,
      voterMatricNumber: values.voterMatricNumber ?? null,
      voteCount,
      votePrice: event.votePrice,
      amountPaid: amount,
      paymentProvider: "FLUTTERWAVE",
      paymentReference: reference,
      paymentStatus: "PENDING",
    },
  });

  // 7) Initialize Flutterwave checkout.
  try {
    const link = await initializePayment({
      reference,
      amount,
      redirectUrl: `${APP_BASE_URL}/api/payments/callback`,
      customer: {
        // Flutterwave requires an email; fall back to a no-reply placeholder.
        email: values.voterEmail ?? `no-reply+${reference}@awardsvote.app`,
        name: values.voterFullName ?? undefined,
        phonenumber: values.voterPhone ?? undefined,
      },
      title: event.title,
      description: `${voteCount} vote(s) for ${candidate.fullName}`,
      paymentOptions,
    });

    return { ok: true, redirectUrl: link };
  } catch {
    // Leave the transaction PENDING; the voter can retry with a fresh attempt.
    return errorState(
      "We couldn't start the payment. Please try again in a moment.",
    );
  }
}
