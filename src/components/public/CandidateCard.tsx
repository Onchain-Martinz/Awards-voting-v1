import Link from "next/link";
import { buttonClasses } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

export interface PublicCandidate {
  id: string;
  fullName: string;
  photoUrl: string | null;
  level: string | null;
  programme: string | null;
  bio: string | null;
  totalVotes: number;
}

const MEDAL: Record<number, string> = {
  1: "bg-amber-400 text-amber-950",
  2: "bg-slate-300 text-slate-800",
  3: "bg-orange-300 text-orange-950",
};

export function CandidateCard({
  candidate,
  votingOpen,
  showVotes,
  rank,
}: {
  candidate: PublicCandidate;
  votingOpen: boolean;
  showVotes?: boolean;
  rank?: number;
}) {
  const meta = [candidate.programme, candidate.level].filter(Boolean).join(" · ");

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md">
      <div className="relative aspect-square w-full bg-slate-100">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={candidate.photoUrl || "/candidate-placeholder.svg"}
          alt={candidate.fullName}
          className="h-full w-full object-cover"
        />
        {typeof rank === "number" && (
          <span
            className={cn(
              "absolute left-2 top-2 flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold shadow-sm",
              MEDAL[rank] ?? "bg-slate-900/80 text-white",
            )}
          >
            {rank}
          </span>
        )}
        {showVotes && (
          <span className="absolute bottom-2 right-2 rounded-full bg-slate-900/75 px-2.5 py-0.5 text-xs font-semibold text-white backdrop-blur">
            {candidate.totalVotes} vote{candidate.totalVotes === 1 ? "" : "s"}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-4">
        <h3 className="font-semibold leading-tight text-slate-900">
          {candidate.fullName}
        </h3>
        {meta && <p className="mt-1 text-xs text-slate-500">{meta}</p>}
        {candidate.bio && (
          <p className="mt-2 line-clamp-2 text-sm text-slate-600">
            {candidate.bio}
          </p>
        )}

        <div className="mt-4 flex-1" />
        <Link
          href={`/vote/${candidate.id}`}
          aria-disabled={!votingOpen}
          className={buttonClasses(
            votingOpen ? "primary" : "secondary",
            cn("w-full", !votingOpen && "pointer-events-none opacity-60"),
          )}
        >
          {votingOpen ? "Vote" : "Voting closed"}
        </Link>
      </div>
    </div>
  );
}
