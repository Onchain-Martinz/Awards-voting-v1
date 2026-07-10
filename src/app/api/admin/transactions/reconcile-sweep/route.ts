import { NextResponse, type NextRequest } from "next/server";
import { getCurrentAdmin } from "@/server/admin-auth/guard";
import { reconcileStalePending } from "@/server/payments/reconcile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Admin-only stale-PENDING reconcile sweep. Re-checks aged PENDING rows against
 * Flutterwave through the existing idempotent crediting path and returns a
 * summary. Optional body: { eventId?, limit?, olderThanMinutes? }.
 *
 * Self-guards (route handlers aren't wrapped by the admin layout), same pattern
 * as the single-reconcile route.
 */
export async function POST(req: NextRequest) {
  const admin = await getCurrentAdmin();
  if (!admin) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  const body = (await req.json().catch(() => null)) as {
    eventId?: unknown;
    limit?: unknown;
    olderThanMinutes?: unknown;
  } | null;

  const eventId =
    typeof body?.eventId === "string" && body.eventId.trim()
      ? body.eventId.trim()
      : undefined;
  const limit =
    typeof body?.limit === "number" && Number.isFinite(body.limit)
      ? Math.min(Math.max(Math.trunc(body.limit), 1), 200)
      : undefined;
  const olderThanMs =
    typeof body?.olderThanMinutes === "number" &&
    Number.isFinite(body.olderThanMinutes)
      ? Math.max(Math.trunc(body.olderThanMinutes), 0) * 60 * 1000
      : undefined;

  try {
    const summary = await reconcileStalePending({ eventId, limit, olderThanMs });
    return NextResponse.json({ ok: true, summary }, { status: 200 });
  } catch {
    return NextResponse.json(
      { ok: false, error: "sweep_failed" },
      { status: 500 },
    );
  }
}
