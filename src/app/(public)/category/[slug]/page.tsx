import Link from "next/link";
import { notFound } from "next/navigation";
import { getActivePublicEvent } from "@/server/event/queries";
import { getCategoryBySlug } from "@/server/categories/queries";
import { listPublicCandidates } from "@/server/candidates/queries";
import { CandidateCard } from "@/components/public/CandidateCard";
import { Alert, EmptyState } from "@/components/ui/primitives";

export const dynamic = "force-dynamic";

export default async function CategoryDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const event = await getActivePublicEvent();
  if (!event) notFound();

  const category = await getCategoryBySlug(event.id, slug);
  if (!category) notFound();

  const candidates = await listPublicCandidates(category.id);
  const votingOpen = event.status === "LIVE";
  const showVotes =
    (event.status === "LIVE" && event.showLeaderboardDuringVoting) ||
    (event.status === "CLOSED" && event.showResultsAfterClose);

  return (
    <div>
      <Link
        href="/categories"
        className="text-sm font-medium text-brand-700 hover:underline"
      >
        ← All categories
      </Link>

      <div className="mt-3 mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          {category.name}
        </h1>
        {category.description && (
          <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
            {category.description}
          </p>
        )}
        <p className="mt-2 text-xs font-medium text-slate-400">
          {candidates.length} nominee{candidates.length === 1 ? "" : "s"}
        </p>
      </div>

      {!votingOpen && (
        <div className="mb-6">
          <Alert variant="warning">
            {event.status === "CLOSED"
              ? "Voting for this event is now closed."
              : "Voting hasn't opened yet — check back soon."}
          </Alert>
        </div>
      )}

      {candidates.length === 0 ? (
        <EmptyState
          title="No nominees yet"
          description="Candidates for this category haven't been added yet. Please check back soon."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {candidates.map((candidate, i) => (
            <CandidateCard
              key={candidate.id}
              candidate={candidate}
              votingOpen={votingOpen}
              showVotes={showVotes}
              rank={showVotes ? i + 1 : undefined}
            />
          ))}
        </div>
      )}
    </div>
  );
}
