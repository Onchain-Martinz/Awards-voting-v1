import "server-only";
import type { PaymentStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  verifyPaymentByReference,
  verifyPaymentByTransactionId,
  type VerifiedPayment,
  type VerifyOutcome,
} from "./flutterwave";
import { applyVerifiedPayment, type CreditResult } from "./verify";

/**
 * Admin reconciliation toolkit for suspicious PENDING transactions — the case
 * where a voter's bank was debited but our app still shows PENDING/Incomplete.
 *
 * Every crediting path here funnels through applyVerifiedPayment() in verify.ts,
 * so the anti-double-credit rules are shared with the live webhook/callback flow
 * and can never diverge. Nothing in this module mutates a row except through
 * that shared, idempotent helper (plus a metadata-only provider-id backfill).
 */

export type ReconcileMode = "reference" | "providerTransactionId";

export type ReconcileAction =
  | "credited_now" // was PENDING, verified successful → credited exactly once
  | "already_paid" // was already PAID → no double credit
  | "still_pending" // Flutterwave still processing → left PENDING
  | "marked_failed" // Flutterwave terminal failure → row marked FAILED
  | "amount_mismatch" // verified, but currency/amount didn't match — needs review
  | "verify_error" // couldn't verify with Flutterwave
  | "local_not_found" // no local VoteTransaction for this reference
  | "provider_not_found"; // Flutterwave has no verifiable transaction for the id

export interface ReconcileLocalSnapshot {
  id: string;
  paymentReference: string;
  paymentStatus: PaymentStatus;
  voteCount: number;
  amountPaid: number;
  paidAt: string | null;
  providerTransactionId: string | null;
  voterFullName: string | null;
  voterPhone: string | null;
  voterEmail: string | null;
  candidateId: string;
  candidateName: string;
  categoryName: string;
  eventTitle: string;
  createdAt: string;
}

export interface ReconcileProviderSnapshot {
  providerTransactionId?: string | number;
  reference?: string;
  status?: string;
  amount?: number;
  currency?: string;
}

export interface ReconcileResult {
  ok: boolean;
  mode: ReconcileMode;
  action: ReconcileAction;
  message: string;
  localTransaction?: ReconcileLocalSnapshot;
  provider?: ReconcileProviderSnapshot;
}

// Full local row with the related names we surface to the admin.
const LOCAL_INCLUDE = {
  candidate: { select: { fullName: true } },
  category: { select: { name: true } },
  event: { select: { title: true } },
} satisfies Prisma.VoteTransactionInclude;

type LocalRow = Prisma.VoteTransactionGetPayload<{ include: typeof LOCAL_INCLUDE }>;

async function loadLocal(reference: string): Promise<LocalRow | null> {
  return prisma.voteTransaction.findUnique({
    where: { paymentReference: reference },
    include: LOCAL_INCLUDE,
  });
}

function toLocalSnapshot(row: LocalRow): ReconcileLocalSnapshot {
  return {
    id: row.id,
    paymentReference: row.paymentReference,
    paymentStatus: row.paymentStatus,
    voteCount: row.voteCount,
    amountPaid: row.amountPaid,
    paidAt: row.paidAt ? row.paidAt.toISOString() : null,
    providerTransactionId: row.providerTransactionId,
    voterFullName: row.voterFullName,
    voterPhone: row.voterPhone,
    voterEmail: row.voterEmail,
    candidateId: row.candidateId,
    candidateName: row.candidate.fullName,
    categoryName: row.category.name,
    eventTitle: row.event.title,
    createdAt: row.createdAt.toISOString(),
  };
}

function toProviderSnapshot(v: VerifiedPayment): ReconcileProviderSnapshot {
  return {
    providerTransactionId:
      v.providerTransactionId > 0 ? v.providerTransactionId : undefined,
    reference: v.reference || undefined,
    status: v.status,
    amount: v.amount,
    currency: v.currency,
  };
}

