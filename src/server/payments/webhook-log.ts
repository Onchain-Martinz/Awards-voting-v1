import "server-only";
import { prisma } from "@/lib/db";
import type { CreditResult } from "./verify";

/**
 * Safe, operational audit trail for inbound Flutterwave webhook deliveries.
 * Records ONLY non-sensitive metadata (never the secret hash or full payload) so
 * an admin can answer "did Flutterwave hit us, with what reference, and what did
 * we do with it?" — without exposing anything sensitive.
 */

// The set of things the webhook route can do with a delivery. Kept as a small
// string union (stored as text) so it reads clearly in the admin log.
export type WebhookOutcome =
  | "unauthorized" // verif-hash missing/mismatched — rejected (401)
  | "bad_request" // body was not valid JSON (400)
  | "ignored" // authenticated but no usable tx_ref in the payload (200)
  | "verified_credited" // re-verified successful → votes credited now
  | "already_processed" // was already PAID → no double credit
  | "pending" // Flutterwave still processing → left PENDING
  | "failed" // Flutterwave terminal failure → row marked FAILED
  | "amount_mismatch" // verified but amount/currency mismatch → not credited
  | "provider_not_found" // Flutterwave has no transaction for this reference
  | "local_not_found" // no local VoteTransaction for the reference
  | "error"; // verify/DB threw — asked Flutterwave to retry (500)

/** Maps the shared crediting result onto a webhook outcome for the log. */
export function creditResultToOutcome(result: CreditResult): WebhookOutcome {
  switch (result) {
    case "credited":
      return "verified_credited";
    case "already_processed":
      return "already_processed";
    case "pending":
      return "pending";
    case "not_successful":
      return "failed";
    case "amount_mismatch":
      return "amount_mismatch";
    case "provider_not_found":
      return "provider_not_found";
    case "not_found":
      return "local_not_found";
    case "verify_error":
      return "error";
  }
}

export interface WebhookLogInput {
  outcome: WebhookOutcome;
  txRef?: string | null;
  providerTransactionId?: string | null;
  payloadStatus?: string | null;
  note?: string | null;
}

/**
 * Persists one webhook-delivery log row. Best-effort: any failure is swallowed
 * so logging can NEVER break the webhook response path (especially the 500 retry
 * path Flutterwave depends on).
 */
export async function logWebhookEvent(input: WebhookLogInput): Promise<void> {
  try {
    await prisma.paymentWebhookEvent.create({
      data: {
        outcome: input.outcome,
        txRef: input.txRef ?? null,
        providerTransactionId: input.providerTransactionId ?? null,
        payloadStatus: input.payloadStatus ?? null,
        note: input.note ?? null,
      },
    });
  } catch {
    // Intentionally ignored — an audit-log write must never affect crediting.
  }
}

/** Recent webhook deliveries, newest first, for the admin log page. */
export async function listRecentWebhookEvents(limit = 100) {
  return prisma.paymentWebhookEvent.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
  });
}
