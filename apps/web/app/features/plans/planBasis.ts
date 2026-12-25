import { breathingRoomChoicesFromProfile, PortfolioSnapshot } from "@flump/finance-engine/budget";
import type {
  BreathingRoomChoices,
  BudgetPageRows,
  RawAccount,
  RawAccountDetail,
} from "@flump/finance-engine/budget";
import {
  comparePlan,
  planBreathingRoom,
  planLineFor,
  planPay,
  yearPlanFactsFromRows,
} from "@flump/finance-engine/plans";
import type {
  PayPage,
  PlanChange,
  PlanComparison,
  PlanSides,
  YearPlanFacts,
} from "@flump/finance-engine/plans";

import type { BudgetEntry } from "~/types/budget";

export interface PlanRows {
  accounts: Array<RawAccount>;
  accountDetails: Array<RawAccountDetail>;
  budgetEntries: Array<BudgetEntry>;
  userProfile: BudgetPageRows["profile"];
  today: string;
}

export interface PlanBasis {
  facts: YearPlanFacts;
  snapshot: PortfolioSnapshot;
  choices: BreathingRoomChoices | undefined;
  pay: PayPage;
}

export interface PlanOutcome {
  comparison: PlanComparison;
  breathingRoom: PlanSides<number | null>;
  stopsIncome: boolean;
}

export const savedCategories = (profile: PlanRows["userProfile"]): Array<string> => {
  const saved = profile?.customBudgetCategories;
  return Array.isArray(saved) ? saved.filter((name) => typeof name === "string") : [];
};

export const londonNoon = (date: string): Date => new Date(`${date}T12:00:00Z`);

export function planBasisFrom(rows: PlanRows): PlanBasis {
  const { accounts, accountDetails: details, budgetEntries, userProfile: profile } = rows;
  const today = londonNoon(rows.today);
  return {
    facts: yearPlanFactsFromRows({
      accounts,
      details,
      budgetEntries,
      profile,
      today,
    }),
    snapshot: new PortfolioSnapshot(accounts, details),
    choices: breathingRoomChoicesFromProfile(profile),
    pay: planPay(profile, today),
  };
}

export function planOutcome(
  { facts, snapshot, choices }: PlanBasis,
  changes: ReadonlyArray<PlanChange>,
): PlanOutcome {
  const comparison = comparePlan(facts, changes);
  return {
    comparison,
    breathingRoom: planBreathingRoom(facts, changes, comparison.periods[0], snapshot, choices),
    stopsIncome: changes.some(
      (change) =>
        change.kind === "stop" && planLineFor(facts.lines, change.line)?.isIncome === true,
    ),
  };
}
