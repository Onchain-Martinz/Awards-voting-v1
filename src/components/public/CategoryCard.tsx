import Link from "next/link";

export function CategoryCard({
  name,
  slug,
  description,
  candidateCount,
}: {
  name: string;
  slug: string;
  description: string | null;
  candidateCount: number;
}) {
  return (
    <Link
      href={`/category/${slug}`}
      className="group flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-md"
    >
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-semibold text-slate-900 group-hover:text-brand-700">
          {name}
        </h3>
        <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500">
          {candidateCount}
        </span>
      </div>
      {description ? (
        <p className="mt-1.5 line-clamp-2 text-sm text-slate-500">
          {description}
        </p>
      ) : (
        <p className="mt-1.5 text-sm text-slate-400">
          {candidateCount} nominee{candidateCount === 1 ? "" : "s"}
        </p>
      )}
      <p className="mt-4 text-sm font-semibold text-brand-700">
        View nominees
        <span className="ml-1 inline-block transition-transform group-hover:translate-x-0.5">
          →
        </span>
      </p>
    </Link>
  );
}
