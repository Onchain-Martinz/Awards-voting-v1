import { NextResponse, type NextRequest } from "next/server";
import { APP_BASE_URL } from "@/lib/env";
import { verifyAndCreditPayment } from "@/server/payments/verify";

/**
 * Flutterwave redirects the voter here after checkout (redirect_url). We verify
 * the payment (crediting votes idempotently) and then send the voter to the
 * success page. This is the user-facing return; the webhook is the reliable
 * server-to-server path — both are idempotent.
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const reference = searchParams.get("tx_ref");
  const flwStatus = searchParams.get("status"); // "successful" | "cancelled" | ...

  if (!reference) {
    return NextResponse.redirect(new URL("/", APP_BASE_URL));
  }

  // If the user cancelled, don't bother verifying; show the success page which
  // will report the (still pending/failed) state.
  if (flwStatus && flwStatus.toLowerCase() === "cancelled") {
    return NextResponse.redirect(
      new URL(
        `/payment/success?reference=${encodeURIComponent(reference)}`,
        APP_BASE_URL,
      ),
    );
  }

  try {
    await verifyAndCreditPayment(reference);
  } catch {
    // Swallow — the success page and webhook will reflect/retry the real state.
  }

  return NextResponse.redirect(
    new URL(
      `/payment/success?reference=${encodeURIComponent(reference)}`,
      APP_BASE_URL,
    ),
  );
}
