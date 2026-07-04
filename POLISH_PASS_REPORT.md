# POLISH_PASS_REPORT.md

Completion report for the polish roadmap defined in `README.md` §8. Each roadmap
PASS gets its own section here. This report is written so a human (or ChatGPT
reviewer) can understand the finished work without diffing the whole repo.

> Note on numbering: "PASS 1" below refers to the **README polish roadmap**
> (README §8 → "PASS 1 — Data model and event architecture"). It is a different
> numbering from the `CURSOR_HANDOFF.md` "Pass N" build log, where this same work
> is recorded as **Pass 5**.

---

# PASS 1 — Data model and event architecture

**Date:** 2026-07-04
**Goal:** Move the product from a single immortal event record to a **multi-event
database model with exactly one public-active event at a time**, without breaking
payments, uploads, or existing data.

## TL;DR

The database schema was already event-scoped from the original MVP build
(`Category`, `Candidate`, `FormFieldConfig`, `VoteTransaction` all already carried
`eventId` + relations + indexes, and `Category.slug` was already unique **per
event**). The one thing missing was an explicit notion of *which* event is public.
The whole "single event" assumption lived in exactly two helpers that resolved
"the active event" as *the oldest row in the table*. PASS 1 replaces that implicit
rule with an explicit `Event.isPublicActive` flag, centralizes event resolution,
and adds minimal admin plumbing to create events and switch which one is public.

## 1) Old single-event assumptions that were removed

| # | Assumption (before) | Where it lived | Now |
|---|---|---|---|
| 1 | "The active event is the **oldest** event row." | `getActiveEvent()` = `event.findFirst({ orderBy: { createdAt: "asc" } })` | `getActivePublicEvent()` = `event.findFirst({ where: { isPublicActive: true } })` |
| 2 | Admin always edits the oldest event; a placeholder is auto-created if none exists. | `ensureActiveEvent()` | `getCurrentEditableEvent()` — prefers the public-active event, else newest, else creates a seeded active draft. |
| 3 | Seed resolves "the event" as the oldest row and never marks anything active. | `prisma/seed.ts` | Seed creates / promotes exactly one **public-active** event. |
| 4 | A candidate is votable purely by id as long as its own event is `LIVE` — nothing tied voting to the *public* event. | `getVotableCandidate()` | Now also requires `event.isPublicActive: true`, so candidates from archived / non-public events cannot be voted on (or paid for) via a direct URL. |
| 5 | No concept of "the public event" existed in the schema at all. | `Event` model | Added `Event.isPublicActive Boolean @default(false)`. |

**Not changed because it was already correct:** every domain table was already
`eventId`-scoped, so categories / candidates / voter-fields / transactions /
leaderboard queries already filtered by event. PASS 1 did **not** need to add
`eventId` anywhere — only to fix *which* event id the public side resolves to.

## 2) Prisma / schema changes

- `prisma/schema.prisma` — added one field to `Event`:
  ```prisma
  isPublicActive Boolean @default(false)
  ```
  Updated the model/header comments to describe the multi-event model.

