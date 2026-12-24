import { accountFieldsFromValues } from "@flump/finance-engine";
import type { AccountFormFields } from "@flump/finance-engine";

/**
 * Reads the optional account fields from an add or edit form: the engine's one reading
 * (`accountFieldsFromValues`), given the form's values as text.
 */
export const accountFieldsFromForm = (formData: FormData): AccountFormFields =>
  accountFieldsFromValues((key) => {
    const value = formData.get(key);
    return value === null ? null : String(value);
  });

/**
 * The "I already had this" answer on an add from the Savings, Debt or Pension page. Undefined
 * when not posted: the backend's own default is that they had it.
 */
export const heldBeforeFromForm = (formData: FormData): boolean | undefined =>
  accountFieldsFromForm(formData).heldBefore;
