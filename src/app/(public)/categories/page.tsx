import { getActivePublicEvent } from "@/server/event/queries";
import { listPublicCategories } from "@/server/categories/queries";
import { CategoryCard } from "@/components/public/CategoryCard";
import { EmptyState } from "@/components/ui/primitives";

export const dynamic = "force-dynamic";
export const metadata = { title: "Categories" };

export default async function CategoriesPage() {
  const event = await getActivePublicEvent();
  const categories = event ? await listPublicCategories(event.id) : [];

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Award categories
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Choose a category to see its nominees and cast your vote.
        </p>
      </div>

      {categories.length === 0 ? (
        <EmptyState
          title="Categories are on their way"
          description="The organisers are still setting up the award categories. Check back shortly."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((c) => (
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
  );
}
