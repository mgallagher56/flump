import { PLAN_FORM_PROBLEM } from "@flump/copy/planAChangeForms";
import { emptyNextYearDraft } from "@flump/finance-engine/plans";
import type { NextYearDraft, YearPlanFacts } from "@flump/finance-engine/plans";
import type { PlanNextYearProps } from "./PlanNextYear";

type Line = YearPlanFacts["lines"][number];

const noop = () => undefined;
const line = (over: Partial<Line> & Pick<Line, "id" | "name">): Line => ({
  category: "expenses",
  amount: 100,
  frequency: "monthly",
  isIncome: false,
  isEssential: false,
  ...over,
});

const NEXT_YEAR_FACTS: YearPlanFacts = {
  thisMonth: "2026-12",
  savings: null,
  lines: [
    line({ id: "pay", name: "Pay", category: "income", isIncome: true, amount: 2400 }),
    line({ id: "rent", name: "Rent", category: "housing", amount: 950, ownership: "joint" }),
    line({ id: "energy", name: "Energy", category: "bills", amount: 120 }),
    line({ id: "phone", name: "Phone", category: "bills", amount: 0, notSet: true }),
    line({ id: "food", name: "Food", amount: 400 }),
    line({ id: "nursery", name: "Nursery", amount: 300, endMonth: "2027-08" }),
    line({
      id: "car",
      name: "Car insurance",
      category: "bills",
      amount: 600,
      frequency: "annual",
      dueMonths: [3],
    }),
    line({
      id: "xmas",
      name: "Christmas",
      amount: 480,
      oneOff: true,
      startMonth: "2026-12",
      endMonth: "2026-12",
    }),
  ],
};

const START = emptyNextYearDraft(NEXT_YEAR_FACTS, null);
const ANSWERED: NextYearDraft = {
  ...START,
  changed: {
    pay: { amount: 2500, from: "2027-04" },
    rent: { amount: 1000, from: "2027-06" },
    car: { amount: 660, from: null },
  },
  rises: { bills: { percent: 10, from: "2027-04", picked: ["energy"] } },
  again: ["xmas"],
};
const [PAY, RENT, ...OTHERS] = NEXT_YEAR_FACTS.lines;
const CHANGING: NextYearDraft = {
  ...emptyNextYearDraft(
    {
      ...NEXT_YEAR_FACTS,
      lines: [
        ...(PAY ? [PAY] : []),
        ...(RENT ? [{ ...RENT, amountChanges: [{ month: "2027-07", amount: 1050 }] }] : []),
        ...OTHERS,
      ],
    },
    null,
    [
      {
        id: "raise",
        kind: "amount",
        line: { entryId: "pay" },
        lineName: "Pay",
        to: { amount: 2500, frequency: "monthly" },
        fromMonth: "2027-04",
        toMonth: null,
      },
    ],
  ),
  changed: { rent: { amount: 1000, from: "2027-04" } },
};
const form = { errorOf: () => null, onTyped: noop, testID: "plan" };
const props = { draft: START, totals: null, hasChanges: false, form, onDraft: noop };

export const planNextYearStates = {
  start: props,
  answered: {
    ...props,
    draft: ANSWERED,
    hasChanges: true,
    totals: {
      yours: { income: 28_800, goingOut: 25_860, saved: 1800, leftOver: 1140, shortMonths: 1 },
      withPlan: { income: 29_700, goingOut: 26_270, saved: 1800, leftOver: 1630, shortMonths: 1 },
    },
  },
  changing: { ...props, draft: CHANGING },
  noTotals: { ...props, draft: ANSWERED, hasChanges: true },
  wrong: {
    ...props,
    draft: {
      ...START,
      changed: { pay: { amount: null, from: null } },
      rises: { bills: { percent: null, from: null, picked: ["energy"] } },
    },
    form: {
      ...form,
      errorOf: (field) => (field === "nextYear" ? PLAN_FORM_PROBLEM.nextYear : null),
    },
  },
  empty: { ...props, draft: emptyNextYearDraft({ lines: [], thisMonth: "2026-12" }, null) },
} satisfies Record<string, PlanNextYearProps>;
