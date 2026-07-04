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
  reference: string; // tx_ref
  providerTransactionId: number;
  status: string; // e.g. "successful"
  amount: number;
  currency: string;
}

/**
 * Verifies a payment with Flutterwave by our reference (tx_ref). Returns the
 * authoritative payment details from Flutterwave — never trust the client.
 */
export async function verifyPaymentByReference(
  reference: string,
): Promise<VerifiedPayment | null> {
  const secret = requireEnv("FLW_SECRET_KEY");

  const url = `${FLW_BASE}/transactions/verify_by_reference?tx_ref=${encodeURIComponent(
    reference,
  )}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${secret}` },
    cache: "no-store",
  });

  const json = (await res.json().catch(() => null)) as
    | {
        status?: string;
        data?: {
          id?: number;
          tx_ref?: string;
          status?: string;
          amount?: number | string;
          currency?: string;
        };
      }
    | null;

  if (!res.ok || json?.status !== "success" || !json.data) return null;

  const d = json.data;
  const amount = toAmount(d.amount);
  if (!d.tx_ref || amount === null || !d.status) return null;

  return {
    reference: d.tx_ref,
    providerTransactionId: d.id ?? 0,
    status: d.status,
    amount,
    currency: d.currency ?? FLW_CURRENCY,
  };
}

export { FLW_CURRENCY };
