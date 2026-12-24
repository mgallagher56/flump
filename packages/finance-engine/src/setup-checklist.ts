/**
 * Home setup checklist steps and completion rules (E12 S15), shared between web and mobile so
 * both apps show the same steps in the same order and compute completion identically.
 */

import { accountCategory } from "./account-category.js";
import type { AccountCategoryInput } from "./account-category.js";

export type ChecklistStepKey =
  | "setup"
  | "budget"
  | "accounts"
  | "savings"
  | "pension"
  | "mortgage"
  | "tax";

export interface ChecklistStep {
  key: ChecklistStepKey;
  label: string;
  description: string;
  isComplete: boolean;
  actionLabel: string;
  href: string;
}

export interface SetupChecklistInputs {
  hasAccounts: boolean;
  hasBudget: boolean;
  hasSavings?: boolean;
  hasPension?: boolean;
  hasMortgageAccount: boolean;
  hasTax?: boolean;
  /** Set-up was left with "Save and exit" and never finished. */
  setUpUnfinished?: boolean;
  completedSteps: ReadonlyArray<string>;
  enabledPages?: ReadonlyArray<string>;
}

/**
 * Carrying on with set-up is offered only while nothing has been added: its last step adds accounts
 * and budget lines from the answers, which would count twice beside ones already there.
 */
function setUpStep(props: SetupChecklistInputs): Array<ChecklistStep> {
  if (!props.setUpUnfinished || props.hasAccounts || props.hasBudget) {
    return [];
  }
  return [
    {
      key: "setup",
      label: "Finish setting up",
      description: "Carry on from the answers you saved.",
      isComplete: props.completedSteps.includes("setup"),
      actionLabel: "Carry on",
      href: "/app/onboarding",
    },
  ];
}

/** App housekeeping only: each step adds figures to Flump, never a money task (R4). */
export function buildSetupChecklistSteps(props: SetupChecklistInputs): Array<ChecklistStep> {
  return [
    ...setUpStep(props),
    {
      key: "budget",
      label: "Add your monthly spending",
      description:
        "Split your spending into housing, bills, living costs and extras to see your breathing room.",
      isComplete: props.hasBudget || props.completedSteps.includes("budget"),
      actionLabel: "Add spending",
      href: "/app/budget",
    },
    {
      key: "accounts",
      label: "Add your accounts",
      description: "Add your current and savings accounts.",
      isComplete: props.hasAccounts || props.completedSteps.includes("accounts"),
      actionLabel: "Add account",
      href: "/app/accounts",
    },
    {
      key: "savings",
      label: "Add your savings rates",
      description: "Add the interest rate (AER) on each account and what you pay in each month.",
      isComplete: !!props.hasSavings || props.completedSteps.includes("savings"),
      actionLabel: "Add savings rates",
      href: "/app/savings",
    },
    {
      key: "pension",
      label: "Add your pension details",
      description: "Add what your employer pays in, and any other pension pots.",
      isComplete: !!props.hasPension || props.completedSteps.includes("pension"),
      actionLabel: "Add pension details",
      href: "/app/pension",
    },
    {
      key: "mortgage",
      label: "Add your mortgage details",
      description: "Add your balance, rate and term to see your repayment schedule.",
      isComplete: props.hasMortgageAccount || props.completedSteps.includes("mortgage"),
      actionLabel: "Add mortgage details",
      href: "/app/mortgage",
    },
    {
      key: "tax",
      label: "Add self-employed or rental income",
      description:
        "Add income and allowable expenses to see an estimate of your Self Assessment tax bill.",
      isComplete: Boolean(props.hasTax || props.completedSteps.includes("tax")),
      actionLabel: "Open Self Assessment",
      href: "/app/self-assessment",
    },
  ];
}

/** Filters setup checklist steps to those the user's enabled pages include. */
export function selectSetupChecklistSteps(props: SetupChecklistInputs): Array<ChecklistStep> {
  const all = buildSetupChecklistSteps(props);
  return props.enabledPages
    ? all.filter((s) => s.key === "setup" || props.enabledPages?.includes(s.key))
    : all;
}

export interface SetupChecklistRowFlags {
  hasAccounts: boolean;
  hasBudget: boolean;
  hasSavings: boolean;
  hasPension: boolean;
  hasMortgageAccount: boolean;
  hasTax: boolean;
}

/**
 * Derives checklist completion flags from saved API rows, matching web's Home loader.
 *
 * `currentTaxYearRecordsCount` is the number of tax records active in the current UK tax year
 * (`isRecordActiveInTaxYear`), not all saved records: web's Home counts only those
 * (`taxData.recordsCount`), so a record from an earlier year never completes the tax step.
 */
export function deriveSetupChecklistFlagsFromRows(input: {
  accounts: ReadonlyArray<AccountCategoryInput>;
  budgetEntries: ReadonlyArray<unknown>;
  completedSteps: ReadonlyArray<string>;
  currentTaxYearRecordsCount?: number;
}): SetupChecklistRowFlags {
  // The person's own only, as web's Home counts them: never a child's money.
  const savingsCount = input.accounts.filter((a) =>
    ["savings", "investments"].includes(accountCategory(a)),
  ).length;
  const pensionCount = input.accounts.filter((a) => a.type === "Pension").length;
  const mortgageCount = input.accounts.filter((a) => a.type === "Mortgage").length;
  return {
    hasAccounts: input.accounts.length > 0,
    hasBudget: input.completedSteps.includes("budget") || input.budgetEntries.length > 0,
    hasSavings: savingsCount > 0,
    hasPension: pensionCount > 0 || input.completedSteps.includes("pension"),
    hasMortgageAccount: mortgageCount > 0,
    hasTax: (input.currentTaxYearRecordsCount ?? 0) > 0,
  };
}
