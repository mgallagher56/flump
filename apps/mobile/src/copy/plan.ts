/**
 * Settings' "Your plan" words (Flump Plus), copied from web's `PlanSection` and `plusCopy.ts` so
 * both apps say the same. Web's `planCopyParity.test.tsx` pins each one to web's own. The loading,
 * offline and could-not-load lines are the app's own, in web's style: web reads the plan before
 * the page draws and says "Reload the page", which the app has no use for.
 */
import type { EntitlementsResponse } from "@flump/api-contract";
import { getUkCalendarDate } from "@flump/finance-engine/check-in";

export const PLAN = {
  /** Web's section title and description. */
  title: "Your plan",
  description: "The plan your account is on.",
  /** Web's `FREE_PLAN_NAME` and `PLUS_PLAN_NAME`. The free plan is just "Flump". */
  freeName: "Flump",
  plusName: "Flump Plus",
  /** The app's own: shown quietly while the plan is read, never flashing a name. */
  loading: "Loading your plan…",
  /**
   * The app's own: the plan is not kept on the phone between launches, so offline with no plan
   * read since the app opened, there is nothing to show.
   */
  offline: "Seeing your plan needs a connection.",
  /** The app's own: the read failed. The page reads again when it is opened again. */
  unavailable: "We could not load your plan. Try again later.",
} as const;

/** "16 January 2027", as web's `longDate`. */
function longDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1)));
}

/**
 * Web's `planStatusLine`: "Lifetime" for Plus with no end date, "Paid until 16 January 2027" for a
 * Stripe plan, "Until 16 January 2027" for any other grant (UK calendar date). Null on Flump.
 */
export function planStatusLine(entitlements: EntitlementsResponse): string | null {
  if (!entitlements.plus) {
    return null;
  }
  if (entitlements.until === null) {
    return "Lifetime";
  }
  const date = longDate(getUkCalendarDate(new Date(entitlements.until)));
  return entitlements.source === "stripe" ? `Paid until ${date}` : `Until ${date}`;
}