// Maps the shared CreditResult into the admin-facing action + a human message.
// `ok` is true when the reconcile reached a clean, expected end state; false
// when a human still needs to look (mismatch, verify error, missing rows).
function mapCreditResult(credit: CreditResult): {
  action: ReconcileAction;
  ok: boolean;
  message: string;
} {
  switch (credit) {
    case "credited":
      return {
        action: "credited_now",
        ok: true,
        message: "Payment verified successful — votes credited now.",
      };
    case "already_processed":
      return {
        action: "already_paid",
        ok: true,
        message: "Already PAID. No action taken (votes were not re-credited).",
      };
    case "pending":
      return {
        action: "still_pending",
        ok: true,
        message:
          "Flutterwave still reports this payment as pending. Left as PENDING.",
      };
    case "not_successful":
      return {
        action: "marked_failed",
        ok: true,
        message:
          "Flutterwave reports a terminal failure. Row marked FAILED (no votes credited).",
      };
    case "amount_mismatch":
      return {
        action: "amount_mismatch",
        ok: false,
        message:
          "Verified, but currency/amount did not match the expected amount. Needs manual review — NOT credited.",
      };
    case "not_found":
      return {
        action: "local_not_found",
        ok: false,
        message: "No local transaction found for this reference.",
      };
    case "provider_not_found":
      return {
        action: "provider_not_found",
        ok: false,
        message: "No transaction was found on Flutterwave for this reference.",
      };
    case "verify_error":
      return {
        action: "verify_error",
        ok: false,
        message: "Could not verify this payment with Flutterwave.",
      };
  }
}

// Wraps a verify call so a thrown transport error (e.g. missing env, DNS) is
// classified as an inconclusive `error`, never confused with a definitive
// provider `not_found`.
async function safeVerify(
  run: () => Promise<VerifyOutcome>,
): Promise<VerifyOutcome> {
  try {
    return await run();
  } catch (e) {
    return {
      kind: "error",
      message: e instanceof Error ? e.message : "Verification request failed.",
    };
  }
}

/**
 * A. Re-check ONE transaction by our reference (tx_ref) and safely credit if the
 * provider says it's paid. This is the everyday reconcile action.
 */
export async function reconcileByReference(
  reference: string,
): Promise<ReconcileResult> {
  const mode: ReconcileMode = "reference";
  const ref = reference.trim();

  const before = await loadLocal(ref);
  if (!before) {
    return {
      ok: false,
      mode,
      action: "local_not_found",
      message: `No local transaction found for reference ${ref}.`,
    };
  }

  const outcome = await safeVerify(() => verifyPaymentByReference(ref));

  // Definitive "Flutterwave has no such transaction" — surfaced distinctly from
  // an inconclusive verify error. Neither credits nor mutates the local row.
  if (outcome.kind === "not_found") {
    return {
      ok: false,
      mode,
      action: "provider_not_found",
      message: outcome.message,
      localTransaction: toLocalSnapshot(before),
    };
  }
  if (outcome.kind === "error") {
    return {
      ok: false,
      mode,
      action: "verify_error",
      message: outcome.message || "Could not verify this payment with Flutterwave.",
      localTransaction: toLocalSnapshot(before),
    };
  }

  const verified = outcome.payment;
  const credit = await applyVerifiedPayment(ref, before, verified);
  const mapped = mapCreditResult(credit);

  // Reload so the snapshot reflects any status/provider-id change we just made.
  const after = (await loadLocal(ref)) ?? before;

  return {
    ok: mapped.ok,
    mode,
    action: mapped.action,
    message: mapped.message,
    localTransaction: toLocalSnapshot(after),
    provider: toProviderSnapshot(verified),
  };
}

/**
 * B. Reconcile by Flutterwave's own transaction id — for bank/receipt cases
 * where the local tx_ref is uncertain. We verify with the provider, read back
 * its tx_ref, locate the local row, and run the same safe crediting logic.
 */
