import { NextResponse, type NextRequest } from "next/server";
import { verifyAndCreditPayment } from "@/server/payments/verify";

/**
 * Flutterwave webhook (Settings > Webhooks). Flutterwave sends a `verif-hash`
 * header equal to the secret hash we configured; we reject anything else. The
 * payload is only used to locate our transaction reference — the actual amount
 * and status are re-verified against Flutterwave's API before crediting votes.
 * Idempotent: safe if Flutterwave retries or the callback already credited.
 */
export async function POST(req: NextRequest) {
  const expectedHash = process.env.FLW_SECRET_HASH;
  const receivedHash = req.headers.get("verif-hash");

  if (!expectedHash || receivedHash !== expectedHash) {
    return NextResponse.json({ status: "unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ status: "bad_request" }, { status: 400 });
  }

  // Flutterwave (v3) nests the transaction under `data`; `tx_ref` is the
  // reference we generated. Fall back to `reference`/`txRef` defensively — the
  // value is only used to look up our record, which is then re-verified.
  const data = (body as {
    data?: { tx_ref?: string; reference?: string; txRef?: string };
  })?.data;
  const reference = data?.tx_ref ?? data?.reference ?? data?.txRef;

  if (!reference) {
    // Acknowledge so Flutterwave doesn't keep retrying an unusable event.
    return NextResponse.json({ status: "ignored" }, { status: 200 });
  }

  try {
    const result = await verifyAndCreditPayment(reference);
    return NextResponse.json({ status: result }, { status: 200 });
  } catch {
    // 500 asks Flutterwave to retry later (e.g. transient verify/DB error).
    return NextResponse.json({ status: "error" }, { status: 500 });
  }
}
