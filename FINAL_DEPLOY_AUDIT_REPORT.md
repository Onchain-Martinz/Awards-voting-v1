# FINAL DEPLOY AUDIT REPORT

> Pre-deploy audit for **https://awards.apexnet.site**. Audit-only pass — no
> feature work, no redesign. This report is written **before** any fixes are
> applied (Phase 3), per the audit brief. See the bottom of this file for the
> post-fix update (Phase 5).

**Date:** 2026-07-04
**Scope:** full codebase (`src/**`, `prisma/**`, root config), against
`CURSOR_HANDOFF.md` / `POLISH_PASS_REPORT.md` / `LAUNCH_HARDENING_REPORT.md` /
`SYSTEM_HANDOVER.md` / `product PRD`.

---

## 1. Audit summary

This is a mature, already-hardened codebase — 10 documented passes, with a
dedicated payment-correctness pass (idempotency proven 26/26 against the real
callback/webhook routes) and a launch-hardening pass. I re-verified the code
directly rather than trusting the docs:

- `npm run typecheck` → **clean**.
- `npm run build` (fresh `.next`) → **clean**, all 20 routes compile
  (12 dynamic admin/public/API routes + static/prerendered pages).
- Admin auth: every `/admin/*` page is guarded via `requireAdmin()` in
  `src/app/admin/(dashboard)/layout.tsx`; every server action that mutates
  data calls `requireAdmin()` independently (categories, candidates, form
  fields, event, reset); the two route handlers that live outside the layout
  (`transactions/export`, `uploadthing` middleware) self-guard.
- Payment flow (init → callback → webhook → verify → credit) is idempotent by
  construction (conditional `PENDING → PAID` update, checked count `=== 1`
  before crediting votes) and doesn't trust client-supplied status/amount —
  everything is re-verified against Flutterwave.
- Seed script is a pure upsert (never deletes), and Reset Event archives
  instead of destroying history.
- No dead-code/dangling-route risk: five legacy admin routes are simple
  `redirect("/admin/setup")` stubs, not broken pages.

**No launch blockers found in the code itself.** The two items that actually
block "ship tonight" are **environment/deployment facts**, not bugs — see
§2 below.

---

## 2. Launch blockers

1. **🔴 The Flutterwave keys currently in local `.env.local` are LIVE keys, not test/sandbox keys.**
   Format check: v3 test keys are prefixed `FLWPUBK_TEST-...` /
   `FLWSECK_TEST-...`; the keys present locally are `FLWPUBK-...-X` /
   `FLWSECK-...-X` (no `_TEST` segment) — that's the **live** key format.
   This matters because the handoff docs' outstanding recommendation is to
   "run a live Flutterwave sandbox charge" before shipping — with these keys,
   that charge would move **real money**, not a sandbox transaction. Decide
   deliberately: either (a) swap in real TEST keys from the Flutterwave
   dashboard to do a no-money-risk dry run first, or (b) accept that any
   checkout run against production right now is a real charge and treat the
   first real voter payment as the proof. Either is a valid decision, but it
   must be made consciously — not discovered after a charge lands.
   *(Not something I can fix in code — this is a dashboard/credentials
   decision for you.)*

2. **🔴 `APP_BASE_URL` must be set to `https://awards.apexnet.site` in the
   Hostinger environment before first boot.** It drives the Flutterwave
   `redirect_url` (`src/server/payments/actions.ts`) and the callback route's
   redirect target (`src/app/api/payments/callback/route.ts`). If left unset,
   it silently falls back to `http://localhost:3000` (see `src/lib/env.ts:6`)
   — voters would be redirected to `localhost` after paying, and Flutterwave
   would refuse to redirect there in production anyway. This is a config step,
   not a code bug (the fallback is intentional so local dev keeps working),
   but it is a hard blocker if forgotten. Flagged for the checklist below.

3. **🔴 `SESSION_SECRET` must be a real random value in the Hostinger env.**
   The code (`src/lib/env.ts`) already fails closed — it throws in
   `NODE_ENV=production` if unset, so this can't silently ship insecure — but
   the app **will not boot** without it. Generate with
   `openssl rand -hex 32` and set it before first deploy.

Everything else below is non-blocking.

---

## 3. Non-blocking concerns

