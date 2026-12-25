import { clearOnboardingSeed } from "@flump/finance-engine/onboarding-seed";
import { STORAGE_KEYS } from "@flump/product";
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
  STORAGE_KEYS.optionalStorage,
] as const;

export const AI_SET_UP_VISIT_KEY = "flump_ai_set_up";

/** The ticks of view-only access being given, kept over "Sign in again" (`viewAccessDraft.ts`). */
export const VIEW_ACCESS_DRAFT_KEY = "flump_view_access_draft";

/** As long as a sign-in counts as recent: after that the ticks are from another time. */
export const VIEW_ACCESS_DRAFT_MS = 15 * 60_000;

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

/** The longest wait between looks: a computer that slept with the page in front holds a timer back. */
const DRAFT_LOOK_MS = 30_000;

/** When a draft was kept, or 0 for anything that does not say. */
const keptAt = (saved: string): number => {
  try {
    const draft: unknown = JSON.parse(saved);
    return typeof draft === "object" &&
      draft !== null &&
      "at" in draft &&
      typeof draft.at === "number"
      ? draft.at
      : 0;
  } catch {
    return 0;
  }
};

/** Sent on the window when ticks are kept, so that the page they are kept on starts the clock. */
export const VIEW_ACCESS_DRAFT_KEPT_EVENT = "flump:view-access-draft-kept";

/**
 * Removes the kept ticks once they are 15 minutes old, on any page: the cookies page promises it.
 * It looks as the app loads and when ticks are kept, because signing out can fail and leave the
 * person on the same page. It looks again when the tab comes back, because a sleeping tab runs no
 * timers. Returns the cleanup function.
 */
export function watchViewAccessDraft(): () => void {
  let timer: number | undefined;
  const check = () => {
    window.clearTimeout(timer);
    try {
      const saved = window.sessionStorage.getItem(VIEW_ACCESS_DRAFT_KEY);
      if (saved === null) {
        return;
      }
      const left = keptAt(saved) + VIEW_ACCESS_DRAFT_MS - Date.now();
      if (left < 0) {
        window.sessionStorage.removeItem(VIEW_ACCESS_DRAFT_KEY);
      } else {
        timer = window.setTimeout(check, Math.min(left + 1, DRAFT_LOOK_MS));
      }
    } catch {
      // Storage blocked: nothing was kept.
    }
  };
  check();
  window.addEventListener(VIEW_ACCESS_DRAFT_KEPT_EVENT, check);
  window.addEventListener("pageshow", check);
  document.addEventListener("visibilitychange", check);
  return () => {
    window.clearTimeout(timer);
    window.removeEventListener(VIEW_ACCESS_DRAFT_KEPT_EVENT, check);
    window.removeEventListener("pageshow", check);
    document.removeEventListener("visibilitychange", check);
  };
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
