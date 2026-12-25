import { HomeLayoutItem } from "./home-layout.js";
import {
  HOME_SECTION_ORDER,
  isDefaultSectionOrder,
  orderSections,
  resolveSectionOrder,
} from "./home-sections.js";
import type { HomeSectionKey } from "./home-sections.js";

/*
 * What the apps do with Home's saved order. Kept apart from its saved shape in `home-layout.ts`,
 * which the profile needs on every page.
 */

const CHART = "chart:";
const ACCOUNT = "account:";

export const chartItemKey = (chartId: string): string => `${CHART}${chartId}`;
export const accountItemKey = (accountId: string): string => `${ACCOUNT}${accountId}`;

const idAfter = (prefix: string, key: string): string | null =>
  key.startsWith(prefix) ? key.slice(prefix.length) : null;
/** The chart an item draws, or null when it is a card. */
export const chartOfItem = (key: string): string | null => idAfter(CHART, key);
/** The account an item follows, or null when it follows none. */
export const accountOfItem = (key: string): string | null => idAfter(ACCOUNT, key);

/** Whether an item is one of the section cards, which the profile keeps in lists of their own. */
export const isSectionItem = (key: string): key is HomeSectionKey =>
  HOME_SECTION_ORDER.some((section) => section === key);

export interface HomeLayoutSource {
  /** The saved mix, or null before the person has made one. */
  homeLayout?: ReadonlyArray<unknown> | null;
  /** The sections the person shows (`dashboardWidgets`), whether or not they have figures. */
  sections: ReadonlyArray<string>;
  /** Their saved order (`dashboardWidgetOrder`). */
  sectionOrder?: ReadonlyArray<string> | null;
  /** The ids of the charts the person has, in order, whether or not they have figures. */
  chartIds: ReadonlyArray<string>;
  /** Those of theirs that cannot be drawn now but keep their place (`savedChartIds`). */
  keptChartIds: ReadonlyArray<string>;
}

/** The items with those that match put in the given order, everything else keeping its place. */
const refilled = (
  items: ReadonlyArray<HomeLayoutItem>,
  keys: ReadonlyArray<string>,
): Array<HomeLayoutItem> => {
  const byKey = new Map(items.map((item) => [item.key, item]));
  const waiting = keys.flatMap((key) => byKey.get(key) ?? []);
  const moving = new Set(waiting.map(({ key }) => key));
  return items.map((item) => (moving.has(item.key) ? (waiting.shift() ?? item) : item));
};

/**
 * Everything on Home, in one order. The sections and the charts keep the order of their own lists,
 * so a change made on a phone that knows only those is followed here. One the mix does not hold yet
 * goes at the end, sections first. Before there is a mix that is the order Home always had.
 */
export function resolveHomeLayout({
  homeLayout,
  sections,
  sectionOrder,
  chartIds,
  keptChartIds,
}: HomeLayoutSource): Array<HomeLayoutItem> {
  const shown: Array<string> = orderSections(
    HOME_SECTION_ORDER.filter((key) => sections.includes(key)),
    resolveSectionOrder(sectionOrder),
  );
  const charts = chartIds.map(chartItemKey);
  const listed = new Set([...shown, ...charts]);
  const known = new Set([...listed, ...keptChartIds.map(chartItemKey)]);
  const seen = new Set<string>();
  const kept = (homeLayout ?? []).flatMap((saved) => {
    const item = HomeLayoutItem.safeParse(saved);
    if (!item.success || seen.has(item.data.key)) {
      return [];
    }
    const { key } = item.data;
    seen.add(key);
    const hasOwnList = isSectionItem(key) || chartOfItem(key) !== null;
    return hasOwnList && !known.has(key) ? [] : [item.data];
  });
  const added = [...listed].flatMap((key) => (seen.has(key) ? [] : { key }));
  return [...refilled(refilled(kept, shown), charts), ...added];
}

/**
 * The order with one shown item moved to a place among those shown. An item with nothing to draw
 * yet, or whose area is closed, keeps its place.
 */
export function moveHomeItem(
  items: ReadonlyArray<HomeLayoutItem>,
  shown: ReadonlyArray<string>,
  key: string,
  to: number,
): Array<HomeLayoutItem> {
  if (!shown.includes(key)) {
    return [...items];
  }
  const next = shown.filter((other) => other !== key);
  next.splice(Math.max(0, to), 0, key);
  return refilled(items, next);
}

/** What a new order saves: the mix, and each of the older lists it changed. */
export interface HomeLayoutChange {
  homeLayout: Array<HomeLayoutItem> | null;
  dashboardWidgets?: Array<string>;
  dashboardWidgetOrder?: Array<string>;
}

/** The change that saves `next`. The charts' own list is `homeChartChoices`' to change. */
export function homeLayoutChange(
  { sections, sectionOrder }: Pick<HomeLayoutSource, "sections" | "sectionOrder">,
  next: ReadonlyArray<HomeLayoutItem>,
): HomeLayoutChange {
  const shown = next.flatMap(({ key }) => (isSectionItem(key) ? [key] : []));
  const before = HOME_SECTION_ORDER.filter((key) => sections.includes(key));
  const same = before.length === shown.length && before.every((key) => shown.includes(key));
  const order = resolveSectionOrder(sectionOrder);
  const moved = refilled(
    order.map((key) => ({ key })),
    shown,
  ).map(({ key }) => key);
  return {
    homeLayout: [...next],
    // A saved key with no card of its own stays on the list.
    ...(!same && {
      dashboardWidgets: [
        ...sections.filter((key) => !isSectionItem(key) || shown.includes(key)),
        ...shown.filter((key) => !sections.includes(key)),
      ],
    }),
    ...(moved.join() !== order.join() && {
      dashboardWidgetOrder: isDefaultSectionOrder(moved) ? [] : moved,
    }),
  };
}
