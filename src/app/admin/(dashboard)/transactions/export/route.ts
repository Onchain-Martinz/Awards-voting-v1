import type { NextRequest } from "next/server";
import type { PaymentStatus } from "@/lib/types";
import { getCurrentAdmin } from "@/server/admin-auth/guard";
import { getCanonicalEvent, getAdminEventById } from "@/server/event/queries";
import { listTransactions, isAbandonedPending } from "@/server/reporting/queries";
import { getCategoryById } from "@/server/categories/queries";
import { getCandidateById } from "@/server/candidates/queries";
import { buildTransactionsPdf, type PdfTxnRow } from "@/server/reporting/pdf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STATUSES: PaymentStatus[] = ["PENDING", "PAID", "FAILED"];

const STATUS_LABEL: Record<PaymentStatus, string> = {
  PAID: "Paid",
  PENDING: "Pending",
  FAILED: "Failed",
};

function fmt(d: Date): string {
  return d.toISOString().slice(0, 16).replace("T", " ");
}

/**
 * Downloads the transactions as a readable PDF report. Route handlers aren't
 * wrapped by the admin layout, so this guards itself. Honors the same filters
 * (and optional archived `event`) as the page, so the export matches the screen.
 */
export async function GET(req: NextRequest) {
  const admin = await getCurrentAdmin();
  if (!admin) return new Response("Unauthorized", { status: 401 });

  const sp = req.nextUrl.searchParams;

  // Allow exporting an archived event's history via ?event=<id>.
  const canonical = await getCanonicalEvent();
  const requested = sp.get("event");
  const event =
    (requested && (await getAdminEventById(requested))) || canonical;

  const statusParam = sp.get("status") as PaymentStatus | null;
  const paymentStatus =
    statusParam && STATUSES.includes(statusParam) ? statusParam : undefined;
  const categoryId = sp.get("category") || undefined;
  const candidateId = sp.get("candidate") || undefined;

  const transactions = await listTransactions(
    event.id,
    { categoryId, candidateId, paymentStatus },
    10000,
  );

  // Readable filter summary.
  const filterParts: string[] = [];
  if (categoryId) {
    const c = await getCategoryById(categoryId);
    filterParts.push(`Category: ${c?.name ?? categoryId}`);
  }
  if (candidateId) {
    const c = await getCandidateById(candidateId);
    filterParts.push(`Candidate: ${c?.fullName ?? candidateId}`);
  }
  if (paymentStatus) filterParts.push(`Status: ${STATUS_LABEL[paymentStatus]}`);
  const filtersLabel = filterParts.length ? filterParts.join("  |  ") : "None";

  // Summary totals.
  let paid = 0;
  let incomplete = 0;
  let gross = 0;
  const rows: PdfTxnRow[] = transactions.map((t) => {
    const abandoned = isAbandonedPending(t.paymentStatus, t.createdAt);
    if (t.paymentStatus === "PAID") {
      paid += 1;
      gross += t.amountPaid;
    }
    if (abandoned) incomplete += 1;
    return {
      date: fmt(t.createdAt),
      reference: t.paymentReference,
      status: abandoned ? "Incomplete" : STATUS_LABEL[t.paymentStatus],
      voterName: t.voterFullName ?? "",
      voterPhone: t.voterPhone ?? "",
      voterEmail: t.voterEmail ?? "",
      candidate: t.candidate.fullName,
      category: t.category.name,
      votes: String(t.voteCount),
      amount: String(t.amountPaid),
      paidAt: t.paidAt ? fmt(t.paidAt) : "",
    };
  });

  const titlePrefix = event.id === canonical.id ? "" : "[ARCHIVED] ";
  const pdfBytes = await buildTransactionsPdf({
    title: `${titlePrefix}${event.title} - Transactions report`,
    generatedAt: new Date().toISOString().slice(0, 16).replace("T", " ") + " UTC",
    filtersLabel,
    summary: {
      total: transactions.length,
      paid,
      incomplete,
      grossLabel: `NGN ${gross.toLocaleString("en-NG")}`,
    },
    rows,
  });

  const stamp = new Date().toISOString().slice(0, 10);
  return new Response(pdfBytes as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="transactions-${stamp}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