- **The "only one active event" invariant is enforced in the server layer**, not
  by a Postgres partial-unique index. README §3 explicitly allows this
  ("You can enforce this in application logic if Prisma/Postgres partial unique
  constraints are awkward … stability matters more than cleverness"). A
  hand-added partial index would show up as Prisma **migrate drift** and risk a
  future `migrate dev` offering to reset production data — an unacceptable trade.
  The invariant is instead guaranteed by `setPublicActiveEvent()` /
  `createEvent()` deactivating any other active event **in the same
  transaction** before activating the target (see §5).

## 3) Migration / backfill strategy

Incremental and non-destructive. New migration:
`prisma/migrations/20260704025318_add_event_public_active/migration.sql`

```sql
-- 1) Add the column, defaulted false for all existing rows.
ALTER TABLE "Event" ADD COLUMN "isPublicActive" BOOLEAN NOT NULL DEFAULT false;

-- 2) Backfill: promote the oldest existing event so the public site is unchanged.
UPDATE "Event"
SET "isPublicActive" = true
WHERE "id" = (SELECT "id" FROM "Event" ORDER BY "createdAt" ASC LIMIT 1);
```

- Applied with `prisma migrate deploy` (no diff / no reset), then
  `prisma generate`.
- **Verified against the real dev DB:** the pre-existing event ("Test event",
  LIVE) was flagged `isPublicActive = true`; all pre-existing rows survived
  (2 categories, 4 candidates, 2 transactions, 6 form-field rows — counts
  unchanged before/after).
- The backfill `UPDATE` is a no-op on an empty database, so a fresh install is
  fine (the seed then creates the active event).

## 4) How public event resolution now works

All public routes resolve through one helper, `getActivePublicEvent()`
(`src/server/event/queries.ts`):

- `src/app/(public)/layout.tsx` — header/footer title
- `src/app/(public)/page.tsx` — homepage
- `src/app/(public)/categories/page.tsx` — categories list
- `src/app/(public)/category/[slug]/page.tsx` — category detail (slug lookup was
  **already** `eventId`-scoped via `getCategoryBySlug(eventId, slug)` and the DB
  `@@unique([eventId, slug])`, so archived-event slugs cannot collide — no route
  change needed, public URLs unchanged)
- `src/app/(public)/leaderboard/page.tsx` — standings aggregate for the public
  event only
- `src/app/(public)/vote/[candidateId]/page.tsx` + the payment initiation action
  both go through the hardened `getVotableCandidate()`, which now requires the
  candidate's event to be public-active.

If no event is public-active (e.g. a fresh DB, or an admin deactivated all), the
public pages render their existing "voting not set up / results later" empty
states rather than leaking an arbitrary event.

## 5) How admin event management now works

New surface, deliberately minimal (heavy Event-Builder UX is PASS 2):

- **Route:** `/admin/events` (`src/app/admin/(dashboard)/events/page.tsx`) +
  `EventsManager` client component + an "Events" nav link.
- **List:** every event, newest first, with status, a "Public event" badge, and
  category / candidate / transaction counts (`listEventsForAdmin()`).
- **Create:** `createEventAction` → `createEvent()` — creates an event with its 6
  default voter-field rows; an optional "make this the public event immediately"
  checkbox.
- **Switch public event:** `setActiveEventAction` → `setPublicActiveEvent(id)`.

**Single-active enforcement** (`src/server/event/queries.ts`):
```ts
await prisma.$transaction([
  prisma.event.updateMany({ where: { isPublicActive: true, id: { not: eventId } },
                            data: { isPublicActive: false } }),
  prisma.event.update({ where: { id: eventId }, data: { isPublicActive: true } }),
]);
```
Deactivate-then-activate in one transaction ⇒ at most one active event, always.
`createEvent({ makeActive: true })` does the same deactivation first.

The existing admin edit screens (event settings, categories, candidates, voter
fields, transactions, results, dashboard) now resolve their event via
`getCurrentEditableEvent()`, which returns the public-active event. So activating
an event on `/admin/events` makes it both the public event **and** the one the
edit screens operate on — a coherent single "current event" model for PASS 1.

## 6) Payment code paths reviewed / updated

The payment architecture was **already fully event-scoped and idempotent**, so no
structural change was required. Reviewed end-to-end:

- **Transaction creation** (`server/payments/actions.ts → initializeVoteAction`):
  still creates a `PENDING` `VoteTransaction` stamped with
  `eventId / categoryId / candidateId` from the resolved candidate, before
  checkout. It now benefits from the hardened `getVotableCandidate()` — you can
  only start a payment for a candidate in the **public** event, and only while
  that event is `LIVE`.
- **Callback** (`api/payments/callback`), **webhook** (`api/payments/webhook`),
  and **verification** (`server/payments/verify.ts`): **untouched.** Crediting is
  still the conditional `PENDING → PAID` `updateMany` keyed on
  `paymentReference`, so callback + webhook + retries credit at most once. The
  amount/currency checks and the "only terminal statuses fail" rule are unchanged.
- **Payment success page** and **admin transactions/reporting**: unchanged; still
  event-scoped by the data they load.

No payment invariant from README §6 was weakened.

## 7) Uploads

No change. Event banners (`Event.bannerImageUrl`) and candidate photos
(`Candidate.photoUrl`) are still plain URL columns populated by UploadThing; PASS
1 touched no upload code and no image schema field.

## 8) Verification performed

- `npm run typecheck` — clean.
- `npm run db:seed` re-run on the populated dev DB — idempotent; data counts
  unchanged; reported "Public-active event already exists: Test event".
- **End-to-end invariant test** exercising the real server functions
  (`createEvent`, `setPublicActiveEvent`, `getActivePublicEvent`,
  `listEventsForAdmin`): created a second event + activated it (exactly one
  active, B is public, B got 6 default field rows), switched back to the
  original (exactly one active), rejected a bogus id (`false`, no change), then
  deleted the temp event and confirmed the DB returned to its original state
  (1 event, still public-active). All 14 assertions passed. The temporary test
  artifacts were removed; the DB is back to its pre-test state.

## 9) Limitations / follow-ups for PASS 2

- **Editing a specific non-active event is not yet possible** without first
  activating it. The admin edit screens operate on `getCurrentEditableEvent()`
  (= the public event). Per-event editing via a route param / selected-event
  context is a natural PASS 2 item (the Event Builder). This is intentional to
  avoid a half-built event-scoped editing UI in an architecture pass.
- **Activating a `DRAFT` event replaces the public event** even though a draft
  shows "voting not open" publicly — this is the admin's explicit choice via the
  "Set as public event" button; there is no guard against publishing a draft. Fine
  for PASS 1; PASS 2 may add a confirm/guard.
- **No event duplication** yet (README lists it as optional for PASS 1).
- **No DB-level single-active constraint** (enforced in app logic, by design — see
  §2). If desired later, a Postgres partial-unique index could be added via a
  raw-SQL migration once the team accepts the Prisma-drift trade-off.
- The `/admin/events` UI is functional but unstyled beyond the existing design
  system — visual polish is PASS 5.

---

# Manual QA checklist — PASS 1

Run against a dev DB seeded with the existing data (admin `Greatpsychologists@gmail.com` /
`Godisthegreatestpsychologist123`).

### Public resolves against the active event
- [ ] Homepage (`/`) shows the current public event's title/subtitle/price.
- [ ] `/categories` lists only the public event's active categories.
- [ ] A category detail page (`/category/<slug>`) shows that event's candidates.
- [ ] `/leaderboard` shows standings only for the public event (respecting the
      visibility toggles).

### Switching the public event works
- [ ] `/admin/events` lists all events with a "Public event" badge on exactly one.
- [ ] "Create event" (with **make active** ticked) creates a new event and moves
      the public badge to it; the previous event loses the badge.
- [ ] After that, the public homepage now shows the **new** event.
- [ ] "Set as public event" on the old event switches back; homepage follows.
- [ ] At every step, exactly **one** event has the badge (single-active holds).

### Categories / candidates belong to the correct event
- [ ] Categories/candidates created in admin appear under the currently public
      (editable) event only.
- [ ] After switching the public event, `/categories` reflects the newly active
      event's categories (not the old one's).

### Payment creates a transaction under the correct event
- [ ] With the public event `LIVE`, complete a vote → a `PENDING`
      `VoteTransaction` is created with that event's `eventId` (check
      `/admin/transactions`).
- [ ] A candidate URL from a **non-public** event (or an archived category)
      returns 404 on `/vote/<id>` and cannot start a payment.

