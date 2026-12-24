import { DEFAULT_ENABLED_PAGES, OWN_PAGE_KEYS } from "./areas.js";
import type { PageKey } from "./areas.js";

export type HomeSectionKey = Exclude<PageKey, "accounts">;

/** Whether a saved key is a Home section (a saved "accounts" from before is not). */
export const isHomeSectionKey = (key: string): key is HomeSectionKey =>
  key !== "accounts" && (OWN_PAGE_KEYS as ReadonlyArray<string>).includes(key);

/** Every Home section, in the order `dashboardWidgets` is saved in. */
export const HOME_SECTION_KEYS: ReadonlyArray<HomeSectionKey> =
  OWN_PAGE_KEYS.filter(isHomeSectionKey);

/** The sections shown while a person has chosen none. */
export const DEFAULT_HOME_SECTIONS: ReadonlyArray<HomeSectionKey> =
  DEFAULT_ENABLED_PAGES.filter(isHomeSectionKey);

/** The sections' order until the person moves one. */
export const HOME_SECTION_ORDER: ReadonlyArray<HomeSectionKey> = [
  "debt",
  "mortgage",
  "savings",
  "pension",
  "tax",
  "budget",
];

/** A saved order with unknown and repeated keys dropped and every section it leaves out at the end. */
export const resolveSectionOrder = (
  saved: ReadonlyArray<string> | null | undefined,
): Array<HomeSectionKey> => {
  const known = (saved ?? []).flatMap((key) =>
    HOME_SECTION_ORDER.filter((section) => section === key),
  );
  return [...new Set([...known, ...HOME_SECTION_ORDER])];
};

/** Whether an order is the default one, which is saved as an empty list. */
export const isDefaultSectionOrder = (order: ReadonlyArray<string>): boolean =>
  resolveSectionOrder(order).every((key, index) => key === HOME_SECTION_ORDER[index]);

/** The given sections in an order, the default one unless given. */
export const orderSections = (
  keys: ReadonlyArray<HomeSectionKey>,
  order: ReadonlyArray<HomeSectionKey> = HOME_SECTION_ORDER,
): Array<HomeSectionKey> => order.filter((key) => keys.includes(key));

/** The order with a section swapped with its neighbour among those listed, hidden ones keeping their place. */
export const moveListedSection = (
  order: ReadonlyArray<HomeSectionKey>,
  listed: ReadonlyArray<HomeSectionKey>,
  key: HomeSectionKey,
  offset: -1 | 1,
): Array<HomeSectionKey> => {
  const from = listed.indexOf(key);
  const neighbour = from < 0 ? undefined : listed[from + offset];
  if (neighbour === undefined) {
    return [...order];
  }
  return order.map((section) =>
    section === key ? neighbour : section === neighbour ? key : section,
  );
};

/** The chosen sections after one is ticked or unticked, in the saved order of `HOME_SECTION_KEYS`. */
export const toggleHomeSection = (
  chosen: ReadonlyArray<HomeSectionKey>,
  key: HomeSectionKey,
): Array<HomeSectionKey> =>
  HOME_SECTION_KEYS.filter((section) =>
    section === key ? !chosen.includes(key) : chosen.includes(section),
  );
