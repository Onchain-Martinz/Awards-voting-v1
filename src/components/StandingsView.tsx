import type { CategoryStanding } from "@/server/leaderboard/queries";
import { Card, EmptyState } from "@/components/ui/primitives";
import { formatMoney } from "@/lib/utils";
import { cn } from "@/lib/utils";

/**
 * Renders ranked candidates grouped by category. Shared by the public
 * leaderboard and the admin results page. When `votePrice` is provided a
 * revenue estimate is shown per category (admin view).
 */
export function StandingsView({
  standings,
  votePrice,
}: {
  standings: CategoryStanding[];
  votePrice?: number;
}) {
  if (standings.length === 0) {
    return <EmptyState title="No categories to rank yet." />;
  }

  return (
    <div className="space-y-6">
      {standings.map((category) => (
        <Card key={category.categoryId} className="p-0">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
            <h2 className="font-semibold text-slate-900">
              {category.categoryName}
            </h2>
            <p className="text-xs text-slate-500">
              {category.totalVotes} vote{category.totalVotes === 1 ? "" : "s"}
              {typeof votePrice === "number" &&
                ` · ${formatMoney(category.totalVotes * votePrice)} est.`}
            </p>
          </div>

          {category.candidates.length === 0 ? (
            <p className="px-5 py-6 text-sm text-slate-500">
              No candidates in this category yet.
            </p>
          ) : (
            <ol>
              {category.candidates.map((candidate, index) => (
                <li
                  key={candidate.id}
                  className="flex items-center gap-3 border-b border-slate-50 px-5 py-3 last:border-b-0"
                >
                  <span
                    className={cn(
                      "flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full text-xs font-bold",
                      index === 0
                        ? "bg-amber-100 text-amber-800"
                        : "bg-slate-100 text-slate-600",
                    )}
                  >
                    {index + 1}
                  </span>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={candidate.photoUrl || "/candidate-placeholder.svg"}
                    alt=""
                    className="h-9 w-9 flex-shrink-0 rounded-full object-cover ring-1 ring-slate-200"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-900">
                      {candidate.fullName}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {[candidate.programme, candidate.level]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <span className="text-sm font-bold text-slate-900">
                    {candidate.totalVotes}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </Card>
      ))}
    </div>
  );
}
