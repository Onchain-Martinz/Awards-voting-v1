import { getCanonicalEvent } from "@/server/event/queries";
import { getStandings } from "@/server/leaderboard/queries";
import { PageHeader } from "@/components/admin/PageHeader";
import { StandingsView } from "@/components/StandingsView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Results" };

export default async function AdminResultsPage() {
  const event = await getCanonicalEvent();
  const standings = await getStandings(event.id, { includeInactive: true });

  return (
    <div>
      <PageHeader
        title="Results"
        description="Internal standings by category, including hidden candidates. Revenue is estimated from credited votes."
      />
      <StandingsView standings={standings} votePrice={event.votePrice} />
    </div>
  );
}
