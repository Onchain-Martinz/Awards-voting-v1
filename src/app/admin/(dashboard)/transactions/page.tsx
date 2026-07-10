import Link from "next/link";
import type { PaymentStatus } from "@/lib/types";
import { getCanonicalEvent, listEventsForAdmin } from "@/server/event/queries";
import { listTransactions, isAbandonedPending } from "@/server/reporting/queries";
import { listCategories } from "@/server/categories/queries";
import { listCandidates } from "@/server/candidates/queries";
import { PageHeader } from "@/components/admin/PageHeader";
import { Card, Select, EmptyState, Alert, buttonClasses } from "@/components/ui/primitives";
import { PaymentStatusBadge } from "@/components/StatusBadge";
import {
  ManualReconcilePanel,
  ReconcileButton,
  StalePendingSweep,
} from "@/components/admin/ReconcileControls";
import { formatMoney, formatDateTime } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "Transactions" };

const STATUSES: PaymentStatus[] = ["PENDING", "PAID", "FAILED"];

export default async function AdminTransactionsPage({
  searchParams,
}: {
  searchParams: Promise<{
    event?: string;
    category?: string;
    candidate?: string;
    status?: string;
  }>;
}) {
  const sp = await searchParams;
  const canonical = await getCanonicalEvent();
  const events = await listEventsForAdmin();

  // Day-to-day this is a single event. After a "Reset event", older events remain
  // as read-only archives that can be viewed here via ?event=<id>.
  const requested = sp.event ? events.find((e) => e.id === sp.event) : undefined;
  const viewedId = requested?.id ?? canonical.id;
  const viewedTitle = requested?.title ?? canonical.title;
  const isArchived = viewedId !== canonical.id;
  const hasArchives = events.length > 1;

  const paymentStatus = STATUSES.includes(sp.status as PaymentStatus)
    ? (sp.status as PaymentStatus)
    : undefined;

  const [transactions, categories, candidates] = await Promise.all([
    listTransactions(viewedId, {
      categoryId: sp.category || undefined,
      candidateId: sp.candidate || undefined,
      paymentStatus,
    }),
    listCategories(viewedId),
    listCandidates(viewedId),
  ]);

  // Preserve viewed event + active filters in the PDF export link.
  const exportParams = new URLSearchParams();
  if (isArchived) exportParams.set("event", viewedId);
  if (sp.category) exportParams.set("category", sp.category);
  if (sp.candidate) exportParams.set("candidate", sp.candidate);
  if (paymentStatus) exportParams.set("status", paymentStatus);
  const exportHref = `/admin/transactions/export${
    exportParams.toString() ? `?${exportParams}` : ""
  }`;
  const resetHref = isArchived
    ? `/admin/transactions?event=${viewedId}`
    : "/admin/transactions";

  return (
    <div>
      <PageHeader
        title="Transactions"
        description="Vote payments. Votes are credited only for PAID transactions."
        action={
          <div className="flex gap-2">
            <Link
              href="/admin/webhooks"
              className={buttonClasses("secondary")}
              prefetch={false}
            >
              Webhook log
            </Link>
            <Link href={exportHref} className={buttonClasses("secondary")} prefetch={false}>
              ⭳ Download PDF
            </Link>
          </div>
        }
      />

      {/* Self-heal sweep: re-verify stale PENDING rows through the existing safe
          crediting path (async transfers whose webhook/callback was missed). */}
      <StalePendingSweep />

      {/* Operational tool: reconcile a debited-but-pending payment by reference
          or Flutterwave transaction id (bank-receipt cases). Safe + idempotent. */}
      <ManualReconcilePanel />

      {/* Archived-event history viewer — only appears once a reset has created
          archives. Read-only; it does not change the active/public event. */}
      {hasArchives && (
        <form
          method="get"
          className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm"
        >
          <span className="px-1 text-xs font-medium text-slate-500">
            Viewing event
          </span>
          <Select
            name="event"
            defaultValue={viewedId}
            className="h-9 w-full py-1 sm:w-72"
            aria-label="Event"
          >
            {events.map((e) => (
              <option key={e.id} value={e.id}>
                {e.title}
                {e.id === canonical.id ? " (current)" : " (archived)"} ·{" "}
                {e._count.transactions} txns
              </option>
            ))}
          </Select>
          <button type="submit" className={buttonClasses("secondary", "h-9 py-1")}>
            View
          </button>
        </form>
      )}

      {isArchived && (
        <div className="mb-4">
          <Alert variant="info">
            Viewing <span className="font-semibold">{viewedTitle}</span> — an
            archived event (read-only history). Your live event is{" "}
            <span className="font-semibold">{canonical.title}</span>.
          </Alert>
        </div>
      )}

      {/* Lightweight filter bar */}
      <form
        method="get"
        className="mb-6 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm"
      >
        {isArchived && <input type="hidden" name="event" value={viewedId} />}
        <span className="px-1 text-xs font-medium text-slate-500">Filter</span>
        <Select
          name="category"
          defaultValue={sp.category ?? ""}
          className="h-9 w-full py-1 sm:w-44"
          aria-label="Category"
        >
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
        <Select
          name="candidate"
          defaultValue={sp.candidate ?? ""}
          className="h-9 w-full py-1 sm:w-44"
          aria-label="Candidate"
        >
          <option value="">All candidates</option>
          {candidates.map((c) => (
            <option key={c.id} value={c.id}>
              {c.fullName}
            </option>
          ))}
        </Select>
        <Select
          name="status"
          defaultValue={sp.status ?? ""}
          className="h-9 w-full py-1 sm:w-36"
          aria-label="Status"
        >
          <option value="">Any status</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </Select>
        <div className="flex flex-1 gap-2 sm:flex-none">
          <button
            type="submit"
            className={buttonClasses("primary", "h-9 flex-1 py-1 sm:flex-none")}
          >
            Apply
          </button>
          <Link
            href={resetHref}
            className={buttonClasses("ghost", "h-9 flex-1 py-1 sm:flex-none")}
          >
            Reset
          </Link>
        </div>
      </form>

      <p className="mb-4 text-xs text-slate-500">
        “Unconfirmed” means an older pending payment attempt that may need
        reconciliation. Many are simply abandoned payment attempts — not failures.
      </p>

      {transactions.length === 0 ? (
        <EmptyState
          title="No transactions found"
          description="Paid and pending vote attempts will appear here."
        />
      ) : (
        <>
          <p className="mb-2 text-xs text-slate-400 sm:hidden">
            Swipe the table sideways to see all columns.
          </p>
          <Card className="overflow-x-auto p-0">
            <table className="w-full min-w-[1000px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <Th>Date</Th>
                  <Th>Reference</Th>
                  <Th>Status</Th>
                  <Th>Voter</Th>
                  <Th>Candidate</Th>
                  <Th>Category</Th>
                  <Th className="text-right">Votes</Th>
                  <Th className="text-right">Amount</Th>
                  <Th>Paid at</Th>
                  <Th>Action</Th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {transactions.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <Td>{formatDateTime(t.createdAt)}</Td>
                    <Td>
                      <span className="font-mono text-xs">{t.paymentReference}</span>
                    </Td>
                    <Td>
                      <StatusCell
                        status={t.paymentStatus}
                        createdAt={t.createdAt}
                      />
                    </Td>
                    <Td>
                      <div className="text-slate-900">{t.voterFullName ?? "—"}</div>
                      <div className="text-xs text-slate-500">
                        {t.voterPhone ?? t.voterEmail ?? ""}
                      </div>
                    </Td>
                    <Td>{t.candidate.fullName}</Td>
                    <Td>{t.category.name}</Td>
                    <Td className="text-right">{t.voteCount}</Td>
                    <Td className="text-right">{formatMoney(t.amountPaid)}</Td>
                    <Td>{formatDateTime(t.paidAt)}</Td>
                    <Td>
                      {/* Only pending rows can be reconciled; PAID/FAILED are
                          terminal and never re-credited. */}
                      {t.paymentStatus === "PENDING" ? (
                        <ReconcileButton reference={t.paymentReference} />
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </>
      )}

      <p className="mt-3 text-xs text-slate-400">
        <span className="font-semibold">PAID</span> = votes credited ·{" "}
        <span className="font-semibold">FAILED</span> = Flutterwave declined ·{" "}
        <span className="font-semibold">Awaiting payment</span> = a fresh checkout
        (under 30 min) that may still complete ·{" "}
        <span className="font-semibold">Unconfirmed</span> = an older pending
        attempt that may need reconciliation — many are simply abandoned attempts.
        Showing up to 200 most recent transactions; the PDF export includes all
        of them.
      </p>
    </div>
  );
}

// Four operationally-distinct states from the three DB statuses: PAID, FAILED,
// fresh PENDING ("Awaiting payment"), and stale PENDING ("Unconfirmed"). The
// stale label is deliberately neutral grey — an older pending attempt is usually
// just abandoned, not a failure (FAILED stays the only red state). Presentation
// only; the underlying status + staleness logic are unchanged.
function StatusCell({
  status,
  createdAt,
}: {
  status: PaymentStatus;
  createdAt: Date;
}) {
  if (status === "PENDING") {
    return isAbandonedPending(status, createdAt) ? (
      <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600 ring-1 ring-inset ring-slate-200">
        Unconfirmed
      </span>
    ) : (
      <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
        Awaiting payment
      </span>
    );
  }
  return <PaymentStatusBadge status={status} />;
}

function Th({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <th className={`px-4 py-3 font-semibold ${className ?? ""}`}>{children}</th>;
}

function Td({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <td className={`px-4 py-3 align-top ${className ?? ""}`}>{children}</td>;
}
