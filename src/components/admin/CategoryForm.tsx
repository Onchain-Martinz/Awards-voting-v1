"use client";

import { useActionState, useEffect, useRef } from "react";
import type { ActionState } from "@/lib/action-state";
import { initialActionState } from "@/lib/action-state";
import { Field, Input, Textarea, Alert } from "@/components/ui/primitives";
import { SubmitButton } from "@/components/ui/SubmitButton";

export interface CategoryFormValues {
  id?: string;
  name?: string;
  slug?: string;
  description?: string;
  isActive?: boolean;
  sortOrder?: number;
}

type Action = (prev: ActionState, formData: FormData) => Promise<ActionState>;

export function CategoryForm({
  action,
  eventId,
  initial,
  submitLabel,
  resetOnSuccess = false,
  onSaved,
}: {
  action: Action;
  /** Selected event id — sent with create so the category lands on it. */
  eventId?: string;
  initial?: CategoryFormValues;
  submitLabel: string;
  resetOnSuccess?: boolean;
  onSaved?: () => void;
}) {
  const [state, formAction] = useActionState(action, initialActionState);
  const formRef = useRef<HTMLFormElement>(null);
  const err = state.fieldErrors;

  useEffect(() => {
    if (state.ok) {
      if (resetOnSuccess) formRef.current?.reset();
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
        <Field label="Name" required error={err?.name}>
          <Input name="name" defaultValue={initial?.name} required />
        </Field>
        <Field
          label="Slug"
          hint="Leave blank to auto-generate from the name."
          error={err?.slug}
        >
          <Input name="slug" defaultValue={initial?.slug} placeholder="auto" />
        </Field>
      </div>

      <Field label="Description" error={err?.description}>
        <Textarea name="description" defaultValue={initial?.description} />
      </Field>

      <div className="grid items-end gap-4 sm:grid-cols-2">
        <Field label="Sort order" hint="Lower numbers appear first." error={err?.sortOrder}>
          <Input
            name="sortOrder"
            type="number"
            min={0}
            step={1}
            defaultValue={initial?.sortOrder ?? 0}
          />
        </Field>
        <label className="flex items-center gap-3 pb-2 text-sm text-slate-700">
          <input
            type="checkbox"
            name="isActive"
            defaultChecked={initial?.isActive ?? true}
            className="h-4 w-4 rounded border-slate-300"
          />
          Active (visible to voters)
        </label>
      </div>

      <div className="flex justify-end">
        <SubmitButton pendingText="Saving…">{submitLabel}</SubmitButton>
      </div>
    </form>
  );
}
