import { SECTION_SWITCH_KEYS, SETTINGS_SWITCH_KEYS } from "@flump/api-contract";
import type { SectionSwitchKey, SettingsSwitchKey } from "@flump/api-contract";

export type AppPageKey =
  | "accounts"
  | "budget"
  | "debt"
  | "savings"
  | "pension"
  | "retirement"
  | "mortgage"
  | "tax";

/**
 * The Home section cards. Accounts has none (owner, 12 Dec 2026: Accounts is the data every area
 * reads and writes, not an area of its own). Home leads with its net worth and links "Your
 * accounts" under it, so a card would only repeat that. The key stays a page key.
 */
export type DashboardWidgetKey = Exclude<AppPageKey, "accounts">;

export interface AppPageConfig {
  key: AppPageKey;
  label: string;
  route: string;
  description: string;
  category: "core" | "wealth" | "planning";
  badgeColor: string;
}

/**
 * Modules that are never offered as a toggle of their own (the dashboard's "Choose what shows
 * here" panel, Profile toggles, onboarding defaults) and instead follow another page: on when that
 * page is on. Retirement is open to everyone the beta lets in (owner, 20 Nov 2026, superseding
 * RD9); it builds on the pension pots, so it shows wherever Pension does. It has no dashboard
 * section. The key stays in `AppPageKey` and `APP_PAGES`.
 */
export const FOLLOWING_PAGE_KEYS: Readonly<Partial<Record<AppPageKey, AppPageKey>>> = {
  retirement: "pension",
};
const isFollowingPage = (key: AppPageKey): boolean => key in FOLLOWING_PAGE_KEYS;

export const ALL_PAGE_KEYS: Array<AppPageKey> = (
  [
    "accounts",
    "budget",
    "debt",
    "savings",
    "pension",
    "retirement",
    "mortgage",
    "tax",
  ] as Array<AppPageKey>
).filter((k) => !isFollowingPage(k));

export const APP_PAGES: Record<AppPageKey, AppPageConfig> = {
  accounts: {
    key: "accounts",
    label: "Accounts",
    route: "/app/accounts",
    description: "Your accounts and balance history",
    category: "core",
    badgeColor: "var(--colors-primary)",
  },
  budget: {
    key: "budget",
    label: "Budget",
    route: "/app/budget",
    description: "Income, spending, what is left over each month and breathing room",
    category: "core",
    badgeColor: "var(--colors-chart-warning)",
  },
  debt: {
    key: "debt",
    label: "Cards and loans",
    route: "/app/debt",
    description: "What you owe, when it would be paid off and when a 0% deal ends",
    category: "core",
    badgeColor: "var(--colors-status-danger-text)",
  },
  savings: {
    key: "savings",
    label: "Savings",
    route: "/app/savings",
    description: "Savings accounts, their interest rates (AER) and an estimate of growth",
    category: "wealth",
    badgeColor: "var(--colors-chart-wealth)",
  },
  pension: {
    key: "pension",
    label: "Pension",
    route: "/app/pension",
    description: "Pension pots, what you and your employer pay in, and salary sacrifice",
    category: "wealth",
    badgeColor: "var(--colors-chart-accent-purple)",
  },
  retirement: {
    key: "retirement",
    label: "Retirement",
    route: "/app/retirement",
    description: "Your retirement target, estimated yearly income in today's prices and housing",
    category: "planning",
    badgeColor: "var(--colors-chart-accent-purple)",
  },
  mortgage: {
    key: "mortgage",
    label: "Mortgage",
    route: "/app/mortgage",
    description: "Repayment schedule, overpayments and a comparison with saving",
    category: "wealth",
    badgeColor: "var(--colors-chart-warning)",
  },
  tax: {
    key: "tax",
    label: "Self Assessment",
    route: "/app/self-assessment",
    description: "Self-employed and rental income and costs, with a tax bill estimate",
    category: "planning",
    badgeColor: "var(--colors-chart-series2)",
  },
};

/** Whether a saved key is a Home section (a saved "accounts" from before is not). */
export const isDashboardWidgetKey = (key: string): key is DashboardWidgetKey =>
  key !== "accounts" && (ALL_PAGE_KEYS as Array<string>).includes(key);

export const ALL_DASHBOARD_WIDGET_KEYS: Array<DashboardWidgetKey> =
  ALL_PAGE_KEYS.filter(isDashboardWidgetKey);

