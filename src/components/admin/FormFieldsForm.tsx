"use client";

import { useActionState, useState } from "react";
import { updateFormFieldsAction } from "@/server/form-fields/actions";
import { initialActionState } from "@/lib/action-state";
import { Card, Alert } from "@/components/ui/primitives";
import { SubmitButton } from "@/components/ui/SubmitButton";

export interface FieldConfigRow {
  fieldKey: string;
  label: string;
  isVisible: boolean;
  isRequired: boolean;
}

export function FormFieldsForm({
  eventId,
  fields,
}: {
  eventId: string;
  fields: FieldConfigRow[];
}) {
  const [state, action] = useActionState(
    updateFormFieldsAction,
    initialActionState,
  );
  const [rows, setRows] = useState(fields);

  function setRow(key: string, patch: Partial<FieldConfigRow>) {
    setRows((prev) =>
      prev.map((r) => {
        if (r.fieldKey !== key) return r;
        const next = { ...r, ...patch };
        // A hidden field can never be required.
        if (!next.isVisible) next.isRequired = false;
        return next;
      }),
    );
  }

  return (
    <form action={action} className="space-y-6">
      {/* The event whose voter fields are being edited. */}
      <input type="hidden" name="eventId" value={eventId} />
      {state.message && (
        <Alert variant={state.ok ? "success" : "error"}>{state.message}</Alert>
      )}

      <Card className="p-0">
        <div className="grid grid-cols-[1fr_auto_auto] items-center gap-4 border-b border-slate-200 px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
          <span>Voter field</span>
          <span className="w-20 text-center">Visible</span>
          <span className="w-20 text-center">Required</span>
        </div>
        {rows.map((row) => (
          <div
            key={row.fieldKey}
            className="grid grid-cols-[1fr_auto_auto] items-center gap-4 border-b border-slate-100 px-5 py-3 last:border-b-0"
          >
            <span className="text-sm font-medium text-slate-800">
              {row.label}
            </span>
            <label className="flex w-20 justify-center">
              <input
                type="checkbox"
                name={`visible_${row.fieldKey}`}
                checked={row.isVisible}
                onChange={(e) =>
                  setRow(row.fieldKey, { isVisible: e.target.checked })
                }
                className="h-4 w-4 rounded border-slate-300"
              />
            </label>
            <label className="flex w-20 justify-center">
              <input
                type="checkbox"
                name={`required_${row.fieldKey}`}
                checked={row.isRequired}
                disabled={!row.isVisible}
                onChange={(e) =>
                  setRow(row.fieldKey, { isRequired: e.target.checked })
                }
                className="h-4 w-4 rounded border-slate-300 disabled:opacity-40"
              />
            </label>
          </div>
        ))}
      </Card>

      <p className="text-xs text-slate-500">
        Hidden fields never appear on the public vote form. A field must be
        visible before it can be required.
      </p>

      <div className="flex justify-end">
        <SubmitButton pendingText="Saving…">Save voter fields</SubmitButton>
      </div>
    </form>
  );
}
