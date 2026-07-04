import Link from "next/link";
import { notFound } from "next/navigation";
import { getVotableCandidate } from "@/server/candidates/queries";
import { getPublicVoteFields } from "@/server/form-fields/queries";
import { Card, Alert, Badge } from "@/components/ui/primitives";
import { EventStatusBadge } from "@/components/StatusBadge";
import { VoteForm } from "@/components/public/VoteForm";
import { formatMoney } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function VotePage({
  params,
}: {
  params: Promise<{ candidateId: string }>;
}) {
  const { candidateId } = await params;
  const candidate = await getVotableCandidate(candidateId);
  if (!candidate) notFound();

  const event = candidate.event;
  const votingOpen = event.status === "LIVE";
  const fields = await getPublicVoteFields(event.id);
  const meta = [candidate.programme, candidate.level].filter(Boolean).join(" · ");

  return (
    <div className="mx-auto max-w-3xl">
      <Link
        href={`/category/${candidate.category.slug}`}
        className="text-sm font-medium text-brand-700 hover:underline"
      >
        ← Back to {candidate.category.name}
      </Link>

      <div className="mt-4 grid gap-6 md:grid-cols-2">
        {/* Candidate summary */}
        <div>
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={candidate.photoUrl || "/candidate-placeholder.svg"}
              alt={candidate.fullName}
              className="aspect-square w-full object-cover"
            />
            <div className="p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-brand-700">
                {candidate.category.name}
              </p>
              <h1 className="mt-1 text-xl font-bold text-slate-900">
                {candidate.fullName}
              </h1>
              {meta && <p className="mt-0.5 text-sm text-slate-500">{meta}</p>}
              {candidate.bio && (
                <p className="mt-3 text-sm leading-relaxed text-slate-600">
                  {candidate.bio}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Vote form */}
        <Card className="h-fit">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Vote for {candidate.fullName.split(" ")[0]}
            </h2>
            <EventStatusBadge status={event.status} />
          </div>
          <div className="mt-2">
            <Badge tone="brand">{formatMoney(event.votePrice)} per vote</Badge>
          </div>

          <div className="mt-4">
            {votingOpen ? (
              <VoteForm
                candidateId={candidate.id}
                votePrice={event.votePrice}
                votingOpen={votingOpen}
                fields={fields.map((f) => ({
                  key: f.meta.key,
                  label: f.meta.label,
                  inputType: f.meta.inputType,
                  placeholder: f.meta.placeholder,
                  isRequired: f.isRequired,
                }))}
              />
            ) : (
              <Alert variant="warning">
                {event.status === "CLOSED"
                  ? "Voting for this event is currently closed."
                  : "Voting hasn't opened yet. Please check back soon."}
              </Alert>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
