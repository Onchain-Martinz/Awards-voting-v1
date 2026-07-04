import "server-only";
import { prisma } from "@/lib/db";
import { FLW_CURRENCY } from "@/lib/env";
import { verifyPaymentByReference } from "./flutterwave";

export type CreditResult =
  | "credited" // verified + votes credited now
  | "already_processed" // was already PAID; no double credit
  | "not_found"
  | "amount_mismatch"
  | "not_successful" // Flutterwave reports a terminal failure; marked FAILED
  | "pending" // Flutterwave still processing (e.g. async bank transfer); left PENDING
  | "verify_error";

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
      id: true,
      candidateId: true,
      voteCount: true,
      amountPaid: true,
      paymentStatus: true,
    },
  });

  if (!txn) return "not_found";
  if (txn.paymentStatus === "PAID") return "already_processed";

  const verified = await verifyPaymentByReference(reference);
  if (!verified) return "verify_error";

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

  // Atomically flip PENDING -> PAID and credit votes exactly once.
  const result = await prisma.$transaction(async (tx) => {
    const updated = await tx.voteTransaction.updateMany({
      where: { paymentReference: reference, paymentStatus: "PENDING" },
      data: { paymentStatus: "PAID", paidAt: new Date() },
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
