import { resolveQuickActions } from "@flump/api-contract";
import type { FeatureKey, QuickActionKey } from "@flump/api-contract";
import {
  CalendarCheck,
  ClipboardList,
  Coins,
  PiggyBank,
  Scale,
  TrendingDown,
  Wallet,
} from "@flump/icons/web";
import type { IconComponent } from "@flump/icons/web";
import { LOG_WORK_ROUTE } from "~/features/dashboard/components/WorkLogRow/WorkLogRow";
import { isPageEnabled } from "~/utils/pageConfig";
import type { AppPageKey } from "~/utils/pageConfig";
import { isFeatureOn, PAGE_FEATURE } from "~/utils/rollout";
import type { RolloutFeatures } from "~/utils/rollout";
import { isSelfEmployedWorkVisible } from "./navConfig";
import type { NavRouteFacts } from "./navConfig";

/**
 * The query parameter a page reads on load to open its add flow, then drops (`useAddParam`), as
 * Accounts reads `?add=1`. A plain link, so it works before hydration (#701) and from the phone
 * quick actions menu on another page.
 */
export const ADD_PARAM = "add";

/** Accounts: the add account dialog. */
export const ADD_ACCOUNT_ROUTE = `/app/accounts?${ADD_PARAM}=1`;
/** Accounts: the monthly check-in. */
export const CHECK_IN_ROUTE = "/app/accounts?checkIn=1";
/** Budget: the editor, with the everyday expenses add row open (as on the app). */
const ADD_EXPENSE_ROUTE = `/app/budget?${ADD_PARAM}=1`;
/** Cards and loans: the add a debt dialog. */
const ADD_DEBT_ROUTE = `/app/debt?${ADD_PARAM}=1`;
/** Pension: the add pension pot dialog. */
const ADD_PENSION_POT_ROUTE = `/app/pension?${ADD_PARAM}=1`;
/** Savings: the add savings account dialog. */
const ADD_SAVINGS_ACCOUNT_ROUTE = `/app/savings?${ADD_PARAM}=1`;

/** The phone quick actions button's id: where a flow opened from its menu returns focus. */
export const QUICK_ACTIONS_BUTTON_ID = "quick-actions-button";

/** Where the menu's "Choose quick actions" link goes: the setting in Settings, General. */
export const QUICK_ACTIONS_SETTING_ROUTE = "/app/settings?tab=general#settings-quick-actions";

/** The deep link each quick action opens: one definition per link. */
export const QUICK_ACTION_ROUTES: Readonly<Record<QuickActionKey, string>> = {
  addAccount: ADD_ACCOUNT_ROUTE,
  addExpense: ADD_EXPENSE_ROUTE,
  logWork: LOG_WORK_ROUTE,
  checkIn: CHECK_IN_ROUTE,
  addDebt: ADD_DEBT_ROUTE,
  addPensionPot: ADD_PENSION_POT_ROUTE,
  addSavingsAccount: ADD_SAVINGS_ACCOUNT_ROUTE,
};

/** Each quick action's icon in the menu: its page's navigation icon. */
export const QUICK_ACTION_ICONS: Readonly<Record<QuickActionKey, IconComponent>> = {
  addAccount: Scale,
  addExpense: Wallet,
  logWork: ClipboardList,
  checkIn: CalendarCheck,
  addDebt: TrendingDown,
  addPensionPot: Coins,
  addSavingsAccount: PiggyBank,
};

/** The page whose Sections you use switch decides a quick action (logWork has its own rule). */
const QUICK_ACTION_PAGE: Readonly<Record<Exclude<QuickActionKey, "logWork">, AppPageKey>> = {
  addAccount: "accounts",
  checkIn: "accounts",
  addExpense: "budget",
  addDebt: "debt",
  addPensionPot: "pension",
  addSavingsAccount: "savings",
};

/** Each quick action's own rollout flag, beside its page's (`PAGE_FEATURE`). */
const QUICK_ACTION_FEATURE: Readonly<Partial<Record<QuickActionKey, FeatureKey>>> = {
  logWork: "workLog",
  checkIn: "checkIn",
};

/** Whether a quick action's area is on (rollout flags): its own flag and its page's. */
export const isQuickActionAreaOn = (key: QuickActionKey, features: RolloutFeatures): boolean => {
  const own = QUICK_ACTION_FEATURE[key];
  if (own !== undefined && !isFeatureOn(features, own)) {
    return false;
  }
  return key === "logWork" || isFeatureOn(features, PAGE_FEATURE[QUICK_ACTION_PAGE[key]]);
};

/**
 * Whether a quick action's page is on for this person: off when its page is switched off in
 * Sections you use or its area is off (rollout flags); Log work only for people who work for
 * themselves (`isSelfEmployedWorkVisible`).
 */
export const isQuickActionAvailable = (
  enabledPages: Array<string> | null | undefined,
  key: QuickActionKey,
  facts: NavRouteFacts = {},
): boolean => {
  const features = facts.features ?? null;
  if (!isQuickActionAreaOn(key, features)) {
    return false;
  }
  const isChosen = (list: Array<string> | null | undefined, page: AppPageKey) =>
    isPageEnabled(list, page) && isFeatureOn(features, PAGE_FEATURE[page]);
  return key === "logWork"
    ? isSelfEmployedWorkVisible(enabledPages ?? [], isChosen, facts)
    : isChosen(enabledPages, QUICK_ACTION_PAGE[key]);
};

/** The profile fields the quick actions read. */
export interface QuickActionsProfile {
  quickActions?: ReadonlyArray<string> | null;
  enabledPages?: Array<string> | null;
  employmentType?: string | null;
}

/** The person's quick actions, in their order, without ones whose page is not on for them. */
export const quickActionsFor = (
  profile: QuickActionsProfile | null | undefined,
  features: RolloutFeatures = null,
) =>
  resolveQuickActions(profile?.quickActions, (key) =>
    isQuickActionAvailable(profile?.enabledPages, key, {
      selfEmployed: profile?.employmentType === "self-employed",
      features,
    }),
  );