### Successful payment credits the correct candidate in the correct event
- [ ] After Flutterwave verification, the transaction flips to `PAID` and the
      candidate's `totalVotes` increments by the purchased amount.
- [ ] Re-hitting the callback/webhook does **not** double-credit (idempotency
      unchanged).

### Leaderboard shows only the active event's standings
- [ ] Standings on `/leaderboard` never include candidates from other events.

### Old event data remains intact in admin
- [ ] Previously created events still appear in `/admin/events` with their
      category/candidate/transaction counts.
- [ ] No existing rows were deleted by the migration (verify pre/post counts).

---

# PASS 2 — Admin IA redesign into an Event Builder

**Date:** 2026-07-04
**Goal:** Replace the fragmented admin setup pages (event settings / categories /
candidates / voter fields / events) with one **Event Builder** surface, and
introduce a real **selected-event editing context** that is separate from the
public-active event — fixing PASS 1's temporary compromise where "activating an
event was the only way to edit it."

> Recorded in `CURSOR_HANDOFF.md` as **Pass 6**.

## 1) How selected-event editing now works (the core change)

PASS 1 left every admin edit screen resolving its event via
`getCurrentEditableEvent()` (= the public event). PASS 2 introduces an explicit
**selected event**, decoupled from the public event:

- **Selection is a URL query param `?event=<id>`** on `/admin/setup`,
  `/admin/transactions`, and `/admin/results` — explicit, shareable, and the
  same key across all three destinations.
- New resolver `getSelectedAdminEvent(eventId?)` (`server/event/queries.ts`):
  a valid `?event=` id → that event; otherwise fall back to the current editable
  event (public → newest → freshly created). So a screen always has an event,
  and a fresh DB still bootstraps one.
- **Editing never publishes.** The four event-scoped write actions now take an
  **explicit event id from the form**, not "the current/public event":
  - `updateEventAction` reads a hidden `id` (the selected event).
  - `createCategoryAction`, `createCandidateAction`, `updateFormFieldsAction`
    read a hidden `eventId`.
  - `updateCategoryAction` / `deleteCategoryAction` / `updateCandidateAction` /
    `deleteCandidateAction` already resolve their event from the record's own id —
    unchanged.
  Crucially, `updateEventAction` **never writes `isPublicActive`**, so saving an
  event (even setting its status to LIVE) cannot make it public.
- **Publishing stays a separate, deliberate action:** the "Set as public event"
  button → `setActiveEventAction` → `setPublicActiveEvent()` (the PASS 1
  transactional single-active enforcement, unchanged).

Verified end-to-end against the real dev DB: created a draft event B without
publishing, confirmed the public event stayed A; `getSelectedAdminEvent(B)`
selected B for editing; editing B's title/status did **not** change which event
is public; falling back on a bogus/absent id returned the public event. (10
assertions green.)

## 2) How Setup is structured

New route `/admin/setup` (`app/admin/(dashboard)/setup/page.tsx`), a single
Event Builder surface:

- **Event context bar** (`SetupEventBar`): selected event title + status badge +
  "Public event / Not public" badge; an event **switcher** (`AdminEventPicker`,
  navigates `?event=`); a **New event** inline create form (reuses
  `createEventAction`, which now returns a `redirectUrl` into the new event's
  Setup so you drop straight into editing the draft — without publishing it); and
  an explicit **Set as public event** button (hidden when the selected event is
  already public). The bar makes it impossible to forget which event you're
  editing or whether it's live to the public.
- **Collapsible sections** (`SetupSection`): the builder reads as one event with
  expandable parts, not four pages.
  - **Event basics** — reuses `EventSettingsForm` (title, subtitle, description,
    banner via UploadThing, vote price, status, start/end dates, visibility
    toggles).
  - **Voter fields** — reuses `FormFieldsForm`.
  - **Categories & candidates** — the new nested builder (below).

## 3) How category → candidate nesting works

`EventBuilderCategories` renders the **Event → Category → Candidate** hierarchy:

- Categories are an accordion. Each row shows name, active/hidden badge, slug,
  candidate count, description, plus **Edit** (inline `CategoryForm`) and
  **Archive/Delete** (existing `deleteCategoryAction`). A **New category** form
  (reusing `CategoryForm` with the selected `eventId`) sits at the top.
- Expanding a category reveals **its candidates**. Inside, the admin can **Add
  candidate** (inline `CandidateForm` with the category **locked** to that row —
  a new `lockedCategory` mode replaces the picker with a fixed label so the
  hierarchy is unambiguous), **Edit** each candidate (full `CandidateForm`, with
  the category picker enabled so a candidate can be reassigned), and
  **Archive/Delete**. Photo upload uses the existing UploadThing `ImageUpload`.

No new domain logic: the builder reuses the existing category/candidate forms,
validation, and server actions — only the presentation and the threaded event
context are new.

## 4) How Transactions / Results event context works

Both were implicitly "the one event." Now:

- Each resolves `?event=` via `getSelectedAdminEvent` and shows an
  `AdminEventPicker` in its header, so the admin always knows (and can change)
  which event's data they're viewing.
- Transactions' existing GET filter form preserves the selection via a hidden
  `event` input, and its "Clear" link keeps the event too — so switching
  category/candidate/status filters never silently jumps events.

## 5) Old routes/nav: removed, kept, or redirected

- **Nav** is now the target IA: **Dashboard · Setup · Transactions · Results**.
  The Event settings / Categories / Candidates / Voter fields / Events links are
  gone.
- **Legacy routes redirect to `/admin/setup`** (kept working for old
  links/bookmarks, no dead ends): `/admin/event`, `/admin/categories`,
  `/admin/candidates`, `/admin/form-fields`, and the PASS 1 transitional
  `/admin/events`.
