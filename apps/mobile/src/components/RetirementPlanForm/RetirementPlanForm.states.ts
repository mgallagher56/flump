import { PLAN_DETAILS } from "@flump/copy/retirement";
import { RETIREMENT_PLAN_SAVED } from "@flump/finance-engine/retirement";
import type { RetirementBudgetLineRow } from "@flump/finance-engine/retirement";
import { samplePage } from "../../features/retirement/retirementSample";
import type { RetirementPlanFormProps } from "./RetirementPlanForm";

const noop = () => {};

const SAVED_PLAN = {
  retirementAge: 65,
  planToAge: 90,
  statePensionAge: 67,
  statePensionQualifyingYears: 35,
  target: { kind: "typed" as const, yearlyAmount: 30_000 },
  growthRates: { lower: 0.02, middle: 0.04, higher: 0.06 },
  inflationRate: 0.025,
  excludedAccountIds: [],
};

const BUDGET_LINES: ReadonlyArray<RetirementBudgetLineRow> = [
  {
    line: {
      id: "11111111-1111-4111-8111-111111111111",
      name: "Food and household",
      category: "groceries",
      amount: 600,
      frequency: "monthly",
      isIncome: false,
      ownership: "joint",
      sharePercent: 50,
      endsByRetirement: false,
    },
    amountText: "£300 / monthly, your 50% share",
  },
  {
    line: {
      id: "22222222-2222-4222-8222-222222222222",
      name: "Travel",
      category: "leisure",
      amount: 200,
      frequency: "monthly",
      isIncome: false,
      ownership: "sole",
      sharePercent: null,
      endsByRetirement: false,
    },
    amountText: "£200 / monthly",
  },
];

function state(extra: Partial<RetirementPlanFormProps> = {}): RetirementPlanFormProps {
  return {
    savedPlan: SAVED_PLAN,
    accounts: samplePage.accounts,
    budgetLines: BUDGET_LINES,
    onSave: noop,
    ...extra,
  };
}

/** Named prop sets for the dev gallery and the component tests. */
export const retirementPlanFormStates = {
  owner: state(),
  budgetTarget: state({
    savedPlan: {
      ...SAVED_PLAN,
      target: {
        kind: "budget",
        lineSettings: [
          { budgetEntryId: "11111111-1111-4111-8111-111111111111", status: "stops" },
          {
            budgetEntryId: "22222222-2222-4222-8222-222222222222",
            status: { kind: "changes", monthlyAmount: 100 },
          },
        ],
      },
    },
  }),
  /** Two changes, and room for one more (`retirementSpendingByAge`). */
  spendingByAge: state({
    offersSpendingSteps: true,
    savedPlan: {
      ...SAVED_PLAN,
      spendingSteps: [
        { fromAge: 75, yearlyAmount: 24_000 },
        { fromAge: 85, yearlyAmount: 20_000 },
      ],
    },
  }),
  /** One pension salary pays into, and one that stays the same (`retirementFinalSalary`). */
  finalSalary: state({
    offersFinalSalary: true,
    savedPlan: {
      ...SAVED_PLAN,
      finalSalaryPensions: [
        { fromAge: 67, yearlyAmount: 10_000, risesWithPrices: true, paidFromSalary: true },
        { fromAge: 60, yearlyAmount: 2400, risesWithPrices: false, paidFromSalary: false },
      ],
    },
  }),
  emptyBudgetAndAccounts: state({
    savedPlan: { ...SAVED_PLAN, target: { kind: "budget", lineSettings: [] } },
    accounts: [],
    budgetLines: [],
  }),
  saving: state({ saving: true }),
  saveError: state({ saveError: PLAN_DETAILS.conflict }),
  saved: state({ saveSuccess: RETIREMENT_PLAN_SAVED }),
  savesLater: state({ savesLater: true }),
} satisfies Record<string, RetirementPlanFormProps>;
