import Link from "next/link";
import { getTransactionByReference } from "@/server/payments/queries";
import { verifyAndCreditPayment } from "@/server/payments/verify";
import { Card, EmptyState, buttonClasses, Alert } from "@/components/ui/primitives";
import { PaymentStatusBadge } from "@/components/StatusBadge";
import { AutoRefresh } from "@/components/public/AutoRefresh";
import { formatMoney, formatDateTime } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "Payment status" };

export default async function PaymentSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ reference?: string }>;
}) {
  const { reference } = await searchParams;

  if (!reference) {
    return (
      <EmptyState
        title="No payment reference"
        description="We couldn't find a payment to show. If you just paid, please check your email or contact the organisers."
      />
    );
  }

  let txn = await getTransactionByReference(reference);

  // Self-heal: if the webhook/callback hasn't credited yet, verify once now.
  if (txn && txn.paymentStatus === "PENDING") {
    try {
      await verifyAndCreditPayment(reference);
      txn = await getTransactionByReference(reference);
    } catch {
      /* keep showing the pending state */
    }
  }

  if (!txn) {
    return (
      <EmptyState
        title="Transaction not found"
        description={`We couldn't find a payment with reference ${reference}.`}
      />
    );
  }

  const paid = txn.paymentStatus === "PAID";
  const failed = txn.paymentStatus === "FAILED";

  const pending = txn.paymentStatus === "PENDING";

  return (
    <div className="mx-auto max-w-lg">
      {/* While a payment is still confirming (async bank transfer/USSD), poll so
          the credited state appears without a manual refresh. */}
      <AutoRefresh enabled={pending} intervalMs={5000} />
      <Card>
        <div className="text-center">
          <div
            className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full text-3xl ${
              paid
                ? "bg-green-100 text-green-700"
                : failed
                  ? "bg-red-100 text-red-700"
                  : "bg-amber-100 text-amber-700"
            }`}
          >
            {paid ? "✓" : failed ? "✕" : "…"}
          </div>
          <h1 className="mt-4 text-2xl font-bold text-slate-900">
            {paid
              ? "Payment successful"
              : failed
                ? "Payment not completed"
                : "Confirming your payment…"}
          </h1>
          <p className="mt-1.5 text-sm text-slate-500">
            {paid ? (
              <>
                <span className="font-semibold text-slate-700">
                  {txn.voteCount} vote{txn.voteCount === 1 ? "" : "s"}
                </span>{" "}
                for {txn.candidate.fullName} — counted. Thank you for voting!
              </>
            ) : failed ? (
              "This payment did not go through, so no votes were credited."
            ) : (
              "This can take a few moments — this page updates automatically."
            )}
          </p>
        </div>

        <dl className="mt-6 divide-y divide-slate-100 text-sm">
          <Row label="Status">
            <PaymentStatusBadge status={txn.paymentStatus} />
          </Row>
          <Row label="Candidate">{txn.candidate.fullName}</Row>
          <Row label="Category">{txn.category.name}</Row>
          <Row label="Votes">{txn.voteCount}</Row>
          <Row label="Amount">{formatMoney(txn.amountPaid)}</Row>
          <Row label="Reference">
            <span className="font-mono text-xs">{txn.paymentReference}</span>
          </Row>
          {txn.paidAt && <Row label="Paid at">{formatDateTime(txn.paidAt)}</Row>}
        </dl>

        {txn.paymentStatus === "FAILED" && (
          <div className="mt-4">
            <Alert variant="error">
              You can try again with a new payment attempt.
            </Alert>
          </div>
        )}

        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-center">
          <Link
            href={`/vote/${txn.candidateId}`}
            className={buttonClasses("primary")}
          >
            {txn.paymentStatus === "FAILED" ? "Try again" : "Vote again"}
          </Link>
          <Link href="/leaderboard" className={buttonClasses("secondary")}>
            View leaderboard
          </Link>
          <Link href="/" className={buttonClasses("ghost")}>
            Return home
          </Link>
        </div>
      </Card>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between py-2">
      <dt className="text-slate-500">{label}</dt>
      <dd className="font-medium text-slate-900">{children}</dd>
    </div>
  );
}
