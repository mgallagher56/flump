import type { FeatureKey } from "@flump/api-contract";

/** The build replaces `globalThis.__FLUMP_OPEN_AREAS__` with the list, or null (vite.config.ts). */
type WithOpenAreas = typeof globalThis & { __FLUMP_OPEN_AREAS__?: unknown };

/**
 * The areas on for everyone when the site was built (`server/openAreas.ts`), or null when the build
 * did not read them. The five areas and Connect AI always show, with no tag (owner, 24 December
 * 2026); the list decides only what has its own switch, below. Read on each call, so tests can set
 * it with `vi.stubGlobal`.
 */
function openAreas(): ReadonlyArray<string> | null {
  const value = (globalThis as WithOpenAreas).__FLUMP_OPEN_AREAS__;
  // Keys only: the build checked the list. No runtime import of the contract, which would bring
  // its schemas into every page's first load; a key the site does not know matches no area.
  return Array.isArray(value)
    ? value.filter((key): key is string => typeof key === "string")
    : null;
}

/**
 * Whether the area with this rollout key is on for everyone. An unread list counts as closed, so
 * the site never names a feature with its own switch on a guess.
 */
export function isAreaOpen(key: FeatureKey): boolean {
  return openAreas()?.includes(key) ?? false;
}

/**
 * Whether Flump Plus is on for everyone, so the site may name it and its prices. An unread list
 * (local builds, tests) counts as closed: the site never offers something for sale on a guess.
 */
export function isPlusOpen(): boolean {
  return isAreaOpen("plus");
}

/**
 * Whether Connect AI is on for everyone. Its page always shows; this decides only whether it may be
 * named as something Flump Plus pays for, which is never said while nobody who pays could use it.
 * An unread list counts as closed, as for Plus.
 */
export function isConnectAiOpen(): boolean {
  return isAreaOpen("connectAi");
}

/**
 * Whether the news list is on for everyone, so the footer links to its form. An unread list counts
 * as closed, as for Plus: the form answers 404 until the area is on.
 */
export function isMailingListOpen(): boolean {
  return isAreaOpen("mailingList");
}

/**
 * Whether Group expenses is on for everyone, so the site may name it. An unread list counts as
 * closed, as for Flump Plus: the site never promises what nobody can open yet.
 */
export function isGroupExpensesOpen(): boolean {
  return isAreaOpen("splitCosts");
}

/**
 * Whether two people can share a budget: households (`household`), not the Flump Plus plan for two.
 * The backend lists the area only while its `HOUSEHOLD_ENABLED` lock is open too
 * (`envAllowsEveryone`), which the owner alone opens. An unread list counts as closed.
 */
export function isBudgetForTwoOpen(): boolean {
  return isAreaOpen("household");
}

/**
 * Whether Flump Plus for two is on sale to everyone, so the site may name it and its prices. It is
 * never on sale without Flump Plus, and an unread list counts as closed, as for Plus.
 */
export function isPlusForTwoOpen(): boolean {
  return isPlusOpen() && isAreaOpen("plusForTwo");
}

/** Whether people keep their goals in order, which Year plan shows, so neither is any use alone. */
export function isGoalOrderOpen(): boolean {
  return isAreaOpen("goalsInOrder") && isAreaOpen("yearPlan");
}

/**
 * What the first example, Renting, needs open. The web app offers an example only then, and its
 * page answers 404 with none to offer. A test holds this to `@flump/example`, whose figures would
 * weigh on the home page.
 */
const RENTING_NEEDS: ReadonlyArray<FeatureKey> = ["budget", "savings", "accountsList"];

/**
 * Whether anybody can look around the web app with an example before making an account, so the site
 * may link to it. An unread list counts as closed.
 */
export function isExampleOpen(): boolean {
  return isAreaOpen("exampleView") && RENTING_NEEDS.every(isAreaOpen);
}