- **Live Flutterwave sandbox charge has never been executed.** Code-level
  correctness is proven (idempotency, amount/currency checks, terminal vs.
  pending status handling), but no human has clicked through a real hosted
  checkout yet. Recommend doing this immediately after deploy, before
  announcing the vote link.
- **Real UploadThing round-trip unverified from this environment** — the
  token in `.env.local` looks like a real live UploadThing key
  (`sk_live_...`), the middleware/auth-guard/route are all correct by
  inspection, but I have no browser here to click an actual upload through.
  Do one real admin image upload right after deploy (event banner or a
  candidate photo) as a smoke test.
- **`FLW_PUBLIC_KEY` is documented in `.env.example`/`.env.local` but is never
  read anywhere in the code** (`grep` confirms only `FLW_SECRET_KEY` is used,
  via `requireEnv`). This integration is server-initiated "Standard" checkout
  (a hosted redirect link), so no client-side public key is needed. Harmless
  to keep set in the env, just noting it's inert.
- **Multiple-lockfile warning during `next build`**: Next.js detected
  `/Users/mac/package-lock.json` (an unrelated file in the parent home
  directory on this machine) and inferred the workspace root one level too
  high. This is a local-machine artifact — it will not exist on the Hostinger
  server — but if you ever see this warning in the actual deploy logs, it's
  worth setting `outputFileTracingRoot` in `next.config.ts` to silence it.
  Not fixed in this pass since it's not reproducible in the real deploy
  environment.
  
- **No `engines` field in `package.json`.** Local Node is v20.20.0
  (compatible with Next 15.5). Hostinger Node hosting should be pinned to
  Node ≥ 18.18 or ≥ 20; without an `engines` field there's no hard guard if
  the host defaults to an older Node. Non-blocking since most hosts let you
  pick the runtime explicitly, but worth confirming on the Hostinger panel.
- **Abandoned PENDING transactions accumulate with no cleanup job** —
  by design for MVP (reporting-only "Incomplete" label in the admin UI at
  the 30-minute mark); does not affect correctness.
- **Synthetic voter email (`no-reply+<ref>@awardsvote.app`) when the `email`
  field is hidden** — voters in that case get no email receipt from
  Flutterwave. Product decision already made in a prior pass; not a bug.
