# Awardsvote-psychology

A small, self-serve **paid voting platform** for a single faculty awards event
(Psychology Excellence Awards). Faculty admins manage categories, candidates,
voter fields, and voting status themselves; the public browses candidates and
pays for votes via **Flutterwave**. Votes are only credited after the payment is
verified server-side.

The full product spec lives in [`product PRD`](./product%20PRD) — the source of truth.

## Stack

- **Next.js 15** (App Router) + **TypeScript**
- **Prisma** + **PostgreSQL**
- **Tailwind CSS v4**
- **Flutterwave** (Standard checkout) for payments
- Simple in-app admin auth (HMAC-signed session cookie, `bcryptjs` password hash)

No third-party auth/realtime/CMS/queue services — everything runs inside this app.

## Project structure

```
src/
  app/
    (public)/        # home, categories, category/[slug], vote/[candidateId], payment/success, leaderboard
    admin/
      login/         # public login page
      (dashboard)/   # guarded admin shell: dashboard, event, categories, candidates, form-fields, transactions, results
    api/payments/    # callback (browser return) + webhook (server-to-server)
  server/            # domain logic (server-only): admin-auth, event, categories, candidates,
                     #   form-fields, voting, payments, leaderboard, reporting
  lib/               # db client, env, types, utils, action-state, reference
  validation/        # zod schemas
  components/        # ui primitives, admin components, public components
prisma/              # schema.prisma, migrations, seed.ts
```

## Local setup

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment** — copy the example into `.env.local` and fill it in
   (the app and the Prisma scripts both read `.env.local`):
   ```bash
   cp .env.example .env.local
   ```
   Required now: `DATABASE_URL` (pooled), `DIRECT_URL` (direct — for migrations),
   `SESSION_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`. Required to accept payments:
   `FLW_PUBLIC_KEY`, `FLW_SECRET_KEY`, `FLW_SECRET_HASH`, `APP_BASE_URL`. Generate a
   session secret with `openssl rand -hex 32`. See **Database & deployment (Neon +
   Hostinger)** below for the pooled-vs-direct URL split.

3. **Create the schema + seed** (one command):
   ```bash
   npm run db:init      # prisma migrate deploy + seed (idempotent)
   ```
   Creates the tables, the admin user (from `ADMIN_*` env) and one active event
   with default voter-field config. (To author a *new* migration during
   development use `npm run db:migrate`.)

4. **Run**
   ```bash
   npm run dev
   ```
   - Public site: http://localhost:3000
   - Admin: http://localhost:3000/admin (sign in with your `ADMIN_EMAIL` / `ADMIN_PASSWORD`)

## Going live checklist

1. Set voting status to **LIVE** in **Admin → Event settings** (or the dashboard toggle).
2. Add categories and candidates.
3. Configure which voter fields are collected in **Admin → Voter fields**.
4. In the Flutterwave dashboard:
   - Add your keys to `.env`.
   - Set the **Webhook URL** to `https://YOUR_DOMAIN/api/payments/webhook`.
   - Set the **Secret hash** to the same value as `FLW_SECRET_HASH`.
5. Set `APP_BASE_URL` to your real domain (used to build the payment redirect).

## Database & deployment (Neon + Hostinger)

This app runs on **Neon Postgres** with the app hosted on **Hostinger**. Neon
gives you two connection strings for the same database:

- **Pooled** URL — host contains `-pooler`. Used by the app at **runtime**
  (`DATABASE_URL`). This is the only DB var Hostinger needs.
- **Direct/unpooled** URL — the same URL **without** `-pooler`. Used by the
  Prisma CLI for **migrations/seed** (`DIRECT_URL`). Migrations must not run
  through the pooler.

`prisma/schema.prisma` is wired for this:

```prisma
datasource db {
  provider  = "postgresql"
  url       = env("DATABASE_URL") // pooled — app runtime
  directUrl = env("DIRECT_URL")   // direct — migrations/seed (CLI only)
}
```

### Key fact that makes this simple

