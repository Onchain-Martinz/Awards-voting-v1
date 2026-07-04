# SYSTEM_HANDOVER.md

Permanent engineering handover for **Awardsvote-psychology** (Psychology
Excellence Awards Voting MVP). This is the durable "how the system works"
document. For current state / ongoing dialogue see `CURSOR_HANDOFF.md`; the
product spec is in `product PRD`.

---

## 1. What this system is

A single-event, admin-configurable **paid voting platform** for a faculty awards
event. Faculty admins manage categories, candidates, voter fields, and voting
status without developer involvement. The public browses candidates and buys
votes via Flutterwave; votes are credited only after verified payment.

Deliberately **not**: an election SaaS, a multi-tenant/multi-event product, a
form builder, or a realtime system.

---

## 2. Architecture overview

- **Framework:** Next.js 15 (App Router), TypeScript, `src/` directory.
- **DB:** PostgreSQL via Prisma.
- **Styling:** Tailwind CSS v4 (`@import "tailwindcss"`, PostCSS plugin, no `tailwind.config.js`).
- **Payments:** Flutterwave Standard checkout via `fetch` (no SDK).
- **Auth:** In-app single-admin. HMAC-signed session cookie + `bcryptjs` password hashing. No external auth provider.
- **Rendering:** Public + admin pages are dynamic (public pages set `force-dynamic`; admin pages are dynamic via cookie access). No websockets.

**Layering:**
- `src/app/**` — routes (pages + API route handlers) and layouts. UI only.
- `src/server/<domain>/**` — server-only domain logic (`import "server-only"` or `"use server"`). Grouped by domain: `admin-auth`, `event`, `categories`, `candidates`, `form-fields`, `voting`, `payments`, `leaderboard`, `reporting`.
- `src/lib/**` — infrastructure: `db` (Prisma singleton), `env`, `types`, `utils`, `reference`, `action-state`.
- `src/validation/schemas.ts` — zod schemas shared by server actions.
- `src/components/**` — `ui/` primitives, `admin/`, `public/`, plus shared `StatusBadge` and `StandingsView`.

**Client/server boundary notes (important):**
- Anything touching `node:crypto`, Prisma, or `bcryptjs` stays server-side. `generatePaymentReference` lives in `src/lib/reference.ts` (server-only) precisely so `src/lib/utils.ts` remains safe to import from client components.
- Client forms import server actions (`"use server"` modules) as RPC references — this is fine and intended.

---

## 3. Routes

**Public (`src/app/(public)/`, shared header/footer layout):**
| Route | Purpose |
|---|---|
| `/` | Event hero, status, pricing, category preview, CTA |
| `/categories` | All active categories |
| `/category/[slug]` | Active candidates in a category (grid) |
| `/vote/[candidateId]` | Vote form: quantity, live amount, dynamic voter fields |
| `/payment/success?reference=…` | Payment result; self-heals a PENDING txn |
| `/leaderboard` | Visibility-gated standings by category |

**Admin (`src/app/admin/`):**
| Route | Purpose |
|---|---|
| `/admin/login` | Login (public, outside the guarded group) |
| `/admin` | Dashboard: stats + status toggle + quick actions |
| `/admin/event` | Event settings form |
| `/admin/categories` | Category CRUD |
| `/admin/candidates` | Candidate CRUD (+ category filter) |
| `/admin/form-fields` | Voter-field visible/required config |
| `/admin/transactions` | Transaction table + filters |
| `/admin/results` | Internal standings (+ hidden candidates, revenue est.) |

Everything under `admin/(dashboard)/` is protected by `requireAdmin()` in that
group's `layout.tsx`. `/admin/login` is intentionally outside the group.

**API route handlers (`src/app/api/payments/`):**
| Route | Method | Purpose |
|---|---|---|
| `/api/payments/callback` | GET | Flutterwave browser redirect; verifies then routes to `/payment/success` |
| `/api/payments/webhook` | POST | Flutterwave server webhook; `verif-hash` gated; verifies + credits |

---

## 4. Database schema

Models (`prisma/schema.prisma`):

