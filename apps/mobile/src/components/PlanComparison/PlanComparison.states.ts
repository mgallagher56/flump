import { comparePlan } from "@flump/finance-engine/plans";
import type { PlanChange, YearPlanFacts } from "@flump/finance-engine/plans";
import type { PlanComparisonProps } from "./PlanComparison";

const line = (id: string, name: string, amount: number, isIncome = false, category = "bills") => ({
  id,
  name,
  amount,
  category: isIncome ? "income" : category,
  frequency: "monthly",
  isIncome,
  isEssential: true,
});

const PAY = "77777777-7777-4777-8777-777777777741";
const FACTS: YearPlanFacts = {
  lines: [
    line(PAY, "Pay", 2000, true),
    line("77777777-7777-4777-8777-777777777742", "Rent", 1500),
    line("77777777-7777-4777-8777-777777777743", "Savings", 100, false, "savings"),
  ],
  savings: 1000,
  thisMonth: "2026-12",
};
const BOILER: PlanChange = {
  id: "77777777-7777-4777-8777-777777777744",
  kind: "add",
  name: "Boiler",
  category: "expenses",
  isIncome: false,
  isEssential: false,
  amount: 5000,
  frequency: "monthly",
  startMonth: "2027-02",
  endMonth: "2027-02",
};
const NO_PAY: PlanChange = {
  id: "77777777-7777-4777-8777-777777777745",
  kind: "stop",
  line: { entryId: PAY },
  lineName: "Pay",
  fromMonth: "2027-01",
  toMonth: null,
};
const props = {
  breathingRoom: { yours: 1.4, withPlan: 0.7 },
  stopsIncome: false,
  hasLinkedLines: false,
};

export const planComparisonStates = {
  bigCost: { ...props, comparison: comparePlan(FACTS, [BOILER]) },
  incomeStopped: { ...props, stopsIncome: true, comparison: comparePlan(FACTS, [NO_PAY]) },
  notSet: {
    ...props,
    breathingRoom: { yours: null, withPlan: null },
    hasLinkedLines: true,
    comparison: comparePlan({ ...FACTS, lines: [], savings: null }, []),
  },
} satisfies Record<string, PlanComparisonProps>;
