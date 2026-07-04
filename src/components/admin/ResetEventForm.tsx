"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { resetEventAction } from "@/server/event/actions";
import { initialActionState } from "@/lib/action-state";
import { Field, Input, Alert } from "@/components/ui/primitives";
import { SubmitButton } from "@/components/ui/SubmitButton";

export function ResetEventForm() {
  const [state, action] = useActionState(resetEventAction, initialActionState);
  const [confirmed, setConfirmed] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) {
      formRef.current?.reset();
      setConfirmed(false);
    }
  }, [state]);

  return (
    <form ref={formRef} action={action} className="space-y-4">
      <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        <p className="font-semibold">This starts a brand-new event.</p>
        <p className="mt-1">
          The current event (its categories, candidates, votes and payments) is{" "}
          <span className="font-semibold">kept as archived history</span> — you
          can still view its transactions under Transactions. You’ll get a fresh
          event with the same title and vote price, but{" "}
          <span className="font-semibold">no categories, candidates or votes</span>.
          It becomes the live event immediately (in draft until you open voting).
        </p>
      </div>

      {state.message && (
        <Alert variant={state.ok ? "success" : "error"}>{state.message}</Alert>
      )}

      <Field
        label="Confirm with your password"
        required
        error={state.fieldErrors?.password}
      >
        <Input
          name="password"
          type="password"
          autoComplete="current-password"
          placeholder="Your admin password"
          required
        />
      </Field>

      <label className="flex items-start gap-3 text-sm text-slate-700">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(e) => setConfirmed(e.target.checked)}
          required
          className="mt-0.5 h-4 w-4 rounded border-slate-300"
        />
        I understand this archives the current event and starts a fresh one.
      </label>

      <div className="flex justify-end">
        <SubmitButton
          variant="danger"
          pendingText="Resetting…"
          className={confirmed ? "" : "pointer-events-none opacity-50"}
        >
          Reset event
        </SubmitButton>
      </div>
    </form>
  );
}