/**
 * The section switches that are not pages (owner, 16 Dec 2026): `landlord` shows the buy to let
 * parts of Mortgage and Accounts, `invoicing` shows Work log and invoicing. They are kept in
 * `enabledPages` beside the page keys, so they have no route, no dashboard section and no entry in
 * `APP_PAGES`. `tax` and `mortgage` are section switches and pages both.
 */
export type SectionOnlyKey = Exclude<SectionSwitchKey, AppPageKey>;

/** Every key `enabledPages` can hold: the pages and the section switches that are not pages. */
export type EnabledKey = AppPageKey | SectionOnlyKey;

const isAppPageKey = (key: string): key is AppPageKey =>
  (ALL_PAGE_KEYS as Array<string>).includes(key) || key in FOLLOWING_PAGE_KEYS;

/** The section switches that are not pages, in the switches' order. */
export const SECTION_ONLY_KEYS: ReadonlyArray<SectionOnlyKey> = SECTION_SWITCH_KEYS.filter(
  (key): key is SectionOnlyKey => !isAppPageKey(key),
);

/**
 * Opt-in keys are off by default and switched on in Settings, on the intro's last screen or by
 * onboarding: Self Assessment (E16 D3-B), and the landlord and invoicing switches (owner, 16 Dec
 * 2026).
 */
export const OPT_IN_PAGE_KEYS: Array<EnabledKey> = ["tax", ...SECTION_ONLY_KEYS];
export const DEFAULT_ENABLED_PAGES: Array<AppPageKey> = ALL_PAGE_KEYS.filter(
  (k) => !OPT_IN_PAGE_KEYS.includes(k),
);
export const DEFAULT_DASHBOARD_WIDGETS: Array<DashboardWidgetKey> =
  DEFAULT_ENABLED_PAGES.filter(isDashboardWidgetKey);

/**
 * Whether a page or section switch is on. Nothing stored (missing, not a list, or empty) is the
 * default set, which holds no opt-in key.
 */
export function isPageEnabled(
  enabledPages: ReadonlyArray<string> | null | undefined,
  key: EnabledKey,
): boolean {
  const followed = isAppPageKey(key) ? FOLLOWING_PAGE_KEYS[key] : undefined;
  if (followed) {
    return isPageEnabled(enabledPages, followed);
  }
  if (!enabledPages || !Array.isArray(enabledPages) || enabledPages.length === 0) {
    return (DEFAULT_ENABLED_PAGES as Array<string>).includes(key); // Nothing stored: the default set, without opt-in modules
  }
  return enabledPages.includes(key);
}

/**
 * The stored list as the explicit keys it stands for: nothing stored (missing, not a list, or
 * empty) is the default set, so a change to one switch never turns the default pages off.
 */
export function explicitEnabledPages(
  enabledPages: ReadonlyArray<string> | null | undefined,
): Array<string> {
  return enabledPages && enabledPages.length > 0 ? [...enabledPages] : [...DEFAULT_ENABLED_PAGES];
}

/**
 * The stored list with the given section switches set on or off and every other key kept as it
 * was (nothing stored first stands for the default set). Switches left out of `choices` keep their
 * stored value. Switches set on are added at the end, in the switches' order.
 */
export function withSectionSwitches(
  enabledPages: ReadonlyArray<string> | null | undefined,
  choices: Readonly<Partial<Record<SettingsSwitchKey, boolean>>>,
): Array<string> {
  const base = explicitEnabledPages(enabledPages).filter(
    (key) => !(SETTINGS_SWITCH_KEYS as ReadonlyArray<string>).includes(key) || !(key in choices),
  );
  const added = SETTINGS_SWITCH_KEYS.filter((key) => choices[key] === true && !base.includes(key));
  return [...base, ...added];
}

/**
 * Module keys that no longer exist. `forecast` was a dashboard module until the growth forecaster
 * became a tab inside Savings (E16 D5-B); stored profiles may still carry it.
 */
const RETIRED_PAGE_KEYS: ReadonlySet<string> = new Set(["forecast"]);

/** Drops retired module keys from a stored key list. */
export function stripRetiredKeys<T extends string>(keys: ReadonlyArray<T>): Array<T> {
  return keys.filter((k) => !RETIRED_PAGE_KEYS.has(k));
}
