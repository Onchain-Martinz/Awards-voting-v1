import "server-only";
import type { PaymentStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";

// A PENDING transaction older than this that never completed is treated as an
// abandoned/incomplete checkout for REPORTING only — the row is never modified,
// so a genuinely late Flutterwave callback can still verify + credit it.
export const ABANDONED_AFTER_MS = 30 * 60 * 1000; // 30 minutes

/**
 * A PENDING checkout older than the abandon window that never completed. For
 * DISPLAY only — the row is never mutated, so a late verified callback can still
 * credit it. Both the dashboard and the transactions table/export use this.
 */
export function isAbandonedPending(
  status: PaymentStatus,
  createdAt: Date,
): boolean {
  return (
    status === "PENDING" &&
    createdAt.getTime() < Date.now() - ABANDONED_AFTER_MS
  );
}

export interface DashboardStats {
  totalCategories: number;
  totalCandidates: number;
  totalVotes: number; // credited votes across candidates
  grossVotePayments: number; // sum of amountPaid for PAID transactions
  paidTransactions: number;
  pendingActive: number; // PENDING within the last 30 min (may still complete)
  pendingAbandoned: number; // PENDING older than 30 min (incomplete checkout)
  failedTransactions: number;
}

/** Aggregate numbers for the admin dashboard home (PRD 10.2). */
export async function getDashboardStats(
  eventId: string,
): Promise<DashboardStats> {
  const abandonedCutoff = new Date(Date.now() - ABANDONED_AFTER_MS);

  const [
    totalCategories,
    totalCandidates,
    votesAgg,
    paidAgg,
    pendingActive,
    pendingAbandoned,
    failedTransactions,
  ] = await Promise.all([
    prisma.category.count({ where: { eventId } }),
    prisma.candidate.count({ where: { eventId } }),
    prisma.candidate.aggregate({
      where: { eventId },
      _sum: { totalVotes: true },
    }),
    prisma.voteTransaction.aggregate({
      where: { eventId, paymentStatus: "PAID" },
      _sum: { amountPaid: true },
      _count: true,
    }),
    prisma.voteTransaction.count({
      where: {
        eventId,
        paymentStatus: "PENDING",
        createdAt: { gte: abandonedCutoff },
      },
    }),
    prisma.voteTransaction.count({
      where: {
        eventId,
        paymentStatus: "PENDING",
        createdAt: { lt: abandonedCutoff },
      },
    }),
    prisma.voteTransaction.count({
      where: { eventId, paymentStatus: "FAILED" },
    }),
  ]);

  return {
    totalCategories,
    totalCandidates,
    totalVotes: votesAgg._sum.totalVotes ?? 0,
    grossVotePayments: paidAgg._sum.amountPaid ?? 0,
    paidTransactions: paidAgg._count,
    pendingActive,
    pendingAbandoned,
    failedTransactions,
  };
}

export interface PayoutSummary {
  gross: number; // total PAID vote payments
  feeRate: number; // platform deduction rate (0.05)
  fee: number; // estimated deduction
  net: number; // estimated payout to the faculty
}

/**
 * Faculty payout estimate from PAID transactions only. Uses a flat 5% platform
 * deduction for the admin summary (intentionally fixed, independent of the exact
 * Flutterwave fee).
 */
export function estimatePayout(grossVotePayments: number): PayoutSummary {
  const feeRate = 0.05;
  const fee = Math.round(grossVotePayments * feeRate);
  return {
    gross: grossVotePayments,
    feeRate,
    fee,
    net: grossVotePayments - fee,
  };
}

export interface TransactionFilters {
  categoryId?: string;
  candidateId?: string;
  paymentStatus?: PaymentStatus;
}

/** Recent transactions for the admin table, newest first (PRD 10.7). */
export async function listTransactions(
  eventId: string,
  filters: TransactionFilters = {},
  limit = 200,
) {
  const where: Prisma.VoteTransactionWhereInput = { eventId };
  if (filters.categoryId) where.categoryId = filters.categoryId;
  if (filters.candidateId) where.candidateId = filters.candidateId;
  if (filters.paymentStatus) where.paymentStatus = filters.paymentStatus;

  return prisma.voteTransaction.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: limit,
    include: {
      candidate: { select: { fullName: true } },
      category: { select: { name: true } },
    },
  });
}
