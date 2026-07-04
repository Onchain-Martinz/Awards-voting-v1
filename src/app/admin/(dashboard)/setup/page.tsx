import { getCanonicalEvent } from "@/server/event/queries";
import { listCategories } from "@/server/categories/queries";
import { listCandidates } from "@/server/candidates/queries";
import { getFormFieldConfig } from "@/server/form-fields/queries";
import { FORM_FIELD_META } from "@/lib/types";
import { toDateTimeLocalValue } from "@/lib/utils";
import { EventStatusBadge } from "@/components/StatusBadge";
import { SetupSection } from "@/components/admin/SetupSection";
import { EventSettingsForm } from "@/components/admin/EventSettingsForm";
import { FormFieldsForm } from "@/components/admin/FormFieldsForm";
import {
  EventBuilderCategories,
  type BuilderCandidate,
} from "@/components/admin/EventBuilderCategories";

export const dynamic = "force-dynamic";
export const metadata = { title: "Setup" };

export default async function AdminSetupPage() {
  const event = await getCanonicalEvent();

  const [categories, candidates, config] = await Promise.all([
    listCategories(event.id),
    listCandidates(event.id),
    getFormFieldConfig(event.id),
  ]);

  // Group candidates under their category for the nested builder.
  const byCategory = new Map<string, BuilderCandidate[]>();
  for (const c of candidates) {
    const row: BuilderCandidate = {
      id: c.id,
      fullName: c.fullName,
      photoUrl: c.photoUrl,
      level: c.level,
      programme: c.programme,
      bio: c.bio,
      isActive: c.isActive,
      totalVotes: c.totalVotes,
      categoryId: c.categoryId,
      transactionCount: c._count.transactions,
    };
    const list = byCategory.get(c.categoryId);
    if (list) list.push(row);
    else byCategory.set(c.categoryId, [row]);
  }

  const builderCategories = categories.map((cat) => ({
    id: cat.id,
    name: cat.name,
    slug: cat.slug,
    description: cat.description,
    isActive: cat.isActive,
    sortOrder: cat.sortOrder,
    candidates: byCategory.get(cat.id) ?? [],
  }));

  return (
    <div>
      {/* Single-event context header — no switching, no publishing. */}
      <div className="mb-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-bold text-slate-900">{event.title}</h1>
          <EventStatusBadge status={event.status} />
        </div>
        <p className="mt-1 text-sm text-slate-500">
          This is your voting event. Set it up below, then open voting from the
          dashboard.
        </p>
      </div>

      <div className="space-y-4">
        <SetupSection
          title="Event settings"
          description="Title, tagline, banner, vote price, status and dates."
          defaultOpen
        >
          <EventSettingsForm
            eventId={event.id}
            event={{
              title: event.title,
              subtitle: event.subtitle ?? "",
              description: event.description ?? "",
              bannerImageUrl: event.bannerImageUrl ?? "",
              votePrice: event.votePrice,
              status: event.status,
              showLeaderboardDuringVoting: event.showLeaderboardDuringVoting,
              showResultsAfterClose: event.showResultsAfterClose,
              startAt: toDateTimeLocalValue(event.startAt),
              endAt: toDateTimeLocalValue(event.endAt),
            }}
          />
        </SetupSection>

        <SetupSection
          title="Categories & candidates"
          description="Build the Event → Category → Candidate hierarchy."
          defaultOpen
        >
          <EventBuilderCategories
            eventId={event.id}
            categories={builderCategories}
          />
        </SetupSection>

        <SetupSection
          title="Voter fields"
          description="Which details voters must provide when paying."
        >
          <FormFieldsForm
            eventId={event.id}
            fields={config.map((row) => ({
              fieldKey: row.fieldKey,
              label: FORM_FIELD_META[row.fieldKey].label,
              isVisible: row.isVisible,
              isRequired: row.isRequired,
            }))}
          />
        </SetupSection>
      </div>
    </div>
  );
}
