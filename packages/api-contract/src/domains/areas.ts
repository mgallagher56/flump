import { featureAllowedInCountry, usesUkRules } from "./countries.js";
import type { FeatureKey } from "./features.js";
import {
  SECTION_SWITCH_KEYS,
  SETTINGS_SWITCH_KEYS,
  TOUR_AREA_FEATURE,
  TOUR_AREA_KEYS,
} from "./intro.js";
import type { SectionSwitchKey, SettingsSwitchKey, TourAreaKey } from "./intro.js";
import type { QuickActionKey } from "./quick-actions.js";

/**
 * The one list of what a person can switch on and off, and where every rollout area belongs (Marc,
 * 22 Dec 2026, plan "Set-up and feature choices"). Set-up, Settings, both menus, the phone tabs and
 * the quick actions read it on web and phone, so an area that set-up can leave off always has a
 * switch to bring it back.
 *
 * Three things decide whether an area shows, and they stay apart: it is open to the person (the
 * rollout flags, `features.ts`), their country has it (`countries.ts`), and they have it on (the
 * profile's `enabledPages`, read here). Switching an area off hides it and deletes nothing.
 */

/** The pages `enabledPages` can hold, in the menus' order. */
export const PAGE_KEYS = [
  "accounts",
  "budget",
  "debt",
  "savings",
  "pension",
  "retirement",
  "mortgage",
  "tax",
] as const;
export type PageKey = (typeof PAGE_KEYS)[number];

/** Every key `enabledPages` can hold: the pages, and the switches that are not pages. */
export type EnabledKey = PageKey | SettingsSwitchKey;

const isPageKey = (key: string): key is PageKey =>
  (PAGE_KEYS as ReadonlyArray<string>).includes(key);

const isSwitchKey = (key: string): key is SettingsSwitchKey =>
  (SETTINGS_SWITCH_KEYS as ReadonlyArray<string>).includes(key);

/** Whether a menu row's key is a page or a switch, so the person's list decides whether it shows. */
export const isEnabledKey = (key: string): key is EnabledKey => isPageKey(key) || isSwitchKey(key);

/** The rollout area of each page. */
export const PAGE_AREA: Readonly<Record<PageKey, FeatureKey>> = {
  accounts: "accountsList",
  budget: "budget",
  debt: "debt",
  savings: "savings",
  pension: "pension",
  retirement: "retirement",
  mortgage: "mortgage",
  tax: "selfAssessment",
};

interface AreaSwitch {
  /** The rollout area the switch belongs to: a switch whose area is not open is not offered. */
  readonly area: FeatureKey;
  /** On for a person with nothing stored. Every other switch is off until someone picks it. */
  readonly onByDefault?: true;
  /** Built on UK rules although its area is not. */
  readonly ukOnly?: true;
  /**
   * Offered only once its area is known to be open, never while the flags are unknown: for an area
   * nobody has chosen yet, so nothing of theirs is missing.
   */
  readonly onlyOnceOpen?: true;
}

const AREA_SWITCHES: Readonly<Record<SettingsSwitchKey, AreaSwitch>> = {
  debt: { area: "debt", onByDefault: true },
  pension: { area: "pension", onByDefault: true },
  tax: { area: "selfAssessment" },
  mortgage: { area: "mortgage", onByDefault: true },
  // Rent and yield come from Self Assessment records.
  landlord: { area: "mortgage", ukOnly: true },
  invoicing: { area: "workLog" },
  splitCosts: { area: "splitCosts", onlyOnceOpen: true },
  business: { area: "business", onlyOnceOpen: true },
};

/** Every switch What you use shows: the areas, and Partner mode, which is a profile field. */
export type FeatureSwitchKey = SettingsSwitchKey | "partner";

/** The groups What you use lists its switches in, and their order (Marc, 22 Dec 2026, mock-ups). */
export const FEATURE_SWITCH_GROUPS = [
  { key: "money", switches: ["debt", "mortgage", "pension"] },
  { key: "work", switches: ["tax", "invoicing", "landlord", "business"] },
  { key: "people", switches: ["splitCosts", "partner"] },
] as const satisfies ReadonlyArray<{
  readonly key: string;
  readonly switches: ReadonlyArray<FeatureSwitchKey>;
}>;
export type FeatureSwitchGroupKey = (typeof FEATURE_SWITCH_GROUPS)[number]["key"];

/** The switches marked "New" in What you use. Take a key out once it has been open a while. */
export const NEW_SWITCH_KEYS: ReadonlySet<FeatureSwitchKey> = new Set(["splitCosts"]);

