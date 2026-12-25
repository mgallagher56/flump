import { VIEW_ACCESS_KIND_LABEL, VIEW_ACCESS_PART } from "@flump/copy/viewAccess";
import { VIEW_ACCESS_DRAFT_KEY } from "~/utils/userStorage";
import type { ViewAccessChoices } from "./viewAccess";

/** As long as a sign-in counts as recent: after that the ticks are from another time. */
const DRAFT_MINUTES = 15;

/** The ticks kept in this tab over "Sign in again". Never the email address. */
export interface ViewAccessDraft extends ViewAccessChoices {
  /** The access being changed, or null for a new one. */
  accessId: string | null;
}

/** Kept after signing out has cleared this browser's own data. */
export function keepViewAccessDraft(draft: ViewAccessDraft, now = Date.now()): void {
  const { accessId, kind, parts, taxYears, months } = draft;
  try {
    window.sessionStorage.setItem(
      VIEW_ACCESS_DRAFT_KEY,
      JSON.stringify({ accessId, kind, parts, taxYears, months, at: now }),
    );
  } catch {
    // Storage blocked: the person ticks again.
  }
}

const isOneOf = <K extends string>(names: Record<K, unknown>, value: unknown): value is K =>
  typeof value === "string" && Object.hasOwn(names, value);

const listOf = (value: unknown): Array<unknown> => (Array.isArray(value) ? value : []);

/** The kept ticks, removed as they are read. */
export function takeViewAccessDraft(now = Date.now()): ViewAccessDraft | null {
  try {
    const saved = window.sessionStorage.getItem(VIEW_ACCESS_DRAFT_KEY);
    window.sessionStorage.removeItem(VIEW_ACCESS_DRAFT_KEY);
    const draft: Partial<Record<string, unknown>> | null =
      saved === null ? null : JSON.parse(saved);
    if (typeof draft?.at !== "number" || now - draft.at > DRAFT_MINUTES * 60_000) {
      return null;
    }
    const { accessId, kind, parts, taxYears, months } = draft;
    return {
      accessId: typeof accessId === "string" ? accessId : null,
      kind: isOneOf(VIEW_ACCESS_KIND_LABEL, kind) ? kind : null,
      parts: listOf(parts).filter((part) => isOneOf(VIEW_ACCESS_PART, part)),
      taxYears: listOf(taxYears).filter((year) => typeof year === "string"),
      months: months === 1 || months === 3 || months === 12 ? months : null,
    };
  } catch {
    return null;
  }
}
