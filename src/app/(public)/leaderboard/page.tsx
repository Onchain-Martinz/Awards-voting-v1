import { getActivePublicEvent } from "@/server/event/queries";
import {
  getStandings,
  resolveLeaderboardVisibility,
} from "@/server/leaderboard/queries";
import { EventStatusBadge } from "@/components/StatusBadge";
import { StandingsView } from "@/components/StandingsView";
import { AutoRefresh } from "@/components/public/AutoRefresh";
import { EmptyState } from "@/components/ui/primitives";

export const dynamic = "force-dynamic";
export const metadata = { title: "Leaderboard" };

export default async function LeaderboardPage() {
  const event = await getActivePublicEvent();

  if (!event) {
    return <EmptyState title="Results will be available later." />;
  }

  const visibility = resolveLeaderboardVisibility(
    event.status,
    event.showLeaderboardDuringVoting,
    event.showResultsAfterClose,
  );

  const isLive = event.status === "LIVE";

  const header = (
    <div className="mb-6 flex flex-wrap items-center gap-3">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">
        {event.status === "CLOSED" ? "Final results" : "Leaderboard"}
      </h1>
      <EventStatusBadge status={event.status} />
    </div>
  );

  if (!visibility.visible) {
    return (
      <div>
        {header}
        <EmptyState
          title={visibility.message ?? "Results are not available yet."}
        />
      </div>
    );
  }

  const standings = await getStandings(event.id);

  return (
    <div>
      {/* Live polling only while voting is open and standings are public. */}
      <AutoRefresh enabled={isLive} intervalMs={15000} />
      {header}

      <div className="mb-6 flex items-center gap-2 text-sm text-slate-500">
        {isLive ? (
          <>
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-green-500" />
            </span>
            <span>Live standings · updates automatically</span>
          </>
        ) : (
          <span>Final standings for this event.</span>
        )}
      </div>

      <StandingsView standings={standings} />
    </div>
  );
}
