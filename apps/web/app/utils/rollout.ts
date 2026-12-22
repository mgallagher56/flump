import {
  sectionSwitchAllowedInCountry,
  SECTION_SWITCH_AREA,
  SECTION_SWITCH_KEYS,
  SETTINGS_SWITCH_KEYS,
  TOUR_AREA_FEATURE,
  TOUR_AREA_KEYS,
} from "@flump/api-contract";
import type {
  FeatureKey,
  SectionSwitchKey,
  SettingsSwitchKey,
  TourAreaKey,
} from "@flump/api-contract";
import type { AppPageKey } from "~/utils/pageConfig";

/**
 * The rollout flags as the web app sees them: the areas on for this person, or null when they could
 * not be read. Null shows everything the person chose; the backend still refuses an area that is
 * off, so the app never has to guess right for safety, only for tidiness.
 */
export type RolloutFeatures = ReadonlyArray<FeatureKey> | null;

/** Whether an area is on. With the flags unknown (null), every area counts as on. */
export function isFeatureOn(features: RolloutFeatures, key: FeatureKey): boolean {
  return features === null || features.includes(key);
}

/**
 * The rollout flag each switchable page belongs to. A page shows only when the person chose it
 * (`enabledPages`) and its flag is on; the choice is kept while the flag is off, so it comes back
 * as it was when the area opens.
 */
export const PAGE_FEATURE: Readonly<Record<AppPageKey, FeatureKey>> = {
  accounts: "accountsList",
  budget: "budget",
  debt: "debt",
  savings: "savings",
  pension: "pension",
  retirement: "retirement",
  mortgage: "mortgage",
  tax: "selfAssessment",
};

const isPageKey = (key: string): key is AppPageKey => Object.hasOwn(PAGE_FEATURE, key);

/** The rollout flag of a page by its key, or undefined for a key that is not a page. */
export function pageFeatureOf(key: string): FeatureKey | undefined {
  return isPageKey(key) ? PAGE_FEATURE[key] : undefined;
}

/**
 * The pages to show: the person's choice less any page whose area is off. Keys that are not
 * pages pass through unchanged.
 */
export function shownPages<K extends string>(
  enabledPages: ReadonlyArray<K>,
  features: RolloutFeatures,
): Array<K> {
  return enabledPages.filter((key) => {
    const area = pageFeatureOf(key);
    return area === undefined || isFeatureOn(features, area);
  });
}

/** The intro's tour screens whose area is open to this person, in journey order. */
export function openTourAreas(features: RolloutFeatures): Array<TourAreaKey> {
  return TOUR_AREA_KEYS.filter((key) => isFeatureOn(features, TOUR_AREA_FEATURE[key]));
}

/** Whether a switch's area is open to this person and their country has it. */
const isSwitchOpen = (
  key: SettingsSwitchKey,
  features: RolloutFeatures,
  country: string | null | undefined,
): boolean =>
  isFeatureOn(features, SECTION_SWITCH_AREA[key]) && sectionSwitchAllowedInCountry(key, country);

/**
 * The section switches whose area is open to this person, in the switches' order. A switch built on
 * UK rules is left out for a person in another country.
 */
export function openSectionSwitches(
  features: RolloutFeatures,
  country?: string | null,
): Array<SectionSwitchKey> {
  return SECTION_SWITCH_KEYS.filter((key) => isSwitchOpen(key, features, country));
}

/** Settings' switches: as `openSectionSwitches`, with the two pages the tour does not ask about. */
export function openSettingsSwitches(
  features: RolloutFeatures,
  country?: string | null,
): Array<SettingsSwitchKey> {
  return SETTINGS_SWITCH_KEYS.filter((key) => isSwitchOpen(key, features, country));
}
