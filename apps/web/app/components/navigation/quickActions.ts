import {
  areaOfKey,
  QUICK_ACTION_PLACE,
  isPageEnabled,
  resolveQuickActions,
} from "@flump/api-contract";
import type { QuickActionKey } from "@flump/api-contract";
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
import { isFeatureOn } from "~/utils/rollout";
import type { RolloutFeatures } from "~/utils/rollout";
import type { NavRouteFacts } from "./navConfig";

/** Where "Log work" goes: the invoicing page, opened at its add form with the description focused. */
export const LOG_WORK_ROUTE = "/app/invoicing#log-work";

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

/** Whether a quick action's area is on (rollout flags): its own, if it has one, and its page's. */
export const isQuickActionAreaOn = (key: QuickActionKey, features: RolloutFeatures): boolean => {
  const { page, area } = QUICK_ACTION_PLACE[key];
  return [area, areaOfKey(page)].every((k) => k === undefined || isFeatureOn(features, k));
};

/**
 * Whether a quick action's page is on for this person: off when its page is switched off in
 * Sections you use or its area is off (rollout flags).
 */
export const isQuickActionAvailable = (
  enabledPages: Array<string> | null | undefined,
  key: QuickActionKey,
  facts: NavRouteFacts = {},
): boolean =>
  isQuickActionAreaOn(key, facts.features ?? null) &&
  isPageEnabled(enabledPages, QUICK_ACTION_PLACE[key].page);

/** The profile fields the quick actions read. */
export interface QuickActionsProfile {
  quickActions?: ReadonlyArray<string> | null;
  enabledPages?: Array<string> | null;
}

/** The person's quick actions, in their order, without ones whose page is not on for them. */
export const quickActionsFor = (
  profile: QuickActionsProfile | null | undefined,
  features: RolloutFeatures = null,
) =>
  resolveQuickActions(profile?.quickActions, (key) =>
    isQuickActionAvailable(profile?.enabledPages, key, { features }),
  );

/**
 * The top bar's Add menu (owner, 22 Dec 2026): the person's quick actions, and Log work for anyone
 * with invoicing on whether or not they picked it, since logging work from any page is what the
 * button was asked for.
 */
export const addMenuActionsFor = (
  profile: QuickActionsProfile | null | undefined,
  features: RolloutFeatures = null,
): Array<QuickActionKey> => {
  const picked = quickActionsFor(profile, features);
  const logWork = isQuickActionAvailable(profile?.enabledPages, "logWork", { features });
  return logWork && !picked.includes("logWork") ? [...picked, "logWork"] : picked;
};
