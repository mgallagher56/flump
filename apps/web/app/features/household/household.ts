import type {
  AccountOwnership,
  HouseholdBudgetResponse,
  HouseholdOwnBudgetLine,
  HouseholdResponse,
  HouseholdRetirementResponse,
  HouseholdViewAccount,
  HouseholdViewResponse,
} from "@flump/api-contract";

/**
 * Households (E34 C3 and C4), behind the server's household switch. The web never holds a flag of
 * its own: the Settings tab, the join pages and the Me / Household switch exist only when the
 * backend answers GET /household, and a 404 or any other failure means none of them appear (fail
 * closed).
 */

/** One of the person's own accounts in Settings -> "What I share" (E34 C4). */
export interface HouseholdShareableAccount {
  id: string;
  name: string;
  type: HouseholdViewAccount["type"];
  ownership: AccountOwnership;
  balance: number;
  /** The currency it is kept in, which a bank account keeps when its owner changes country. */
  currency: string | null;
  /** Off by default; true only when the person chose to share this account. */
  shared: boolean;
  /** Whether its balances from before it was shared are shared too. Off by default. */
  includesPast: boolean;
}

/** What the settings loader hands the Household tab. Null in the loader means no tab at all. */
export interface HouseholdSettingsData {
  state: HouseholdResponse;
  /** The person's own accounts with their share state; null when not in one or unreadable. */
  shareableAccounts: Array<HouseholdShareableAccount> | null;
  /** The person's own budget lines with their share state; null when not in one or unreadable. */
  shareableBudgetLines: Array<HouseholdOwnBudgetLine> | null;
}

/**
 * What Dashboard, Accounts and History loaders hand the page for the Me / Household switch (E34
 * C4). Null when the household switch is off, the user is not in a household, or the probe fails
 * (fail closed).
 */
export interface HouseholdPageViewData {
  withName: string | null;
  /** From GET /household/view; null when the view could not be read while in a household. */
  view: HouseholdViewResponse | null;
  /** An amount needs converting and there is no recent rate: a notice shows in place of the figures. */
  ratesUnavailable?: boolean;
}

/**
 * What the Retirement loader hands the page for the Me / Household switch (E34 C6). Null when the
 * household switch is off, the user is not in a household, or the probe fails (fail closed).
 */
export interface HouseholdRetirementViewData {
  withName: string | null;
  /** From GET /household/retirement; null when it could not be read while in a household. */
  retirement: HouseholdRetirementResponse | null;
  /** The two people use different currencies: a notice shows, as retirement for two is UK only. */
  currenciesDiffer?: boolean;
}

/**
 * What the Budget loader hands the page for the Me / Household switch (E34 C5). Null when the
 * household switch is off, the user is not in a household, or the probe fails (fail closed).
 */
export interface HouseholdBudgetViewData {
  withName: string | null;
  /** From GET /household/budget; null when it could not be read while in a household. */
  budget: HouseholdBudgetResponse | null;
}

/** The Me / Household switch choice on Dashboard, Accounts, History, Budget and Retirement. */
export type HouseholdViewMode = "me" | "household";

/** The settings and retirement route actions' household intents. */
export const HOUSEHOLD_INTENT = {
  createLink: "household-create-link",
  cancelLink: "household-cancel-link",
  shareAccount: "household-share-account",
  includePastBalances: "household-include-past-balances",
  shareBudgetLine: "household-share-budget-line",
  retirementSharing: "household-retirement-sharing",
  retirementTarget: "household-retirement-target",
  incomeComparisonSharing: "household-income-comparison-sharing",
  leave: "household-leave",
} as const;
export type HouseholdIntent = (typeof HOUSEHOLD_INTENT)[keyof typeof HOUSEHOLD_INTENT];

export const isHouseholdIntent = (value: unknown): value is HouseholdIntent =>
  Object.values(HOUSEHOLD_INTENT).some((intent) => intent === value);

export type HouseholdActionData =
  | { intent: typeof HOUSEHOLD_INTENT.createLink; link: string; expiresAt: string }
  | { intent: typeof HOUSEHOLD_INTENT.cancelLink | typeof HOUSEHOLD_INTENT.leave; success: true }
  | { intent: typeof HOUSEHOLD_INTENT.shareAccount; accountId: string; shared: boolean }
  | {
      intent: typeof HOUSEHOLD_INTENT.includePastBalances;
      accountId: string;
      includesPast: boolean;
    }
  | { intent: typeof HOUSEHOLD_INTENT.shareBudgetLine; line: string; shared: boolean }
  | { intent: typeof HOUSEHOLD_INTENT.retirementSharing; sharesRetirementEstimate: boolean }
  | { intent: typeof HOUSEHOLD_INTENT.retirementTarget; yearlyGbp: number | null }
  | { intent: typeof HOUSEHOLD_INTENT.incomeComparisonSharing; sharesIncomeComparison: boolean }
  | {
      success: false;
      error: string;
      /** Refused because the last sign-in is too old: "Sign in again" shows with the message. */
      signInAgain?: true;
    };

/** Why an action failed, as the Household tab shows it. */
export interface HouseholdFailure {
  message: string;
  signInAgain: boolean;
}

/** One message for every unusable link (expired, used, cancelled, unknown, your own): 410. */
export const INVITE_UNUSABLE_MESSAGE =
  "This invitation link cannot be used. If you still want to join, ask for a new link.";

/** 409 `already_in_household`. */
export const ALREADY_IN_HOUSEHOLD_MESSAGE =
  "You are already in a household. To join a different one, leave your current household first.";

/** 429 on preview or accept. */
export const JOIN_BUSY_MESSAGE =
  "We could not check this link right now. Wait a few minutes, then open it again.";
