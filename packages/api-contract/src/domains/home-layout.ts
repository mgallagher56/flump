import { z } from "zod";
import { HOME_CHART_WIDTHS } from "./home-charts.js";
import type { HomeChartWidth } from "./home-charts.js";

/**
 * The most cards and charts Home's saved order holds: far more than there are kinds, as each account
 * has a card, and one for an account since deleted keeps its place.
 */
export const MAX_HOME_LAYOUT = 200;

/**
 * One place on Home: a card ("savings", or "account:<id>" for one account) or a chart
 * ("chart:<id>"). Any well-formed key is accepted and one that names nothing is not drawn, so a
 * card added later needs no change here and a deleted account breaks nothing. Never a name or an
 * amount. A chart keeps its own width with the rest of its choices, so only a card's is saved here.
 */
export const HomeLayoutItem = z.strictObject({
  key: z.string().regex(/^(?:[A-Za-z]{1,32}|(?:account|chart):[A-Za-z0-9-]{1,36})$/),
  width: z.enum(HOME_CHART_WIDTHS).optional(),
});
export type HomeLayoutItem = { key: string; width?: HomeChartWidth | undefined };

/**
 * Home's cards and charts in one order (owner, 25 December 2026). Which sections and charts show,
 * and the order within each, stay in their own lists, which every version of the apps writes; this
 * says how they are mixed, which of the later cards are on Home, and how wide each card is.
 */
export const HomeLayout = z
  .array(HomeLayoutItem)
  .max(MAX_HOME_LAYOUT)
  .refine((items) => new Set(items.map(({ key }) => key)).size === items.length, {
    message: "Each card or chart may appear once.",
  });