- **Legacy `admin@example.com` admin row** may still exist in the production
  DB from early seeding (per `CURSOR_HANDOFF.md` Pass 9) — harmless (it's
  just an extra login that presumably isn't used), but worth deleting via a
  one-off `DELETE FROM "AdminUser" WHERE email = 'admin@example.com'` if you
  want a clean admin table. Not something I'll run against your DB without
  asking.

---

## 4. Exact production env vars required

Read from `src/lib/env.ts`, `src/server/payments/flutterwave.ts`,
`prisma/schema.prisma` (`env("DATABASE_URL")`), `prisma/seed.ts`, and the
UploadThing SDK (`UPLOADTHING_TOKEN` is read internally by
`uploadthing/next`'s route handler, not by our own code, but it is required).

| Variable | Required | Used by | Notes |
|---|---|---|---|
| `DATABASE_URL` | ✅ | Prisma | Postgres connection string |
| `APP_BASE_URL` | ✅ | payment redirect + callback | **Set to `https://awards.apexnet.site`, no trailing slash** |
| `SESSION_SECRET` | ✅ | admin session cookie HMAC | App throws at runtime in prod if unset — generate with `openssl rand -hex 32` |
| `ADMIN_NAME` | recommended | `db:seed` only | Falls back to `"Faculty Admin"` if unset |
| `ADMIN_EMAIL` | ✅ (before first seed) | `db:seed` only | Falls back to a hardcoded default in `prisma/seed.ts` if unset — **set explicitly in prod** |
| `ADMIN_PASSWORD` | ✅ (before first seed) | `db:seed` only | Same — **set explicitly, don't rely on the fallback in prod** |
| `UPLOADTHING_TOKEN` | ✅ | `/api/uploadthing` route (uploads won't work without it) | |
| `FLW_PUBLIC_KEY` | documented, not read by code | — | Harmless to set; not actually used by this Standard-checkout integration |
| `FLW_SECRET_KEY` | ✅ | `initializePayment`, `verifyPaymentByReference` | Confirm **test vs live** deliberately (see blocker #1) |
| `FLW_SECRET_HASH` | ✅ | webhook `verif-hash` check | Must match the "Secret hash" configured in the Flutterwave dashboard's webhook settings |
| `FLW_CURRENCY` | recommended | payment init + amount verification | Defaults to `"NGN"` if unset |
| `FLW_BASE_URL` | leave unset in prod | Flutterwave API base | Defaults to live `https://api.flutterwave.com/v3`; only set to override for a mock/sandbox base |
| `NODE_ENV` | set by host | `production` gates the `SESSION_SECRET` fallback + cookie `secure` flag | Hostinger/Next sets this automatically in most Node hosting setups — confirm it's `production` |

---

## 5. Recommended fixes for this pass

Given the "no launch blockers found in code" conclusion, the fix list is
short and surgical:

1. Review the four **uncommitted working-tree changes** (Pass 10:
   bank-transfer-first payment UX — `VoteForm.tsx`, `SubmitButton.tsx`,
   `payments/actions.ts`, `payments/flutterwave.ts`). These are already
   typechecked/built clean above and match the CURSOR_HANDOFF Pass 10
   description exactly — I will not modify this logic (no bug found), but
   flagging that it's currently **uncommitted** so it doesn't get lost before
   deploy.
2. No code changes are required for the env/config items — they're deploy
   steps, captured in the checklist below.
3. No dead code found worth deleting beyond what's already handled (legacy
   redirect stubs are intentional and harmless).

I will not touch business logic, payment code, or the admin@example.com DB
row without explicit confirmation, since none of them are actual bugs.

---

## Phase 5 update — post-audit verification

**Changes made:** None to application code — the audit found no code-level
launch blockers. (See §5 — the only "fix" applicable was flagging the
uncommitted Pass 10 diff, which is a content/UX change already verified by
the prior pass, not something this audit should alter.)

**Verified:**
- `npm run typecheck` — clean.
- `npm run build` (fresh `.next`) — clean, all routes compile.
- Every `/admin/*` page confirmed behind `requireAdmin()`; every mutating
  server action independently calls `requireAdmin()`; both route handlers
  outside the admin layout self-guard.
- Payment idempotency logic re-read end-to-end (init → callback → webhook →
  verify → credit) — matches the documented, previously-proven behavior.
- `.env.example` cross-checked against every `process.env.*` / `requireEnv()`
  read in the codebase — no undocumented env vars, no unused-but-required
  ones besides the already-noted inert `FLW_PUBLIC_KEY`.
- Confirmed `.env.local` is properly gitignored (not tracked, not staged).

**Is the app safe to deploy right now?** Yes, from a code standpoint. The
remaining risk is entirely in deployment configuration and human/manual
verification (live keys, first real charge, first real image upload) — not
in the code.

**Final production env var list for Hostinger:** identical to the table in
§4 above.

**Exact post-deploy steps:**
1. Set all env vars from §4 in the Hostinger environment.
2. `npm ci` (or `npm install`) on the server.
3. `npx prisma migrate deploy` — applies the two existing migrations
   (`20260703123115_init`, `20260704025318_add_event_public_active`)
   non-destructively.
4. `npm run db:seed` — idempotent upsert; creates/updates the admin user from
   `ADMIN_EMAIL`/`ADMIN_PASSWORD`/`ADMIN_NAME`, and ensures exactly one
   public-active event exists. **Safe to re-run.**
5. `npm run build && npm start` (or however Hostinger's Node app runner is
   configured to build+start).

**Remaining human-only checks after deploy:**
1. Confirm `https://awards.apexnet.site` loads the homepage, categories,
   leaderboard, and a vote page — not `localhost` anywhere (address bar,
   redirects, or copy-paste links).
2. Log into `/admin/login` with the seeded credentials; confirm the
   dashboard, Setup, Transactions, and Results pages all load.
3. Run one real payment end-to-end (bank transfer primary CTA, then the card
   fallback) and confirm: the vote credits, the success page reflects PAID,
   and the admin Transactions table shows it. **Know whether the keys in use
   are test or live before doing this** (blocker #1).
4. Trigger a webhook redelivery from the Flutterwave dashboard for that same
   transaction and confirm it does not double-credit.
5. Do one real admin image upload (event banner or candidate photo) and
   confirm it persists after a page refresh.
6. Confirm `/admin` (and every admin sub-route) redirects to `/admin/login`
   when visited in a private/incognito window with no session cookie.
7. Decide what to do about the legacy `admin@example.com` row if it exists
   in the production DB (delete or ignore).
