# CURSOR_HANDOFF.md

> Living communication bridge between the in-repo builder (Cursor/Claude) and the
> external reviewer (ChatGPT), coordinated by Martinz. This file is the official
> handoff channel — read it top-to-bottom to understand the current state of the
> Psychology Excellence Awards Voting MVP without any chat context.
>
> Last updated: **2026-07-10** — Pass 16: *"Unconfirmed" status wording/colour softening (presentation-only) + pre-ship production audit — verdict SAFE TO SHIP*

---

# Pass Updates

> Chronological, numbered log appended after every meaningful pass. The newest pass
> has the highest number — ChatGPT can review just the latest `Pass N` without
> rereading the whole file. The numbered sections below (Project Snapshot, Risks,
> Manual Testing, etc.) always reflect the current **cumulative** state.

## Pass 1 — Initial MVP build + workflow bootstrap
- **Date:** 2026-07-03
- **Goal of pass:** Bootstrap the empty repo and implement the full MVP per the `product PRD`.
- **What changed:** Next.js 15 + TS + Prisma + Postgres + Tailwind v4 scaffold; Prisma schema (6 models, 4 enums); admin auth (HMAC session cookie + bcrypt); admin CRUD (event, categories, candidates, voter fields); public flow (home, categories, category detail, vote page with live amount calc + dynamic voter fields); Flutterwave payments (init + callback + webhook + idempotent credit); leaderboard, transactions, results.
- **Files touched:** `src/**` (routes, `server/<domain>`, components, lib, validation), `prisma/**`, root configs; docs `README.md`, `CURSOR_HANDOFF.md`, `SYSTEM_HANDOVER.md`.
- **Risks / unresolved:** no live Flutterwave charge; admin actions not browser-QA'd; amount-format and `>=` assumptions unverified at the time.
- **Recommended next pass:** Flutterwave proof + payment hardening.

## Pass 2 — Flutterwave proof + payment launch hardening
- **Date:** 2026-07-03
- **Goal of pass:** Prove the payment flow, validate amount/currency assumptions against the real Flutterwave contract, and confirm callback/webhook ordering cannot double-credit.
- **What changed:** Verified our code against Flutterwave's documented **v3** contract. Fixed a real bug (async `pending` payments were marked FAILED, which would permanently block crediting). Hardened: string/float amount parsing, 0.5 amount tolerance, configurable `FLW_BASE_URL`, defensive webhook reference extraction. Proved idempotency/ordering with a faithful mock against the **real** routes — **26/26 assertions**, credited exactly once in every ordering.
- **Files touched:** `src/server/payments/verify.ts`, `src/server/payments/flutterwave.ts`, `src/lib/env.ts`, `src/app/api/payments/webhook/route.ts`, `.env.example`; docs `LAUNCH_HARDENING_REPORT.md` (new), `CURSOR_HANDOFF.md`, `SYSTEM_HANDOVER.md`. Test scaffolding removed; no DB residue.
- **Risks / unresolved:** no live sandbox charge yet; v3-vs-v4 API version unconfirmed; admin browser QA pending.
- **Recommended next pass:** live Flutterwave sandbox charge (`LAUNCH_HARDENING_REPORT.md` §6) + admin browser QA.

## Pass 3 — Mobile-first UX + handoff structure (maintenance)
- **Date:** 2026-07-03
- **Goal of pass:** Make the existing MVP feel intentionally usable on mobile-first screens (admin operators + voters are largely on phones), and introduce the numbered Pass Updates handoff format. **No new features; no payment-logic changes.**
- **What changed (mobile UX):**
  - **Admin nav:** on mobile it's now a compact top bar (brand + Sign out) plus a **horizontal-scroll strip** of nav pills; unchanged vertical sidebar on desktop. Previously 7 links wrapped and consumed a lot of vertical space.
  - **Admin transactions:** filter controls stack **full-width** on mobile (were fixed-width and wrapped awkwardly); added a "swipe sideways" hint above the horizontally-scrolling table.
  - **Public header:** long event title now truncates and the nav no longer gets crowded on narrow screens.
  - **Dashboard voting-status buttons** and **payment-success actions:** stack full-width on mobile, inline on desktop (no awkward mid-row wrapping).
  - **Candidate admin rows:** added overflow guard (`min-w-0`) so long names can't push the row off-screen.
  - **Handoff:** added this numbered **Pass Updates** section.
- **Files touched:** `src/components/admin/AdminNav.tsx`, `src/app/admin/(dashboard)/transactions/page.tsx`, `src/app/admin/(dashboard)/page.tsx`, `src/app/(public)/layout.tsx`, `src/app/(public)/payment/success/page.tsx`, `src/components/admin/CandidatesManager.tsx`; `CURSOR_HANDOFF.md`.
- **Risks / unresolved:** Changes are responsive-CSS only, verified by `tsc` + `next build` and by reasoning — **not** yet checked on a real device/browser screenshot. Core payment launch blockers are **unchanged** (live sandbox charge, v3/v4 confirmation).
- **Admin testing impact:** No functional/route/data changes — all server actions, routes, and flows are identical, so **no prior test assumption is invalidated**. The only difference is the mobile *interaction* for admin nav (horizontal-scroll strip + Sign out in the top bar). Mobile admin QA should additionally confirm: all 7 nav links are reachable via the scroll strip, Sign out works from the mobile top bar, and the transactions table scrolls horizontally.
- **Recommended next pass:** live Flutterwave sandbox charge + admin browser QA (now more comfortable on mobile); create `MANUAL_TEST_PLAN.md`.

## Pass 4 — Launch hardening: image uploads + polish + env consolidation
- **Date:** 2026-07-04
- **Goal of pass:** Replace admin image-URL inputs with real uploads, polish admin/public UX within the existing design system, run a code-level pre-launch audit of the core flows, and consolidate local env onto `.env.local`. No new product scope; no payment-architecture changes.
- **What changed:**
  - **Image uploads (UploadThing v7):** admin-authenticated file router at `/api/uploadthing`; client `ImageUpload` component (device picker → preview → replace/remove); wired into candidate photo and event banner. The hosted URL persists into the **existing** `photoUrl` / `bannerImageUrl` columns — **no schema change**.
  - **Bug fixed:** the candidate *create* form reset text fields but not the uploaded photo (its URL lives in React state, untouched by `form.reset()`), so the next candidate could inherit the previous photo. Fixed by remounting the uploader on successful create.
  - **Polish (within design system):** homepage hero tracking + full-width mobile CTAs; candidate-card hover; dashboard stat number alignment (`tabular-nums`).
  - **Env consolidation:** `.env.local` is now the single local source — Next reads it natively; the Prisma/seed scripts read it via `dotenv-cli`. Deleted the redundant `.env`. Rewrote `.env.example` into documented groups (core / uploads / Flutterwave / prod) and added `UPLOADTHING_TOKEN`.
- **Files touched:** `src/app/api/uploadthing/core.ts` + `route.ts`, `src/lib/uploadthing.ts`, `src/components/admin/ImageUpload.tsx`, `src/components/admin/CandidateForm.tsx`, `src/components/admin/EventSettingsForm.tsx`, `src/app/(public)/page.tsx`, `src/components/public/CandidateCard.tsx`, `src/app/admin/(dashboard)/page.tsx`, `package.json`, `.env.example`, `.env.local` (added token placeholder), deleted `.env`; docs `CURSOR_HANDOFF.md` / `SYSTEM_HANDOVER.md` / `LAUNCH_HARDENING_REPORT.md`.
- **Risks / unresolved:**
  - **Real upload round-trip not executed** — needs `UPLOADTHING_TOKEN` + a browser. Verified: route responds (200), admin form SSR renders the uploader, admin-only middleware, types + build. **Not** verified: an actual file reaching UploadThing and returning a hosted URL.
  - Replaced/removed images are **not** deleted from UploadThing (orphaned files) — acceptable for MVP; no cleanup job.
  - Payment launch blockers unchanged (live Flutterwave charge, v3/v4 confirmation).
