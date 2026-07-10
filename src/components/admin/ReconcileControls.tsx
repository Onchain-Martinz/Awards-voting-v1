"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
// Type-only import: erased at build time, so this client bundle never pulls in
// the `server-only` reconcile module — we only borrow its result shapes.
import type {
  ReconcileAction,
  ReconcileResult,
  StalePendingSweepSummary,
} from "@/server/payments/reconcile";
import { buttonClasses, Card, Input, Select } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

const ACTION_LABEL: Record<ReconcileAction, string> = {
  credited_now: "Credited now",
  already_paid: "Already paid",
  still_pending: "Still pending on Flutterwave",
  marked_failed: "Marked failed",
  amount_mismatch: "Amount mismatch",
  verify_error: "Verification error",
  local_not_found: "No local transaction",
  provider_not_found: "Not found on Flutterwave",
};

type Tone = "ok" | "warn" | "bad";

const ACTION_TONE: Record<ReconcileAction, Tone> = {
  credited_now: "ok",
  already_paid: "ok",
  still_pending: "warn",
  marked_failed: "warn",
  amount_mismatch: "bad",
  verify_error: "bad",
  local_not_found: "bad",
  provider_not_found: "bad",
};

const TONE_PILL: Record<Tone, string> = {
  ok: "bg-green-100 text-green-800",
  warn: "bg-amber-100 text-amber-900",
  bad: "bg-red-100 text-red-800",
};

type ReconcileResponse = ReconcileResult | { ok: false; error?: string };

function isReconcileResult(r: ReconcileResponse): r is ReconcileResult {
  return "action" in r;
}

async function postReconcile(
  body: { reference: string } | { providerTransactionId: string },
): Promise<ReconcileResponse> {
  try {
    const res = await fetch("/api/admin/transactions/reconcile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return (await res.json()) as ReconcileResponse;
  } catch {
    return { ok: false, error: "Request failed — check your connection." };
  }
}

function ActionPill({ action }: { action: ReconcileAction }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold",
        TONE_PILL[ACTION_TONE[action]],
      )}
    >
      {ACTION_LABEL[action]}
    </span>
  );
}

/** Renders a reconcile response (either a full result or a plain error). */
function ResultView({ result }: { result: ReconcileResponse }) {
  if (!isReconcileResult(result)) {
    return (
      <p className="mt-2 text-xs text-red-700">
        {result.error ?? "Reconciliation failed."}
      </p>
    );
  }

  const { provider, localTransaction } = result;
  return (
    <div className="mt-2 space-y-1 text-xs text-slate-600">
      <ActionPill action={result.action} />
      <p className="text-slate-700">{result.message}</p>
      {provider && (
        <p className="text-slate-500">
          Flutterwave: {provider.status ?? "—"}
          {typeof provider.amount === "number"
            ? ` · ${provider.currency ?? ""} ${provider.amount}`
            : ""}
          {provider.providerTransactionId
            ? ` · id ${provider.providerTransactionId}`
            : ""}
        </p>
      )}
      {localTransaction && (
        <p className="font-mono text-slate-400">
          {localTransaction.paymentReference} → {localTransaction.paymentStatus}
        </p>
      )}
    </div>
  );
}

/**
 * Per-row action for PENDING/Incomplete transactions. Calls the admin reconcile
 * endpoint for this row's reference, shows the outcome inline, and refreshes the
 * table (server component re-render) when something changed.
 */
