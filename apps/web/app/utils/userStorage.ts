import { clearOnboardingSeed } from "@flump/finance-engine/onboarding-seed";
import {
  FINANCIAL_BASELINE_STORAGE_KEY,
  LEGACY_BASELINE_STORAGE_KEYS,
} from "~/state/baseline.store";
import { RUNWAY_STORAGE_KEY } from "~/utils/runwayStorage";

/** Per-user browser keys. The theme (THEME_STORAGE_KEY in @repo/ui) is a device preference and stays. */
export const USER_STORAGE_KEYS = [
  FINANCIAL_BASELINE_STORAGE_KEY,
  ...LEGACY_BASELINE_STORAGE_KEYS,
  RUNWAY_STORAGE_KEY,
  "flump_setup_checklist_dismissed",
] as const;

export const AI_SET_UP_VISIT_KEY = "flump_ai_set_up";

/** The ticks of view-only access being given, kept over "Sign in again" (`viewAccessDraft.ts`). */
export const VIEW_ACCESS_DRAFT_KEY = "flump_view_access_draft";

/** Removes everything the app keeps in this browser about the signed-in user (E19 A6). */
export function clearUserStorage(): void {
  if (typeof window === "undefined") {
    return;
  }
  for (const [storage, key] of [
    ...USER_STORAGE_KEYS.map((name) => ["localStorage", name] as const),
    ["sessionStorage", AI_SET_UP_VISIT_KEY] as const,
    ["sessionStorage", VIEW_ACCESS_DRAFT_KEY] as const,
  ]) {
    try {
      window[storage].removeItem(key);
    } catch {
      // Storage blocked: nothing to clear.
    }
  }
  clearOnboardingSeed();
}

/**
 * Clears user storage when any form posts to /logout, so every sign-out entry point is covered
 * without each one calling it. Returns the cleanup function.
 */
export function watchLogoutForms(doc: Document = document): () => void {
  const onSubmit = (event: Event) => {
    const form = event.target as HTMLFormElement | null;
    const action = form?.getAttribute?.("action");
    if (action && new URL(action, doc.baseURI).pathname === "/logout") {
      clearUserStorage();
    }
  };
  doc.addEventListener("submit", onSubmit, true);
  return () => doc.removeEventListener("submit", onSubmit, true);
}