export async function reconcileByProviderTransactionId(
  providerTransactionId: string | number,
): Promise<ReconcileResult> {
  const mode: ReconcileMode = "providerTransactionId";

  const outcome = await safeVerify(() =>
    verifyPaymentByTransactionId(providerTransactionId),
  );

  // Flutterwave explicitly has no such transaction id — distinct from a
  // transport/auth/unexpected-response failure (verify_error).
  if (outcome.kind === "not_found") {
    return {
      ok: false,
      mode,
      action: "provider_not_found",
      message: outcome.message,
    };
  }
  if (outcome.kind === "error") {
    return {
      ok: false,
      mode,
      action: "verify_error",
      message:
        outcome.message ||
        "Could not verify this transaction id with Flutterwave.",
    };
  }

  const verified = outcome.payment;
  const provider = toProviderSnapshot(verified);
  const ref = verified.reference.trim();

  if (!ref) {
    return {
      ok: false,
      mode,
      action: "local_not_found",
      message:
        "Provider payment exists but carries no tx_ref, so no local transaction can be matched.",
      provider,
    };
  }

  const before = await loadLocal(ref);
  if (!before) {
    return {
      ok: false,
      mode,
      action: "local_not_found",
      message: `Provider payment exists (tx_ref ${ref}) but no matching local transaction was found.`,
      provider,
    };
  }

  const credit = await applyVerifiedPayment(ref, before, verified);
  const mapped = mapCreditResult(credit);
  const after = (await loadLocal(ref)) ?? before;

  return {
    ok: mapped.ok,
    mode,
    action: mapped.action,
    message: mapped.message,
    localTransaction: toLocalSnapshot(after),
    provider,
  };
}

export interface PendingAuditFilters {
  phone?: string;
  voterName?: string;
  email?: string;
  amountPaid?: number;
  candidateId?: string;
  eventId?: string;
  createdFrom?: Date;
  createdTo?: Date;
  limit?: number;
}

export interface PendingAuditRow {
  id: string;
  paymentReference: string;
  createdAt: string;
  voterFullName: string | null;
  voterPhone: string | null;
  voterEmail: string | null;
  amountPaid: number;
  voteCount: number;
  candidateName: string;
  categoryName: string;
  eventTitle: string;
  paymentStatus: PaymentStatus;
  providerTransactionId: string | null;
}

/**
 * C. Search PENDING rows for manual audit — "I paid but it didn't reflect".
 * Only ever returns PENDING transactions; read-only (never mutates anything).
 */
export async function searchPendingCandidatesForManualAudit(
  filters: PendingAuditFilters = {},
): Promise<PendingAuditRow[]> {
  const where: Prisma.VoteTransactionWhereInput = { paymentStatus: "PENDING" };

  if (filters.eventId) where.eventId = filters.eventId;
  if (filters.candidateId) where.candidateId = filters.candidateId;
  if (typeof filters.amountPaid === "number") where.amountPaid = filters.amountPaid;
  if (filters.phone) where.voterPhone = { contains: filters.phone.trim() };
  if (filters.voterName)
    where.voterFullName = {
      contains: filters.voterName.trim(),
      mode: "insensitive",
    };
  if (filters.email)
    where.voterEmail = { contains: filters.email.trim(), mode: "insensitive" };

  if (filters.createdFrom || filters.createdTo) {
    where.createdAt = {};
    if (filters.createdFrom) where.createdAt.gte = filters.createdFrom;
    if (filters.createdTo) where.createdAt.lte = filters.createdTo;
  }

  const rows = await prisma.voteTransaction.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: filters.limit ?? 100,
    include: LOCAL_INCLUDE,
  });

  return rows.map((r) => ({
    id: r.id,
    paymentReference: r.paymentReference,
    createdAt: r.createdAt.toISOString(),
    voterFullName: r.voterFullName,
    voterPhone: r.voterPhone,
    voterEmail: r.voterEmail,
    amountPaid: r.amountPaid,
    voteCount: r.voteCount,
    candidateName: r.candidate.fullName,
    categoryName: r.category.name,
    eventTitle: r.event.title,
    paymentStatus: r.paymentStatus,
    providerTransactionId: r.providerTransactionId,
  }));
}

/**
 * Emergency convenience: reconcile a batch of references sequentially and return
 * one result per reference. Sequential (not Promise.all) to avoid hammering
 * Flutterwave's API; each reference is still credited at most once.
 *
 * Usage (server-side, e.g. a one-off script or `tsx`):
 *   await reconcileManyReferences([
 *     "AWV-mrbp3xtk-5037e3676af7",
 *     "AWV-mrb8bgce-d56c647625eb",
 *   ]);
 */
export async function reconcileManyReferences(
  references: string[],
): Promise<ReconcileResult[]> {
  const results: ReconcileResult[] = [];
  for (const reference of references) {
    // Isolate failures so one bad reference can't abort the whole batch.
    try {
      results.push(await reconcileByReference(reference));
    } catch (err) {
      results.push({
        ok: false,
        mode: "reference",
        action: "verify_error",
        message: `Unexpected error reconciling ${reference}: ${
          err instanceof Error ? err.message : "unknown error"
        }`,
      });
    }
  }
  return results;
}