- **AdminUser** — `id, name, email @unique, passwordHash, createdAt, updatedAt`.
- **Event** — `title, subtitle?, description?, bannerImageUrl?, votePrice Int, status EventStatus, showLeaderboardDuringVoting Bool, showResultsAfterClose Bool, startAt?, endAt?`. The **single active event** is the oldest `Event` row (`getActiveEvent`); admin pages use `ensureActiveEvent()` which creates a DRAFT placeholder + default field config on first use.
- **Category** — `eventId→Event, name, slug, description?, isActive, sortOrder`. `@@unique([eventId, slug])`, `@@index([eventId])`.
- **Candidate** — `eventId→Event, categoryId→Category, fullName, photoUrl?, level?, programme?, bio?, isActive, totalVotes Int (denormalized)`. Indexed on `eventId`, `categoryId`.
- **FormFieldConfig** — `eventId→Event, fieldKey FormFieldKey, isVisible, isRequired`. `@@unique([eventId, fieldKey])`.
- **VoteTransaction** — `eventId, categoryId, candidateId`, six optional `voter*` columns, `voteCount, votePrice, amountPaid, paymentProvider, paymentReference @unique, paymentStatus, paidAt?`. `Restrict` on delete to candidate/category so payment history is never cascaded away. Indexed on `eventId, candidateId, categoryId, paymentStatus`.

Enums: `EventStatus{DRAFT,LIVE,CLOSED}`, `PaymentStatus{PENDING,PAID,FAILED}`,
`PaymentProvider{FLUTTERWAVE}`, `FormFieldKey{fullName,phone,email,department,level,matricNumber}`.

**Money:** stored as whole-Naira `Int` (`votePrice`, `amountPaid`) — matches the PRD's `₦100 = 1 vote`.

Migrations: `prisma/migrations/20260703123115_init/`. Apply with
`prisma migrate deploy` (prod) or `npm run db:migrate` (dev).

---

## 5. Payment flow (the critical path)

1. **Vote submit** — `src/components/public/VoteForm.tsx` (client) posts to `initializeVoteAction` (`src/server/payments/actions.ts`).
2. **Server validation** — event must be `LIVE`; candidate must be active + in an active category; `voteCount ≥ 1`; required visible voter fields present (`src/server/voting/validation.ts`). Amount is recomputed server-side: `amount = voteCount × votePrice`. **Client amount is never trusted.**
3. **Pending txn** — a `VoteTransaction` with a unique `paymentReference` (from `generatePaymentReference`) and `paymentStatus = PENDING` is created.
4. **Checkout** — `initializePayment` (`src/server/payments/flutterwave.ts`) calls `POST https://api.flutterwave.com/v3/payments` with `tx_ref=reference`, `redirect_url=${APP_BASE_URL}/api/payments/callback`. Returns the hosted `link`; the client redirects to it.
5. **Return paths (both idempotent):**
   - **Callback** (`GET /api/payments/callback`) — user is redirected back with `tx_ref` + `status`; we verify then send them to `/payment/success?reference=…`.
   - **Webhook** (`POST /api/payments/webhook`) — Flutterwave server call; rejected with 401 unless `verif-hash` header === `FLW_SECRET_HASH`; extracts `data.tx_ref` and verifies.
6. **Verify + credit** — `verifyAndCreditPayment(reference)` (`src/server/payments/verify.ts`):
   - Load txn; if already `PAID` → `already_processed` (no-op).
   - Re-verify with Flutterwave (`verifyPaymentByReference`, `GET /v3/transactions/verify_by_reference`).
   - Require `status == successful`, currency match, and `verified.amount ≥ expected − 0.5` (float tolerance).
   - **Atomic idempotent credit:** `updateMany where paymentReference=ref AND paymentStatus=PENDING → PAID + paidAt`. Only if that update affected exactly 1 row do we `candidate.totalVotes += voteCount`. This is what makes webhook+callback+retries safe.
   - **Terminal failure** statuses (`failed`, `cancelled`, `error`, `reversed`, `voided`) mark the txn `FAILED` (only from PENDING). A **non-terminal** status such as `pending` (async bank transfer/USSD) leaves the txn `PENDING` so a later success webhook can still credit it — it is never prematurely failed.
7. **Success page** — `/payment/success` shows candidate/category/votes/amount/reference/paidAt, and if the txn is still PENDING (race), it calls verify once more to self-heal.

**Never-credit-twice guarantee** is the conditional `updateMany` — verified with a concurrent test (see `CURSOR_HANDOFF.md` §6).

---

## 6. Environment variables