export function ReconcileButton({ reference }: { reference: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ReconcileResponse | null>(null);

  async function run() {
    setLoading(true);
    try {
      const data = await postReconcile({ reference });
      setResult(data);
      if (data.ok) router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-w-[8rem]">
      <button
        type="button"
        onClick={run}
        disabled={loading}
        className={buttonClasses("secondary", "h-8 px-3 py-1 text-xs")}
      >
        {loading ? "Checking…" : "Reconcile"}
      </button>
      {result && <ResultView result={result} />}
    </div>
  );
}

type ManualMode = "auto" | "reference" | "providerTransactionId";

/**
 * Manual reconcile panel for bank-receipt cases: paste a payment reference
 * (AWV-…) OR a Flutterwave/provider transaction id and reconcile without
 * touching the DB by hand. In "auto" mode we route AWV-prefixed values to the
 * reference path and everything else to the provider-id path.
 */
export function ManualReconcilePanel() {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [mode, setMode] = useState<ManualMode>("auto");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ReconcileResponse | null>(null);

  function resolveMode(v: string): "reference" | "providerTransactionId" {
    if (mode !== "auto") return mode;
    return v.toUpperCase().startsWith("AWV-")
      ? "reference"
      : "providerTransactionId";
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const v = value.trim();
    if (!v || loading) return;

    setLoading(true);
    setResult(null);
    try {
      const chosen = resolveMode(v);
      const body =
        chosen === "reference"
          ? { reference: v }
          : { providerTransactionId: v };
      const data = await postReconcile(body);
      setResult(data);
      if (data.ok) router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="mb-6">
      <div className="mb-3">
        <h2 className="text-sm font-semibold text-slate-800">
          Reconcile a payment
        </h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Paste a payment reference (AWV-…) or a Flutterwave transaction id from a
          receipt. We re-verify with Flutterwave and credit votes safely — never
          twice.
        </p>
      </div>

      <form onSubmit={onSubmit} className="flex flex-col gap-2 sm:flex-row">
        <Input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="AWV-… or Flutterwave transaction id"
          className="font-mono sm:flex-1"
          aria-label="Payment reference or Flutterwave transaction id"
        />
        <Select
          value={mode}
          onChange={(e) => setMode(e.target.value as ManualMode)}
          className="h-auto sm:w-52"
          aria-label="Match by"
        >
          <option value="auto">Auto-detect</option>
          <option value="reference">Payment reference (AWV-)</option>
          <option value="providerTransactionId">Flutterwave transaction id</option>
        </Select>
        <button
          type="submit"
          disabled={loading || value.trim() === ""}
          className={buttonClasses("primary", "sm:w-40")}
        >
          {loading ? "Reconciling…" : "Reconcile"}
        </button>
      </form>

      {result && <ResultView result={result} />}
    </Card>
  );
}

type SweepResponse =
  | { ok: true; summary: StalePendingSweepSummary }
  | { ok: false; error?: string };

/**
 * "Reconcile stale pending payments" — sweeps aged PENDING rows through the same
 * safe crediting path (self-heals async bank transfers whose webhook was missed).
 * Shows a compact summary and refreshes the table. Runs in capped batches; if
 * `remaining > 0`, click again to continue.
 */
export function StalePendingSweep() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState<StalePendingSweepSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/transactions/reconcile-sweep", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = (await res.json()) as SweepResponse;
      if (data.ok) {
        setSummary(data.summary);
        if (data.summary.credited > 0 || data.summary.markedFailed > 0) {
          router.refresh();
        }
      } else {
        setError(data.error ?? "Sweep failed.");
      }
    } catch {
      setError("Request failed — check your connection.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="mb-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-800">
            Reconcile stale pending payments
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Re-checks PENDING checkouts older than 15 minutes against Flutterwave
            and safely credits any that actually paid. Runs in batches — if some
            remain, click again.
          </p>
        </div>
        <button
          type="button"
          onClick={run}
          disabled={loading}
          className={buttonClasses("primary", "shrink-0 sm:w-52")}
        >
          {loading ? "Sweeping…" : "Reconcile stale pending"}
        </button>
      </div>

      {error && <p className="mt-2 text-xs text-red-700">{error}</p>}

      {summary && (
        <div className="mt-3 space-y-1 text-xs text-slate-600">
          <p className="font-medium text-slate-800">
            Scanned {summary.scanned}
            {summary.remaining > 0
              ? ` · ${summary.remaining} still queued (click again)`
              : " · none remaining"}
          </p>
          <p>
            <span className="font-semibold text-green-700">
              {summary.credited} credited
            </span>{" "}
            · {summary.markedFailed} marked failed · {summary.stillPending} still
            pending · {summary.providerNotFound} not on Flutterwave ·{" "}
            {summary.alreadyPaid} already paid
            {summary.amountMismatch > 0
              ? ` · ${summary.amountMismatch} amount mismatch`
              : ""}
            {summary.verifyError > 0
              ? ` · ${summary.verifyError} verify error`
              : ""}
          </p>
        </div>
      )}
    </Card>
  );
}
