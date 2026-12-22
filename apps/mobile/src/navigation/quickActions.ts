import {
  featureAllowedInCountry,
  DEFAULT_QUICK_ACTIONS,
  QUICK_ACTION_LABELS,
  resolveQuickActions,
} from "@flump/api-contract";
import type { FeatureKey, QuickActionKey } from "@flump/api-contract";
import { router } from "expo-router";
import { useCallback } from "react";
import type { RolloutFeatures } from "../data/features";
import { profileEmploymentType } from "../data/profile";
import { leaveChildcareHandOver } from "./childcareHandOver";
import { useOpenTab } from "./openTab";
import { isAreaOpen, isPageShown, isSelfEmployedWorkVisible, pageArea } from "./pageSwitches";
import type { MoreNavFacts, PageKey } from "./pageSwitches";
import { OPENER_PARAM } from "./sidebarNav";
import type { SharedPageOpener } from "./sidebarNav";

/**
 * The phone quick actions (Marc, 10 Dec 2026 build spec): what each key opens, which page it
 * belongs to, and the list the plus menu shows for a profile. Web's phone menu reads the same
 * keys, default and labels from `@flump/api-contract`.
 */

let requests = 0;

/**
 * A fresh value for a request param (`log`, `add`), so a page kept mounted as a tab takes the next
 * request too, even two in the same millisecond.
 */
function freshRequest(): string {
  requests += 1;
  return `${Date.now()}-${requests}`;
}

/**
 * Work log and invoicing, opened at its add sheet (Home's "Log work", the "Log work" quick action,
 * web's `#log-work`). A fresh `log` each press, so the page kept mounted as a tab opens the sheet
 * again.
 */
export const openLogWork = () =>
  router.push({ pathname: "/page/[key]", params: { key: "invoicing", log: freshRequest() } });

/**
 * The account add form (E12 S8), opened on a starting type when one is given, and told which page
 * opened it (`opener`, see `sidebarPlace`) when a page does. The global Add and plus quick actions
 * deliberately pass no opener: a global menu, so the sidebar marks Accounts. `subtype` starts a
 * home or property on its kind ("rental" from buy to let), as web's `initialSubtype` does.
 */
export function openAddAccount(
  type?: string,
  opener?: SharedPageOpener,
  subtype?: "home" | "rental",
): void {
  const params: Record<string, string> = {};
  if (type !== undefined) {
    params.type = type;
  }
  if (subtype !== undefined) {
    params.subtype = subtype;
  }
  if (opener !== undefined) {
    params[OPENER_PARAM] = opener;
  }
  router.push({ pathname: "/accounts/new", params });
}

/** The account form's starting types for the debt, pension pot and savings quick actions. */
export const ADD_ACCOUNT_TYPE = {
  debt: "Credit Card",
  pensionPot: "Pension",
  savings: "Saving",
  mortgage: "Mortgage",
} as const;

/** Budget's `add` value that opens its add sheet on everyday expenses. */
const ADD_EXPENSE_REQUEST_PREFIX = "expense";
/** Starts Budget's `add` value when the childcare calculator left a cost for it. */
export const CHILDCARE_REQUEST_PREFIX = "childcare";

/**
 * Settings, Preferences at the quick actions picker (the menu's "Choose quick actions"). Matches
 * the route's `focus` param.
 */
export const QUICK_ACTIONS_SETTINGS_FOCUS = "quick-actions";

/**
 * The page each quick action belongs to: hidden while that page is switched off (Sections you
 * use). Log work follows `isSelfEmployedWorkVisible`, as Work log and invoicing does in More. The
 * check-in is Accounts' own (web starts it there), so it goes with Accounts, as on web.
 */
/** A quick action's own rollout area, beside its page's: the check-in has its own flag. */
const QUICK_ACTION_AREA: Readonly<Partial<Record<QuickActionKey, FeatureKey>>> = {
  checkIn: "checkIn",
};

const QUICK_ACTION_PAGE: Readonly<Record<QuickActionKey, PageKey | "selfEmployedWork">> = {
  addAccount: "accounts",
  addExpense: "budget",
  logWork: "selfEmployedWork",
  checkIn: "accounts",
  addDebt: "debt",
  addPensionPot: "pension",
  addSavingsAccount: "savings",
};

/** Whether this country has a quick action's page: a pension pot is only for the UK. */
export function isQuickActionInCountry(
  key: QuickActionKey,
  country: string | null | undefined,
): boolean {
  const area = pageArea(QUICK_ACTION_PAGE[key]);
  return area === undefined || featureAllowedInCountry(area, country);
}

/** Whether a quick action's page is on for this person, so the menu may offer it. */
export function isQuickActionAvailable(
  enabledPages: ReadonlyArray<string> | null | undefined,
  key: QuickActionKey,
  facts: MoreNavFacts = {},
): boolean {
  const page = QUICK_ACTION_PAGE[key];
  const own = QUICK_ACTION_AREA[key];
  if (own !== undefined && !isAreaOpen(facts, own)) {
    return false;
  }
  return page === "selfEmployedWork"
    ? isSelfEmployedWorkVisible(enabledPages, facts)
    : isPageShown(enabledPages, page, facts);
}