- **Recommended next pass:** (1) set `UPLOADTHING_TOKEN` and do one real admin image upload; (2) run the live Flutterwave sandbox charge (`LAUNCH_HARDENING_REPORT.md` §6); (3) full admin browser QA.

## Pass 5 — Polish roadmap PASS 1: multi-event data model + active-event architecture
- **Date:** 2026-07-04
- **Goal of pass:** Implement README §8 "PASS 1 — Data model and event architecture": support **many events in the DB** while the public site stays a **single active-event** experience. Architecture only — no visual redesign, no payment-architecture change, no data loss. (Full report: `POLISH_PASS_REPORT.md`.)
- **Key finding:** the schema was **already** event-scoped (every domain table already had `eventId`; `Category.slug` already unique per event). The only real "single-event" assumption was that "the active event = the **oldest** row", living in two helpers. So this pass added an explicit *which event is public* flag and centralized resolution, rather than re-scoping tables.
- **What changed:**
  - **Schema:** added `Event.isPublicActive Boolean @default(false)`. The "only one active" rule is enforced in the **server layer transactionally**, not by a DB partial-unique index (avoids Prisma migrate drift / accidental resets — README §3 permits this).
  - **Migration (`add_event_public_active`):** `ADD COLUMN` + backfill `UPDATE` promoting the oldest existing event to public-active. Non-destructive; applied via `migrate deploy`. Verified pre/post row counts unchanged on the real dev DB (event "Test event" is now active; 2 cat / 4 cand / 2 txn / 6 field rows intact).
  - **Server selectors (centralized in `src/server/event/queries.ts`):** replaced `getActiveEvent()`/`ensureActiveEvent()` with **public** `getActivePublicEvent()` / `getPublicEventOrThrow()` and **admin** `listEventsForAdmin()` / `getAdminEventById()` / `getCurrentEditableEvent()`, plus mutations `createEvent()` / `setPublicActiveEvent()` that hold the single-active invariant.
  - **Public leak closed:** `getVotableCandidate()` now requires `event.isPublicActive`, so candidates from non-public/archived events can't be voted on or paid for via a direct URL (protects both the vote page and payment init).
  - **Public loaders** (`layout`, home, categories, category/[slug], leaderboard) now resolve via `getActivePublicEvent()`. Public URLs unchanged; slug lookup was already event-scoped.
  - **Admin plumbing:** new `/admin/events` page (list all events + counts, create event, "Set as public event") + `EventsManager` component + `createEventAction` / `setActiveEventAction` + an "Events" nav link. Fixed the nav active-state prefix collision (`/admin/events` vs `/admin/event`).
  - **Seed:** now creates/promotes exactly one **public-active** event (idempotent).