/**
 * Where a rollout area belongs:
 * - `always`: there for everyone it is open to, with no switch.
 * - `switch`: it is the switch's own area.
 * - `within`: part of another switch's area, on and off with it.
 * - `setting`: off until a setting of its own is turned on, elsewhere.
 * An area gets a switch of its own only if it has its own page and many people would never use it.
 */
type AreaPlace =
  | { readonly kind: "always" | "setting" }
  | { readonly kind: "switch" | "within"; readonly key: SettingsSwitchKey };

const always: AreaPlace = { kind: "always" };
const ownSetting: AreaPlace = { kind: "setting" };
const own = (key: SettingsSwitchKey): AreaPlace => ({ kind: "switch", key });
const within = (key: SettingsSwitchKey): AreaPlace => ({ kind: "within", key });

/** Every rollout area's place. A new area does not compile until it says where it belongs. */
export const AREA_PLACE: Readonly<Record<FeatureKey, AreaPlace>> = {
  pay: always,
  budget: always,
  budgetDates: always,
  checkIn: always,
  calculators: always,
  savings: always,
  savingsGoals: always,
  accountsList: always,
  netWorthHistory: always,
  debt: own("debt"),
  mortgage: own("mortgage"),
  mortgageEstimates: always,
  pension: own("pension"),
  retirement: within("pension"),
  retirementMonthly: within("pension"),
  retirementLowerPay: within("pension"),
  retirementSpendingByAge: within("pension"),
  selfAssessment: own("tax"),
  workLog: own("invoicing"),
  imports: always,
  bankSync: ownSetting,
  connectAi: ownSetting,
  household: ownSetting,
  plus: always,
  plusForTwo: always,
  ask: ownSetting,
  driveReceipts: within("tax"),
  receiptReading: within("tax"),
  parentalLeave: always,
  splitCosts: own("splitCosts"),
  dateReminders: ownSetting,
  helpSignposts: always,
  breathingRoomTarget: always,
  taxPot: within("tax"),
  yourYear: always,
  homeWidget: ownSetting,
  mailingList: ownSetting,
  overpayBesidePension: within("mortgage"),
  business: own("business"),
  allowances: always,
};

/** The switch that shows or hides a key: its own, or the one its page belongs to. */
function switchOf(key: EnabledKey): SettingsSwitchKey | undefined {
  if (isSwitchKey(key)) {
    return key;
  }
  const place = AREA_PLACE[PAGE_AREA[key]];
  return "key" in place ? place.key : undefined;
}

/** The pages with a list entry of their own: Retirement has none, it follows Pension. */
export const OWN_PAGE_KEYS: ReadonlyArray<PageKey> = PAGE_KEYS.filter(
  (key) => (switchOf(key) ?? key) === key,
);

/** What a person with nothing stored has on. */
export const DEFAULT_ENABLED_PAGES: ReadonlyArray<PageKey> = OWN_PAGE_KEYS.filter(
  (key) => !isSwitchKey(key) || AREA_SWITCHES[key].onByDefault === true,
);

/**
 * The stored list as the explicit keys it stands for: nothing stored (missing or empty) is the
 * default set, so a change to one switch never turns the default pages off.
 */
export function explicitEnabledPages(
  enabledPages: ReadonlyArray<string> | null | undefined,
): Array<string> {
  return enabledPages && enabledPages.length > 0 ? [...enabledPages] : [...DEFAULT_ENABLED_PAGES];
}

/** Whether a page or switch is on for a person with this stored list. */
export function isPageEnabled(
  enabledPages: ReadonlyArray<string> | null | undefined,
  key: EnabledKey,
): boolean {
  return explicitEnabledPages(enabledPages).includes(switchOf(key) ?? key);
}

/** The rollout area of a page or switch, or undefined for any other key. */
export function areaOfKey(key: string): FeatureKey | undefined {
  if (isPageKey(key)) {
    return PAGE_AREA[key];
  }
  return isSwitchKey(key) ? AREA_SWITCHES[key].area : undefined;
}

/** Whether a switch is offered to a person in `country`. */
export function sectionSwitchAllowedInCountry(
  key: SettingsSwitchKey,
  country: string | null | undefined,
): boolean {
  const { area, ukOnly } = AREA_SWITCHES[key];
  return ukOnly ? usesUkRules(country) : featureAllowedInCountry(area, country);
}

/** The areas open to a person; null while they are not known, when every area counts as open. */
type OpenAreas = ReadonlyArray<FeatureKey> | null;

function isSwitchOpen(
  key: SettingsSwitchKey,
  features: OpenAreas,
  country: string | null | undefined,
): boolean {
  const { area, onlyOnceOpen } = AREA_SWITCHES[key];
  const open = features === null ? !onlyOnceOpen : features.includes(area);
  return open && sectionSwitchAllowedInCountry(key, country);
}

