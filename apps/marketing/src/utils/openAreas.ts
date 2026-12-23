import type { FeatureKey } from "@flump/api-contract";
import type { Feature } from "./featureAreas";

/**
 * The app's rollout areas behind each of the site's areas. A site area is coming soon only when
 * none of them is open: Savings and retirement shows as open once either half is.
 */
const AREA_FLAGS: Readonly<Record<Feature["key"], ReadonlyArray<FeatureKey>>> = {
  accounts: ["accountsList"],
  budget: ["budget"],
  pay: ["pay"],
  "savings-and-pension": ["savings", "pension"],
  "debt-and-borrowing": ["debt", "mortgage"],
  "ai-connection": ["connectAi"],
};

/** The build replaces `globalThis.__FLUMP_OPEN_AREAS__` with the list, or null (vite.config.ts). */
type WithOpenAreas = typeof globalThis & { __FLUMP_OPEN_AREAS__?: unknown };

/**
 * The areas on for everyone when the site was built (`server/openAreas.ts`, owner choice 16
 * December 2026: an area not open yet says "Coming soon"), or null when the build did not read
 * them, when every area shows as open. Read on each call, so tests can set it with `vi.stubGlobal`.
 */
function openAreas(): ReadonlyArray<string> | null {
  const value = (globalThis as WithOpenAreas).__FLUMP_OPEN_AREAS__;
  // Keys only: the build checked the list. No runtime import of the contract, which would bring
  // its schemas into every page's first load; a key the site does not know matches no area.
  return Array.isArray(value)
    ? value.filter((key): key is string => typeof key === "string")
    : null;
}

/** Whether the site's `key` area is not open to everyone yet, so it is marked "Coming soon". */
export function isComingSoon(key: Feature["key"]): boolean {
  const open = openAreas();
  return open !== null && !AREA_FLAGS[key].some((flag) => open.includes(flag));
}

/**
 * Whether Flump Plus is on for everyone, so the site may name it and its prices. Unlike the areas,
 * an unread list (local builds, tests) counts as closed: the site never offers something for sale
 * on a guess.
 */
export function isPlusOpen(): boolean {
  return openAreas()?.includes("plus") ?? false;
}

/**
 * Whether the news list is on for everyone, so the footer links to its form. An unread list counts
 * as closed, as for Plus: the form answers 404 until the area is on.
 */
export function isMailingListOpen(): boolean {
  return openAreas()?.includes("mailingList") ?? false;
}

/**
 * Whether Group expenses is on for everyone, so the site may name it. An unread list counts as
 * closed, as for Flump Plus: the site never promises what nobody can open yet.
 */
export function isGroupExpensesOpen(): boolean {
  return openAreas()?.includes("splitCosts") ?? false;
}

/**
 * Whether Flump Plus for two is on sale to everyone, so the site may name it and its prices. It is
 * never on sale without Flump Plus, and an unread list counts as closed, as for Plus.
 */
export function isPlusForTwoOpen(): boolean {
  return isPlusOpen() && (openAreas()?.includes("plusForTwo") ?? false);
}

/** The tag beside an area that is not open yet, in the app's own words. */
export const COMING_SOON = "Coming soon";
