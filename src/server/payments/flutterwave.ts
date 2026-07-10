import "server-only";
import { requireEnv, FLW_CURRENCY, FLW_BASE_URL } from "@/lib/env";

const FLW_BASE = FLW_BASE_URL;

/** Coerces Flutterwave's amount to a finite number (it returns a number for
 * NGN, but tolerate a stringified number rather than failing verification). */
function toAmount(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

export interface InitializePaymentParams {
  reference: string; // our tx_ref
  amount: number; // whole currency units
  redirectUrl: string;
  customer: { email: string; name?: string; phonenumber?: string };
  title: string;
  description?: string;
  /**
   * Flutterwave `payment_options` string. We lead with bank transfer for
   * Nigerian voters (cards scare people off). Defaults to "banktransfer" so the
   * hosted checkout opens straight into the transfer flow; pass "card" for the
   * secondary card path.
   */
  paymentOptions?: string;
}

/**
 * Creates a Flutterwave Standard payment and returns the hosted checkout link.
 * Uses the secret key server-side only.
 */
export async function initializePayment(
  params: InitializePaymentParams,
): Promise<string> {
  const secret = requireEnv("FLW_SECRET_KEY");

  const res = await fetch(`${FLW_BASE}/payments`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      tx_ref: params.reference,
      amount: params.amount,
      currency: FLW_CURRENCY,
      redirect_url: params.redirectUrl,
      // Bank-transfer-first: the hosted checkout opens straight into the chosen
      // method instead of Flutterwave's card-first default.
      payment_options: params.paymentOptions ?? "banktransfer",
      customer: params.customer,
      customizations: {
        title: params.title,
        description: params.description ?? "Vote payment",
      },
    }),
    cache: "no-store",
  });

  const json = (await res.json().catch(() => null)) as
    | { status?: string; message?: string; data?: { link?: string } }
    | null;

  if (!res.ok || json?.status !== "success" || !json.data?.link) {
    throw new Error(
      `Flutterwave initialization failed: ${json?.message ?? res.statusText}`,
    );
  }
  return json.data.link;
}

export interface VerifiedPayment {
  reference: string; // tx_ref; may be "" if the provider record has none
  providerTransactionId: number; // Flutterwave's own id (0 if absent)
  status: string; // e.g. "successful"
  amount: number;
  currency: string;
}

/**
 * Result of a Flutterwave verification. A discriminated union so callers can
 * never conflate the three distinct realities:
 *  - `success`   → Flutterwave returned a usable transaction payload.
 *  - `not_found` → Flutterwave EXPLICITLY says no transaction exists for this
 *                  reference / id (a definitive answer, not a failure).
 *  - `error`     → transport failure, malformed/unexpected response, 5xx, auth,
 *                  etc. — an inconclusive failure that may be transient.
 */
export type VerifyOutcome =
  | { kind: "success"; payment: VerifiedPayment }
  | { kind: "not_found"; message: string }
  | { kind: "error"; message: string };

/** Shape of Flutterwave's verified transaction payload (`data`). Both the
 * verify-by-reference and verify-by-id endpoints return this same object. */
interface FlwTransactionData {
  id?: number;
  tx_ref?: string;
  status?: string;
  amount?: number | string;
  currency?: string;
}

/**
 * Normalizes Flutterwave's `data` payload into our VerifiedPayment shape.
 * `requireReference` guards the by-reference path (a missing tx_ref there means
 * the lookup failed); the by-id path tolerates a missing tx_ref so the caller
 * can still report "provider payment exists but has no tx_ref".
 */
function normalizeVerified(
  d: FlwTransactionData,
  requireReference: boolean,
): VerifiedPayment | null {
  const amount = toAmount(d.amount);
  if (amount === null || !d.status) return null;
  if (requireReference && !d.tx_ref) return null;

  return {
    reference: d.tx_ref ?? "",
    providerTransactionId: d.id ?? 0,
    status: d.status,
    amount,
    currency: d.currency ?? FLW_CURRENCY,
  };
}

