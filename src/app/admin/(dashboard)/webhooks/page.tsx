import Link from "next/link";
import { listRecentWebhookEvents } from "@/server/payments/webhook-log";
import { PageHeader } from "@/components/admin/PageHeader";
import { Card, EmptyState, Alert, buttonClasses } from "@/components/ui/primitives";
import { formatDateTime } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "Webhook log" };

// Green = credited/benign, amber = still-in-progress or ignored, red = rejected
// or error worth attention.
const OUTCOME_TONE: Record<string, string> = {
  verified_credited: "bg-green-100 text-green-800",
  already_processed: "bg-green-100 text-green-800",
  pending: "bg-amber-100 text-amber-900",
  ignored: "bg-amber-100 text-amber-900",
  failed: "bg-slate-100 text-slate-600",
  provider_not_found: "bg-slate-100 text-slate-600",
  local_not_found: "bg-red-100 text-red-800",
  amount_mismatch: "bg-red-100 text-red-800",
  unauthorized: "bg-red-100 text-red-800",
  bad_request: "bg-red-100 text-red-800",
  error: "bg-red-100 text-red-800",
};

export default async function AdminWebhooksPage() {
  const events = await listRecentWebhookEvents(200);

  return (
    <div>
      <PageHeader
        title="Webhook log"
        description="Inbound Flutterwave webhook deliveries (safe metadata only). Use it to confirm whether Flutterwave actually reached us and what we did."
        action={
          <Link
            href="/admin/transactions"
            className={buttonClasses("secondary")}
            prefetch={false}
          >
            ← Transactions
          </Link>
        }
      />

      <div className="mb-4">
        <Alert variant="info">
          Each row is one webhook Flutterwave sent to{" "}
          <span className="font-mono">/api/payments/webhook</span>. If a voter
          says “I paid but it didn’t count”, search their reference here: no row
          means Flutterwave never reached us (check the dashboard webhook URL +
          secret hash); a <span className="font-semibold">verified_credited</span>{" "}
          row means we credited it.
        </Alert>
      </div>

      {events.length === 0 ? (
        <EmptyState
          title="No webhook deliveries recorded yet"
          description="Once Flutterwave posts to the webhook, deliveries appear here newest-first. If you expected some and see none, the dashboard webhook URL or secret hash may be wrong."
        />
      ) : (
        <>
          <p className="mb-2 text-xs text-slate-400 sm:hidden">
            Swipe the table sideways to see all columns.
          </p>
          <Card className="overflow-x-auto p-0">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <Th>Received</Th>
                  <Th>Outcome</Th>
                  <Th>Reference (tx_ref)</Th>
                  <Th>Provider txn id</Th>
                  <Th>Payload status</Th>
                  <Th>Note</Th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {events.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50">
                    <Td>{formatDateTime(e.createdAt)}</Td>
                    <Td>
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          OUTCOME_TONE[e.outcome] ?? "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {e.outcome}
                      </span>
                    </Td>
                    <Td>
                      <span className="font-mono text-xs">
                        {e.txRef ?? "—"}
                      </span>
                    </Td>
                    <Td>
                      <span className="font-mono text-xs">
                        {e.providerTransactionId ?? "—"}
                      </span>
                    </Td>
                    <Td>{e.payloadStatus ?? "—"}</Td>
                    <Td className="text-xs text-slate-500">{e.note ?? "—"}</Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </>
      )}

      <p className="mt-3 text-xs text-slate-400">
        Showing up to 200 most recent deliveries. No secret hashes, amounts or
        customer details are stored here.
      </p>
    </div>
  );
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
