import type { FeatureKey } from "./features.js";

/**
 * The intro for new users (Marc, 11 to 16 Dec 2026; design canvas "Flump intro for new users",
 * copy reviewed and signed by a Fable decider, 11 and 16 Dec 2026). A short tour of the five areas shown once before set-up, a
 * screen of switches for the sections not everyone needs, a first-visit intro for each of those
 * sections and a "How this page works" help on every page. Here are the keys, including the ones the
 * profile saves; the words web and phone show are in `@flump/copy/intro`.
 */

/**
 * The optional sections the last tour screen and Settings switch on and off. Each is a key in the
 * profile's `enabledPages`: `tax` and `mortgage` are pages; `landlord` shows the buy to let parts
 * of Flump and `invoicing` shows Work log and invoicing.
 */
export const SECTION_SWITCH_KEYS = ["tax", "mortgage", "landlord", "invoicing"] as const;
export type SectionSwitchKey = (typeof SECTION_SWITCH_KEYS)[number];

/**
 * The switches Settings' "Sections you use" shows: the tour's four, and the two pages set-up can
 * leave off when a person skips its figures (`inferModules`): Cards and loans, and Pension, which
 * Retirement follows. Those two are not on the tour and have no first-visit intro, so they stay out
 * of SECTION_SWITCH_KEYS.
 */
export const SETTINGS_SWITCH_KEYS = ["debt", "pension", ...SECTION_SWITCH_KEYS] as const;
export type SettingsSwitchKey = (typeof SETTINGS_SWITCH_KEYS)[number];

/** The rollout area each switch belongs to: a switch whose area is not open yet is not offered. */
export const SECTION_SWITCH_AREA: Readonly<Record<SettingsSwitchKey, FeatureKey>> = {
  debt: "debt",
  pension: "pension",
  tax: "selfAssessment",
  mortgage: "mortgage",
  landlord: "mortgage",
  invoicing: "workLog",
};

/**
 * The intros a person has seen, saved on the profile as `introsSeen` so web and phone agree:
 * `tour` is the tour before set-up; each section key is that section's first-visit intro.
 */
export const INTRO_KEYS = ["tour", ...SECTION_SWITCH_KEYS] as const;
export type IntroKey = (typeof INTRO_KEYS)[number];

export function isIntroKey(value: unknown): value is IntroKey {
  return typeof value === "string" && (INTRO_KEYS as ReadonlyArray<string>).includes(value);
}

/** The tour's five area screens, in journey order. */
export const TOUR_AREA_KEYS = ["pay", "budget", "debt", "savings", "accounts"] as const;
export type TourAreaKey = (typeof TOUR_AREA_KEYS)[number];

/** The rollout area a tour screen shows: a screen whose area is not open yet is skipped. */
export const TOUR_AREA_FEATURE: Readonly<Record<TourAreaKey, FeatureKey>> = {
  pay: "pay",
  budget: "budget",
  debt: "debt",
  savings: "savings",
  accounts: "accountsList",
};

/** The pages with a "How this page works" help. */
export const PAGE_HELP_KEYS = [
  "home",
  "pay",
  "budget",
  "debt",
  "savings",
  "pension",
  "retirement",
  "accounts",
  "mortgage",
  "tax",
  "invoicing",
] as const;
export type PageHelpKey = (typeof PAGE_HELP_KEYS)[number];
