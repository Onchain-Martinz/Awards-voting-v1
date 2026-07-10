import { NextResponse, type NextRequest } from "next/server";
import { verifyAndCreditPayment } from "@/server/payments/verify";
import {
  logWebhookEvent,
  creditResultToOutcome,
} from "@/server/payments/webhook-log";

/**
 * Flutterwave webhook (Settings > Webhooks), v3 "secret hash" mode. Flutterwave
 * sends a `verif-hash` header equal to the secret hash we configured; we reject
 * anything else. The payload is only used to locate our transaction reference —
 * the actual amount and status are re-verified against Flutterwave's API before
 * crediting votes. Idempotent: safe if Flutterwave retries or the callback
 * already credited.
 *
 * Every meaningful delivery is recorded in PaymentWebhookEvent (safe metadata
 * only) so an admin can later confirm whether Flutterwave actually reached us.
 */
export async function POST(req: NextRequest) {
  const expectedHash = process.env.FLW_SECRET_HASH;
  const receivedHash = req.headers.get("verif-hash");

  if (!expectedHash || receivedHash !== expectedHash) {
    await logWebhookEvent({
      outcome: "unauthorized",
      note: expectedHash
        ? "verif-hash header missing or did not match FLW_SECRET_HASH"
        : "FLW_SECRET_HASH is not set on the server",
    });
    return NextResponse.json({ status: "unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    await logWebhookEvent({ outcome: "bad_request", note: "invalid JSON body" });
    return NextResponse.json({ status: "bad_request" }, { status: 400 });
  }

  // Flutterwave (v3) nests the transaction under `data`; `tx_ref` is the
  // reference we generated. Fall back to `reference`/`txRef` defensively — the
  // value is only used to look up our record, which is then re-verified.
  const parsed = body as {
    event?: string;
    data?: {
      tx_ref?: string;
      reference?: string;
      txRef?: string;
      id?: number | string;
      status?: string;
    };
  };
  const data = parsed?.data;
  const reference = data?.tx_ref ?? data?.reference ?? data?.txRef;
  // Safe metadata for the audit log (no PII, no amounts, no secrets).
  const payloadStatus = data?.status ?? parsed?.event ?? null;
  const providerTransactionId =
    data?.id != null ? String(data.id) : null;

  if (!reference) {
    await logWebhookEvent({
      outcome: "ignored",
      payloadStatus,
      providerTransactionId,
      note: "no tx_ref/reference in payload",
    });
    // Acknowledge so Flutterwave doesn't keep retrying an unusable event.
    return NextResponse.json({ status: "ignored" }, { status: 200 });
  }

  try {
    const result = await verifyAndCreditPayment(reference);
    await logWebhookEvent({
      outcome: creditResultToOutcome(result),
      txRef: reference,
      providerTransactionId,
      payloadStatus,
      note: `verifyAndCreditPayment → ${result}`,
    });
    return NextResponse.json({ status: result }, { status: 200 });
  } catch {
    await logWebhookEvent({
      outcome: "error",
      txRef: reference,
      providerTransactionId,
      payloadStatus,
      note: "verify/DB threw — returned 500 so Flutterwave retries",
    });
    // 500 asks Flutterwave to retry later (e.g. transient verify/DB error).
    return NextResponse.json({ status: "error" }, { status: 500 });
  }
}
