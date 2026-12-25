import type { FigureWorking } from "./figure-working.js";

/**
 * `globalThis.__FLUMP_OMIT_FIGURE_WORKINGS__` is replaced with `true` by a bundle that never shows
 * a working (the marketing site's Vite `define`). Nothing sets it anywhere else, so in the web
 * app, mobile, the backend and tests it is undefined and every working is built.
 */
type WithFigureWorkingsFlag = typeof globalThis & { __FLUMP_OMIT_FIGURE_WORKINGS__?: boolean };

/**
 * Whether selectors build their explained-figure workings. Each selector builds its workings in
 * its own function and calls it as `FIGURE_WORKINGS_BUILT ? build(...) : OMITTED_...`, so where
 * the flag is replaced with `true` the minifier drops the builders and their sentences. The
 * figures themselves never depend on it.
 */
export const FIGURE_WORKINGS_BUILT: boolean =
  (globalThis as WithFigureWorkingsFlag).__FLUMP_OMIT_FIGURE_WORKINGS__ !== true;

/** Stands in for a working in a bundle that omits workings. Never shown. */
export const OMITTED_FIGURE_WORKING: FigureWorking = {
  kind: "formula",
  figureLabel: "",
  sentence: "",
};

/**
 * `globalThis.__FLUMP_OMIT_RULE_SOURCE_LINKS__` is replaced with `true` by a bundle that never
 * links to a rule's GOV.UK or legislation page (the marketing site's Vite `define`). Nothing sets
 * it anywhere else, so in the web app, mobile, the backend and tests every link is built.
 */
type WithRuleSourceLinksFlag = typeof globalThis & { __FLUMP_OMIT_RULE_SOURCE_LINKS__?: boolean };

/**
 * Whether the rule sources registry (uk-rule-sources.ts) carries its page links. Each link is
 * chosen by it (`RULE_SOURCE_LINKS_BUILT ? "https://..." : ""`), so where the flag is replaced with
 * `true` the minifier drops the URLs and every link is "". Statuses and notes never depend on it,
 * so the figures and their unverified flags are the same either way.
 */
export const RULE_SOURCE_LINKS_BUILT: boolean =
  (globalThis as WithRuleSourceLinksFlag).__FLUMP_OMIT_RULE_SOURCE_LINKS__ !== true;
