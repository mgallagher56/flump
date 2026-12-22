import { DEFAULT_ENABLED_PAGES, OWN_PAGE_KEYS } from "@flump/api-contract";
import type { PageKey } from "@flump/api-contract";

export type AppPageKey = PageKey;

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
  key !== "accounts" && (OWN_PAGE_KEYS as ReadonlyArray<string>).includes(key);

export const ALL_DASHBOARD_WIDGET_KEYS: Array<DashboardWidgetKey> =
  OWN_PAGE_KEYS.filter(isDashboardWidgetKey);

export const DEFAULT_DASHBOARD_WIDGETS: Array<DashboardWidgetKey> =
  DEFAULT_ENABLED_PAGES.filter(isDashboardWidgetKey);

/**
 * Module keys that no longer exist. `forecast` was a dashboard module until the growth forecaster
 * became a tab inside Savings (E16 D5-B); stored profiles may still carry it.
 */
const RETIRED_PAGE_KEYS: ReadonlySet<string> = new Set(["forecast"]);

/** Drops retired module keys from a stored key list. */
export function stripRetiredKeys<T extends string>(keys: ReadonlyArray<T>): Array<T> {
  return keys.filter((k) => !RETIRED_PAGE_KEYS.has(k));
}
