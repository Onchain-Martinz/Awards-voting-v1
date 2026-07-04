import type { FormFieldKey } from "@/lib/types";
import { FORM_FIELD_KEYS } from "@/lib/types";

/**
 * Default voter-field configuration applied when an event is first created.
 * Admin can change any of these on /admin/form-fields (PRD 10.6).
 */
export const DEFAULT_FIELD_CONFIG: Record<
  FormFieldKey,
  { isVisible: boolean; isRequired: boolean }
> = {
  fullName: { isVisible: true, isRequired: true },
  phone: { isVisible: true, isRequired: true },
  email: { isVisible: true, isRequired: false },
  department: { isVisible: false, isRequired: false },
  level: { isVisible: false, isRequired: false },
  matricNumber: { isVisible: false, isRequired: false },
};

/** Rows to create for a new event's form field config. */
export function defaultFieldConfigRows(eventId: string) {
  return FORM_FIELD_KEYS.map((fieldKey) => ({
    eventId,
    fieldKey,
    isVisible: DEFAULT_FIELD_CONFIG[fieldKey].isVisible,
    isRequired: DEFAULT_FIELD_CONFIG[fieldKey].isRequired,
  }));
}
