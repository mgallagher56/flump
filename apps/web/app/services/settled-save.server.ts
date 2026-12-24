import { ACCOUNT_FORM } from "@flump/copy/accountForms";
import type { SettledSave } from "@flump/finance-engine";
import { savedNothing } from "~/services/backend-error";
import { actionErrorResponse } from "~/services/route-error.server";

/** A posted JSON object or list, or null when there is none or it does not read. */
export const jsonOf = (raw: FormDataEntryValue | null): object | null => {
  if (typeof raw !== "string") {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    return typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
};

/** What the form is told when a save did not go through. */
export interface NotSaved {
  success: false;
  error: string;
  /** An earlier try had landed, and the form cannot carry on from it. */
  savedEarlier?: true;
  /** Refused outright: this save wrote nothing. Left out when it may have saved. */
  refused?: true;
}

export interface SaveNotDone {
  notSaved: NotSaved;
  status: number;
}

/** The action's answer for a save that did not go through, or null for one that did. */
export function notSavedOf(
  saved: SettledSave,
  savedEarlier: string = ACCOUNT_FORM.savedEarlier,
): SaveNotDone | null {
  if (saved.status === "saved") {
    return null;
  }
  if (saved.status === "savedEarlier") {
    // Answered as a success is, so the page reads its data again and shows what was saved.
    return {
      notSaved: { success: false, error: savedEarlier, savedEarlier: true },
      status: 200,
    };
  }
  const { data, init } = actionErrorResponse(saved.error);
  const notSaved: NotSaved = savedNothing(saved.error) ? { ...data, refused: true } : data;
  return { notSaved, status: init?.status ?? 500 };
}