| Var | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | yes | Postgres connection string |
| `SESSION_SECRET` | yes (prod) | HMAC key for session cookies. `openssl rand -hex 32`. Dev falls back to an insecure default; **prod throws if unset**. |
| `APP_BASE_URL` | yes | Public base URL; builds the Flutterwave `redirect_url`. No trailing slash. |
| `ADMIN_NAME` / `ADMIN_EMAIL` / `ADMIN_PASSWORD` | seed-time | Seeded admin credentials |
| `FLW_PUBLIC_KEY` | payments | Flutterwave public key |
| `FLW_SECRET_KEY` | payments | Flutterwave secret key (server-only; used for init + verify) |
| `FLW_SECRET_HASH` | payments | Webhook secret hash; must match Flutterwave dashboard |
| `FLW_CURRENCY` | optional | Defaults to `NGN` |
| `FLW_BASE_URL` | optional | Flutterwave API base; defaults to live `https://api.flutterwave.com/v3`. Only set to point at a mock/sandbox base during testing. |

`.env.example` documents all of these. `.env` is gitignored.

---

## 7. Admin operations guide

1. **Sign in** at `/admin/login` with `ADMIN_EMAIL` / `ADMIN_PASSWORD`.
2. **Event settings** (`/admin/event`) — set title/subtitle/description/banner URL, **vote price**, voting **status** (DRAFT/LIVE/CLOSED), leaderboard visibility toggles, optional start/end dates. The dashboard also has one-click open/close.
3. **Categories** (`/admin/categories`) — create/edit; slug auto-generates from the name if left blank and is de-duplicated within the event. Delete removes empty categories or archives (hides) ones with candidates/transactions.
4. **Candidates** (`/admin/candidates`) — add/edit; assign a category; photo/level/programme/bio optional; active toggle controls public votability. Filter by category. Delete removes candidates with no payment records, else archives.
5. **Voter fields** (`/admin/form-fields`) — toggle each of the 6 fixed fields visible/required. A hidden field cannot be required. This drives the public vote form live.
6. **Transactions** (`/admin/transactions`) — inspect records; filter by category/candidate/status. Votes only exist for `PAID` rows.
7. **Results** (`/admin/results`) — internal standings incl. hidden candidates and a revenue estimate.

**Self-serve principle:** all of the above requires no code changes or developer help.

---

## 8. Seed behavior

`npm run db:seed` (`prisma/seed.ts`, run via `tsx`):
- Upserts the admin from `ADMIN_*` env (idempotent by email).
- Creates one DRAFT `Event` if none exists (`Psychology Excellence Awards`, `votePrice = 100`).
- Upserts a `FormFieldConfig` row for every field key. Defaults: `fullName` (visible+required), `phone` (visible+required), `email` (visible+optional), `department`/`level`/`matricNumber` (hidden).
- Safe to re-run.

---

## 9. Known limitations

- Payments coded to Flutterwave v3 REST but **not yet validated against a live transaction** (see `CURSOR_HANDOFF.md` §5).
- No automated test suite; verification is manual/scripted.
- Images are URL strings only (no upload/media management) — per PRD.
- No email/SMS receipts; no refunds; no coupons; no CSV import/export; no analytics beyond dashboard summaries — all intentionally out of scope.
- Multiple votes per person are allowed by design (no one-person-one-vote).
- Abandoned PENDING transactions are not cleaned up.
- Single active event enforced by convention (oldest row), not a DB constraint.

---

## 10. Pre-launch checklist

- [ ] Set production `DATABASE_URL`, `SESSION_SECRET`, `APP_BASE_URL`.
- [ ] Add real `FLW_PUBLIC_KEY` / `FLW_SECRET_KEY` / `FLW_SECRET_HASH`.
- [ ] In Flutterwave dashboard: set Webhook URL to `https://DOMAIN/api/payments/webhook` and the Secret hash to match `FLW_SECRET_HASH`.
- [ ] Run `prisma migrate deploy` on the production DB, then `npm run db:seed`.
- [ ] Change the seeded admin password.
- [ ] Run a **live sandbox payment** end-to-end; confirm votes credit exactly once (callback + webhook).
- [ ] Confirm the amount/currency assumption (whole-Naira NGN) against the real verify response.
- [ ] Manual browser QA of every admin self-serve flow and the DRAFT/LIVE/CLOSED public states.
- [ ] Set event to LIVE; add categories, candidates, and voter-field config for the real event.
- [ ] Decide leaderboard visibility (during voting / after close).

---

## 11. Build & run reference

| Command | Purpose |
|---|---|
| `npm install` | Install deps |
| `npm run dev` | Dev server |
| `npm run build` | `prisma generate` + production build |
| `npm run start` | Serve production build |
| `npm run db:migrate` | Create/apply dev migration |
| `npm run db:push` | Push schema without a migration |
| `npm run db:seed` | Seed admin + event + form fields |
| `npm run typecheck` | `tsc --noEmit` |