/** The switches Settings offers a person, in the switches' order. */
export function openSettingsSwitches(
  features: OpenAreas,
  country?: string | null,
): Array<SettingsSwitchKey> {
  return SETTINGS_SWITCH_KEYS.filter((key) => isSwitchOpen(key, features, country));
}

/** What you use's groups for a person, less the switches not open to them and any group left empty. */
export function openSwitchGroups(
  features: OpenAreas,
  country?: string | null,
): Array<{ key: FeatureSwitchGroupKey; switches: Array<FeatureSwitchKey> }> {
  const open = new Set<FeatureSwitchKey>([...openSettingsSwitches(features, country), "partner"]);
  return FEATURE_SWITCH_GROUPS.flatMap(({ key, switches }) => {
    const offered = switches.filter((item: FeatureSwitchKey) => open.has(item));
    return offered.length > 0 ? [{ key, switches: offered }] : [];
  });
}

/** The switches the tour's last screen offers a person, in the switches' order. */
export function openSectionSwitches(
  features: OpenAreas,
  country?: string | null,
): Array<SectionSwitchKey> {
  return SECTION_SWITCH_KEYS.filter((key) => isSwitchOpen(key, features, country));
}

/** The tour's screens whose area is open to a person, in journey order. */
export function openTourAreas(features: OpenAreas): Array<TourAreaKey> {
  return TOUR_AREA_KEYS.filter(
    (key) => features === null || features.includes(TOUR_AREA_FEATURE[key]),
  );
}

/** Which switches to set, on or off. A switch left out keeps its stored value. */
export type SettingsSwitchChoices = Readonly<Partial<Record<SettingsSwitchKey, boolean>>>;

/** A list with the given switches set; those on go at the end, in the switches' order. */
function withSwitches(list: ReadonlyArray<string>, choices: SettingsSwitchChoices): Array<string> {
  const kept = list.filter((key) => !(isSwitchKey(key) && key in choices));
  return [...kept, ...SETTINGS_SWITCH_KEYS.filter((key) => choices[key] === true)];
}

/** The stored list with the given switches set and every other key kept as it was. */
export function withSectionSwitches(
  enabledPages: ReadonlyArray<string> | null | undefined,
  choices: SettingsSwitchChoices,
): Array<string> {
  return withSwitches(explicitEnabledPages(enabledPages), choices);
}

/**
 * The profile change for some switches: the list, and the Home sections for the switches that are
 * pages. An empty Home list means every section is hidden, so it never becomes the default set; a
 * profile that carries none is not given one.
 */
export function sectionSwitchUpdate(
  profile: {
    readonly enabledPages?: ReadonlyArray<string> | null;
    readonly dashboardWidgets?: ReadonlyArray<string> | null;
  },
  choices: SettingsSwitchChoices,
): { enabledPages: Array<string>; dashboardWidgets?: Array<string> } {
  const sections: SettingsSwitchChoices = Object.fromEntries(
    Object.entries(choices).filter(([key]) => isPageKey(key)),
  );
  const enabledPages = withSectionSwitches(profile.enabledPages, choices);
  return profile.dashboardWidgets && Object.keys(sections).length > 0
    ? { enabledPages, dashboardWidgets: withSwitches(profile.dashboardWidgets, sections) }
    : { enabledPages };
}

/**
 * The switches an unfinished set-up's saved list holds. Set-up's question saves on or off
 * every switch a profile starts with, so once it is answered or skipped each one on is the person's
 * own choice, apart from a default their country does not have: that was never offered, so it says
 * nothing. One that is no default stays theirs, for when they move back.
 */
export function chosenSwitches(profile: {
  readonly enabledPages?: ReadonlyArray<string> | null;
  readonly country?: string | null;
}): Array<SettingsSwitchKey> {
  return SETTINGS_SWITCH_KEYS.filter(
    (key) =>
      profile.enabledPages?.includes(key) &&
      (sectionSwitchAllowedInCountry(key, profile.country) || !isPageEnabled([], key)),
  );
}

/**
 * The page or switch each quick action belongs to, hidden while that is off, and the rollout area of
 * its own if it has one.
 */
export const QUICK_ACTION_PLACE: Readonly<
  Record<QuickActionKey, { readonly page: EnabledKey; readonly area?: FeatureKey }>
> = {
  addAccount: { page: "accounts" },
  addExpense: { page: "budget" },
  logWork: { page: "invoicing" },
  checkIn: { page: "accounts", area: "checkIn" },
  addDebt: { page: "debt" },
  addPensionPot: { page: "pension" },
  addSavingsAccount: { page: "savings" },
};