- **Dashboard quick-actions** repointed to Setup / Transactions / Results.
- **Superseded components deleted:** `EventsManager` (replaced by
  `SetupEventBar`), `CategoriesManager` and `CandidatesManager` (replaced by
  `EventBuilderCategories`).
- `getCurrentEditableEvent()` is retained **only as the fallback** inside
  `getSelectedAdminEvent` / the dashboard, exactly as PASS 1 intended — it no
  longer defines the editing architecture.

## 6) What was NOT touched (safety)

Flutterwave payment init/callback/webhook/verify, UploadThing upload flow, and
the public site are unchanged. Category/candidate validation rules are unchanged.
`getVotableCandidate`'s public-active constraint from PASS 1 still holds. Public
routing still resolves through `getActivePublicEvent()`.

## 7) Limitations / follow-ups for PASS 3

- **The dashboard** still summarises the *public/current* event (via
  `getCurrentEditableEvent`), not the Setup-selected event. That's intentional
  (the dashboard is a public-event overview), but could gain its own event
  picker later if desired.
- **Candidate reassignment across categories** is allowed in the edit form; there
  is no drag-and-drop reordering (categories order by `sortOrder`, edited in the
  category form). Fine for PASS 2.
- **Visual polish** (spacing, richer empty states, premium card styling, mobile
  refinements) is deferred to PASS 5 as planned. The builder is clean and usable
  but not yet the final look.
- No realtime/auto-refresh — admin updates rely on server-action revalidation
  (`router.refresh`-equivalent via `revalidatePath`); the deliberate PASS 4
  work (optimistic UI, leaderboard polling) is untouched.
- Legacy redirect routes can be deleted entirely in a later cleanup once no
  external links rely on them.

---

# Manual QA checklist — PASS 2

Admin: `Greatpsychologists@gmail.com` / `Godisthegreatestpsychologist123`. There are currently two events in the
dev DB (a public one and a draft), which is ideal for exercising the switcher.

### Selecting / switching the event being edited
- [ ] `/admin/setup` opens on the public event by default; the context bar shows
      its title, status, and a "Public event" badge.
- [ ] The "Editing" switcher lists all events (with `· Public` and status). Pick
      the other event → the URL becomes `/admin/setup?event=<id>` and the whole
      builder now reflects that event.

### Editing a non-public event without publishing it
- [ ] Select the **draft** (non-public) event. Its badge reads "Not public".
- [ ] Change its title / vote price / status in **Event basics** and Save.
- [ ] Confirm the public site (`/`) still shows the **other** (public) event —
      editing did not publish the draft.

### Publishing explicitly
- [ ] On the draft event, click **Set as public event**. Its badge flips to
      "Public event"; the previously public event loses the badge; the public
      homepage now shows this event. Exactly one event is ever public.