// Default minimum age before a PENDING row is swept. Flutterwave bank transfers
// settle within seconds to a few minutes; 15 min keeps the sweep safely clear of
// in-flight checkouts while still self-healing well before the 30-min "abandoned"
// display window. The sweep is non-destructive — it only re-verifies.
const DEFAULT_SWEEP_MIN_AGE_MS = 15 * 60 * 1000;
// Cap Flutterwave calls per run so the request stays responsive; the caller can
// run again to continue (see `remaining`).
const DEFAULT_SWEEP_LIMIT = 50;

export interface StalePendingSweepOptions {
  olderThanMs?: number;
  limit?: number;
  eventId?: string;
}

export interface StalePendingSweepSummary {
  scanned: number; // rows actually reconciled this run
  credited: number; // credited_now — real missed credits repaired
  alreadyPaid: number;
  markedFailed: number;
  stillPending: number;
  providerNotFound: number;
  amountMismatch: number;
  verifyError: number;
  localNotFound: number;
  remaining: number; // stale-pending rows left beyond this batch
  minAgeMs: number; // the threshold actually used
  results: { reference: string; action: ReconcileAction; ok: boolean }[];
}

/**
 * Sweeps STALE PENDING transactions and reconciles each through the EXISTING
 * single-source-of-truth path (reconcileByReference → applyVerifiedPayment).
 * This is the self-heal for async bank transfers whose webhook/callback was
 * missed: any truly-successful payment is credited exactly once, terminal
 * failures are marked FAILED, and genuine no-transaction rows stay PENDING.
 *
 * There is NO alternate crediting branch here — it only re-checks and tallies.
 * Processes oldest-first, capped by `limit`; `remaining` reports the backlog.
 */
export async function reconcileStalePending(
  options: StalePendingSweepOptions = {},
): Promise<StalePendingSweepSummary> {
  const minAgeMs = options.olderThanMs ?? DEFAULT_SWEEP_MIN_AGE_MS;
  const limit = options.limit ?? DEFAULT_SWEEP_LIMIT;
  const cutoff = new Date(Date.now() - minAgeMs);

  const where: Prisma.VoteTransactionWhereInput = {
    paymentStatus: "PENDING",
    createdAt: { lt: cutoff },
  };
  if (options.eventId) where.eventId = options.eventId;

  const total = await prisma.voteTransaction.count({ where });
  const rows = await prisma.voteTransaction.findMany({
    where,
    orderBy: { createdAt: "asc" }, // oldest first
    take: limit,
    select: { paymentReference: true },
  });

  const summary: StalePendingSweepSummary = {
    scanned: 0,
    credited: 0,
    alreadyPaid: 0,
    markedFailed: 0,
    stillPending: 0,
    providerNotFound: 0,
    amountMismatch: 0,
    verifyError: 0,
    localNotFound: 0,
    remaining: 0,
    minAgeMs,
    results: [],
  };

  for (const row of rows) {
    let res: ReconcileResult;
    try {
      res = await reconcileByReference(row.paymentReference);
    } catch (err) {
      res = {
        ok: false,
        mode: "reference",
        action: "verify_error",
        message: err instanceof Error ? err.message : "unknown error",
      };
    }
    summary.scanned += 1;
    summary.results.push({
      reference: row.paymentReference,
      action: res.action,
      ok: res.ok,
    });
    switch (res.action) {
      case "credited_now":
        summary.credited += 1;
        break;
      case "already_paid":
        summary.alreadyPaid += 1;
        break;
      case "marked_failed":
        summary.markedFailed += 1;
        break;
      case "still_pending":
        summary.stillPending += 1;
        break;
      case "provider_not_found":
        summary.providerNotFound += 1;
        break;
      case "amount_mismatch":
        summary.amountMismatch += 1;
        break;
      case "verify_error":
        summary.verifyError += 1;
        break;
      case "local_not_found":
        summary.localNotFound += 1;
        break;
    }
  }

  summary.remaining = Math.max(0, total - summary.scanned);
  return summary;
}
