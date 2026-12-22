/**
 * The page's area ink (A2, G5; spec 3.1): the colour a neutral stamp takes on each page, so a
 * section-header tile on Debt is apricot and on Savings sage. The app shell sets `data-area` on
 * the page; global CSS (apps/web's Panda `globalCss`) turns it into `--area-ink`, which the
 * neutral `IconTile` reads with `primary` as its fallback (the stamp sheet, pages with no area).
 *
 * The same colours as ICON_TILE_DOMAIN_TONE, keyed by page rather than by tile: debt is apricot,
 * never rose. A colour names an area and never says anything about a figure.
 */
export type PageArea =
  | "accounts"
  | "budget"
  | "pay"
  | "debt"
  | "savings"
  | "pension"
  | "mortgage"
  | "home"
  | "settings"
  | "other";

export const AREA_INK: Record<PageArea, string> = {
  accounts: "chart.accounts",
  budget: "chart.series5",
  pay: "chart.series5",
  debt: "chart.series3",
  savings: "chart.series2",
  pension: "chart.series6",
  mortgage: "chart.series1",
  home: "chart.series1",
  settings: "chart.series1",
  other: "chart.series1",
};

/** `[data-area="debt"] { --area-ink: <chart.series3> }` and so on, for apps/web's Panda globalCss. */
export const areaInkGlobalCss: Record<string, { "--area-ink": string }> = Object.fromEntries(
  Object.entries(AREA_INK).map(([area, ink]) => [
    `[data-area="${area}"]`,
    { "--area-ink": `token(colors.${ink})` },
  ]),
);
