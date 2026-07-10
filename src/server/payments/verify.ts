import "server-only";
import type { PaymentStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { FLW_CURRENCY } from "@/lib/env";
import { verifyPaymentByReference, type VerifiedPayment } from "./flutterwave";

export type CreditResult =
  | "credited" // verified + votes credited now
  | "already_processed" // was already PAID; no double credit
  | "not_found" // no LOCAL transaction for this reference
  | "provider_not_found" // Flutterwave explicitly has no transaction for this reference
  | "amount_mismatch"
  | "not_successful" // Flutterwave reports a terminal failure; marked FAILED
  | "pending" // Flutterwave still processing (e.g. async bank transfer); left PENDING
  | "verify_error"; // transport / unexpected response — inconclusive, may be transient

// Terminal failure statuses Flutterwave may return; anything else that is not
// "successful" (e.g. "pending") is treated as still-in-progress, NOT failed.
const TERMINAL_FAILURE_STATUSES = new Set([
  "failed",
  "cancelled",
  "canceled",
  "error",
  "reversed",
  "voided",
]);

/** The minimal local row shape the crediting decision needs. */
export interface LocalCreditableTxn {
  candidateId: string;
  voteCount: number;
  amountPaid: number;
  paymentStatus: PaymentStatus;
}

/** Flutterwave ids come back as a number (0 when absent). Store as text, or
 * null when there's nothing meaningful to record. */
function providerIdToStore(verified: VerifiedPayment): string | null {
  return verified.providerTransactionId > 0
    ? String(verified.providerTransactionId)
    : null;
}

/**
 * Applies an already-fetched Flutterwave verification result to a local
 * transaction, safely and idempotently. This is the single source of truth for
 * "should we credit?" — used by both the live verify path (verifyAndCreditPayment)
 * and admin reconciliation, so the anti-double-credit rules can never diverge.
 *
 * Safety rules (PRD 14.7):
 *  - Credits only when the provider says "successful", currency matches and the
 *    amount is >= expected.
 *  - The PENDING→PAID flip, paidAt, providerTransactionId and the candidate vote
 *    increment all happen in one transaction, guarded by a conditional update so
 *    concurrent webhook/callback/reconcile runs can only ever credit once.
 *  - An already-PAID row is never re-credited; its provider id is backfilled if
 *    we now know it (metadata only).
 */
export async function applyVerifiedPayment(
  reference: string,
  txn: LocalCreditableTxn,
  verified: VerifiedPayment,
): Promise<CreditResult> {
  const providerTransactionId = providerIdToStore(verified);

  if (txn.paymentStatus === "PAID") {
    // Never re-credit. Only fill in a provider id we didn't previously have.
    if (providerTransactionId) {
      await prisma.voteTransaction.updateMany({
        where: { paymentReference: reference, providerTransactionId: null },
        data: { providerTransactionId },
      });
    }
    return "already_processed";
  }

  const status = verified.status.toLowerCase();

  // Only mark FAILED on a terminal failure. A "pending" async payment (bank
  // transfer, USSD) must stay PENDING so a later success webhook can still
  // credit it — marking it FAILED here would lose the row's PENDING state and
  // permanently block crediting.
  if (status !== "successful") {
    if (TERMINAL_FAILURE_STATUSES.has(status)) {
      await prisma.voteTransaction.updateMany({
        where: { paymentReference: reference, paymentStatus: "PENDING" },
        data: { paymentStatus: "FAILED" },
      });
      return "not_successful";
    }
    return "pending";
  }

  // Verified currency must match, and the amount paid must be >= expected
  // (Flutterwave's own recommendation). A 0.5-unit tolerance absorbs any float
  // representation; underpayment beyond that is rejected. Overpayment is
  // accepted but only credits the votes that were purchased.
  const currencyOk =
    verified.currency.toUpperCase() === FLW_CURRENCY.toUpperCase();
  if (!currencyOk || verified.amount < txn.amountPaid - 0.5) {
    return "amount_mismatch";
  }

  // Atomically flip PENDING -> PAID, record the provider id, and credit votes
  // exactly once. The `paymentStatus: "PENDING"` guard makes this idempotent.
  const result = await prisma.$transaction(async (tx) => {
    const updated = await tx.voteTransaction.updateMany({
      where: { paymentReference: reference, paymentStatus: "PENDING" },
      data: {
        paymentStatus: "PAID",
        paidAt: new Date(),
        ...(providerTransactionId ? { providerTransactionId } : {}),
      },
    });

    if (updated.count !== 1) return "already_processed" as const;

    await tx.candidate.update({
      where: { id: txn.candidateId },
      data: { totalVotes: { increment: txn.voteCount } },
    });
    return "credited" as const;
  });

  return result;
}

/**
 * Verifies a payment with Flutterwave and credits votes to the candidate.
 *
 * Integrity guarantees (PRD 14.7):
 *  - Never trusts the caller: re-verifies with Flutterwave's API.
 *  - Amount must match/exceed the expected amount; currency must match.
 *  - Idempotent: votes are credited via a conditional PENDING→PAID update, so
 *    a webhook + callback (or retries) can only ever credit once.
 */
export async function verifyAndCreditPayment(
  reference: string,
): Promise<CreditResult> {
  const txn = await prisma.voteTransaction.findUnique({
    where: { paymentReference: reference },
    select: {
      candidateId: true,
      voteCount: true,
      amountPaid: true,
      paymentStatus: true,
    },
  });

  if (!txn) return "not_found";
  if (txn.paymentStatus === "PAID") return "already_processed";

  const outcome = await verifyPaymentByReference(reference);
  // A definitive "Flutterwave has no such transaction" is distinct from an
  // inconclusive verify failure. Neither credits nor mutates the local row.
  if (outcome.kind === "not_found") return "provider_not_found";
  if (outcome.kind === "error") return "verify_error";

  return applyVerifiedPayment(reference, txn, outcome.payment);
}
