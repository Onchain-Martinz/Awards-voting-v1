import Link from "next/link";
import { getActivePublicEvent } from "@/server/event/queries";
import { listPublicCategories } from "@/server/categories/queries";
import {
  getStandings,
  resolveLeaderboardVisibility,
} from "@/server/leaderboard/queries";
import { EventStatusBadge } from "@/components/StatusBadge";
import { CategoryCard } from "@/components/public/CategoryCard";
import { Badge, EmptyState } from "@/components/ui/primitives";
import { formatMoney, formatDateTime, cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const event = await getActivePublicEvent();

  if (!event) {
    return (
      <EmptyState
        title="Voting is not set up yet"
        description="Please check back soon — the awards event will appear here once it's ready."
      />
    );
  }

  const categories = await listPublicCategories(event.id);
  const totalCandidates = categories.reduce(
    (sum, c) => sum + c._count.candidates,
    0,
  );
  const votingOpen = event.status === "LIVE";
  const leaderboard = resolveLeaderboardVisibility(
    event.status,
    event.showLeaderboardDuringVoting,
    event.showResultsAfterClose,
  );

  // Top standings for the homepage preview (only when the leaderboard is public).
  const topCandidates = leaderboard.visible
    ? (await getStandings(event.id))
        .flatMap((cat) =>
          cat.candidates.map((c) => ({
            ...c,
            categoryName: cat.categoryName,
          })),
        )
        .sort((a, b) => b.totalVotes - a.totalVotes)
        .slice(0, 5)
    : [];

  return (
    <div className="space-y-12 sm:space-y-16">
      {/* ── Hero ───────────────────────────────────────────────── */}
      <section className="relative overflow-hidden rounded-3xl">
        {event.bannerImageUrl ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={event.bannerImageUrl}
              alt=""
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-linear-to-tr from-brand-900/90 via-brand-800/80 to-brand-700/70" />
          </>
        ) : (
          <div className="hero-fallback absolute inset-0" />
        )}

        <div className="relative px-6 py-12 sm:px-10 sm:py-16">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <EventStatusBadge status={event.status} />
              <Badge tone="onHero">{formatMoney(event.votePrice)} / vote</Badge>
            </div>

            <h1 className="mt-4 text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-5xl">
              {event.title}
            </h1>

            {event.subtitle && (
              <p className="mt-3 text-lg font-medium text-brand-100 sm:text-xl">
                {event.subtitle}
              </p>
            )}

            {event.description && (
              <p className="mt-4 max-w-xl text-sm leading-relaxed text-white/80 sm:text-base">
                {event.description}
              </p>
            )}

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link
                href="/categories"
                className="inline-flex items-center justify-center rounded-lg bg-white px-6 py-3 text-sm font-semibold text-brand-700 shadow-sm transition-colors hover:bg-brand-50 sm:w-auto"
              >
                {votingOpen ? "Start voting →" : "Browse categories →"}
              </Link>
              {leaderboard.visible && (
                <Link
                  href="/leaderboard"
                  className="inline-flex items-center justify-center rounded-lg border border-white/30 bg-white/10 px-6 py-3 text-sm font-semibold text-white backdrop-blur transition-colors hover:bg-white/20 sm:w-auto"
                >
                  View leaderboard
                </Link>
              )}
            </div>

            {!votingOpen && (
              <p className="mt-4 text-sm font-medium text-white/80">
                {event.status === "CLOSED"
                  ? "Voting for this event is now closed."
                  : "Voting hasn't opened yet — check back soon."}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* ── Trust / info strip ─────────────────────────────────── */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <InfoTile label="Categories" value={String(categories.length)} />
        <InfoTile label="Candidates" value={String(totalCandidates)} />
        <InfoTile label="Price / vote" value={formatMoney(event.votePrice)} />
        <InfoTile
          label={event.status === "CLOSED" ? "Status" : event.endAt ? "Closes" : "Status"}
          value={
            event.status === "LIVE" && event.endAt
              ? formatDateTime(event.endAt)
              : event.status === "LIVE"
                ? "Open now"
                : event.status === "CLOSED"
                  ? "Closed"
                  : "Opening soon"
          }
        />
      </section>

      {/* ── How it works ───────────────────────────────────────── */}
      <section>
        <SectionHeading
          title="How voting works"
          subtitle="Three quick steps — your vote counts the moment your payment is confirmed."
        />
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          {[
            {
              n: 1,
              title: "Browse categories",
              body: "Explore the award categories and see who's nominated.",
            },
            {
              n: 2,
              title: "Pick a candidate",
              body: "Choose your favourite and decide how many votes to buy.",
            },
            {
              n: 3,
              title: "Pay & it's counted",
              body: `Pay securely via Flutterwave (${formatMoney(event.votePrice)}/vote). Votes are credited after confirmation.`,
            },
          ].map((step) => (
            <div
              key={step.n}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white">
                {step.n}
              </div>
              <h3 className="mt-3 font-semibold text-slate-900">{step.title}</h3>
              <p className="mt-1 text-sm text-slate-600">{step.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── Categories preview ─────────────────────────────────── */}
      <section>
        <div className="flex items-end justify-between gap-3">
          <SectionHeading
            title="Award categories"
            subtitle="Tap a category to see the nominees."
          />
          {categories.length > 0 && (
            <Link
              href="/categories"
              className="shrink-0 text-sm font-semibold text-brand-700 hover:underline"
            >
              View all →
            </Link>
          )}
        </div>

        <div className="mt-6">
          {categories.length === 0 ? (
            <EmptyState
              title="Categories are on their way"
              description="The organisers are still setting up the award categories. Check back shortly."
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {categories.slice(0, 6).map((c) => (
                <CategoryCard
                  key={c.id}
                  name={c.name}
                  slug={c.slug}
                  description={c.description}
                  candidateCount={c._count.candidates}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ── Leaderboard preview ────────────────────────────────── */}
      {topCandidates.length > 0 && (
        <section>
          <div className="flex items-end justify-between gap-3">
            <SectionHeading
              title={event.status === "CLOSED" ? "Final leaders" : "Current leaders"}
              subtitle="Top candidates across all categories right now."
            />
            <Link
              href="/leaderboard"
              className="shrink-0 text-sm font-semibold text-brand-700 hover:underline"
            >
              Full leaderboard →
            </Link>
          </div>

          <div className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <ol className="divide-y divide-slate-100">
              {topCandidates.map((c, i) => (
                <li key={c.id} className="flex items-center gap-4 px-4 py-3 sm:px-5">
                  <RankMedal rank={i + 1} />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={c.photoUrl || "/candidate-placeholder.svg"}
                    alt=""
                    className="h-11 w-11 shrink-0 rounded-full object-cover ring-1 ring-slate-200"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-slate-900">
                      {c.fullName}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {c.categoryName}
                    </p>
                  </div>
                  <span className="shrink-0 text-sm font-bold tabular-nums text-slate-900">
                    {c.totalVotes}
                    <span className="ml-1 text-xs font-medium text-slate-400">
                      vote{c.totalVotes === 1 ? "" : "s"}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </section>
      )}

    </div>
  );
}

function SectionHeading({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) {
  return (
    <div>
      <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
        {title}
      </h2>
      {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
    </div>
  );
}

function InfoTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white px-4 py-4 text-center shadow-sm">
      <p className="text-base font-bold text-slate-900 sm:text-lg">{value}</p>
      <p className="mt-0.5 text-xs font-medium uppercase tracking-wide text-slate-500">
        {label}
      </p>
    </div>
  );
}

function RankMedal({ rank }: { rank: number }) {
  const styles: Record<number, string> = {
    1: "bg-amber-100 text-amber-800",
    2: "bg-slate-200 text-slate-700",
    3: "bg-orange-100 text-orange-800",
  };
  return (
    <span
      className={cn(
        "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold",
        styles[rank] ?? "bg-slate-100 text-slate-500",
      )}
    >
      {rank}
    </span>
  );
}
