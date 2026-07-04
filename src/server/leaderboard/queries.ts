import "server-only";
import type { EventStatus } from "@/lib/types";
import { prisma } from "@/lib/db";

export interface StandingCandidate {
  id: string;
  fullName: string;
  photoUrl: string | null;
  level: string | null;
  programme: string | null;
  totalVotes: number;
}

export interface CategoryStanding {
  categoryId: string;
  categoryName: string;
  candidates: StandingCandidate[];
  totalVotes: number;
}

/**
 * Ranking data grouped by category, candidates sorted by totalVotes desc
 * (PRD 14.8). `includeInactive` is used by the admin results view.
 */
export async function getStandings(
  eventId: string,
  { includeInactive = false }: { includeInactive?: boolean } = {},
): Promise<CategoryStanding[]> {
  const categories = await prisma.category.findMany({
    where: { eventId, ...(includeInactive ? {} : { isActive: true }) },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    include: {
      candidates: {
        where: includeInactive ? {} : { isActive: true },
        orderBy: [{ totalVotes: "desc" }, { fullName: "asc" }],
        select: {
          id: true,
          fullName: true,
          photoUrl: true,
          level: true,
          programme: true,
          totalVotes: true,
        },
      },
    },
  });

  return categories.map((category) => ({
    categoryId: category.id,
    categoryName: category.name,
    candidates: category.candidates,
    totalVotes: category.candidates.reduce((sum, c) => sum + c.totalVotes, 0),
  }));
}

export interface LeaderboardVisibility {
  visible: boolean;
  message?: string;
}

/**
 * Decides whether the public leaderboard should be shown, based on event
 * status and the admin's visibility toggles (PRD 9.6 / 16.6).
 */
export function resolveLeaderboardVisibility(
  status: EventStatus,
  showLeaderboardDuringVoting: boolean,
  showResultsAfterClose: boolean,
): LeaderboardVisibility {
  if (status === "LIVE" && showLeaderboardDuringVoting) return { visible: true };
  if (status === "CLOSED" && showResultsAfterClose) return { visible: true };
  return {
    visible: false,
    message:
      status === "CLOSED"
        ? "Final results will be published soon."
        : "Results will be available later.",
  };
}
