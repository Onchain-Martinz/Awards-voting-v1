"use client";

import { useActionState, useEffect, useState } from "react";
import { initializeVoteAction } from "@/server/payments/actions";
import { initialActionState } from "@/lib/action-state";
import { Field, Input, Alert } from "@/components/ui/primitives";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { formatMoney } from "@/lib/utils";

export interface VoteFormField {
  key: string;
  label: string;
  inputType: "text" | "tel" | "email";
  placeholder: string;
  isRequired: boolean;
}

export function VoteForm({
  candidateId,
  votePrice,
  fields,
  votingOpen,
}: {
  candidateId: string;
  votePrice: number;
  fields: VoteFormField[];
  votingOpen: boolean;
}) {
  const [state, action] = useActionState(
    initializeVoteAction,
    initialActionState,
  );
  const [voteCount, setVoteCount] = useState(1);
  const [redirecting, setRedirecting] = useState(false);

  const amount = Math.max(0, Number.isFinite(voteCount) ? voteCount : 0) * votePrice;

  // On success the action returns a Flutterwave checkout URL to navigate to.
  useEffect(() => {
    if (state.ok && state.redirectUrl) {
      setRedirecting(true);
      window.location.href = state.redirectUrl;
    }
  }, [state]);

  if (!votingOpen) {
    return (
      <Alert variant="warning">
        Voting for this event is currently closed.
      </Alert>
    );
  }

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="candidateId" value={candidateId} />

      {state.message && !state.ok && <Alert>{state.message}</Alert>}

      <Field
        label="Number of votes"
        htmlFor="voteCount"
        required
        error={state.fieldErrors?.voteCount}
      >
        <Input
          id="voteCount"
          name="voteCount"
          type="number"
          min={1}
          step={1}
          value={Number.isFinite(voteCount) ? voteCount : ""}
          onChange={(e) => setVoteCount(parseInt(e.target.value, 10))}
          required
        />
      </Field>

      <div className="flex items-center justify-between rounded-lg border border-brand-100 bg-brand-50 px-4 py-3">
        <span className="text-sm text-slate-600">
          {formatMoney(votePrice)} × {Number.isFinite(voteCount) ? voteCount : 0}{" "}
          vote{voteCount === 1 ? "" : "s"}
        </span>
        <span className="text-lg font-bold text-brand-700">
          {formatMoney(amount)}
        </span>
      </div>

      {fields.length > 0 && (
        <div className="space-y-4 border-t border-slate-100 pt-4">
          <p className="text-sm font-medium text-slate-700">Your details</p>
          {fields.map((f) => (
            <Field
              key={f.key}
              label={f.label}
              htmlFor={f.key}
              required={f.isRequired}
              error={state.fieldErrors?.[f.key]}
            >
              <Input
                id={f.key}
                name={f.key}
                type={f.inputType}
                placeholder={f.placeholder}
                required={f.isRequired}
              />
            </Field>
          ))}
        </div>
      )}

      <div className="space-y-2">
        <SubmitButton
          name="paymentMethod"
          value="banktransfer"
          pendingText="Starting bank transfer…"
          className="w-full"
        >
          {redirecting
            ? "Redirecting…"
            : `Pay with bank transfer · ${formatMoney(amount)}`}
        </SubmitButton>

        <SubmitButton
          name="paymentMethod"
          value="card"
          variant="ghost"
          pendingText="Please wait…"
          className="w-full"
        >
          Pay with card instead
        </SubmitButton>
      </div>

      <p className="text-center text-xs text-slate-400">
        Bank transfer is fastest — you'll get account details to send to. You can
        also pay by card. Your vote is counted once payment is confirmed, securely
        via Flutterwave.
      </p>
    </form>
  );
}