**Neon is reachable from anywhere**, so you never run migrations on Hostinger
(whose shell doesn't expose `node`/`npm`/`npx`). You initialize the database
**once from your laptop (or CI)** pointing at the same Neon DB, then Hostinger
just serves the built app.

### Initialize a fresh production database (run from your machine)

With `DATABASE_URL` (pooled) **and** `DIRECT_URL` (direct) in your `.env.local`,
pointing at the production Neon DB:

```bash
npm ci
npm run db:init      # = prisma migrate deploy + seed (non-destructive, idempotent)
```

- `db:init` applies all committed migrations (`migrate deploy` — never resets or
  drops data) and seeds the admin + one active event.
- Re-running it is safe: `migrate deploy` skips already-applied migrations and the
  seed upserts.
- Check state anytime with `npm run db:status`.

### Deploy to Hostinger (repeatable)

1. **Set env vars on Hostinger** (runtime): `DATABASE_URL` (pooled),
   `SESSION_SECRET`, `APP_BASE_URL=https://awards.apexnet.site`,
   `UPLOADTHING_TOKEN`, `FLW_PUBLIC_KEY`, `FLW_SECRET_KEY`, `FLW_SECRET_HASH`.
   (`DIRECT_URL` is **not** required on Hostinger.)
2. **Initialize the DB once** from your machine: `npm run db:init` (above). Do
   this whenever there are **new migrations** to apply, too.
3. **Build + start** on Hostinger: `npm ci && npm run build && npm run start`.

> The `build` script is intentionally **build-only** (`prisma generate && next
> build`) — it does **not** touch the database, so a deploy can never migrate or
> wipe data implicitly. Schema changes are applied deliberately via step 2.

## Payment integrity

- A **PENDING** `VoteTransaction` is created before checkout; votes are never
  credited until a payment is verified against Flutterwave's API.
- The verified amount and currency must match the expected amount.
- Crediting is **idempotent**: a conditional `PENDING → PAID` update means the
  webhook, the browser callback, and any retries can only ever credit votes once.

## Useful scripts

| Script | Purpose |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | `prisma generate` + production build (build-only, no DB) |
| `npm run db:migrate` | Create/apply a dev migration (local authoring) |
| `npm run db:deploy` | Apply committed migrations (`prisma migrate deploy`) — prod-safe |
| `npm run db:seed` | Seed admin + event + form fields (idempotent) |
| `npm run db:init` | `db:deploy` + `db:seed` — initialize a fresh DB |
| `npm run db:status` | Show which migrations are applied |
| `npm run db:push` | Push schema without a migration |
| `npm run typecheck` | `tsc --noEmit` |

# Awardsvote-psychology

A small, self-serve **paid voting platform** for faculty awards and departmental elections. Faculty admins should be able to set up an event, add categories, add candidates, collect paid votes, and view results without developer hand-holding. The public browses categories, votes for candidates, pays via **Flutterwave**, and only gets votes credited after server-side payment verification.

The full product spec still lives in [`product PRD`](./product%20PRD), but this README is now the **implementation handoff + current polish roadmap** for the working codebase.

---

# 1) Product model and mental model

The product should be understood as a hierarchy:

## Event → Categories → Candidates

- **Event** = the overall voting experience for a given cycle or occasion.
  - Examples: `Psychology Awards 2026`, `Student Representative Election 2026`, `Best Student of the Year 2026`.
  - An event owns its own settings: title, subtitle, description, banner, vote price, status, voter fields, categories, candidates, transactions, and results.

- **Category** = a contest inside an event.
  - Examples: `Best Student of the Year`, `Best Level of the Year`, `Student Representative of the Year`.
  - Categories exist *inside* an event, not globally.

- **Candidate** = a nominee inside a category.
  - Each candidate belongs to exactly one category.
  - Each candidate should have enough information for voters to identify them clearly: name, image, level, programme/department, short bio/tagline, active state.

### Important product rule
The platform should support **multiple events in the database**, but the public site should still behave like **one event is live at a time**.

That means:
- Admins can create and keep multiple events over time.
- Only **one event** should be marked as the **active public event** at any given time.
- The homepage, category pages, leaderboard, payment flow, and public browsing should resolve against the current active public event.
- Old events should remain accessible in admin for record keeping, cloning, editing, and future reuse, but should not automatically show publicly.

This is **not** a public multi-event marketplace. It is still a single-event public experience, backed by a multi-event database model.

---

# 2) Current stack

- **Next.js 15** (App Router) + **TypeScript**
- **Prisma** + **PostgreSQL**
- **Tailwind CSS v4**
- **Flutterwave** (Standard checkout) for payments
- **UploadThing** for admin image uploads (event banners + candidate photos)
- Simple in-app admin auth (HMAC-signed session cookie, `bcryptjs` password hash)

No third-party auth/CMS/queue system is required. Realtime infra is optional and should be avoided unless there is a strong reason.

---

# 3) Current project structure

```txt
src/
  app/
    (public)/        # home, categories, category/[slug], vote/[candidateId], payment/success, leaderboard
    admin/
      login/         # public login page
      (dashboard)/   # guarded admin shell
    api/payments/    # callback (browser return) + webhook (server-to-server)
  server/            # domain logic (server-only): admin-auth, event, categories, candidates,
                     # form-fields, voting, payments, leaderboard, reporting
  lib/               # db client, env, types, utils, action-state, reference
  validation/        # zod schemas
  components/        # ui primitives, admin components, public components
prisma/              # schema.prisma, migrations, seed.ts
```

---

# 4) Local setup

## Install dependencies
```bash
npm install
```

## Configure environment
Copy the example and fill it in:

```bash
cp .env.example .env
```

Core required variables:
- `DATABASE_URL`
- `SESSION_SECRET`
- `ADMIN_EMAIL`
- `ADMIN_PASSWORD`

Flutterwave required variables:
- `FLW_SECRET_KEY`
- `NEXT_PUBLIC_FLUTTERWAVE_PUBLIC_KEY`
- `FLUTTERWAVE_WEBHOOK_HASH`
- `NEXTAUTH_URL` or app base URL equivalent used by this codebase for callbacks/redirects

UploadThing required variables:
- `UPLOADTHING_TOKEN`

If env variable names in code differ slightly from this list, the codebase should be normalized so the README, `.env.example`, and runtime code all agree.

## Create the database schema
```bash
npm run db:migrate
```

## Seed the admin and baseline data
```bash
npm run db:seed
```

## Run locally
```bash
npm run dev
```

- Public site: `http://localhost:3000`
- Admin: `http://localhost:3000/admin`

---

# 5) Going live checklist

1. Add the correct production env variables.
2. Confirm Flutterwave checkout works in production.
3. Confirm Flutterwave webhook hits `api/payments/webhook` successfully.
4. Confirm uploaded images work in production.
5. Create the event, categories, candidates, and voter-field configuration.
6. Set the correct event to public/live.
7. Run a real end-to-end payment test before handoff.

---

# 6) Payment integrity rules

These rules are non-negotiable and should remain true after all polish passes:

- A **PENDING** `VoteTransaction` is created before checkout.
- Votes are **never** credited until a payment is verified server-side.
- Verified amount and currency must match the expected amount.
- Vote crediting must remain **idempotent** so callback/webhook retries cannot credit votes twice.
- UI refactors must not weaken the payment flow, webhook verification, or transaction audit trail.

---

# 7) Product problems we are now solving

The MVP works, but the product still has structural and UX issues that need a deliberate polish pass.

## Current issues

### Public-side issues
1. The public homepage currently depends too heavily on whatever the admin enters as event description/banner.
2. The homepage feels like a raw event record rather than a designed product landing page.
3. The category browsing and leaderboard experience works, but the public product still feels MVP rather than polished.
4. Some updates only appear after manual refresh, which makes the product feel less alive.

### Admin-side issues
1. The current admin information architecture is fragmented across separate pages for event, categories, candidates, and voter fields.
2. That structure mirrors the database more than the admin’s mental model.
3. The faculty admin should feel like they are **building one event**, not navigating four unrelated CRUD pages.
4. The app should support **multiple events over time** without becoming a public multi-event marketplace.

---

# 8) New polish roadmap — source of truth for the next build pass

This roadmap is the current implementation target. Claude must treat this section as the source of truth for the next refactor.

---

# PASS 1 — Data model and event architecture

## Goal
Refactor the product from a single immortal event record into a **multi-event database model with one public active event at a time**.

## Required outcomes

### 1. Support multiple events in the database
The schema and server logic should support storing multiple events.

Each event should own its own:
- event settings
- categories
- candidates
- voter-field config
- transactions
- results
- leaderboard data

### 2. Keep the public product as a one-event experience
Even after the schema supports many events, the public site should still feel like one active event product.

That means:
- homepage resolves to the current public event
- categories/leaderboard/payment pages resolve against the current public event
- old events do not appear publicly unless explicitly set active

### 3. Add event management in admin
Admin should be able to:
- create a new event
- view existing events
- switch which event is currently public/active
- edit an old event
- optionally duplicate an old event into a new one later if that is easy to support cleanly

### 4. Preserve current data
Existing event/category/candidate/payment data must survive the migration.
Do not break the current production data model during the refactor.

## Notes
This pass is about **architecture first**, not visual polish.

---

# PASS 2 — Admin IA redesign into an Event Builder

## Goal
Replace the current fragmented admin setup flow with a clearer **Event Builder** experience that mirrors the product hierarchy:

**Event → Categories → Candidates**

## Replace the current setup navigation with this structure

### Admin top-level navigation should become:
1. **Setup**
2. **Transactions**
3. **Results**

The old split between Event settings / Categories / Candidates / Voter fields should be collapsed into **Setup**.

## Setup page requirements

The Setup page should be one event-builder surface with expandable sections.

### Section A — Event basics
This section should allow editing:
- event title
- subtitle/tagline
- description
- banner / hero image
- vote price
- status (draft/live/closed)
- optional start date / end date
- which event is active publicly

### Section B — Voter fields
A clear section for configuring which voter fields are visible/required.

### Section C — Categories
Render categories as a structured list / accordion / tree.
Each category row should show:
- category name
- description
- candidate count
- active/archive state
- edit affordance
- expand/collapse affordance

### Section D — Candidates nested inside categories
When a category is expanded, it should reveal its candidates.
Inside each category section, the admin should be able to:
- see all candidates in that category
- add a candidate directly inside that category
- edit candidate details inline or in an expandable panel
- archive/delete candidate as appropriate

## Important UX rule
The admin should feel like they are setting up **one event object with nested parts**, not jumping between unrelated pages.

## Implementation preference
Do not rewrite working domain logic if it is not necessary.
Prefer reusing existing server actions / validation / repositories behind a better UI shell.

---

# PASS 3 — Public homepage redesign

## Goal
Turn the public homepage into a **designed landing page** instead of a plain rendering of event settings.

The homepage must still reflect the active event, but it should no longer depend entirely on the admin’s banner/description to look good.

## Required homepage structure

### 1. Hero section
A polished hero with:
- event title
- status badge
- subtitle/tagline
- concise description
- vote price chip
- primary CTA: start voting / browse categories
- secondary CTA: view leaderboard

The hero should look good **with or without** an uploaded event banner.
If there is no banner, use a designed fallback background or visual treatment.

### 2. How it works section
A short explanation of the voting flow, e.g.:
1. Browse categories
2. Pick a candidate
3. Pay and your vote is counted

### 3. Categories preview section
A grid/list of category cards that feels intentional and visually polished.

### 4. Leaderboard preview section
Show a preview of top candidates / current standings with a CTA to the full leaderboard.

### 5. Trust / info strip or footer section
Could include:
- vote price
- number of categories
- number of candidates
- payment provider / trust text
- event status

## Important content rule
Admin-controlled content should fill the homepage **inside a product-designed layout**, not define the entire layout itself.

---

# PASS 4 — Realtime-feeling UX without realtime complexity

## Goal
Make the product feel responsive and current without introducing unnecessary infrastructure.

## Requirements

### 1. Admin actions should feel instant
After creating/updating/archiving:
- event settings
- categories
- candidates
- voter fields

the UI should update immediately without the admin needing a manual browser refresh.

Use the simplest good solution:
- revalidation
- `router.refresh()`
- optimistic UI where appropriate
- local state updates where helpful

### 2. Public leaderboard should feel live
Add lightweight auto-refresh/polling for the public leaderboard page while an event is live.
Polling every 10–20 seconds is acceptable if implemented cleanly.

### 3. Avoid unnecessary complexity
Do **not** introduce websocket infrastructure or external realtime services in this pass unless there is a very strong technical reason.

---

# PASS 5 — Visual polish and consistency pass

## Goal
After the structural passes above are complete, tighten the visual quality of both admin and public experiences.

## Public polish targets
- cleaner spacing and hierarchy
- stronger empty states
- better card rhythm and typography
- consistent badge/button styles
- mobile-first layout quality
- candidate cards that feel more premium
- better homepage composition

## Admin polish targets
- clearer section grouping
- stronger visual hierarchy in the builder
- less clutter
- more obvious “save”, “edit”, “archive”, “delete” affordances
- better success/error/loading feedback

## Image handling polish
Image uploads should feel native and obvious:
- event banner upload should be smooth
- candidate image upload should be smooth
- uploaded images should preview cleanly
- old URL-input image UX should not remain in the main admin experience

---

# 9) Constraints for the next implementation pass

These are hard constraints unless explicitly changed.

## Do not break working systems
- Flutterwave payment flow must keep working.
- Payment callback/webhook integrity must remain intact.
- UploadThing uploads must keep working.
- Existing production data should be preserved.

## Avoid scope explosion
- Do not turn the product into a full public multi-event marketplace.
- Do not add unnecessary infra.
- Do not rewrite working modules just for the sake of rewriting.

## Prefer incremental refactor over destructive rebuild
The best implementation is the one that improves structure while keeping the working app stable.

---

# 10) Definition of done for this polish cycle

This polish cycle is complete when:

1. The database and app support multiple events internally.
2. Only one event is publicly active at a time.
3. The admin setup flow is consolidated into a clear event-builder experience.
4. The public homepage feels like a polished product landing page rather than a raw event record.
5. Admin changes reflect immediately without manual refresh.
6. Public leaderboard updates automatically on an interval while live.
7. Payments, uploads, and results still work end to end.

---

# 11) Implementation workflow for Claude

Claude should follow this workflow exactly.

## Step 1 — Read first
Before changing code, read this README fully and treat **Sections 8, 9, 10, and 11** as the implementation source of truth for the next polish cycle.

## Step 2 — Work in passes, not random edits
Claude should implement in this order:

1. **PASS 1 — Data model and event architecture**
2. **PASS 2 — Admin IA redesign into an Event Builder**
3. **PASS 3 — Public homepage redesign**
4. **PASS 4 — Realtime-feeling UX without realtime complexity**
5. **PASS 5 — Visual polish and consistency pass**

Claude should not skip straight to homepage cosmetics before the event architecture and admin structure are handled.

## Step 3 — Preserve working payment and upload flows
Before refactoring, identify all current payment and upload touchpoints and avoid breaking them.

## Step 4 — Produce a completion report at the end
When the pass is done, Claude should create/update a handoff report describing:
- what was changed in each pass
- any schema changes or migration notes
- any known limitations or unfinished areas
- any manual QA still required before production

The report should be written clearly enough that a human can review the finished work without diffing the entire repo.

---

# 12) Useful scripts

| Script | Purpose |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | `prisma generate` + production build (build-only, no DB) |
| `npm run db:migrate` | Create/apply a dev migration (local authoring) |
| `npm run db:deploy` | Apply committed migrations (`prisma migrate deploy`) — prod-safe |
| `npm run db:seed` | Seed admin + event + form fields (idempotent) |
| `npm run db:init` | `db:deploy` + `db:seed` — initialize a fresh DB |
| `npm run db:status` | Show which migrations are applied |
| `npm run db:push` | Push schema without a migration |
| `npm run typecheck` | `tsc --noEmit` |