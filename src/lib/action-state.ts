// Shared shape for server-action results consumed by client forms via
// React 19's useActionState.

export interface ActionState {
  ok: boolean;
  message?: string;
  /** Field-level validation errors keyed by field name. */
  fieldErrors?: Record<string, string[]>;
  /** Optional external URL a client form should redirect to (e.g. checkout). */
  redirectUrl?: string;
}

export const initialActionState: ActionState = { ok: false };

export function errorState(
  message: string,
  fieldErrors?: Record<string, string[]>,
): ActionState {
  return { ok: false, message, fieldErrors };
}

export function successState(message?: string): ActionState {
  return { ok: true, message };
}

/** Converts a Zod flatten() fieldErrors map into our ActionState shape. */
export function fromZodFlatten(
  fieldErrors: Record<string, string[] | undefined>,
): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const [key, value] of Object.entries(fieldErrors)) {
    if (value && value.length > 0) out[key] = value;
  }
  return out;
}
