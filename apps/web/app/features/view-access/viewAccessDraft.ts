import { ViewAccessDto, ViewAccessKind, ViewAccessMonths } from "@flump/api-contract";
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

/** The saved ticks, each read as the form's own choices or left out. */
function draftFrom(saved: unknown, now: number): ViewAccessDraft | null {
  if (
    typeof saved !== "object" ||
    saved === null ||
    !("at" in saved && "accessId" in saved && "kind" in saved) ||
    !("parts" in saved && "taxYears" in saved && "months" in saved) ||
    typeof saved.at !== "number" ||
    now - saved.at > DRAFT_MINUTES * 60_000
  ) {
    return null;
  }
  const { accessId, kind, parts, taxYears, months } = saved;
  return {
    accessId: typeof accessId === "string" ? accessId : null,
    kind: ViewAccessKind.safeParse(kind).data ?? null,
    parts: ViewAccessDto.shape.parts.safeParse(parts).data ?? [],
    taxYears: ViewAccessDto.shape.taxYears.safeParse(taxYears).data ?? [],
    months: ViewAccessMonths.safeParse(months).data ?? null,
  };
}

/** The kept ticks, left where they are: a drawing that React throws away must not lose them. */
export function readViewAccessDraft(now = Date.now()): ViewAccessDraft | null {
  try {
    const saved = window.sessionStorage.getItem(VIEW_ACCESS_DRAFT_KEY);
    return saved === null ? null : draftFrom(JSON.parse(saved), now);
  } catch {
    return null;
  }
}

/** Removes the kept ticks, once the form holds them. */
export function dropViewAccessDraft(): void {
  try {
    window.sessionStorage.removeItem(VIEW_ACCESS_DRAFT_KEY);
  } catch {
    // Storage blocked: nothing was kept.
  }
}
