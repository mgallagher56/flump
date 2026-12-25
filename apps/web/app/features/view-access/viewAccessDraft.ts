import { ViewAccessDto, ViewAccessKind, ViewAccessMonths } from "@flump/api-contract";
import {
  VIEW_ACCESS_DRAFT_KEPT_EVENT,
  VIEW_ACCESS_DRAFT_KEY,
  VIEW_ACCESS_DRAFT_MS,
} from "~/utils/userStorage";
import type { ViewAccessChoices, ViewAccessTickChange } from "./viewAccess";

/**
 * What was ticked and unticked before "Sign in again". Never the email address, and never the whole
 * list: the access may have changed elsewhere meanwhile. A new access starts from nothing ticked.
 */
export interface ViewAccessDraft
  extends Pick<ViewAccessChoices, "kind" | "months">, ViewAccessTickChange {
  /** The access being changed, or null for a new one. */
  accessId: string | null;
}

/** A draft as it is stored: whose it is, by the server's mark for them, and when it was kept. */
export const markedDraft = (
  { accessId, kind, add, remove, months }: ViewAccessDraft,
  personMark: string,
  now = Date.now(),
) => ({ personMark, at: now, accessId, kind, add, remove, months });

/** Kept after signing out has cleared this browser's own data. Not kept for nobody in particular. */
export function keepViewAccessDraft(
  draft: ViewAccessDraft,
  personMark: string | null,
  now = Date.now(),
): void {
  if (personMark === null) {
    return;
  }
  try {
    window.sessionStorage.setItem(
      VIEW_ACCESS_DRAFT_KEY,
      JSON.stringify(markedDraft(draft, personMark, now)),
    );
    window.dispatchEvent(new Event(VIEW_ACCESS_DRAFT_KEPT_EVENT));
  } catch {
    // Storage blocked: the person ticks again.
  }
}

/** One side of the change, each tick read as the form's own or left out. */
const ticksFrom = (saved: unknown) => {
  const { parts, taxYears }: { parts?: unknown; taxYears?: unknown } =
    typeof saved === "object" && saved !== null ? saved : {};
  return {
    parts: ViewAccessDto.shape.parts.safeParse(parts).data ?? [],
    taxYears: ViewAccessDto.shape.taxYears.safeParse(taxYears).data ?? [],
  };
};

/** A marked draft read back, or null for another person's, an old one or anything else. */
export function viewAccessDraftFrom(
  saved: unknown,
  personMark: string | null,
  now = Date.now(),
): ViewAccessDraft | null {
  if (
    personMark === null ||
    typeof saved !== "object" ||
    saved === null ||
    !("personMark" in saved && "at" in saved && "accessId" in saved && "kind" in saved) ||
    !("add" in saved && "remove" in saved && "months" in saved) ||
    saved.personMark !== personMark ||
    typeof saved.at !== "number" ||
    now - saved.at > VIEW_ACCESS_DRAFT_MS
  ) {
    return null;
  }
  const { accessId, kind, add, remove, months } = saved;
  return {
    accessId: typeof accessId === "string" ? accessId : null,
    kind: ViewAccessKind.safeParse(kind).data ?? null,
    add: ticksFrom(add),
    remove: ticksFrom(remove),
    months: ViewAccessMonths.safeParse(months).data ?? null,
  };
}

/** The kept ticks, left where they are: a drawing that React throws away must not lose them. */
export function readViewAccessDraft(
  personMark: string | null,
  now = Date.now(),
): ViewAccessDraft | null {
  try {
    const saved = window.sessionStorage.getItem(VIEW_ACCESS_DRAFT_KEY);
    return saved === null ? null : viewAccessDraftFrom(JSON.parse(saved), personMark, now);
  } catch {
    return null;
  }
}

/** Removes the kept ticks, whoever they are for. */
export function dropViewAccessDraft(): void {
  try {
    window.sessionStorage.removeItem(VIEW_ACCESS_DRAFT_KEY);
  } catch {
    // Storage blocked: nothing was kept.
  }
}
