"use client";

import { useState } from "react";
import {
  createCategoryAction,
  updateCategoryAction,
  deleteCategoryAction,
} from "@/server/categories/actions";
import {
  createCandidateAction,
  updateCandidateAction,
  deleteCandidateAction,
} from "@/server/candidates/actions";
import { CategoryForm } from "./CategoryForm";
import { CandidateForm } from "./CandidateForm";
import { buttonClasses, EmptyState } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

export interface BuilderCandidate {
  id: string;
  fullName: string;
  photoUrl: string | null;
  level: string | null;
  programme: string | null;
  bio: string | null;
  isActive: boolean;
  totalVotes: number;
  categoryId: string;
  transactionCount: number;
}

export interface BuilderCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  isActive: boolean;
  sortOrder: number;
  candidates: BuilderCandidate[];
}

/**
 * The Event → Category → Candidate builder. Categories are an accordion; each
 * expands to reveal and manage its own candidates. Reuses the existing
 * category/candidate forms + server actions — only the presentation is new.
 */
export function EventBuilderCategories({
  eventId,
  categories,
}: {
  eventId: string;
  categories: BuilderCategory[];
}) {
  const allCategories = categories.map((c) => ({ id: c.id, name: c.name }));
  const [showNewCategory, setShowNewCategory] = useState(
    categories.length === 0,
  );
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(
    null,
  );
  const [addingIn, setAddingIn] = useState<Set<string>>(new Set());
  const [editingCandidateId, setEditingCandidateId] = useState<string | null>(
    null,
  );

  function toggle(set: Set<string>, id: string) {
    const next = new Set(set);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-500">
          {categories.length} categor{categories.length === 1 ? "y" : "ies"} in
          this event
        </p>
        <button
          type="button"
          onClick={() => setShowNewCategory((v) => !v)}
          className={buttonClasses("secondary")}
        >
          {showNewCategory ? "Hide" : "New category"}
        </button>
      </div>

      {showNewCategory && (
        <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-4">
          <CategoryForm
            action={createCategoryAction}
            eventId={eventId}
            submitLabel="Create category"
            resetOnSuccess
          />
        </div>
      )}

      {categories.length === 0 ? (
        <EmptyState
          title="No categories yet"
          description="Create your first award category, then add its candidates."
        />
      ) : (
        <div className="space-y-3">
          {categories.map((category) => {
            const isOpen = expanded.has(category.id);
            const isEditing = editingCategoryId === category.id;
            const isAdding = addingIn.has(category.id);
            return (
              <div
                key={category.id}
                className="overflow-hidden rounded-lg border border-slate-200"
              >
                {/* Category header row */}
                <div className="flex flex-wrap items-start justify-between gap-3 bg-white px-4 py-3">
                  <button
                    type="button"
                    onClick={() =>
                      setExpanded((s) => toggle(s, category.id))
                    }
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    aria-expanded={isOpen}
                  >
                    <span
                      className={cn(
                        "text-slate-400 transition-transform",
                        isOpen && "rotate-90",
                      )}
                      aria-hidden
                    >
                      ▸
                    </span>
                    <span className="min-w-0">
                      <span className="flex items-center gap-2">
                        <span className="font-semibold text-slate-900">
                          {category.name}
                        </span>
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-xs font-medium",
                            category.isActive
                              ? "bg-green-100 text-green-800"
                              : "bg-slate-100 text-slate-600",
                          )}
                        >
                          {category.isActive ? "Active" : "Hidden"}
                        </span>
                      </span>
                      <span className="mt-0.5 block text-xs text-slate-500">
                        /{category.slug} · {category.candidates.length}{" "}
                        candidate{category.candidates.length === 1 ? "" : "s"}
                        {category.description
                          ? ` · ${category.description}`
                          : ""}
                      </span>
                    </span>
                  </button>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setEditingCategoryId((id) =>
                          id === category.id ? null : category.id,
                        )
                      }
                      className={buttonClasses("secondary")}
                    >
                      {isEditing ? "Close" : "Edit"}
                    </button>
                    <form action={deleteCategoryAction}>
                      <input type="hidden" name="id" value={category.id} />
                      <button
                        type="submit"
                        className={buttonClasses("danger")}
                        title={
                          category.candidates.length > 0
                            ? "Has candidates — will be archived (hidden) instead of deleted."
                            : "Delete category"
                        }
                      >
                        {category.candidates.length > 0 ? "Archive" : "Delete"}
                      </button>
                    </form>
                  </div>
                </div>

                {/* Inline category edit */}
                {isEditing && (
                  <div className="border-t border-slate-100 bg-white px-4 py-4">
                    <CategoryForm
                      action={updateCategoryAction}
                      submitLabel="Save changes"
                      initial={{
                        id: category.id,
                        name: category.name,
                        slug: category.slug,
                        description: category.description ?? "",
                        isActive: category.isActive,
                        sortOrder: category.sortOrder,
                      }}
                      onSaved={() => setEditingCategoryId(null)}
                    />
                  </div>
                )}

                {/* Nested candidates — indented with a connector rail so the
                    Event → Category → Candidate hierarchy reads at a glance. */}
                {isOpen && (
                  <div className="space-y-3 border-t border-slate-100 bg-slate-50/60 px-4 py-4 pl-5 sm:pl-8">
                    <div className="flex items-center justify-between">
                      <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                        <span className="text-brand-300" aria-hidden>
                          └
                        </span>
                        Candidates in {category.name}
                      </h4>
                      <button
                        type="button"
                        onClick={() =>
                          setAddingIn((s) => toggle(s, category.id))
                        }
                        className={buttonClasses("primary", "px-3 py-1.5")}
                      >
                        {isAdding ? "Cancel" : "Add candidate"}
                      </button>
                    </div>

                    {isAdding && (
                      <div className="rounded-lg border border-slate-200 bg-white p-4">
                        <CandidateForm
                          action={createCandidateAction}
                          categories={allCategories}
                          eventId={eventId}
                          lockedCategory={{
                            id: category.id,
                            name: category.name,
                          }}
                          submitLabel="Add candidate"
                          resetOnSuccess
                        />
                      </div>
                    )}

                    {category.candidates.length === 0 ? (
                      <p className="border-l-2 border-brand-100 py-2 pl-4 text-sm text-slate-500">
                        No candidates in this category yet.
                      </p>
                    ) : (
                      <div className="space-y-2 border-l-2 border-brand-100 pl-4">
                        {category.candidates.map((candidate) => (
                          <div
                            key={candidate.id}
                            className="rounded-lg border border-slate-200 bg-white p-3"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="flex min-w-0 gap-3">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={
                                    candidate.photoUrl ||
                                    "/candidate-placeholder.svg"
                                  }
                                  alt=""
                                  className="h-12 w-12 shrink-0 rounded-md object-cover ring-1 ring-slate-200"
                                />
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <p className="font-medium text-slate-900">
                                      {candidate.fullName}
                                    </p>
                                    <span
                                      className={cn(
                                        "rounded-full px-2 py-0.5 text-xs font-medium",
                                        candidate.isActive
                                          ? "bg-green-100 text-green-800"
                                          : "bg-slate-100 text-slate-600",
                                      )}
                                    >
                                      {candidate.isActive ? "Active" : "Hidden"}
                                    </span>
                                  </div>
                                  <p className="mt-0.5 text-xs text-slate-500">
                                    {[candidate.programme, candidate.level]
                                      .filter(Boolean)
                                      .join(" · ")}
                                    {candidate.programme || candidate.level
                                      ? " · "
                                      : ""}
                                    {candidate.totalVotes} vote
                                    {candidate.totalVotes === 1 ? "" : "s"}
                                  </p>
                                </div>
                              </div>
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditingCandidateId((id) =>
                                      id === candidate.id ? null : candidate.id,
                                    )
                                  }
                                  className={buttonClasses(
                                    "secondary",
                                    "px-3 py-1.5",
                                  )}
                                >
                                  {editingCandidateId === candidate.id
                                    ? "Close"
                                    : "Edit"}
                                </button>
                                <form action={deleteCandidateAction}>
                                  <input
                                    type="hidden"
                                    name="id"
                                    value={candidate.id}
                                  />
                                  <button
                                    type="submit"
                                    className={buttonClasses(
                                      "danger",
                                      "px-3 py-1.5",
                                    )}
                                    title={
                                      candidate.transactionCount > 0
                                        ? "Has payment records — will be archived (hidden) instead of deleted."
                                        : "Delete candidate"
                                    }
                                  >
                                    {candidate.transactionCount > 0
                                      ? "Archive"
                                      : "Delete"}
                                  </button>
                                </form>
                              </div>
                            </div>

                            {editingCandidateId === candidate.id && (
                              <div className="mt-3 border-t border-slate-100 pt-3">
                                <CandidateForm
                                  action={updateCandidateAction}
                                  categories={allCategories}
                                  submitLabel="Save changes"
                                  initial={{
                                    id: candidate.id,
                                    categoryId: candidate.categoryId,
                                    fullName: candidate.fullName,
                                    photoUrl: candidate.photoUrl ?? "",
                                    level: candidate.level ?? "",
                                    programme: candidate.programme ?? "",
                                    bio: candidate.bio ?? "",
                                    isActive: candidate.isActive,
                                  }}
                                  onSaved={() => setEditingCandidateId(null)}
                                />
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
