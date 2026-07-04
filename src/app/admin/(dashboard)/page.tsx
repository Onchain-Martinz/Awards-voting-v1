import { getCanonicalEvent } from "@/server/event/queries";
import { getDashboardStats, estimatePayout } from "@/server/reporting/queries";
import { setEventStatusAction } from "@/server/event/actions";
import { PageHeader } from "@/components/admin/PageHeader";
import { SetupSection } from "@/components/admin/SetupSection";
import { ChangePasswordForm } from "@/components/admin/ChangePasswordForm";
import { ResetEventForm } from "@/components/admin/ResetEventForm";
import { Card, buttonClasses } from "@/components/ui/primitives";
import { EventStatusBadge } from "@/components/StatusBadge";
import { formatMoney } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin dashboard" };

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <Card className="p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
        {label}
      </p>
      <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{value}</p>
    </Card>
  );
}

export default async function AdminDashboardPage() {
  const event = await getCanonicalEvent();
  const stats = await getDashboardStats(event.id);
  const payout = estimatePayout(stats.grossVotePayments);

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description={event.title}
        action={<EventStatusBadge status={event.status} />}
      />

      {/* Top stats — always visible */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        <Stat label="Categories" value={stats.totalCategories} />
        <Stat label="Candidates" value={stats.totalCandidates} />
        <Stat label="Total votes" value={stats.totalVotes} />
        <Stat label="Total vote payments" value={formatMoney(stats.grossVotePayments)} />
        <Stat label="Paid transactions" value={stats.paidTransactions} />
        <Stat label="Awaiting payment" value={stats.pendingActive} />
      </div>

      <p className="mt-3 text-xs text-slate-400">
        {stats.pendingAbandoned} incomplete checkout
        {stats.pendingAbandoned === 1 ? "" : "s"} (over 30 min old) ·{" "}
        {stats.failedTransactions} failed. These never credit votes and are
        excluded from “Awaiting payment”.
      </p>

      {/* Lower sections — collapsible, same language as Setup */}
      <div className="mt-8 space-y-3">
        <SetupSection
          title="Voting status"
          description="Open or close public voting."
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            {(["DRAFT", "LIVE", "CLOSED"] as const).map((status) => (
              <form key={status} action={setEventStatusAction}>
                <input type="hidden" name="status" value={status} />
                <button
                  type="submit"
                  disabled={event.status === status}
                  className={buttonClasses(
                    event.status === status ? "primary" : "secondary",
                    "w-full disabled:opacity-100 sm:w-auto",
                  )}
                >
                  {status === "LIVE"
                    ? "Open voting"
                    : status === "CLOSED"
                      ? "Close voting"
                      : "Set to draft"}
                </button>
              </form>
            ))}
          </div>
        </SetupSection>

        <SetupSection
          title="Estimated payout"
          description="Based on paid vote payments only."
        >
          <dl className="space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <dt className="text-slate-600">Gross vote payments</dt>
              <dd className="font-semibold tabular-nums text-slate-900">
                {formatMoney(payout.gross)}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-600">Platform deduction (5%)</dt>
              <dd className="tabular-nums text-slate-500">
                −{formatMoney(payout.fee)}
              </dd>
            </div>
            <div className="flex items-center justify-between border-t border-slate-100 pt-2">
              <dt className="font-semibold text-slate-900">Estimated net payout</dt>
              <dd className="text-lg font-bold tabular-nums text-brand-700">
                {formatMoney(payout.net)}
              </dd>
            </div>
          </dl>
          <p className="mt-3 rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-500">
            Payouts are sent on <span className="font-medium">Sunday</span>.
            Deduction is an estimate at a flat 5%.
          </p>
        </SetupSection>

        <SetupSection
          title="Admin account"
          description="Change the password for this admin account."
        >
          <div className="max-w-xl">
            <ChangePasswordForm />
          </div>
        </SetupSection>

        <SetupSection
          title="Reset event"
          description="Start a fresh event for testing — keeps old data as archived history."
        >
          <div className="max-w-xl">
            <ResetEventForm />
          </div>
        </SetupSection>
      </div>
    </div>
  );
}
