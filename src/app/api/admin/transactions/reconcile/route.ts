import { NextResponse, type NextRequest } from "next/server";
import { getCurrentAdmin } from "@/server/admin-auth/guard";
import {
  reconcileByReference,
  reconcileByProviderTransactionId,
} from "@/server/payments/reconcile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Admin-only single-transaction reconciliation.
 *
 * POST body accepts ONE of:
 *   { "reference": "AWV-..." }              → reconcileByReference
 *   { "providerTransactionId": "1234567" }  → reconcileByProviderTransactionId
 *
 * Route handlers aren't wrapped by the admin layout guard, so this guards itself
 * with the same getCurrentAdmin() check used by the PDF export route. The heavy
 * lifting (verification + safe, idempotent crediting) lives in the reconcile
 * service — this route is a thin, authenticated wrapper.
 */
export async function POST(req: NextRequest) {
  const admin = await getCurrentAdmin();
  if (!admin) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  const body = (await req.json().catch(() => null)) as {
    reference?: unknown;
    providerTransactionId?: unknown;
  } | null;

  const reference =
    typeof body?.reference === "string" ? body.reference.trim() : "";
  const providerTransactionId =
    typeof body?.providerTransactionId === "string"
      ? body.providerTransactionId.trim()
      : typeof body?.providerTransactionId === "number"
        ? String(body.providerTransactionId)
        : "";

  if (!reference && !providerTransactionId) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Provide either a `reference` (AWV-...) or a `providerTransactionId`.",
      },
      { status: 400 },
    );
  }

  try {
    // `reference` wins if both are somehow supplied — it's the more direct match.
    const result = reference
      ? await reconcileByReference(reference)
      : await reconcileByProviderTransactionId(providerTransactionId);

    return NextResponse.json(result, { status: 200 });
  } catch {
    return NextResponse.json(
      { ok: false, error: "reconcile_failed" },
      { status: 500 },
    );
  }
}
