"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import type { ActionState } from "@/lib/action-state";
import { initialActionState } from "@/lib/action-state";
import {
  Field,
  Input,
  Textarea,
  Select,
  Alert,
} from "@/components/ui/primitives";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { ImageUpload } from "./ImageUpload";

export interface CandidateFormValues {
  id?: string;
  categoryId?: string;
  fullName?: string;
  photoUrl?: string;
  level?: string;
  programme?: string;
  bio?: string;
  isActive?: boolean;
}

type Action = (prev: ActionState, formData: FormData) => Promise<ActionState>;

export function CandidateForm({
  action,
  categories,
  eventId,
  lockedCategory,
  initial,
  submitLabel,
  resetOnSuccess = false,
  onSaved,
}: {
  action: Action;
  categories: { id: string; name: string }[];
  /** Selected event id — sent with create so the candidate lands on it. */
  eventId?: string;
  /**
   * When set, the candidate is being added/edited inside a known category: the
   * category picker is replaced by a fixed label + hidden input, so the
   * Event → Category → Candidate hierarchy stays unambiguous.
   */
  lockedCategory?: { id: string; name: string };
  initial?: CandidateFormValues;
  submitLabel: string;
  resetOnSuccess?: boolean;
  onSaved?: () => void;
}) {
  const [state, formAction] = useActionState(action, initialActionState);
  const formRef = useRef<HTMLFormElement>(null);
  // Bumped after a successful create to remount ImageUpload (its URL lives in
  // React state, which form.reset() does not clear — otherwise the next
  // candidate would inherit the previous photo).
  const [uploaderKey, setUploaderKey] = useState(0);
  const err = state.fieldErrors;

  useEffect(() => {
    if (state.ok) {
      if (resetOnSuccess) {
        formRef.current?.reset();
        setUploaderKey((k) => k + 1);
      }
      onSaved?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  return (
    <form ref={formRef} action={formAction} className="space-y-4">
      {state.message && (
        <Alert variant={state.ok ? "success" : "error"}>{state.message}</Alert>
      )}
      {initial?.id && <input type="hidden" name="id" value={initial.id} />}
      {eventId && <input type="hidden" name="eventId" value={eventId} />}

      <div className="grid gap-4 sm:grid-cols-2">
        {lockedCategory ? (
          <Field label="Category">
            <input type="hidden" name="categoryId" value={lockedCategory.id} />
            <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
              {lockedCategory.name}
            </div>
          </Field>
        ) : (
          <Field label="Category" required error={err?.categoryId}>
            <Select
              name="categoryId"
              defaultValue={initial?.categoryId ?? ""}
              required
            >
              <option value="" disabled>
                Choose a category…
              </option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="Full name" required error={err?.fullName}>
          <Input name="fullName" defaultValue={initial?.fullName} required />
        </Field>
      </div>

      <ImageUpload
        key={uploaderKey}
        name="photoUrl"
        label="Candidate photo"
        defaultValue={initial?.photoUrl}
        aspect="square"
        hint="Optional. A clear headshot works best."
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Level" error={err?.level}>
          <Input name="level" defaultValue={initial?.level} placeholder="e.g. 300" />
        </Field>
        <Field label="Programme / department" error={err?.programme}>
          <Input
            name="programme"
            defaultValue={initial?.programme}
            placeholder="e.g. Psychology"
          />
        </Field>
      </div>

      <Field label="Short bio / tagline" error={err?.bio}>
        <Textarea name="bio" defaultValue={initial?.bio} />
      </Field>

      <label className="flex items-center gap-3 text-sm text-slate-700">
        <input
          type="checkbox"
          name="isActive"
          defaultChecked={initial?.isActive ?? true}
          className="h-4 w-4 rounded border-slate-300"
        />
        Active (votable by the public)
      </label>

      <div className="flex justify-end">
        <SubmitButton pendingText="Saving…">{submitLabel}</SubmitButton>
      </div>
    </form>
  );
}