/**
 * Flutterwave reports a non-existent transaction with an error payload whose
 * message says so — e.g. verify_by_reference AND verify-by-id both return
 * HTTP 400 + `{ status: "error", message: "No transaction was found for this id" }`.
 * Centralize that detection here so callers never re-implement fragile string
 * checks, and so a genuine transport/parse failure is never misread as a
 * definitive "not found".
 */
function isNoTransactionFound(message: unknown): boolean {
  if (typeof message !== "string") return false;
  const m = message.toLowerCase();
  return m.includes("no transaction") && m.includes("found");
}

/**
 * Verifies a payment with Flutterwave by our reference (tx_ref). Returns the
 * authoritative payment details from Flutterwave — never trust the client.
 *
 * NOTE: transport-level failures (fetch rejects) are intentionally NOT caught
 * here — they propagate so the webhook can 500 and let Flutterwave retry. Only
 * responses we actually received are classified into the VerifyOutcome union.
 */
export async function verifyPaymentByReference(
  reference: string,
): Promise<VerifyOutcome> {
  const secret = requireEnv("FLW_SECRET_KEY");

  const url = `${FLW_BASE}/transactions/verify_by_reference?tx_ref=${encodeURIComponent(
    reference,
  )}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${secret}` },
    cache: "no-store",
  });

  const json = (await res.json().catch(() => null)) as
    | { status?: string; message?: string; data?: FlwTransactionData }
    | null;

  // Definitive "provider has no such transaction" — distinct from a transient
  // transport/parse/auth failure so callers can report it precisely.
  if (isNoTransactionFound(json?.message)) {
    return {
      kind: "not_found",
      message: "No transaction was found on Flutterwave for this reference.",
    };
  }

  if (!res.ok || json?.status !== "success" || !json.data) {
    return {
      kind: "error",
      message:
        json?.message ?? `Flutterwave verification failed (HTTP ${res.status}).`,
    };
  }

  const payment = normalizeVerified(json.data, true);
  if (!payment) {
    return {
      kind: "error",
      message: "Flutterwave returned an unexpected transaction payload.",
    };
  }
  return { kind: "success", payment };
}

/**
 * Verifies a payment with Flutterwave by its own transaction id (the numeric id
 * Flutterwave assigns — visible on receipts and in the FLW dashboard). Uses the
 * documented v3 endpoint `GET /transactions/{id}/verify`. Used for reconciliation
 * when a voter provides a bank/Flutterwave receipt but our tx_ref is uncertain.
 *
 * Same VerifyOutcome contract as verifyPaymentByReference; on success the
 * `payment.reference` carries Flutterwave's tx_ref so the caller can locate the
 * local row.
 */
export async function verifyPaymentByTransactionId(
  id: string | number,
): Promise<VerifyOutcome> {
  const secret = requireEnv("FLW_SECRET_KEY");

  const url = `${FLW_BASE}/transactions/${encodeURIComponent(String(id))}/verify`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${secret}` },
    cache: "no-store",
  });

  const json = (await res.json().catch(() => null)) as
    | { status?: string; message?: string; data?: FlwTransactionData }
    | null;

  if (isNoTransactionFound(json?.message)) {
    return {
      kind: "not_found",
      message:
        "No transaction was found on Flutterwave for this provider transaction id.",
    };
  }

  if (!res.ok || json?.status !== "success" || !json.data) {
    return {
      kind: "error",
      message:
        json?.message ?? `Flutterwave verification failed (HTTP ${res.status}).`,
    };
  }

  // Tolerate a missing tx_ref here: the caller reports it explicitly.
  const payment = normalizeVerified(json.data, false);
  if (!payment) {
    return {
      kind: "error",
      message: "Flutterwave returned an unexpected transaction payload.",
    };
  }
  return { kind: "success", payment };
}

export { FLW_CURRENCY };