/**
 * The quick actions the menu shows for a profile, through the contract's `resolveQuickActions`:
 * the saved pick (or the defaults) in order, less the keys whose page is off. With no profile read
 * yet, the defaults for the default pages.
 */
export function resolveMobileQuickActions(
  profile:
    | {
        readonly quickActions?: ReadonlyArray<string> | null;
        readonly enabledPages?: ReadonlyArray<string> | null;
        readonly employmentType?: unknown;
        readonly country?: string | null;
      }
    | null
    | undefined,
  features: RolloutFeatures = null,
): Array<QuickActionKey> {
  if (!profile) {
    return resolveQuickActions(DEFAULT_QUICK_ACTIONS, (key) =>
      isQuickActionAvailable(null, key, { features }),
    );
  }
  const facts = {
    selfEmployed: profileEmploymentType(profile) === "self-employed",
    features,
    country: profile.country,
  };
  return resolveQuickActions(profile.quickActions, (key) =>
    isQuickActionAvailable(profile.enabledPages, key, facts),
  );
}

/** A quick action's words, as the menu and Settings show them. */
export function quickActionLabel(key: QuickActionKey): string {
  return QUICK_ACTION_LABELS[key];
}

/** Budget at its add sheet (`/budget?add=`, a fresh value each time, as Work log's `log`). */
const budgetAddHref = (prefix: string) =>
  ({
    pathname: "/budget",
    params: { add: `${prefix}-${freshRequest()}` },
  }) as const;

/** Opens Budget's add sheet filled in with the childcare calculator's cost a month, to check and save. */
export function useAddChildcareToBudget(): (monthly: number) => void {
  const openTab = useOpenTab();
  return useCallback(
    (monthly: number) => {
      leaveChildcareHandOver(monthly);
      openTab(budgetAddHref(CHILDCARE_REQUEST_PREFIX));
    },
    [openTab],
  );
}

/**
 * Opens a quick action's add flow: the account form (on a starting type for a debt, a pension pot
 * or savings), the check-in, Work log and invoicing at its add sheet, or Budget at its add sheet on
 * everyday expenses.
 */
export function useOpenQuickAction(): (key: QuickActionKey) => void {
  const openTab = useOpenTab();
  return useCallback(
    (key: QuickActionKey) => {
      switch (key) {
        case "addAccount":
          openAddAccount();
          return;
        case "checkIn":
          router.push("/check-in");
          return;
        case "logWork":
          openLogWork();
          return;
        case "addExpense":
          openTab(budgetAddHref(ADD_EXPENSE_REQUEST_PREFIX));
          return;
        case "addDebt":
          openAddAccount(ADD_ACCOUNT_TYPE.debt);
          return;
        case "addPensionPot":
          openAddAccount(ADD_ACCOUNT_TYPE.pensionPot);
          return;
        case "addSavingsAccount":
          openAddAccount(ADD_ACCOUNT_TYPE.savings);
          return;
      }
    },
    [openTab],
  );
}

/** The account form, on a starting type when one is given. */
const addAccountPath = (type?: string) =>
  type === undefined ? "/accounts/new" : `/accounts/new?type=${encodeURIComponent(type)}`;

/**
 * Where a quick action's link goes (`flump://quick/<key>`, a home screen widget's button): the same
 * forms as `useOpenQuickAction`, as a path. Work log and Budget go through `/page/<key>`, which hands
 * their add request to the one set of tabs beneath instead of stacking a second set.
 */
export function quickActionPath(key: QuickActionKey): string {
  switch (key) {
    case "addAccount":
      return addAccountPath();
    case "checkIn":
      return "/check-in";
    case "logWork":
      return `/page/invoicing?log=${freshRequest()}`;
    case "addExpense":
      return `/page/budget?add=${ADD_EXPENSE_REQUEST_PREFIX}-${freshRequest()}`;
    case "addDebt":
      return addAccountPath(ADD_ACCOUNT_TYPE.debt);
    case "addPensionPot":
      return addAccountPath(ADD_ACCOUNT_TYPE.pensionPot);
    case "addSavingsAccount":
      return addAccountPath(ADD_ACCOUNT_TYPE.savings);
  }
}

/** Settings, Preferences opened at the quick actions picker. */
export const openQuickActionsSettings = () =>
  router.push({
    pathname: "/settings/preferences",
    params: { focus: QUICK_ACTIONS_SETTINGS_FOCUS },
  });

/** The saved pick (or the defaults) as distinct known keys, available or not, for Settings. */
export function quickActionsPickOf(
  saved: ReadonlyArray<string> | null | undefined,
  country?: string | null,
) {
  return resolveQuickActions(saved, (key) => isQuickActionInCountry(key, country));
}