### Creating / editing categories inside the selected event
- [ ] In **Categories & candidates**, "New category" creates a category that
      appears under the currently selected event (and only that event — switch
      events to confirm it doesn't leak).
- [ ] Edit a category inline (name/description/active/sort) and save.

### Creating / editing candidates in the correct category & event
- [ ] Expand a category, "Add candidate" — the category is shown locked; the new
      candidate appears nested under that category.
- [ ] Upload a candidate photo (UploadThing) and confirm the preview.
- [ ] Edit a candidate; optionally reassign it to another category via the picker.
- [ ] Archive/Delete behaves as before (archives when it has payment records).

### Voter fields save against the selected event
- [ ] In **Voter fields**, toggle visibility/required and Save; re-open Setup on
      that event and confirm the values persisted. Switch to another event and
      confirm its voter-field config is independent.

### Transactions / Results event context
- [ ] `/admin/transactions` shows an event picker; switching events changes the
      listed transactions. Applying category/status filters keeps the selected
      event.
- [ ] `/admin/results` shows an event picker; standings reflect the selected
      event only.

### Legacy routes
- [ ] Visiting `/admin/event`, `/admin/categories`, `/admin/candidates`,
      `/admin/form-fields`, `/admin/events` redirects to `/admin/setup`.

### Payments still intact (regression)
- [ ] A live vote on the public event still creates a PENDING transaction and
      credits once after verification (unchanged from PASS 1).

---

# PASS 3 + 4 + 5 — Final polish (public redesign, realtime-feel, visual pass)

**Date:** 2026-07-04
**Goal:** Make the product feel launch-ready — a designed public experience, an
"alive"-feeling leaderboard/admin without realtime infra, and a consistent
visual pass across public + admin. No architecture, payment, or upload changes.

> Recorded in `CURSOR_HANDOFF.md` as **Pass 7**.

Design tokens (`globals.css`): extended the brand palette to a full 50–900 ramp,
added a system font stack, smooth scrolling, and a reusable `.hero-fallback`
gradient. Added one shared primitive: `Badge` (tones: neutral / brand / success /
amber / onHero) in `components/ui/primitives.tsx`.

## PASS 3 — Public homepage redesign

`app/(public)/page.tsx` was rewritten from a raw event record into a designed,
event-aware landing page. Admin content now fills **slots** inside the layout
rather than defining it:

1. **Hero** — brand gradient that looks intentional **with or without** a banner:
   if `bannerImageUrl` exists it's used as a full-bleed image under a brand
   gradient overlay; otherwise the designed `.hero-fallback` gradient renders.
   Shows status badge, vote-price chip, title, subtitle, clamped description, and
   primary (Start voting / Browse) + secondary (View leaderboard) CTAs. Mobile-
   first.
2. **Trust / info strip** — four tiles: categories count, candidates count, price
   per vote, and status/closes date (`endAt` when live).
3. **How it works** — three numbered steps ending in "pay & it's counted".
4. **Categories preview** — up to six polished `CategoryCard`s + "View all".
5. **Leaderboard preview** — top 5 candidates across all categories (only when
   the leaderboard is public per `resolveLeaderboardVisibility`), with medal
   ranks + a "Full leaderboard" CTA.
6. **Closing CTA band** + a "Payments secured by Flutterwave" trust line.

The public **layout** (`app/(public)/layout.tsx`) got a sticky, blurred header
with a brand mark and a fuller footer (trust + copyright). The homepage still
resolves strictly through `getActivePublicEvent()`; no public routing changed.

## PASS 4 — Realtime-feeling UX (no realtime infra)

New client component `components/public/AutoRefresh.tsx`: calls
`router.refresh()` on an interval, **only while the tab is visible**, pauses when
`enabled` is false, and refreshes immediately on tab refocus. No websockets, SSE,
or third-party realtime service.

- **Public leaderboard** (`leaderboard/page.tsx`): mounts `AutoRefresh` with a
  15s interval **only while the event is LIVE** (and standings are public), with
  a pulsing "Live standings · updates automatically" indicator. Closed events
  show static final standings (no polling).
- **Payment success** (`payment/success/page.tsx`): mounts `AutoRefresh` at 5s
  **only while the transaction is PENDING**, so an async (bank-transfer/USSD)
  payment flips to "credited" without a manual refresh. (The page already
  self-heals by re-verifying on load; polling just drives that.)
- **Admin freshness:** already immediate and preserved from PASS 2 — every
  builder action runs a server action that `revalidatePath("/admin/setup")` and
  auto-refreshes the current route, keeping the `?event=` selection and the
  accordion/open state. No redundant client refresh was added (would double-
  fetch). Deliberate non-realtime choice: polling is scoped to the two public
  surfaces where staleness is visible; everything else refreshes on action/nav.

## PASS 5 — Visual polish & consistency

**Public:**
- `CandidateCard` — rounded card with hover lift; medal-styled rank badges (gold/
  silver/bronze) for top 3; vote-count chip overlaid on the photo when standings
  are shown; cleaner name/meta/bio hierarchy; full-width vote CTA.
- `CategoryCard` — hover lift + brand accent, candidate-count pill, "View
  nominees →" affordance.
- **Category detail** — back link, nominee count, stronger empty state ("No
  nominees yet"), warning alert when voting isn't open.
- **Categories list** — designed header + subtitle + stronger empty state.
- **Vote page** — candidate summary card (category eyebrow, name, meta, bio) +
  a cleaner vote panel with status badge, price badge, and a prominent brand-
  tinted amount box in `VoteForm`.
- **Payment success** — larger success/failed/pending states with distinct
  colours and iconography, a candidate-context success line ("N votes for X —
  counted"), and clearer next actions.

**Admin:**
- `SetupSection` — brand-accented active state (border + accent bar) so open
  sections read clearly.
- `AdminEventPicker` — full-width on mobile so the switcher never overflows in
  the Transactions/Results headers or the Setup bar.
- **Image UX (already native):** confirmed there is **no raw "paste image URL"**
  input anywhere in the admin flow — both the event banner (`EventSettingsForm`)
  and candidate photo (`CandidateForm`) use the `ImageUpload` component (device
  picker → preview → replace/remove). No change needed beyond verification.
- Feedback states were already solid (per-form `Alert` on success/error via
  `useActionState`, `SubmitButton` pending states) and are preserved.

## Verification

- `npm run typecheck` — clean.
- `npx next build` — clean; all routes compile. Leaderboard/payment-success gained
  small client bundles for `AutoRefresh` (448 B / 464 B).
- Runtime smoke test against the production build: `/`, `/leaderboard`,
  `/categories` all return 200; the homepage renders the new sections
  ("How voting works", "Award categories", price chip, Flutterwave trust line).
- DB unchanged (2 events / 2 categories / 4 candidates / 2 transactions — no
  schema or data change this pass).

## Limitations / notes before deployment

- **Not yet screenshot-verified on a real device/browser.** Changes are
  server-render + responsive-CSS; verified by build + runtime HTML + reasoning.
  A quick mobile pass on the hero, category grid, vote page, and the Setup
  accordion is the recommended final human check.
- **Leaderboard preview visibility:** the seeded public event has
  `showLeaderboardDuringVoting = false`, so the homepage leaderboard preview and
  the `/leaderboard` standings only appear once an admin enables that toggle (or
  the event is CLOSED with results shown). This is by design, not a bug.
- Polling is intentionally minimal (15s leaderboard while live, 5s pending
  payment). No websockets/SSE were added, per the roadmap.
- Prior launch blockers are unchanged: a real live Flutterwave sandbox charge and
  a real UploadThing image round-trip still need a human with keys + a browser.

---

# Manual QA checklist — PASS 3 / 4 / 5

### PASS 3 — Homepage
- [ ] Homepage shows the active public event's title/subtitle/description in the
      hero, with the status badge and price chip.
- [ ] Hero looks good **with** an uploaded banner (image + gradient overlay) and
      **without** one (designed gradient fallback).
- [ ] Trust strip shows correct categories/candidates counts and price.
- [ ] "How it works" and the categories preview render; "View all" → `/categories`.
- [ ] Leaderboard preview appears only when standings are public (enable
      "Show leaderboard while voting is live" in Setup → Event basics to test).
- [ ] Closing CTA band + footer render; page doesn't feel cut off.

### PASS 4 — Realtime-feel
- [ ] With the event LIVE and leaderboard public, open `/leaderboard`: the "Live ·
      updates automatically" indicator shows and the page refreshes ~every 15s
      (cast a vote in another tab and watch totals update without manual refresh).
- [ ] Switch the tab away and back: it refreshes on refocus; no polling while
      hidden.
- [ ] A CLOSED event's leaderboard shows static final standings (no polling).
- [ ] On `/payment/success` for a still-PENDING payment, the page updates itself
      to PAID without a manual refresh.
- [ ] In admin Setup, creating/editing a category or candidate updates the list
      immediately (no manual refresh) and keeps the selected event + open sections.

### PASS 5 — Polish
- [ ] Category and candidate cards look intentional on mobile and desktop
      (spacing, hover, medal ranks, vote chips).
- [ ] Vote page reads as a trustworthy summary + form; amount box updates as the
      vote count changes.
- [ ] Payment success clearly distinguishes success / pending / failed.
- [ ] Admin: Setup sections show a clear open/active state; the event switcher is
      usable on a phone; no raw image-URL inputs anywhere (banner + candidate
      photo use the device uploader).

### Regression (must still pass)
- [ ] Flutterwave: PENDING transaction created before checkout; credited once
      after verification; callback/webhook retries don't double-credit.
- [ ] UploadThing banner + candidate photo upload still work.
- [ ] Active public event resolution + admin selected-event editing still work.
- [ ] Existing event/category/candidate/transaction data intact.

---

# FINAL PRODUCTION PASS — single-event rollback, admin UX, image fix, reporting, nav

**Date:** 2026-07-04
**Goal:** Ship. Simplify the product back to a **single-event** system, tighten
admin UX for non-technical faculty, fix the image persistence bug, improve
public/mobile navigation, and add payout/reporting clarity. No architecture
reopening; safe simplification over risky rewrites.

> Recorded in `CURSOR_HANDOFF.md` as **Pass 8**.

## 1) Single-event simplification (kept the data model, collapsed the UX)

The multi-event **schema stays** (every table keeps `eventId`), but the app now
behaves as one voting event:

- New canonical resolver `getCanonicalEvent()` (`server/event/queries.ts`):
  returns the public-active event; if none is active it promotes the event with
  payment **history** (else the oldest) and marks it active; if the DB is empty
  it creates one. Guarantees exactly one canonical event always exists.
- **All admin reads** (Setup, Dashboard, Transactions, Results) and **all
  event-scoped writes** (`updateEventAction`, `createCategoryAction`,
  `createCandidateAction`, `updateFormFieldsAction`, `setEventStatusAction`) now
  resolve `getCanonicalEvent()` instead of a `?event=` selection. There is no
  way to edit or write to a different event.
- **Removed the multi-event UI:** the Setup event switcher, "New event", and
  "Set as public event" flows are gone (`SetupEventBar` + `AdminEventPicker`
  components deleted; `createEventAction` / `setActiveEventAction` removed). The
  event-picker on Transactions/Results is gone too.
- **Data cleanup (no confirmation, as instructed):** a one-off script kept the
  event with transaction history ("YNG awards event", 3 paid/real txns) and
  **deleted the two empty extra events** ("test 2", "Criminology pagentry
  awards" — both 0 transactions), then ensured the kept event is the single
  public-active one. No transaction/vote/candidate data was touched.

## 2) Admin UX changes

**Dashboard** (`admin/(dashboard)/page.tsx`):
- **Removed** the "Quick actions" section.
- Renamed **"Revenue" → "Total vote payments"**.
- Reworked the misleading "Pending / Failed" card. Dashboard stats now split
  PENDING into **`pendingActive`** (started < 30 min ago, may still complete) and
  **`pendingAbandoned`** (> 30 min, incomplete checkout). Only "Awaiting payment"
  (`pendingActive`) appears as a stat; abandoned + failed are a muted caption.
  **No rows are mutated** — the 30-minute rule is presentation-only, so a genuine
  late Flutterwave callback can still verify + credit the row (no double-credit
  risk).
- Added an **Estimated payout** card from PAID transactions only: gross, a flat
  **5%** platform deduction (intentionally fixed), estimated net, and "Payouts
  are sent on Sunday".

**Setup / family-tree** (`admin/(dashboard)/setup/page.tsx`,
`EventBuilderCategories.tsx`):
- Renamed **"Event basics" → "Event settings"**.
- Reordered sections to **Event settings → Categories & candidates → Voter
  fields**.
- Simple single-event header (title + status badge) — no switcher/create/publish.
- Categories → candidates now read as a **family tree**: candidates are indented
  under their category behind a brand connector rail, with a "Candidates in
  {category}" child header.

**Mobile bottom nav** (`AdminNav.tsx`, `admin layout`):
- App-style **fixed bottom tab bar** on mobile (Dashboard · Setup · Transactions ·
  Results) with icons; a slim mobile top bar holds brand + sign out. Desktop keeps
  the sidebar. Content has `pb-24` on mobile so nothing hides behind the bar;
  the bar respects the iOS safe area.

## 3) Image persistence bug — fix + verification

- **Root cause / risk:** the server write path is correct (the update actions
  write `bannerImageUrl` / `photoUrl`, and the zod `optionalUrl` maps an empty
  submission to `undefined` → `null`), but the client `ImageUpload` seeded its
  state from `defaultValue` **once** and never re-synced. After a save +
  revalidate (or a collapse/re-expand of a Setup section) the field could show a
  value that diverged from what was stored, making replace/remove look like it
  reverted.
- **Fix:** `ImageUpload` now re-syncs to the saved `defaultValue` whenever it
  changes (via a `useRef` guard) — so what's shown is always what's persisted —
  **without** clobbering an in-progress upload between saves (the ref only fires
  when the server value actually changes).
- **Verification (DB-backed, as required):** a script exercised the exact write
  the actions perform, for **both** event banner and candidate photo, and
  confirmed: **replace persists a new URL** and **remove persists `null`**, read
  back from Postgres. All 4 assertions passed; originals were restored.

## 4) Transactions / reporting changes

- **Incomplete handling:** stale PENDING (> 30 min) render as a neutral
  **"Incomplete"** badge in the table (instead of "Pending") and export as
  `INCOMPLETE`. Presentation only — the row is never modified.
- **Payout calculator:** on the dashboard (see §2), gross → 5% → net, Sunday note.
- **CSV export:** new route `admin/transactions/export/route.ts` (self-guards via
  `getCurrentAdmin`; **401** when unauthed). One-click **"Export CSV"** button
  reflects the **active filters** and exports the full filtered set (date,
  reference, status, voter name/phone/email, candidate, category, votes, amount,
  paid-at). Verified: authed download returns `text/csv` with real rows.
- **Filter redesign:** the "form wall" is now a single lightweight inline filter
  bar (compact selects + Apply/Reset), mobile-friendly.

## 5) Public-site cleanup

- Homepage: **removed** the "Ready to make it count?" closing CTA band (which
  also carried the repetitive "Payments secured by Flutterwave" line).
- Footer: trimmed the wordy payment copy; added **"Created by Martinz"**.
- **Public mobile bottom nav** (`PublicBottomNav.tsx`): app-style bottom tab bar
  (Home · Categories · Leaderboard) on mobile; desktop keeps the top-header links.
  Content + footer have bottom padding so nothing hides behind the bar.

## 6) Auth / production admin login

- **Audit:** login is a single credential-based flow — `/admin/login` →
  `loginAction` (bcrypt verify) → HMAC-signed httpOnly session cookie
  (`awv_session`, 7-day). Every `/admin/*` page is guarded via `requireAdmin`.
  No email/OTP/reset — appropriate for launch. No change needed to the core flow.
- **Added a safe in-app "Change password"** (Task G): `changePasswordAction`
  verifies the current password, requires a new password ≥ 8 chars with
  confirmation, and updates the bcrypt hash. Surfaced as an "Admin account" card
  on the dashboard. No email flows.
- **Credential management (production):** the admin account is created/updated by
  the seed from env — set `ADMIN_EMAIL`, `ADMIN_NAME`, `ADMIN_PASSWORD` in the
  production environment and run `npm run db:seed` (idempotent `upsert` on email;
  re-running updates the name and ensures the account exists). To rotate the
  password after launch, the faculty admin uses the in-app **Change password**
  card; alternatively, change `ADMIN_PASSWORD` and re-seed. There is intentionally
  no self-service registration or reset route.

## 7) Verification

- `npm run typecheck` — clean.
- `npx next build` — clean; all routes compile (incl. `/admin/transactions/export`).
- **Public smoke test** (prod build): `/`, `/categories`, `/leaderboard`,
  `/admin/login` → 200; homepage closing CTA + Flutterwave trust copy **gone**;
  "Created by Martinz" present; `/admin` → 307 to login when unauthed; CSV export
  → 401 when unauthed.
- **Authed admin smoke test** (minted session): `/admin`, `/admin/setup`,
  `/admin/transactions`, `/admin/results` → 200 with **zero** error markers;
  dashboard shows the new labels; Setup has no publish button and the new section
  order; Transactions shows Export CSV + Incomplete; authed CSV export returns
  real rows.
- **DB checks:** single canonical event with history retained; image
  replace/remove persist for banner + photo.

## Intentionally deferred / notes

- Multi-event schema columns remain (safe simplification, per brief) — the app
  just never exposes more than one event now. `getCurrentEditableEvent` /
  `getSelectedAdminEvent` / `listEventsForAdmin` remain in the codebase but are no
  longer used by any UI; they can be pruned later.
- The 5% payout deduction is a flat estimate for the admin summary — **not** the
  real Flutterwave fee, by instruction.
- Payments, webhook/callback/verify, and UploadThing upload flows were **not**
  changed. A real live Flutterwave sandbox charge and a real image round-trip
  still need a human with keys + a browser (unchanged prior launch items).

---

# Manual QA checklist — FINAL PRODUCTION PASS

### Admin mobile nav
- [ ] On a narrow viewport, the admin has a bottom tab bar (Dashboard · Setup ·
      Transactions · Results); tapping switches pages; the active tab is
      highlighted; content isn't hidden behind the bar.
- [ ] On desktop, the left sidebar is shown instead; sign out works from both.

### Setup save flow (single event)
- [ ] `/admin/setup` shows one event (name + status), no switcher / "New event" /
      "Set as public event".
- [ ] Sections are ordered Event settings → Categories & candidates → Voter
      fields; candidates appear nested under their category.
- [ ] Editing event settings, adding/editing categories and candidates, and
      saving voter fields all persist and reflect immediately.

### Image replace / remove persistence
- [ ] Event banner: upload → Save → refresh → new image persists. Replace → Save →
      refresh → replacement persists. Remove → Save → refresh → stays removed.
- [ ] Candidate photo: same three cases persist after refresh.
- [ ] The public homepage/candidate pages reflect the saved image state.

### Real payment flow (unchanged integrity)
- [ ] A live vote creates a PENDING transaction, then credits **once** after
      Flutterwave verification; callback/webhook retries never double-credit.
- [ ] A checkout left unpaid shows as "Incomplete" after 30 min and is excluded
      from "Awaiting payment"; a late real callback still credits it.

### Transaction export
- [ ] "Export CSV" downloads a CSV of the current (filtered) transactions with the
      documented columns; unauthenticated access to the export URL is blocked.

### Public mobile nav + homepage/footer
- [ ] Public bottom tab bar (Home · Categories · Leaderboard) works on mobile;
      desktop uses the header links.
- [ ] Homepage no longer has the "Ready to make it count?" band or the repeated
      Flutterwave trust copy; footer shows "Created by Martinz".

### Admin login / password
- [ ] Sign in with the seeded `ADMIN_EMAIL` / `ADMIN_PASSWORD`.
- [ ] Dashboard → Admin account → change password with the correct current
      password; sign out; sign in with the new password.

---

# FINAL SHIP PASS — credentials, PDF export, reset-event, dashboard collapsibles

**Date:** 2026-07-04
**Goal:** Last shipping changes — new seeded admin credentials, a readable PDF
transactions report (replacing CSV), a password-confirmed Reset Event that keeps
history, and a lighter collapsible dashboard. Single-event UX preserved; payments
and auth untouched.

> Recorded in `CURSOR_HANDOFF.md` as **Pass 9**.

## 1) Seeded admin credentials
- New credentials: **`Greatpsychologists@gmail.com`** / **`Godisthegreatestpsychologist123`**
  (capital G). Email is stored lower-cased; login lower-cases input, so either
  case works.
- Updated: `prisma/seed.ts` fallbacks, `.env.example`, `.env.local`, and the
  credential references in `CURSOR_HANDOFF.md` + `POLISH_PASS_REPORT.md`. No other
  old-cred references remain in the repo.
- Reseeded the dev DB (`npm run db:seed`) — the new admin exists; verified
  `bcrypt.compare` accepts the new password and rejects a wrong one. (The prior
  `admin@example.com` row is left in place, harmless.)

## 2) PDF export (replaces CSV)
- Added **`pdf-lib`** (pure-JS, no native deps) and a server helper
  `src/server/reporting/pdf.ts` (`buildTransactionsPdf`) that lays out a landscape
  A4 report with pagination and WinAnsi-safe text sanitising.
- Rewrote `admin/transactions/export/route.ts` to return **`application/pdf`**
  (`transactions-YYYY-MM-DD.pdf`), still admin-guarded (401 unauthed),
  `runtime = "nodejs"`. The PDF contains: report title (event name), generated
  timestamp, active filters, summary totals (total / paid / incomplete / gross),
  and the full transactions table (Date, Reference, Status, Voter name/phone/
  email, Candidate, Category, Votes, Amount NGN, Paid at).
- Transactions page button is now **"⭳ Download PDF"**; all CSV wording removed
  from the UI and the footer note. The old `csvCell` helper is gone.
- Verified: authed download returns `application/pdf`, bytes start `%PDF`, and the
  file re-opens via `pdf-lib` (valid, paginated).

## 3) Reset event (password-confirmed, non-destructive)
- **Strategy — archive, don't delete:** `resetEventAction` verifies the admin's
  current password (`bcrypt.compare`, never plaintext), then creates a **fresh
  public-active event** carrying the old title + vote price (via `createEvent`,
  which also seeds default voter fields) with **zero categories, candidates and
  votes**, DRAFT status. The previous event is simply left non-active — all its
  categories/candidates/transactions/payments stay in the DB as **archived
  history**. `getCanonicalEvent()` then resolves to the new event, so admin +
  public move to it automatically.
- **UI:** a collapsible **"Reset event"** section on the dashboard (a
  `ResetEventForm` client component) with a clear explanation, a required
  confirmation checkbox, and a password field. Wrong password → inline error;
  success → clear success message.
- **Viewing history without multi-event complexity:** the Transactions page gains
  a read-only **archived-event viewer** that only appears once archives exist
  (i.e. after a reset). It lets the admin view a past event's transactions
  (`?event=<id>`, with an "archived — read only" banner) and export that event's
  PDF. It does **not** change the active/public event or bring back event
  editing/switching, so day-to-day the app stays single-event.
- Verified (DB, with undo so the live event was untouched): reset produces a fresh
  active event with 0 categories/candidates/transactions carrying the title +
  price; the previous event is archived and **retains all its transactions**;
  exactly one active event remains. Password gate verified (accept/reject).

## 4) Dashboard collapsibles
- Top stats cards + the incomplete/failed caption stay visible.
- The lower sections are now collapsible using the **same `SetupSection`** accordion
  as Setup (consistent visual language), closed by default, opening on click:
  **Voting status**, **Estimated payout**, **Admin account** (change password),
  and **Reset event**. All functionality preserved inside.

## 5) Smoke test results
- `npm run typecheck` — clean. `npx next build` — clean (needed one clean
  `rm -rf .next` rebuild after adding pdf-lib mid-session; a fresh CI build is
  unaffected).
- **Authed admin smoke (minted session for the new admin):** `/admin`,
  `/admin/setup`, `/admin/transactions`, `/admin/results` → **200, 0 errors**;
  dashboard shows the 4 collapsible sections (incl. Reset event); Transactions
  shows "Download PDF" and no CSV wording; the archived viewer + read-only banner
  appear when a second (archived) event exists.
- **PDF:** authed export returns valid `application/pdf`, re-opens with pdf-lib.
- **Reset + history:** verified at the DB level (archival + undo).
- **Login:** new admin exists and the new password verifies.

## Launch blockers (unchanged, real)
- A **live Flutterwave sandbox charge** and one **real UploadThing image
  round-trip** still require a human with keys + a browser. Nothing else blocks
  deploy.

---

# Manual QA checklist — FINAL SHIP PASS

- [ ] Log in at `/admin/login` with `Greatpsychologists@gmail.com` /
      `Godisthegreatestpsychologist123`.
- [ ] Transactions → **Download PDF** downloads a PDF that opens and shows the
      title, timestamp, filters, summary totals and the transactions table;
      applying a filter first is reflected in the PDF.
- [ ] Dashboard → **Reset event**: wrong password shows an error; correct password
      + confirmation creates a fresh empty event (dashboard shows 0 categories/
      candidates/votes) and voting is DRAFT.
- [ ] After reset, Transactions shows the **archived** previous event in the
      "Viewing event" switcher, and its historical transactions are still viewable
      (read-only banner) and exportable.
- [ ] Dashboard lower sections (Voting status, Estimated payout, Admin account,
      Reset event) open/close on click.
- [ ] `npm run typecheck` and `npm run build` both pass.
