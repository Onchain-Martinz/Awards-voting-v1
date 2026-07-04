"use client";

import { useActionState, useEffect, useRef } from "react";
import { changePasswordAction } from "@/server/admin-auth/actions";
import { initialActionState } from "@/lib/action-state";
import { Field, Input, Alert } from "@/components/ui/primitives";
import { SubmitButton } from "@/components/ui/SubmitButton";

export function ChangePasswordForm() {
  const [state, action] = useActionState(
    changePasswordAction,
    initialActionState,
  );
  const formRef = useRef<HTMLFormElement>(null);
  const err = state.fieldErrors;

  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="space-y-4">
      {state.message && (
        <Alert variant={state.ok ? "success" : "error"}>{state.message}</Alert>
      )}
      <Field label="Current password" required error={err?.currentPassword}>
        <Input
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          required
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="New password" required error={err?.newPassword}>
          <Input
            name="newPassword"
            type="password"
            autoComplete="new-password"
            required
          />
        </Field>
        <Field label="Confirm new password" required error={err?.confirmPassword}>
          <Input
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            required
          />
        </Field>
      </div>
      <div className="flex justify-end">
        <SubmitButton pendingText="Updating…">Update password</SubmitButton>
      </div>
    </form>
  );
}
