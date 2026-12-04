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