- **Files touched:** `prisma/schema.prisma`, `prisma/migrations/20260704025318_add_event_public_active/migration.sql`, `prisma/seed.ts`, `src/server/event/queries.ts`, `src/server/event/actions.ts`, `src/server/candidates/queries.ts`, `src/validation/schemas.ts`, `src/components/admin/EventsManager.tsx` (new), `src/app/admin/(dashboard)/events/page.tsx` (new), `src/components/admin/AdminNav.tsx`, the 5 public loaders, and the 7 admin pages + 4 domain action files that were mechanically re-pointed from `ensureActiveEvent` → `getCurrentEditableEvent`; docs `POLISH_PASS_REPORT.md` (new), `CURSOR_HANDOFF.md`.
- **Payment impact:** none structural. Callback/webhook/verify **untouched**; crediting still idempotent via conditional `PENDING→PAID` on `paymentReference`. Reviewed end-to-end; no README §6 invariant weakened.
- **Verification:** `tsc` clean; seed idempotent on populated DB; an end-to-end script exercising the real `createEvent`/`setPublicActiveEvent`/`getActivePublicEvent` proved the single-active invariant across create→switch→reject-bogus→delete (14/14 assertions), leaving the DB in its original state.
- **Risks / unresolved:** (1) per-event **editing** still targets the public event only — activating an event is how you "select" it to edit; true per-event edit context is PASS 2 (Event Builder). (2) Activating a `DRAFT` event replaces the public event (admin's explicit choice; no guard). (3) No event duplication. (4) `/admin/events` is functional but unstyled beyond the design system (visual polish = PASS 5). (5) Prior launch blockers unchanged (live Flutterwave charge, real image round-trip).
- **Recommended next pass:** README §8 **PASS 2 — Admin IA redesign into an Event Builder** (collapse Event settings / Categories / Candidates / Voter fields into one nested "Setup" surface; reuse the existing server actions/validation behind it).

## Pass 6 — Polish roadmap PASS 2: admin Event Builder + selected-event editing context
- **Date:** 2026-07-04
- **Goal of pass:** README §8 "PASS 2": consolidate the fragmented admin setup pages into one **Event Builder** ("Setup"), and give admin a **selected event to edit that is separate from the public-active event** — fixing PASS 1's compromise where activating an event was the only way to edit it. Admin IA/UX refactor only; no payment/public-site/domain-logic rewrite. (Full report + QA checklist: `POLISH_PASS_REPORT.md` → PASS 2.)
- **Core change — selected-event context (`?event=<id>`):** new resolver `getSelectedAdminEvent(eventId?)` (valid id → that event; else public → newest → create) used by Setup/Transactions/Results. The four event-scoped write actions now take an **explicit event id from the form** instead of `getCurrentEditableEvent()`: `updateEventAction` (hidden `id`), `createCategoryAction` / `createCandidateAction` / `updateFormFieldsAction` (hidden `eventId`). `updateEventAction` **never writes `isPublicActive`**, so **editing can't publish**. Publishing stays the explicit "Set as public event" → `setActiveEventAction` → `setPublicActiveEvent` (PASS 1 single-active txn, unchanged).
- **New Setup surface (`/admin/setup`):** `SetupEventBar` (selected-event title + status + public/not-public badge, event switcher `AdminEventPicker`, inline "New event" create that drops you into the new draft's Setup via a returned `redirectUrl`, explicit "Set as public event") + collapsible `SetupSection`s: **Event basics** (reuses `EventSettingsForm`), **Voter fields** (reuses `FormFieldsForm`), **Categories & candidates** (`EventBuilderCategories`). The builder renders **Event → Category → Candidate**: categories accordion; expanding one reveals/manages its nested candidates (add-in-category uses a locked-category `CandidateForm`; edit allows reassign; UploadThing photo unchanged).
- **Transactions/Results are now event-aware:** each resolves `?event=` and shows an `AdminEventPicker`; the Transactions GET filter form + Clear link preserve the selected event.
- **Nav/route cleanup:** nav is now **Dashboard · Setup · Transactions · Results**. Legacy routes `/admin/event`, `/admin/categories`, `/admin/candidates`, `/admin/form-fields`, `/admin/events` now **redirect to `/admin/setup`** (old links still work). Dashboard quick-actions repointed. Deleted superseded components `EventsManager`, `CategoriesManager`, `CandidatesManager`. `getCurrentEditableEvent()` kept only as the fallback.
- **Files touched:** new `src/app/admin/(dashboard)/setup/page.tsx`, `src/components/admin/{SetupEventBar,SetupSection,AdminEventPicker,EventBuilderCategories}.tsx`; edited `src/server/event/queries.ts` + `actions.ts`, `src/server/{categories,candidates,form-fields}/actions.ts`, `src/components/admin/{EventSettingsForm,FormFieldsForm,CategoryForm,CandidateForm}.tsx`, `src/components/admin/AdminNav.tsx`, `src/app/admin/(dashboard)/{page,transactions/page,results/page}.tsx`; converted 5 legacy pages to redirects; deleted 3 components; docs `POLISH_PASS_REPORT.md`, `CURSOR_HANDOFF.md`.
- **Verification:** `tsc` clean; `next build` clean (`/admin/setup` builds; legacy routes are 143 B redirects); a DB-backed script proved edit≠publish and selected-event resolution (10 assertions). Payment/upload/public code paths untouched.
- **Risks / unresolved:** (1) the **dashboard** still summarises the public/current event, not the Setup-selected one (intentional). (2) Visual polish deferred to PASS 5 — builder is functional, not final-looking. (3) No realtime/auto-refresh yet (PASS 4). (4) Legacy redirect routes can be deleted in a later cleanup. (5) Prior launch blockers unchanged (live Flutterwave charge, real image round-trip). NOTE: the dev DB now has **2 events** ("Test event" public + a "test 2" draft) — real data, good for exercising the switcher; do not delete.
- **Recommended next pass:** README §8 **PASS 3 — Public homepage redesign** (designed landing page that reflects the active event without depending entirely on the admin's banner/description).

## Pass 7 — Polish roadmap PASS 3/4/5: public homepage redesign + realtime-feel + visual polish
- **Date:** 2026-07-04
- **Goal of pass:** Final polish cycle to make the product launch-ready — a designed public experience, an "alive"-feeling leaderboard/admin without realtime infra, and a consistent visual pass across public + admin. No architecture/payment/upload changes. (Full report + QA: `POLISH_PASS_REPORT.md` → "PASS 3 + 4 + 5".)
- **Design tokens (`globals.css`):** full brand 50–900 ramp, system font stack, smooth scroll, `.hero-fallback` gradient. New shared primitive `Badge` (tones incl. `onHero`).
- **PASS 3 (homepage):** rewrote `app/(public)/page.tsx` into designed, event-aware slots — hero (works **with or without** a banner: banner+gradient overlay, else designed gradient), trust/info strip (category/candidate counts, price, status/closes), "How it works" (3 steps), categories preview (polished `CategoryCard`s), leaderboard preview (top 5, only when standings public), closing CTA band + Flutterwave trust line. Sticky blurred public header + fuller footer in `layout.tsx`. Still resolves via `getActivePublicEvent()`; no public routing changed.
- **PASS 4 (realtime-feel, no infra):** new `components/public/AutoRefresh.tsx` (`router.refresh()` on interval, visible-tab only, refresh on refocus). Mounted on `/leaderboard` (15s, **only while LIVE**, with a pulsing "updates automatically" cue) and `/payment/success` (5s, **only while PENDING**, so async payments self-credit). Admin freshness unchanged — already immediate via `revalidatePath` + server-action auto-refresh, preserving `?event=` + accordion state; no redundant client refresh added. No websockets/SSE/vendor.
- **PASS 5 (visual polish):** public — `CandidateCard` (hover lift, medal ranks, vote chip), `CategoryCard`, category detail, categories list, vote page + `VoteForm` amount box, payment success (distinct success/pending/failed states) all tightened with stronger empty states + mobile rhythm. Admin — `SetupSection` active-state accent, `AdminEventPicker` full-width on mobile. **Confirmed no raw "paste image URL" input remains** — banner + candidate photo both use the `ImageUpload` device uploader (done in the earlier launch-hardening pass). Existing form feedback (`Alert` + `SubmitButton` pending) preserved.
- **Files touched:** `src/app/globals.css`, `src/app/(public)/{page,layout,leaderboard/page,categories/page,category/[slug]/page,vote/[candidateId]/page,payment/success/page}.tsx`, `src/components/public/{AutoRefresh(new),CandidateCard,CategoryCard,VoteForm}.tsx`, `src/components/ui/primitives.tsx` (+Badge), `src/components/admin/{AdminEventPicker,SetupSection}.tsx`; docs `POLISH_PASS_REPORT.md`, `CURSOR_HANDOFF.md`.
- **Verification:** `tsc` clean; `next build` clean (all routes); runtime smoke test on the prod build — `/`, `/leaderboard`, `/categories` return 200 and the homepage renders the new sections. DB unchanged (2 events / 2 cat / 4 cand / 2 tx). No schema/data change this pass.
- **Risks / unresolved:** (1) **Not screenshot-verified on a real device** — recommend a quick mobile pass (hero, category grid, vote page, Setup accordion). (2) Leaderboard preview/standings only appear once an admin enables "show leaderboard while voting is live" (seeded event has it off) — by design. (3) Prior launch blockers unchanged: real live Flutterwave sandbox charge + real UploadThing image round-trip still need a human with keys + a browser. The full README polish roadmap (PASS 1–5) is now complete.
- **Recommended next pass:** Human pre-launch QA — run `POLISH_PASS_REPORT.md` → "Manual QA checklist — PASS 3/4/5" + the launch-hardening checklist; do the live Flutterwave sandbox charge and one real image upload; then deploy.

## Pass 8 — Final production pass: single-event rollback + admin UX + image fix + reporting + mobile nav
- **Date:** 2026-07-04
- **Goal of pass:** Ship. Roll the product back to a **single-event** system for launch, tighten admin UX for faculty, fix the image persistence bug, add payout/CSV reporting, and give both admin + public app-style mobile navigation. Safe simplification (kept the multi-event schema). (Full report + QA: `POLISH_PASS_REPORT.md` → "FINAL PRODUCTION PASS".)
- **Single-event:** new `getCanonicalEvent()` (public-active → event-with-history → oldest → create) is the ONE event admin + public use. All admin reads (Setup/Dashboard/Transactions/Results) and event-scoped writes now resolve it; **removed** the Setup event switcher / "New event" / "Set as public event" and the Transactions/Results event picker (deleted `SetupEventBar`, `AdminEventPicker`; removed `createEventAction`/`setActiveEventAction`). Data cleanup (no prompt, per brief): kept the event with transaction history ("YNG awards event", 3 real txns), **deleted 2 empty events**, ensured one public-active. Multi-event columns + `getSelectedAdminEvent`/`listEventsForAdmin` remain but are unused.
- **Image bug FIXED + verified:** root cause was client-side — `ImageUpload` seeded state from `defaultValue` once and never re-synced, so after save/revalidate the field could diverge from the DB. Fix: re-sync to the saved `defaultValue` when it changes (ref-guarded, doesn't clobber in-progress uploads). Server write path confirmed correct. **DB-backed test passed**: replace persists a URL and remove persists `null`, for BOTH event banner and candidate photo.
- **Dashboard:** removed "Quick actions"; renamed Revenue → **"Total vote payments"**; split PENDING into **Awaiting payment** (<30 min) vs **Incomplete/abandoned** (>30 min, muted caption) — presentation only, no row mutation, late callbacks still credit; added **Estimated payout** card (gross → flat 5% → net, "sent on Sunday").
- **Setup:** renamed "Event basics" → **"Event settings"**; reordered to Event settings → Categories & candidates → Voter fields; **family-tree** nesting (candidates indented under category behind a connector rail); simple single-event header.
- **Transactions:** lightweight inline filter bar; stale pending shown as **"Incomplete"**; **CSV export** route (`/admin/transactions/export`, self-guarded, 401 unauthed) + one-click "Export CSV" reflecting active filters.
- **Auth (Task G):** audited (single credential + HMAC session; fine for launch). Added safe in-app **Change password** (`changePasswordAction` + form on dashboard; verifies current, ≥8 chars, no email flows). Production admin = seed from `ADMIN_*` env (`npm run db:seed`, idempotent upsert); rotate via the in-app card or re-seed.
- **Mobile nav:** app-style **fixed bottom tab bars** — admin (Dashboard·Setup·Transactions·Results) with a slim mobile top bar for brand/sign-out (desktop keeps the sidebar); public (`PublicBottomNav`: Home·Categories·Leaderboard). Safe-area + `pb-24` content clearance both sides.
- **Public cleanup:** removed the homepage "Ready to make it count?" closing CTA (+ its Flutterwave trust line); trimmed the wordy footer; added **"Created by Martinz"**.
- **Files touched:** `server/event/{queries,actions}.ts`, `server/{categories,candidates,form-fields}/actions.ts`, `server/reporting/queries.ts`, `server/admin-auth/actions.ts`; `admin/(dashboard)/{page,setup/page,transactions/page,results/page,layout}.tsx` + new `transactions/export/route.ts`; `components/admin/{AdminNav,ImageUpload,EventBuilderCategories,ChangePasswordForm(new)}.tsx` (deleted `SetupEventBar`, `AdminEventPicker`); `app/(public)/{layout,page}.tsx` + new `components/public/PublicBottomNav.tsx`; docs.
- **Verification:** `tsc` + `next build` clean; public + **authed** admin smoke tests pass (all admin pages 200, 0 errors; new labels/Setup/Transactions/CSV confirmed); DB image-persistence + single-event cleanup scripts pass.
- **Risks / unresolved:** unchanged prior launch items — a **real live Flutterwave sandbox charge** and a **real UploadThing image round-trip** still need a human with keys + a browser. Multi-event schema/helpers remain dormant (safe). 5% payout is a fixed estimate by instruction.
- **Recommended next pass:** Human pre-launch QA on a real device (run `POLISH_PASS_REPORT.md` → "Manual QA checklist — FINAL PRODUCTION PASS"), live Flutterwave charge, one real admin image upload, then deploy.

## Pass 9 — Final ship pass: new admin creds + PDF export + reset-event + collapsible dashboard
- **Date:** 2026-07-04
- **Goal of pass:** Final shipping changes. New seeded admin credentials; replace CSV export with a readable PDF; add a password-confirmed Reset Event that archives (not deletes) history; make the dashboard lower sections collapsible. Single-event UX kept; payments/auth untouched. (Full report + QA: `POLISH_PASS_REPORT.md` → "FINAL SHIP PASS".)
- **Admin credentials:** now **`Greatpsychologists@gmail.com`** / **`Godisthegreatestpsychologist123`** (capital G; email stored + matched lower-cased). Updated `prisma/seed.ts` fallbacks, `.env.example`, `.env.local`, and doc references; reseeded (new admin verified via bcrypt).
- **PDF export (replaces CSV):** added `pdf-lib` + `src/server/reporting/pdf.ts` (`buildTransactionsPdf`, landscape A4, paginated, WinAnsi-safe). Rewrote `admin/transactions/export/route.ts` → `application/pdf` (`transactions-YYYY-MM-DD.pdf`, admin-guarded, `runtime="nodejs"`). PDF has title/timestamp/filters/summary(total·paid·incomplete·gross)+full table. Button is **"Download PDF"**; all CSV wording removed; `csvCell` gone.
- **Reset event (archive, don't delete):** `resetEventAction` verifies the admin password (`bcrypt.compare`), then `createEvent()` makes a fresh public-active event (old title+price, default voter fields, **zero** categories/candidates/votes, DRAFT); the previous event stays in the DB as archived history and `getCanonicalEvent()` moves to the new one. UI: collapsible "Reset event" dashboard section (`ResetEventForm` — explanation + required confirm checkbox + password; wrong password → error). **History stays viewable** via a read-only archived-event viewer on Transactions that only appears once archives exist (`?event=<id>` + "archived — read only" banner + per-event PDF) — no event switching/editing, so day-to-day stays single-event.
- **Dashboard collapsibles:** top stats stay visible; Voting status / Estimated payout / Admin account / Reset event are now `SetupSection` accordions (same language as Setup), closed by default.
- **Files touched:** `prisma/seed.ts`, `.env.example`, `.env.local`; new `src/server/reporting/pdf.ts`; `src/app/admin/(dashboard)/transactions/export/route.ts` (CSV→PDF), `transactions/page.tsx` (PDF button + archived viewer), `(dashboard)/page.tsx` (collapsibles + reset); `src/server/event/actions.ts` (+`resetEventAction`); new `src/components/admin/ResetEventForm.tsx`; `package.json` (+pdf-lib); docs.
- **Verification:** `tsc` + `next build` clean (needed one `rm -rf .next` rebuild after adding pdf-lib mid-session — a fresh CI build is fine). Authed admin smoke: all admin pages 200/0-errors; 4 collapsible dashboard sections; Download PDF + no CSV; valid `application/pdf` that re-opens; archived viewer + banner appear with a 2nd event. DB checks: password gate accept/reject; reset archives old event (retains all transactions) + creates clean active event, verified with undo so the live event was untouched.
- **Risks / unresolved:** unchanged real launch items — a **live Flutterwave sandbox charge** and a **real UploadThing image round-trip** still need a human with keys + a browser. The legacy `admin@example.com` admin row remains (harmless). Nothing else blocks deploy.
- **Recommended next pass:** deploy prep — set production env (`ADMIN_*`, `SESSION_SECRET`, `DATABASE_URL`, `APP_BASE_URL`, `UPLOADTHING_TOKEN`, `FLW_*`), run `prisma migrate deploy` + `db:seed`, do the live Flutterwave charge + one real image upload, then ship.

## Pass 16 — "Unconfirmed" status softening + pre-ship production audit
- **Date:** 2026-07-10
- **UI change (presentation-only, `admin/(dashboard)/transactions/page.tsx`):** the stale-PENDING label **"Needs review" → "Unconfirmed"**, and its badge went from **red → neutral grey** (`bg-slate-100 text-slate-600 ring-slate-200`). FAILED remains the only red state; Awaiting payment stays amber; PAID stays green. Added a calm helper line under the filter bar and updated the legend. **No change** to `isAbandonedPending` (still 30-min), DB statuses, reconcile logic, routes or schema.
- **Pre-ship audit performed:** payment integrity, deploy safety, admin/runtime stability, public voting flow, hidden risks. **Verdict: SAFE TO SHIP.**
  - `tsc --noEmit` clean; **`next build` clean** (24 routes; all admin/payment/public routes are dynamic; new routes `/admin/webhooks`, `/api/admin/transactions/reconcile-sweep` present).
  - Live DB `migrate status` = up to date (both Pass 12 + Pass 15 migrations applied to Neon).
  - Anti-double-credit re-verified: all crediting still funnels through `applyVerifiedPayment` (conditional PENDING→PAID + `updated.count===1` gate inside one `$transaction`); webhook/callback/success-self-heal/sweep/manual all idempotent. No path found that double-credits or permanently loses a paid vote (unresolved paid transfers stay recoverable via webhook/sweep/manual).
- **Non-blocking findings noted (not fixed — safe as-is):** (1) sweep does up to `limit`(50) sequential FLW calls per request → a big batch could exceed a proxy/browser timeout, but credits are applied server-side idempotently so it's a UX-only risk (lower `limit` or click again). (2) webhook logs an `unauthorized` row per rejected hit → tiny unbounded-growth risk if the public endpoint is spammed; log write is swallowed on failure so it can't break crediting. (3) `/admin/webhooks` read isn't try/catch-guarded, but the table exists and logging writes are best-effort.
- **Deploy must-verify:** `FLW_SECRET_HASH` present in Hostinger runtime env and matching the dashboard secret hash (an unset/mismatched hash 401s every webhook — exactly the earlier missed-credit pattern; now visible in `/admin/webhooks` as `unauthorized`). After deploy: one real ₦100 vote → success shows PAID → a `verified_credited` row appears in `/admin/webhooks`.
- **Result:** no code fixes required beyond the UI wording/colour tweak.

## Pass 15 — Post-webhook-switch hardening (v3 confirmed + observability + self-heal)
- **Date:** 2026-07-10
- **Context:** Flutterwave live webhook URL was repointed to `https://awards.apexnet.site/api/payments/webhook`. This pass hardens so future paid bank transfers are far less likely to sit PENDING unnoticed. **No product/architecture redesign; the idempotent credit core is unchanged.**
- **Phase 1 — webhook mode audit:** Code is uniformly **Flutterwave v3** — `verif-hash` header compared to `FLW_SECRET_HASH`, payload nested under `data`, re-verify via `/v3/transactions/verify_by_reference`. The dashboard "secret hash" webhook sends exactly that `verif-hash` header ⇒ **MATCHED**. Header check and `data.tx_ref` extraction are correct for v3. **No functional fix needed** (the earlier gap was the wrong dashboard URL, now fixed by the operator).
- **Phase 2 — webhook observability (safe):** New model **`PaymentWebhookEvent`** (migration `20260710120000_add_payment_webhook_event`) storing ONLY safe metadata (createdAt, provider, txRef, providerTransactionId, payloadStatus, outcome, note) — never the secret hash / PII / full payload. New `server/payments/webhook-log.ts` (`logWebhookEvent`, `creditResultToOutcome`, `listRecentWebhookEvents`; best-effort writes that can never break the webhook). The webhook route now logs every meaningful delivery: `unauthorized`, `bad_request`, `ignored`, the mapped verify outcome (`verified_credited`/`already_processed`/`pending`/`failed`/`amount_mismatch`/`provider_not_found`/`local_not_found`), and `error` (500/retry). New read-only admin page **`/admin/webhooks`** (linked from Transactions header) to answer "did Flutterwave hit us, with what ref, and what did we do?".
- **Phase 3 — stale-pending self-heal sweep:** New `reconcileStalePending({ olderThanMs=15min, limit=50, eventId? })` in `reconcile.ts` — finds PENDING rows older than the threshold and reconciles each through the **existing** `reconcileByReference → applyVerifiedPayment` path (NO new crediting branch, no manual increments). Returns a tallied summary + `remaining` (batched, oldest-first). Exposed via admin route `POST /api/admin/transactions/reconcile-sweep` and a **"Reconcile stale pending payments"** button on Transactions. 15-min default chosen because FLW transfers settle in seconds–minutes, so it self-heals well before the 30-min "abandoned" display window while staying clear of in-flight checkouts.
- **Phase 4 — transactions clarity:** Status cell now shows four operational states from the three DB statuses: **PAID**, **FAILED**, **Awaiting payment** (fresh PENDING < 30 min), **Needs review** (stale PENDING ≥ 30 min, replaces "Incomplete"). Footnote + legend updated.
- **Migrations added:** `20260710120000_add_payment_webhook_event` (new standalone table, no FKs — non-destructive). **Applied to live Neon via `migrate deploy`.** (Also note the earlier `20260709120000_add_provider_transaction_id` from Pass 12.)
- **Verification:** `tsc --noEmit` clean. Live check with the real functions: webhook-log query works (0 rows so far — nothing delivered to the new URL yet); `reconcileStalePending({limit:200})` scanned 95 stale PENDING → all `provider_not_found`, **0 credited, invariant clean before & after** (PAID 42 / FAILED 18 / PENDING 95). So no NEW missed credits exist right now.
- **Safety preserved:** all crediting still flows only through `applyVerifiedPayment` (atomic conditional PENDING→PAID + increment); sweep and webhook add zero alternate credit logic; anti-double-credit intact.
- **Remaining risk / next:** (1) confirm the first real delivery shows up in `/admin/webhooks` (proves URL + `FLW_SECRET_HASH` match end-to-end). (2) The sweep re-verifies known `provider_not_found` rows every run (harmless, some wasted FLW calls) — a future optional optimization could skip/park them. (3) The sweep is operator-triggered; wiring `reconcileStalePending` to a cron would make self-heal fully automatic.

## Pass 14 — Full payment-integrity audit of live data (operational; not a code change)
- **Date:** 2026-07-09
- **Goal of pass:** Answer "were any vote payments actually successful on Flutterwave but never counted?" across the whole live event, not just the 3 earlier refs. **No code/schema change** — used the existing verify/reconcile helpers only, via temporary throwaway `tsx` scripts (all deleted afterward).
- **Method:** (1) READ-ONLY: checked the core invariant `candidate.totalVotes == Σ voteCount over PAID rows` → **0 mismatches** (no double-credit, no PAID row that failed to increment). (2) Ran the existing `reconcileByReference()` over **all 116 non-PAID rows** (116 PENDING, 0 FAILED) on the live event. (3) READ-ONLY post-check: re-verified all PAID rows against Flutterwave and re-ran the invariant.
- **Findings (116 non-PAID reconciled):** `provider_not_found` **93** (Flutterwave has no transaction — abandoned / bank-transfer session never completed), `marked_failed` **18** (Flutterwave terminal "failed" — no votes owed), `credited_now` **5** ← **real missed credits**.
- **The 5 truly-paid-but-uncredited (now fixed via the safe idempotent path):**
  - `AWV-mrbouydb-420f28649caa` — voter Nwanna Chinyere Esther — 10 votes / ₦1,000 → candidate *Chinedum Treasure Chimnazom* (FLW id 2063740085)
  - `AWV-mrc60q0n-ea1a6a5094f5` — voter Ogbonna miracle chinenyenwa — 1 vote / ₦100 → *Opara Peace Chiamaka* (2063889517)
  - `AWV-mrda7bfv-cb48041d2776` — voter Okeke Ugochimnyerem Victory — 3 votes / ₦300 → *Ekechukwu Esther Onyinyechi* (2064187894)
  - `AWV-mrdeu1zs-bdb1c495cc6e` — voter Favourite — 2 votes / ₦200 → *Ekpendu Ruth Nwadiuto* (2064231039)
  - `AWV-mrduv3c9-2b0eff0fbc72` — voter Rita — 10 votes / ₦1,000 → *Ogbonna Davis .C.* (2064379884)
  - Total newly credited: **26 votes / ₦2,600** across 5 candidates.
- **LIVE DATA CHANGED (only via existing `applyVerifiedPayment`):** 5 rows PENDING→PAID (+ paidAt + providerTransactionId + candidate.totalVotes incremented); 18 rows PENDING→FAILED (terminal failure, no vote change). Everything else untouched. Post-audit state: PAID 42 / FAILED 18 / PENDING 93; **all 42 PAID rows verify `successful` on Flutterwave (no false credits); invariant clean.**
- **Root cause (not a crediting-logic bug):** the credit path is correct (it credited fine on re-run). These 5 async bank-transfers settled on Flutterwave but the success signal never reached `verifyAndCreditPayment` at the time — i.e. the **webhook didn't fire/process** and the user didn't return to the success page after settlement. The reconciliation toolkit is the intended backstop.
- **Recommended next pass:** verify the Flutterwave dashboard **webhook** is configured for `awards.apexnet.site/api/payments/webhook` with a matching `FLW_SECRET_HASH` (a silently-rejected/misconfigured webhook would exactly explain these 5); consider a periodic reconcile sweep of stale PENDING rows.

## Pass 13 — Reconcile error classification (provider-not-found vs verify_error)
- **Date:** 2026-07-09
- **Goal of pass:** The reconciliation toolkit collapsed Flutterwave's definitive "No transaction was found for this id" (HTTP 400, `status:"error"`) into the same `verify_error` bucket as transport/parse/5xx/auth failures. Split them so admins can tell "Flutterwave has no such payment" apart from "we couldn't reach/verify". **Surgical error-classification + messaging change only — no payment-flow/webhook/callback redesign, no crediting-logic change, no migration.**
- **What changed:**
  - **`flutterwave.ts`:** the two verify helpers now return a **discriminated union** `VerifyOutcome = { kind:"success"; payment } | { kind:"not_found"; message } | { kind:"error"; message }` instead of `VerifiedPayment | null`. A single shared detector `isNoTransactionFound(message)` recognizes Flutterwave's not-found wording centrally (no scattered string checks). Transport rejections are deliberately **not** caught here — they still throw so the webhook can 500 → Flutterwave retries; only received responses are classified.
  - **`verify.ts`:** `CreditResult` gains `provider_not_found`. `verifyAndCreditPayment` maps `outcome.kind==="not_found"` → `provider_not_found` and `"error"` → `verify_error`; **both are still pure no-ops** (no status flip, no credit). `applyVerifiedPayment` (the atomic idempotent credit) is byte-for-byte unchanged.
  - **`reconcile.ts`:** both entry points now branch on the union. `reconcileByReference` returns `action:"provider_not_found"` (with the explicit message + local snapshot) for a definitive miss, `verify_error` only for inconclusive failures. `reconcileByProviderTransactionId` likewise now distinguishes a true not-found id from an auth/transport error (previously it lumped all null results into `provider_not_found`). Added a `safeVerify()` wrapper so a thrown transport error in the admin path becomes `error`, never a false `not_found`. `mapCreditResult` handles the new `provider_not_found` case.
  - **Admin route/UI:** no code change needed — the route already forwards the full `ReconcileResult`, and the UI already had distinct `provider_not_found` ("Not found on Flutterwave") vs `verify_error` ("Verification error") labels/tones; they now light up correctly because the backend finally emits the right action + message.
- **Untouched:** `/api/payments/webhook`, `/api/payments/callback`, success-page self-heal, `applyVerifiedPayment` idempotent crediting, schema (no migration).
- **Verification:** `tsc --noEmit` clean. Live re-run of the 3 audited refs (`AWV-mrbp95hn-…`, `AWV-mrb8bgce-…`, `AWV-mrb8a4d8-…`) now returns `action:"provider_not_found"`, message *"No transaction was found on Flutterwave for this reference."*, local rows untouched (still PENDING); a nonexistent ref still short-circuits to `local_not_found`. Previously all three reported `verify_error`.
- **Risks / unresolved:** the not-found detector is wording-based (`"no transaction" + "found"`); if Flutterwave changes that copy it degrades safely back to `verify_error` (never a false credit). Unchanged prior items (live Flutterwave charge, receipt-based provider-id reconcile).
- **Recommended next pass:** unchanged from Pass 12 — one live receipt-based reconcile via the provider-id path to confirm the `/transactions/{id}/verify` response shape.

## Pass 12 — Admin payment reconciliation toolkit
- **Date:** 2026-07-09
- **Goal of pass:** Repair the "bank debited but our app still shows PENDING/Incomplete, votes not credited" cases safely. Add an admin-only reconciliation path that re-verifies with Flutterwave and credits **exactly once** — no product redesign, no change to product behavior outside payment integrity.
- **What changed:**
  - **Schema:** added `VoteTransaction.providerTransactionId String?` (nullable text — Flutterwave's own txn id; text avoids BigInt/JSON issues). Migration `20260709120000_add_provider_transaction_id` (single non-destructive `ADD COLUMN`). Apply with `npm run db:deploy` (see Pass 11 flow).
  - **`flutterwave.ts`:** extracted a shared `normalizeVerified()` and added `verifyPaymentByTransactionId(id)` using the documented v3 `GET /transactions/{id}/verify`. Same normalized shape as verify-by-reference; tolerates a missing tx_ref so the caller can report "provider exists but no tx_ref".
  - **`verify.ts`:** extracted `applyVerifiedPayment(reference, txn, verified)` as the **single source of truth** for the credit decision (currency + `amount >= expected`, atomic conditional PENDING→PAID + `paidAt` + `providerTransactionId` + candidate `totalVotes` increment, already-PAID = no re-credit with metadata-only provider-id backfill). `verifyAndCreditPayment` now delegates to it → webhook/callback behavior is byte-for-byte the same, plus it persists `providerTransactionId`.
  - **`reconcile.ts` (new):** `reconcileByReference`, `reconcileByProviderTransactionId`, `searchPendingCandidatesForManualAudit(filters)`, `reconcileManyReferences([...])` (emergency batch). All crediting funnels through `applyVerifiedPayment`, so anti-double-credit rules can't diverge. Returns a detailed `ReconcileResult { ok, mode, action, message, localTransaction?, provider? }`.
  - **API route (new):** `POST /api/admin/transactions/reconcile` — self-guards with `getCurrentAdmin()` (same as the PDF export route), accepts `{ reference }` or `{ providerTransactionId }`, else 400.
  - **UI:** transactions page gets a **Manual reconcile panel** (paste AWV-… or FLW txn id, auto-detect) and a per-row **Reconcile** button (PENDING rows only) that calls the endpoint and `router.refresh()`es. Table intact — one added "Action" column.
- **Untouched product behavior:** vote creation, checkout init, `/api/payments/callback` + `/api/payments/webhook` (still call `verifyAndCreditPayment`), success-page polling, leaderboard, existing transactions table/export, admin auth.
- **Verification:** `tsc --noEmit` clean. Prisma client regenerated (field present). No live Flutterwave call exercised this pass — reconcile reuses the already-proven verify path (Pass 2's 26/26 idempotency).
- **Risks / unresolved:** run the migration (`db:deploy`) against Neon before using the tool in prod. `verifyPaymentByTransactionId` assumes the v3 `/transactions/{id}/verify` endpoint (matches the existing `verify_by_reference` convention); confirm on the first real receipt-based reconcile. Amount-mismatch results are intentionally NOT credited (flagged `ok:false`) for manual review.
- **Recommended next pass:** run one live receipt-based reconcile end-to-end (provider-id path) to confirm the `/transactions/{id}/verify` response shape, then batch-reconcile the current backlog with `reconcileManyReferences`.

## Pass 11 — Neon + Hostinger deployment rescue
- **Date:** 2026-07-04
- **Goal of pass:** Fix the infra blocker between Hostinger (`awards.apexnet.site`) and Neon Postgres. Prod logged `The table public.Event does not exist` (Neon reachable but NOT migrated); local `npm run dev` had failed to reach Neon. Surgical DB/deploy fixes only — no product/UI/payment changes, no MySQL.
- **Root cause:** (1) `prisma/schema.prisma` had only `url = env("DATABASE_URL")` and no `directUrl` → migrations were expected to run over Neon's **pooled/PgBouncer** endpoint (unreliable), and there was no `migrate deploy` init flow, so the **Neon DB was never migrated** (hence "table does not exist" in prod). (2) The local "can't reach" was a **Neon compute cold-start/auto-suspend** timeout, not a permanent block — both Neon endpoints (pooled + direct) are reachable from the dev machine (verified), and once the schema exists queries succeed.
- **What changed (config/docs only):**
  - `schema.prisma`: added `directUrl = env("DIRECT_URL")` — runtime uses the POOLED `DATABASE_URL`, the Prisma CLI uses the DIRECT/unpooled `DIRECT_URL` for migrations.
  - `.env.local`: added `DIRECT_URL` (same Neon URL without `-pooler`, `sslmode=require`); kept the pooled `DATABASE_URL` as-is.
  - `.env.example`: rewrote the DB block to explain pooled-vs-direct + which vars are needed local vs prod (DIRECT_URL not needed on the Hostinger runtime).
  - `package.json`: added `db:deploy` (`prisma migrate deploy`, non-destructive), `db:init` (`db:deploy` + `db:seed`), `db:status`. `build` stays **build-only** (`prisma generate && next build`) — never touches the DB.
  - `src/lib/env.ts`: added a DB env-contract doc comment. README: new "Database & deployment (Neon + Hostinger)" section + fixed setup steps (`.env.local`, `db:init`).
- **DB initialized (the actual fix):** ran `npm run db:init` against Neon → both migrations applied (`migrate deploy`) + seed created admin `greatpsychologists@gmail.com` and the active event. Verified: `migrate status` = "Database schema is up to date"; a POOLED-URL runtime query returns events=1/admins=1/formFields=6. So Hostinger prod (pooled runtime) now has schema + data.
- **Key operational insight:** Neon is reachable from anywhere, so migrations/seed run **from the dev laptop/CI** (has `DIRECT_URL`) pointing at the same Neon DB — they never need to run on Hostinger (whose shell lacks node/npm/npx). Hostinger only builds + serves.
- **Verification:** `prisma generate` succeeds with NO db env vars (Hostinger build safe); typecheck + build clean; no product/UI/payment code touched.
- **Risks / unresolved:** whenever there are NEW migrations, re-run `npm run db:init` (or `db:deploy`) from a machine with `DIRECT_URL` before/after deploying. Neon free-tier compute auto-suspends when idle — the first request after idle may cold-start (a retry succeeds). Prior real launch items unchanged (live Flutterwave charge, real image upload).
- **Recommended next pass:** confirm Hostinger runtime env has `DATABASE_URL` (pooled) + `SESSION_SECRET` + `APP_BASE_URL=https://awards.apexnet.site` + `UPLOADTHING_TOKEN` + `FLW_*`, redeploy, load the live site, then the live Flutterwave sandbox charge.

## Pass 10 — Bank-transfer-first payment UX
- **Date:** 2026-07-04
- **Goal of pass:** Nigerian voters are more comfortable with bank transfer than card, and Flutterwave's default checkout surfaces card first. Make the flow lead with bank transfer. Surgical UX/config change only — no payments/verification rewrite, no schema change.
- **What changed:** Flutterwave init now sends **`payment_options`** (added to `InitializePaymentParams` + the `/payments` payload in `src/server/payments/flutterwave.ts`), defaulting to **`"banktransfer"`** so the hosted checkout opens straight into the transfer flow instead of card-first. The vote form (`src/components/public/VoteForm.tsx`) now has a **primary "Pay with bank transfer · ₦X"** CTA and a **secondary "Pay with card instead"** button; both are submit buttons carrying `name="paymentMethod"` (`banktransfer` / `card`), read in `initializeVoteAction` (`src/server/payments/actions.ts`) and mapped to `payment_options`. `SubmitButton` gained optional `name`/`value` props.
- **Untouched:** payment reference generation, PENDING-first transaction creation, `/api/payments/callback`, `/api/payments/webhook`, `verifyAndCreditPayment` (idempotent PENDING→PAID), success-page polling, amount/metadata/voter fields, admin transactions, leaderboard.
- **Card fallback:** yes — the secondary "Pay with card instead" button initializes checkout with `payment_options: "card"`.
- **Verification:** `tsc` + clean `next build` pass. A mocked-`fetch` test on the real `initializePayment` confirmed the payload carries `payment_options="banktransfer"` by default and `"card"` for the card CTA, with tx_ref/amount/currency/redirect_url/customer all preserved. Vote page renders both CTAs (HTTP 200) with the correct `paymentMethod` submit values (verified by staging a temp candidate + LIVE event, then reverting).
- **Risks / unresolved:** requires bank transfer to be enabled on the Flutterwave account (standard for NGN). The **live Flutterwave sandbox charge** is still the one real pre-deploy check — confirm the checkout opens on the transfer tab and a real transfer credits the vote once. (NOTE: after any `next build`, if `next start` throws a webpack "reading 'call'" error, `rm -rf .next && next build` — incremental builds over an old `.next` can be inconsistent.)

---

## Admin access

How to log into the admin area in the current build (verified against the DB 2026-07-03):

- **Login route:** `/admin/login`. Every `/admin/*` page is guarded; unauthenticated visitors are redirected here. There is **no** registration / first-admin / setup route.
- **Seeded default admin** (created by `npm run db:seed`), as of the final ship pass (2026-07-04):
  - Email: `Greatpsychologists@gmail.com` (stored lower-cased; login lower-cases input too)
  - Password: `Godisthegreatestpsychologist123` (capital G; bcrypt-verified against the stored hash)
  - Source: `.env.local` `ADMIN_EMAIL` / `ADMIN_PASSWORD`. Fallbacks in `prisma/seed.ts` are the same values when those env vars are unset.
- **Admins are created by the seed script.** There is now an **in-app Change password** card (Dashboard → Admin account) that verifies the current password and updates the hash — no email/OTP flow.
- **Gotcha:** the seed upsert updates only `name` on an existing admin; it does **not** reset the password. Changing `ADMIN_PASSWORD` and re-seeding will not change an existing admin's password. To rotate it: use the in-app Change password card, or delete the `AdminUser` row (or update the hash) and re-seed.
- **Production:** set real `ADMIN_EMAIL` / `ADMIN_PASSWORD` in the deploy env before the first `db:seed`.

---

## 1. Project Snapshot

- **Current phase/status:** MVP feature-complete (all 5 PRD phases). Payment flow hardened & code-proved (Pass 2); mobile-first UX (Pass 3); image uploads + polish + env consolidation (Pass 4). No new product scope in recent passes.
- **Product priority:** **mobile-first** — admin operators and many voters use phones. Layouts stack/scroll cleanly on small screens; desktop unchanged.
- **App builds:** ✅ `next build` succeeds (18 routes incl. `/api/uploadthing`).
- **Typecheck:** ✅ `tsc --noEmit` clean.
- **DB migrations:** ✅ Up to date (`20260703123115_init`). Local dev DB seeded. No schema change in Pass 4 (uploads reuse existing URL columns).
- **Image uploads:** ✅ UploadThing wired for candidate photo + event banner (admin-only). Route responds and the admin uploader UI renders. ⚠️ **A real upload round-trip is unverified** (needs `UPLOADTHING_TOKEN` + browser).
- **Payments:** ✅ Code-level correctness **proven** — 26/26 assertions against the real callback/webhook routes via a faithful Flutterwave v3 mock. Real FLW keys are now present in `.env.local`. ⚠️ **A live Flutterwave sandbox charge has still not been run** (needs a human at checkout).
- **Leaderboard / admin / public flows:** ✅ Implemented; core-flow audit passed (Pass 4). Admin browser click-through QA still pending.
- **Launch readiness:** 🟡 **Close — blocked on three human tests:** (a) one real admin image upload (set `UPLOADTHING_TOKEN`), (b) a live Flutterwave sandbox charge (`LAUNCH_HARDENING_REPORT.md` §6) incl. confirming API **v3**, (c) admin browser QA. See §5/§6/§8.

---

## 2. Latest Pass Summary

**Pass:** Flutterwave proof + payment launch hardening. Full write-up in `LAUNCH_HARDENING_REPORT.md`.

- Validated our payment code against Flutterwave's **real documented v3 contract** (NGN amount format, `verify_by_reference`, `verif-hash` webhook).
- Found & fixed **1 real bug**: async `pending` payments were being marked FAILED, which would have permanently blocked crediting when the success webhook arrived later.
- Added 4 robustness hardenings (string/float amount parsing, 0.5 amount tolerance, configurable `FLW_BASE_URL`, defensive webhook ref extraction).
- Proved **callback/webhook ordering + idempotency** against the real routes with a Flutterwave mock: **26/26 assertions pass**, votes credited exactly once in every ordering (incl. concurrent).

**Why:** de-risk the money path before launch and validate the assumptions flagged in the previous handoff (amount format, `>=` comparison, verify-by-reference, double-credit safety).

---

## 3. What Was Changed

Payment-correctness changes only (no features, no style refactors):

- **`src/server/payments/verify.ts`**
  - **Fix:** only mark a transaction `FAILED` on *terminal* statuses (`failed`, `cancelled`, `error`, `reversed`, `voided`). A non-terminal status such as `pending` now leaves the row `PENDING` and returns a new `"pending"` result — so a later success webhook can still credit it. Previously any non-`successful` status → FAILED, which silently lost paid votes on async payment methods.
  - Amount check now `verified.amount < txn.amountPaid - 0.5` (float tolerance; `>=` semantics preserved — this matches Flutterwave's own recommendation). Currency must match exactly.
- **`src/server/payments/flutterwave.ts`**
  - Reads `FLW_BASE_URL` (defaults to live `https://api.flutterwave.com/v3`).
  - `verify_by_reference` amount coerced via `toAmount()` (accepts number or numeric string) instead of rejecting non-`number`.
- **`src/lib/env.ts`** — new `FLW_BASE_URL` export (overridable, no trailing slash).
- **`src/app/api/payments/webhook/route.ts`** — reference read from `data.tx_ref ?? data.reference ?? data.txRef` (safe; value is only a lookup key, always re-verified).
- **`.env.example`** — documented `FLW_BASE_URL` (commented; unset in prod).
- **Docs:** added `LAUNCH_HARDENING_REPORT.md`; updated this file.
- **Test scaffolding** (Flutterwave mock + harness) ran from scratch/temp and was removed; no test rows remain in the DB.

---

## 4. Current Architecture State

Unchanged from the previous handoff except the payment-verification nuances below.
(Full architecture — routes, models, auth, layering — is documented in `SYSTEM_HANDOVER.md` §2–§5.)

**Payment verification (current, post-hardening):** `verifyAndCreditPayment(reference)`:
1. Load txn; if already `PAID` → `already_processed` (no-op).
2. Re-verify with Flutterwave (`verify_by_reference`, base from `FLW_BASE_URL`).
3. If status is **terminal failure** → mark `PENDING → FAILED`, return `not_successful`.
   If status is **non-successful but non-terminal** (e.g. `pending`) → leave `PENDING`, return `pending`.
4. If `successful`: require currency match and `amount ≥ expected − 0.5`, else `amount_mismatch` (txn stays PENDING).
5. Atomic `updateMany where paymentReference = ref AND paymentStatus = PENDING → PAID`; increment `candidate.totalVotes` **only if that update affected exactly 1 row** → credited exactly once.

Callback (`GET /api/payments/callback`) and webhook (`POST /api/payments/webhook`,
`verif-hash` gated) both call this and are both idempotent. `/payment/success`
self-heals a still-PENDING txn by verifying once more.

**API version:** integration is **Flutterwave v3** (`/v3` base, `FLWSECK-` keys,
`verif-hash` plain-compare webhook, `data.tx_ref`, `status: successful`). v4 differs
(`flutterwave-signature` HMAC, `data.reference`, `status: succeeded`) — see §5.

---

## 5. Open Risks / Technical Debt

0. **No real image upload round-trip** (🟠). UploadThing route + admin-only middleware + UI render are verified, but an actual file upload needs `UPLOADTHING_TOKEN` + a browser. Replaced/removed images are not deleted from UploadThing (orphaned files; no cleanup job).
1. **No real Flutterwave charge completed** (🔴 launch blocker). Mock encodes the v3 contract; a live sandbox charge with a human at checkout is still required. Steps: `LAUNCH_HARDENING_REPORT.md` §6.
2. **v3 vs v4 API version unconfirmed** (🔴 launch blocker). Our code is v3. If the account is v4, webhook header/body handling needs adjustment. Confirm in the Flutterwave dashboard.
3. **`initializePayment` live behavior unverified** (🟠). Request shape matches docs and the mock returns a link, but the real hosted-checkout round-trip is only covered by the manual test.
4. **Admin server actions not browser-QA'd** (🟠). Underlying writes work; full `useActionState` → action → revalidate path not clicked through.
5. **Abandoned PENDING transactions accumulate** (🟢). No cleanup/expiry. Reporting noise only.
6. **Synthetic voter email** when `email` is hidden (🟢). Receipts won't reach voters.
7. **Session secret dev fallback** (🟢). Prod throws if `SESSION_SECRET` unset — ensure it's set in the deploy env.
8. **No committed automated test suite** (🟢). This pass's harness was intentionally temporary; verification is reproducible but not checked in.

**Resolved since last handoff:**
- ✅ Amount format assumption (NGN = major Naira units, numeric) — confirmed via docs.
- ✅ `>=` amount comparison — confirmed *correct* (Flutterwave's own recommendation), hardened with float tolerance.
- ✅ verify-by-reference behavior for our tx_ref flow — validated (unique ref per attempt).
- ✅ Double-credit safety across callback/webhook orderings — proven (26/26).
- ✅ New bug fixed: premature FAILED on async `pending`.

---

## 6. Manual Testing Status

Legend: [x] verified · [~] verified via automated/script proxy against real code · [ ] not yet done.

- [~] Build + typecheck (`next build`, `tsc --noEmit`).
- [~] DB migration + seed.
- [~] Route smoke tests (home/categories/leaderboard 200, admin guard 307, webhook 401, callback 307).
- [~] **Payment idempotency/ordering — 26/26 assertions** against real callback/webhook routes via Flutterwave mock: callback-first, webhook-first, concurrent, repeated → credited exactly once.
- [~] Amount safety: underpaid rejected, currency mismatch rejected, overpaid accepted, float/string amounts parsed.
- [~] Status handling: terminal `failed` → FAILED; async `pending` → stays PENDING → later success credits once.
- [~] Webhook auth: wrong `verif-hash` → 401; unknown reference handled.
- [ ] **Live Flutterwave sandbox charge** end-to-end (init → hosted checkout → callback → credit → success page). — *blocker; see report §6.*
- [ ] Live webhook redelivery from the Flutterwave dashboard leaves votes unchanged.
- [ ] Confirm account API version is v3.
- [ ] Admin browser QA (PASS 2 Event Builder): from `/admin/setup`, switch the selected event, edit a non-public event without publishing it, then publish explicitly; create/edit categories + nested candidates; save voter fields; confirm Transactions/Results event pickers. (Full list: `POLISH_PASS_REPORT.md` → "Manual QA checklist — PASS 2".)
- [ ] Closed-voting public state blocks the pay action.
- [~] Mobile-first layout: builds/typechecks after Pass 3 responsive fixes (admin nav strip, transactions filter/table, public header, action buttons). **Not yet checked on a real device/browser.** Note: admin nav is now 4 links (Dashboard · Setup · Transactions · Results) after PASS 2.
- [ ] Mobile device QA: admin nav scroll-strip reaches all 4 links, Sign out works from mobile top bar, the Setup accordion + nested candidate forms are usable on a phone, transactions table scrolls horizontally, vote/category pages comfortable on a phone.

---

## 7. Questions / Decisions for ChatGPT Review

**Answered this pass** (kept for the record): NGN amount is major-unit numeric; the `>=` comparison is correct per Flutterwave; verify-by-reference is fine for our unique-ref flow; callback/webhook cannot double-credit.

**Still open:**
1. **v3 vs v4 decision.** We're on v3, which matches the `FLWSECK-` test-key format and the `verif-hash` webhook. Should we stay v3 for launch (recommended — code is proven) or migrate to v4? Needs Martinz to confirm the account's version.
2. **Synthetic email when `email` field hidden.** Keep the `no-reply+<ref>@…` fallback, or make `email` a recommended-visible field for real events so voters get receipts? *Recommendation: make email visible for the real event.*
3. **PENDING cleanup.** Add a lightweight janitor (mark PENDING older than N hours as FAILED) or leave for MVP? *Recommendation: leave for MVP; revisit if reporting noise matters.*

---

## 8. Recommended Next Pass

**Live Flutterwave sandbox proof (manual, Martinz-driven) + admin browser QA.**
1. Run `LAUNCH_HARDENING_REPORT.md` §6 end-to-end with test keys over a public URL (ngrok/preview); confirm credit-once + webhook redelivery + failure path. Report back so payments can be flipped to green.
2. Confirm the account is v3.
3. Create `MANUAL_TEST_PLAN.md` and do a human click-through of all admin self-serve flows + DRAFT/LIVE/CLOSED public states.

Nothing further should be built until the live payment proof passes.

---

## 9. Change Log

> Terse log; see the numbered **Pass Updates** section (top) for the structured version.

### 2026-07-03 — Pass 3: Mobile-first UX + handoff structure (maintenance)
- Mobile fixes: admin nav (horizontal-scroll strip + inline Sign out), transactions filter (stacked controls) + swipe hint, public header truncation, dashboard/success action buttons stack on mobile, candidate-row overflow guard.
- Added the numbered **Pass Updates** handoff format. No features; no payment-logic changes. `tsc` + `next build` pass.

### 2026-07-03 — Flutterwave proof + payment launch hardening
- Validated payment code against Flutterwave's real v3 docs (amount format, verify-by-reference, webhook `verif-hash`).
- Fixed bug: async `pending` payments were marked FAILED and would never credit on later success; now only terminal statuses fail, `pending` stays PENDING.
- Hardened: `FLW_BASE_URL` override, string/float amount parsing, 0.5 amount tolerance, defensive webhook reference extraction.
- Proved idempotency/ordering with a faithful mock against the real routes — 26/26 assertions; votes credited exactly once in every ordering.
- Added `LAUNCH_HARDENING_REPORT.md`; updated `CURSOR_HANDOFF.md`. Test scaffolding removed; no residual DB rows.
- Status: payment logic proven & hardened; launch still blocked on a live sandbox charge + v3/v4 confirmation.

### 2026-07-03 — Initial MVP build + workflow bootstrap
- Bootstrapped Next.js 15 + TS + Prisma + Postgres + Tailwind v4 from an empty repo.
- Implemented all PRD models, admin auth (HMAC cookie + bcrypt), admin CRUD, public flow, Flutterwave payments (init + callback + webhook + idempotent credit), leaderboard, transactions, results.
- Verified `tsc`, `next build`, migration + seed, route smoke tests, idempotency + auth integrity.
- Established two-agent docs workflow: `CURSOR_HANDOFF.md`, `SYSTEM_HANDOVER.md`; rewrote `README.md`.
