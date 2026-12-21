// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { buildFinancialPicture, financialPictureInputFromRows } from "./picture/build.js";

/**
 * The figures Home's two-figure strip is built from, pinned from `buildFinancialPicture` before the
 * strip's rules moved into the engine (E12 S5b): the budget totals, the take-home and the consumer
 * debt total. Written and run against the unchanged engine first, so the split of the take-home
 * core and the new consumer debt selector are pinned to give the same figures in every case.
 */

const TAKE_HOME_ROW = {
  id: "row-take-home",
  category: "income",
  name: "Salary after tax",
  amount: 1,
  isIncome: true,
  linkKind: "take_home",
};
const RENT = { id: "row-rent", category: "housing", name: "Rent", amount: 950, isEssential: true };
const GROCERIES = {
  id: "row-groceries",
  category: "expenses",
  name: "Groceries",
  amount: 250,
  isEssential: true,
};
const EATING_OUT = { id: "row-eating-out", category: "expenses", name: "Eating out", amount: 90 };
const SAVINGS = { id: "row-savings", category: "savings", name: "Easy access", amount: 150 };
const SPENDING = [RENT, GROCERIES, EATING_OUT, SAVINGS];

const EMPLOYEE = {
  annualSalary: 36_000,
  employmentType: "employed",
  taxRegion: "ENGLAND",
  studentLoanPlans: [],
  pensionPercent: 5,
  isSalarySacrifice: false,
};

const CURRENT = { id: "acc-current", name: "Current account", type: "Current", balance: 1200 };
const CARD = { id: "acc-card", name: "Credit card", type: "Credit Card", balance: 1800 };
const PENSION = { id: "acc-pension", name: "Workplace pension", type: "Pension", balance: 24_000 };

interface Case {
  profile?: Record<string, unknown> | null;
  budgetEntries?: Array<Record<string, unknown>>;
  accounts?: Array<Record<string, unknown>>;
  /** The London date the picture is built on (the take-home reads the clock). */
  today?: string;
}

function stripFigures({
  profile = EMPLOYEE,
  budgetEntries = [],
  accounts = [CURRENT],
  today = "2026-11-27T12:00:00Z",
}: Case) {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(today));
  const picture = buildFinancialPicture(
    financialPictureInputFromRows({
      profile: profile as never,
      accounts: accounts as never,
      budgetEntries,
    }),
    { asOf: new Date(today) },
  );
  return {
    budget: picture.budget,
    takeHome: picture.takeHome,
    totalDebt: picture.debtSummary?.totalDebt ?? null,
  };
}

afterEach(() => {
  vi.useRealTimers();
});

const INCOME = {
  id: "row-income",
  category: "income",
  name: "Salary after tax",
  amount: 2085,
  isIncome: true,
};

/**
 * The three fields W5 added to the picture (`budget.value.workings`, `takeHome.value.workings` and
 * `takeHome.value.monthlyParts`), pinned from the engine as they are. Every figure the strip read
 * before W5 is unchanged; these only sit beside them.
 *
 * The employee's month in parts: Income Tax 361 + National Insurance 156 + pension 150 + take-home
 * 2,333 = 3,000, the pay before tax (36,000 / 12).
 */
const EMPLOYEE_MONTHLY_PARTS = {
  incomeTax: 361,
  nationalInsurance: 156,
  pension: 150,
  studentLoan: 0,
  takeHome: 2333,
};

/** The employee's take-home workings at 2026/27 rates (W5). */
const EMPLOYEE_TAKE_HOME_WORKINGS = {
  takeHome: {
    kind: "sum",
    figureLabel: "take-home pay",
    resultName: "take-home pay a month",
    parts: [
      {
        labelKey: "gross",
        label: "pay before tax",
        sign: "+",
        amount: 3000,
      },
      {
        labelKey: "taxAndNi",
        label: "tax and National Insurance",
        sign: "-",
        amount: 517,
      },
      {
        labelKey: "pensionAndLoan",
        label: "pension",
        sign: "-",
        amount: 150,
      },
    ],
    total: 2333,
    resultLabel: "take-home pay a month",
    notes: ["At 2026/27 UK rates."],
  },
  payBeforeTax: {
    kind: "formula",
    figureLabel: "monthly pay before tax",
    sentence: "£36,000 saved salary before tax divided by 12 = £3,000 a month.",
    lines: [
      { label: "Salary before tax a year", amount: "£36,000" },
      { op: "\u00f7", label: "Months", amount: "12" },
    ],
    result: { label: "Pay before tax a month", amount: "£3,000" },
    total: 3000,
    showPence: false,
  },
  secondCard: {
    kind: "sum",
    figureLabel: "tax and National Insurance",
    resultName: "tax and National Insurance a month",
    parts: [
      {
        labelKey: "incomeTax",
        label: "Income Tax",
        sign: "+",
        amount: 361,
      },
      {
        labelKey: "nationalInsurance",
        label: "National Insurance",
        sign: "+",
        amount: 156,
      },
    ],
    total: 517,
    resultLabel: "a month",
    notes: ["At 2026/27 UK rates."],
  },
  thirdCard: {
    kind: "formula",
    figureLabel: "pension",
    sentence:
      "Your 5% pension contribution before tax (£1,800 a year) divided by 12 = £150 a month.",
    lines: [
      { label: "Your 5% pension a year", amount: "£1,800" },
      { op: "\u00f7", label: "Months", amount: "12" },
    ],
    result: { label: "Your 5% pension a month", amount: "£150" },
    layoutNotes: ["Taken before tax."],
    total: 150,
  },
};

/** The same workings at 2027/28 rates, standing in for a later year (W5). */
const LATER_YEAR_TAKE_HOME_WORKINGS = {
  takeHome: {
    kind: "sum",
    figureLabel: "take-home pay",
    resultName: "take-home pay a month",
    parts: [
      {
        labelKey: "gross",
        label: "pay before tax",
        sign: "+",
        amount: 3000,
      },
      {
        labelKey: "taxAndNi",
        label: "tax and National Insurance",
        sign: "-",
        amount: 517,
      },
      {
        labelKey: "pensionAndLoan",
        label: "pension",
        sign: "-",
        amount: 150,
      },
    ],
    total: 2333,
    resultLabel: "take-home pay a month",
    notes: ["At 2027/28 UK rates."],
  },
  payBeforeTax: {
    kind: "formula",
    figureLabel: "monthly pay before tax",
    sentence: "£36,000 saved salary before tax divided by 12 = £3,000 a month.",
    lines: [
      { label: "Salary before tax a year", amount: "£36,000" },
      { op: "\u00f7", label: "Months", amount: "12" },
    ],
    result: { label: "Pay before tax a month", amount: "£3,000" },
    total: 3000,
    showPence: false,
  },
  secondCard: {
    kind: "sum",
    figureLabel: "tax and National Insurance",
    resultName: "tax and National Insurance a month",
    parts: [
      {
        labelKey: "incomeTax",
        label: "Income Tax",
        sign: "+",
        amount: 361,
      },
      {
        labelKey: "nationalInsurance",
        label: "National Insurance",
        sign: "+",
        amount: 156,
      },
    ],
    total: 517,
    resultLabel: "a month",
    notes: ["At 2027/28 UK rates."],
  },
  thirdCard: {
    kind: "formula",
    figureLabel: "pension",
    sentence:
      "Your 5% pension contribution before tax (£1,800 a year) divided by 12 = £150 a month.",
    lines: [
      { label: "Your 5% pension a year", amount: "£1,800" },
      { op: "\u00f7", label: "Months", amount: "12" },
    ],
    result: { label: "Your 5% pension a month", amount: "£150" },
    layoutNotes: ["Taken before tax."],
    total: 150,
  },
};

/** The same workings at 2027/28 rates, with the Plan 1 notice (W5). */
const PLAN_1_TAKE_HOME_WORKINGS = {
  takeHome: {
    kind: "sum",
    figureLabel: "take-home pay",
    resultName: "take-home pay a month",
    parts: [
      {
        labelKey: "gross",
        label: "pay before tax",
        sign: "+",
        amount: 3000,
      },
      {
        labelKey: "taxAndNi",
        label: "tax and National Insurance",
        sign: "-",
        amount: 517,
      },
      {
        labelKey: "pensionAndLoan",
        label: "pension",
        sign: "-",
        amount: 150,
      },
    ],
    total: 2333,
    resultLabel: "take-home pay a month",
    notes: [
      "At 2027/28 UK rates.",
      "The 2027/28 repayment threshold for this student loan plan is not published yet, so repayments are not included.",
    ],
  },
  payBeforeTax: {
    kind: "formula",
    figureLabel: "monthly pay before tax",
    sentence: "£36,000 saved salary before tax divided by 12 = £3,000 a month.",
    lines: [
      { label: "Salary before tax a year", amount: "£36,000" },
      { op: "\u00f7", label: "Months", amount: "12" },
    ],
    result: { label: "Pay before tax a month", amount: "£3,000" },
    total: 3000,
    showPence: false,
  },
  secondCard: {
    kind: "sum",
    figureLabel: "tax and National Insurance",
    resultName: "tax and National Insurance a month",
    parts: [
      {
        labelKey: "incomeTax",
        label: "Income Tax",
        sign: "+",
        amount: 361,
      },
      {
        labelKey: "nationalInsurance",
        label: "National Insurance",
        sign: "+",
        amount: 156,
      },
    ],
    total: 517,
    resultLabel: "a month",
    notes: [
      "At 2027/28 UK rates.",
      "The 2027/28 repayment threshold for this student loan plan is not published yet, so repayments are not included.",
    ],
  },
  thirdCard: {
    kind: "formula",
    figureLabel: "pension",
    sentence:
      "Your 5% pension contribution before tax (£1,800 a year) divided by 12 = £150 a month.",
    lines: [
      { label: "Your 5% pension a year", amount: "£1,800" },
      { op: "\u00f7", label: "Months", amount: "12" },
    ],
    result: { label: "Your 5% pension a month", amount: "£150" },
    layoutNotes: ["Taken before tax."],
    total: 150,
  },
};

/** The self-employed take-home a month in parts (W5). */
const SELF_EMPLOYED_MONTHLY_PARTS = {
  incomeTax: 457,
  nationalInsurance: 137,
  pension: 0,
  studentLoan: 0,
  takeHome: 2739,
};

/** The self-employed take-home workings (W5). */
const SELF_EMPLOYED_TAKE_HOME_WORKINGS = {
  takeHome: {
    kind: "sum",
    figureLabel: "take-home pay",
    resultName: "take-home pay a month",
    parts: [
      {
        labelKey: "gross",
        label: "pay before tax",
        sign: "+",
        amount: 3333,
      },
      {
        labelKey: "incomeTax",
        label: "Income Tax",
        sign: "-",
        amount: 457,
      },
      {
        labelKey: "nationalInsurance",
        label: "Class 4 National Insurance",
        sign: "-",
        amount: 137,
      },
    ],
    total: 2739,
    resultLabel: "take-home pay a month",
    notes: ["At 2026/27 UK rates."],
  },
  payBeforeTax: {
    kind: "formula",
    figureLabel: "monthly pay before tax",
    sentence: "£40,000 saved salary before tax divided by 12 = £3,333 a month.",
    lines: [
      { label: "Salary before tax a year", amount: "£40,000" },
      { op: "\u00f7", label: "Months", amount: "12" },
    ],
    result: { label: "Pay before tax a month", amount: "£3,333" },
    total: 3333,
    showPence: false,
  },
  secondCard: {
    kind: "formula",
    figureLabel: "Income Tax",
    sentence: "Income Tax of £5,486 a year divided by 12 = £457 a month.",
    lines: [
      { label: "Income Tax a year", amount: "£5,486" },
      { op: "\u00f7", label: "Months", amount: "12" },
    ],
    result: { label: "Income Tax a month", amount: "£457" },
    total: 457,
    notes: ["At 2026/27 UK rates."],
  },
  thirdCard: {
    kind: "formula",
    figureLabel: "National Insurance",
    sentence: "Class 4 National Insurance of £1,646 a year divided by 12 = £137 a month.",
    lines: [
      { label: "Class 4 National Insurance a year", amount: "£1,646" },
      { op: "\u00f7", label: "Months", amount: "12" },
    ],
    result: { label: "Class 4 National Insurance a month", amount: "£137" },
    total: 137,
    notes: ["At 2026/27 UK rates."],
  },
};

/** The budget workings for the typed income row with the four spending rows (W5). */
const TYPED_INCOME_BUDGET_WORKINGS = {
  surplus: {
    kind: "sum",
    figureLabel: "left over each month",
    resultName: "left over each month",
    parts: [
      {
        labelKey: "moneyIn",
        label: "money in",
        sign: "+",
        amount: 2085,
      },
      {
        labelKey: "goingOut",
        label: "going out",
        sign: "-",
        amount: 1290,
      },
      {
        labelKey: "saved",
        label: "saved",
        sign: "-",
        amount: 150,
      },
    ],
    total: 645,
    resultLabel: "left over each month",
    notes: [
      "Money in is your income after tax. Going out is the bills and spending in your budget. Saved is the savings in your budget.",
    ],
  },
  shortfall: null,
  income: {
    kind: "sum",
    figureLabel: "money in each month",
    parts: [
      {
        labelKey: "row-income",
        label: "Salary after tax",
        sign: "+",
        amount: 2085,
      },
    ],
    total: 2085,
    resultLabel: "money in each month",
  },
  goingOut: {
    kind: "sum",
    figureLabel: "going out each month",
    parts: [
      {
        labelKey: "essentials",
        label: "essential bills and debt",
        sign: "+",
        amount: 1200,
      },
      {
        labelKey: "discretionary",
        label: "other spending",
        sign: "+",
        amount: 90,
      },
    ],
    total: 1290,
    resultLabel: "going out each month",
    notes: ["The savings in your budget are shown on their own, as Saved."],
  },
  outgoings: {
    kind: "sum",
    figureLabel: "spending each month",
    parts: [
      {
        labelKey: "essentials",
        label: "essential bills and debt",
        sign: "+",
        amount: 1200,
      },
      {
        labelKey: "discretionary",
        label: "other spending",
        sign: "+",
        amount: 90,
      },
    ],
    total: 1290,
    resultLabel: "spending each month",
    notes: ["Planned savings in your budget are not counted here."],
  },
  saved: {
    kind: "sum",
    figureLabel: "saved each month",
    parts: [
      {
        labelKey: "row-savings",
        label: "Easy access",
        sign: "+",
        amount: 150,
      },
    ],
    total: 150,
    resultLabel: "saved each month",
    notes: ["The savings in your budget. They count against what is left over."],
  },
};

/** The same budget read through the linked row from a typed take-home (W5). */
const TYPED_TAKE_HOME_BUDGET_WORKINGS = {
  surplus: {
    kind: "sum",
    figureLabel: "left over each month",
    resultName: "left over each month",
    parts: [
      {
        labelKey: "moneyIn",
        label: "money in",
        sign: "+",
        amount: 2085,
      },
      {
        labelKey: "goingOut",
        label: "going out",
        sign: "-",
        amount: 1290,
      },
      {
        labelKey: "saved",
        label: "saved",
        sign: "-",
        amount: 150,
      },
    ],
    total: 645,
    resultLabel: "left over each month",
    notes: [
      "Money in is your income after tax. Going out is the bills and spending in your budget. Saved is the savings in your budget.",
    ],
  },
  shortfall: null,
  income: {
    kind: "sum",
    figureLabel: "money in each month",
    parts: [
      {
        labelKey: "linked:take-home",
        label: "Take-home pay",
        sign: "+",
        amount: 2085,
      },
    ],
    total: 2085,
    resultLabel: "money in each month",
  },
  goingOut: {
    kind: "sum",
    figureLabel: "going out each month",
    parts: [
      {
        labelKey: "essentials",
        label: "essential bills and debt",
        sign: "+",
        amount: 1200,
      },
      {
        labelKey: "discretionary",
        label: "other spending",
        sign: "+",
        amount: 90,
      },
    ],
    total: 1290,
    resultLabel: "going out each month",
    notes: ["The savings in your budget are shown on their own, as Saved."],
  },
  outgoings: {
    kind: "sum",
    figureLabel: "spending each month",
    parts: [
      {
        labelKey: "essentials",
        label: "essential bills and debt",
        sign: "+",
        amount: 1200,
      },
      {
        labelKey: "discretionary",
        label: "other spending",
        sign: "+",
        amount: 90,
      },
    ],
    total: 1290,
    resultLabel: "spending each month",
    notes: ["Planned savings in your budget are not counted here."],
  },
  saved: {
    kind: "sum",
    figureLabel: "saved each month",
    parts: [
      {
        labelKey: "row-savings",
        label: "Easy access",
        sign: "+",
        amount: 150,
      },
    ],
    total: 150,
    resultLabel: "saved each month",
    notes: ["The savings in your budget. They count against what is left over."],
  },
};

/** The budget workings for the linked take-home of 2,333 (W5). */
const LINKED_BUDGET_WORKINGS = {
  surplus: {
    kind: "sum",
    figureLabel: "left over each month",
    resultName: "left over each month",
    parts: [
      {
        labelKey: "moneyIn",
        label: "money in",
        sign: "+",
        amount: 2333,
      },
      {
        labelKey: "goingOut",
        label: "going out",
        sign: "-",
        amount: 1290,
      },
      {
        labelKey: "saved",
        label: "saved",
        sign: "-",
        amount: 150,
      },
    ],
    total: 893,
    resultLabel: "left over each month",
    notes: [
      "Money in is your income after tax. Going out is the bills and spending in your budget. Saved is the savings in your budget.",
    ],
  },
  shortfall: null,
  income: {
    kind: "sum",
    figureLabel: "money in each month",
    parts: [
      {
        labelKey: "linked:take-home",
        label: "Take-home pay",
        sign: "+",
        amount: 2333,
      },
    ],
    total: 2333,
    resultLabel: "money in each month",
  },
  goingOut: {
    kind: "sum",
    figureLabel: "going out each month",
    parts: [
      {
        labelKey: "essentials",
        label: "essential bills and debt",
        sign: "+",
        amount: 1200,
      },
      {
        labelKey: "discretionary",
        label: "other spending",
        sign: "+",
        amount: 90,
      },
    ],
    total: 1290,
    resultLabel: "going out each month",
    notes: ["The savings in your budget are shown on their own, as Saved."],
  },
  outgoings: {
    kind: "sum",
    figureLabel: "spending each month",
    parts: [
      {
        labelKey: "essentials",
        label: "essential bills and debt",
        sign: "+",
        amount: 1200,
      },
      {
        labelKey: "discretionary",
        label: "other spending",
        sign: "+",
        amount: 90,
      },
    ],
    total: 1290,
    resultLabel: "spending each month",
    notes: ["Planned savings in your budget are not counted here."],
  },
  saved: {
    kind: "sum",
    figureLabel: "saved each month",
    parts: [
      {
        labelKey: "row-savings",
        label: "Easy access",
        sign: "+",
        amount: 150,
      },
    ],
    total: 150,
    resultLabel: "saved each month",
    notes: ["The savings in your budget. They count against what is left over."],
  },
};

/** The budget workings for the self-employed linked take-home of 2,739 (W5). */
const SELF_EMPLOYED_BUDGET_WORKINGS = {
  surplus: {
    kind: "sum",
    figureLabel: "left over each month",
    resultName: "left over each month",
    parts: [
      {
        labelKey: "moneyIn",
        label: "money in",
        sign: "+",
        amount: 2739,
      },
      {
        labelKey: "goingOut",
        label: "going out",
        sign: "-",
        amount: 1290,
      },
      {
        labelKey: "saved",
        label: "saved",
        sign: "-",
        amount: 150,
      },
    ],
    total: 1299,
    resultLabel: "left over each month",
    notes: [
      "Money in is your income after tax. Going out is the bills and spending in your budget. Saved is the savings in your budget.",
    ],
  },
  shortfall: null,
  income: {
    kind: "sum",
    figureLabel: "money in each month",
    parts: [
      {
        labelKey: "linked:take-home",
        label: "Take-home pay",
        sign: "+",
        amount: 2739,
      },
    ],
    total: 2739,
    resultLabel: "money in each month",
  },
  goingOut: {
    kind: "sum",
    figureLabel: "going out each month",
    parts: [
      {
        labelKey: "essentials",
        label: "essential bills and debt",
        sign: "+",
        amount: 1200,
      },
      {
        labelKey: "discretionary",
        label: "other spending",
        sign: "+",
        amount: 90,
      },
    ],
    total: 1290,
    resultLabel: "going out each month",
    notes: ["The savings in your budget are shown on their own, as Saved."],
  },
  outgoings: {
    kind: "sum",
    figureLabel: "spending each month",
    parts: [
      {
        labelKey: "essentials",
        label: "essential bills and debt",
        sign: "+",
        amount: 1200,
      },
      {
        labelKey: "discretionary",
        label: "other spending",
        sign: "+",
        amount: 90,
      },
    ],
    total: 1290,
    resultLabel: "spending each month",
    notes: ["Planned savings in your budget are not counted here."],
  },
  saved: {
    kind: "sum",
    figureLabel: "saved each month",
    parts: [
      {
        labelKey: "row-savings",
        label: "Easy access",
        sign: "+",
        amount: 150,
      },
    ],
    total: 150,
    resultLabel: "saved each month",
    notes: ["The savings in your budget. They count against what is left over."],
  },
};

/** The linked budget workings with the Plan 1 notice (W5). */
const PLAN_1_BUDGET_WORKINGS = {
  surplus: {
    kind: "sum",
    figureLabel: "left over each month",
    resultName: "left over each month",
    parts: [
      {
        labelKey: "moneyIn",
        label: "money in",
        sign: "+",
        amount: 2333,
      },
      {
        labelKey: "goingOut",
        label: "going out",
        sign: "-",
        amount: 1290,
      },
      {
        labelKey: "saved",
        label: "saved",
        sign: "-",
        amount: 150,
      },
    ],
    total: 893,
    resultLabel: "left over each month",
    notes: [
      "Money in is your income after tax. Going out is the bills and spending in your budget. Saved is the savings in your budget.",
      "The 2027/28 repayment threshold for this student loan plan is not published yet, so repayments are not included.",
    ],
  },
  shortfall: null,
  income: {
    kind: "sum",
    figureLabel: "money in each month",
    parts: [
      {
        labelKey: "linked:take-home",
        label: "Take-home pay",
        sign: "+",
        amount: 2333,
      },
    ],
    total: 2333,
    resultLabel: "money in each month",
    notes: [
      "The 2027/28 repayment threshold for this student loan plan is not published yet, so repayments are not included.",
    ],
  },
  goingOut: {
    kind: "sum",
    figureLabel: "going out each month",
    parts: [
      {
        labelKey: "essentials",
        label: "essential bills and debt",
        sign: "+",
        amount: 1200,
      },
      {
        labelKey: "discretionary",
        label: "other spending",
        sign: "+",
        amount: 90,
      },
    ],
    total: 1290,
    resultLabel: "going out each month",
    notes: ["The savings in your budget are shown on their own, as Saved."],
  },
  outgoings: {
    kind: "sum",
    figureLabel: "spending each month",
    parts: [
      {
        labelKey: "essentials",
        label: "essential bills and debt",
        sign: "+",
        amount: 1200,
      },
      {
        labelKey: "discretionary",
        label: "other spending",
        sign: "+",
        amount: 90,
      },
    ],
    total: 1290,
    resultLabel: "spending each month",
    notes: ["Planned savings in your budget are not counted here."],
  },
  saved: {
    kind: "sum",
    figureLabel: "saved each month",
    parts: [
      {
        labelKey: "row-savings",
        label: "Easy access",
        sign: "+",
        amount: 150,
      },
    ],
    total: 150,
    resultLabel: "saved each month",
    notes: ["The savings in your budget. They count against what is left over."],
  },
};

/** The budget workings with income only (W5). */
const INCOME_ONLY_BUDGET_WORKINGS = {
  surplus: {
    kind: "sum",
    figureLabel: "left over each month",
    resultName: "left over each month",
    parts: [
      {
        labelKey: "moneyIn",
        label: "money in",
        sign: "+",
        amount: 2085,
      },
      {
        labelKey: "goingOut",
        label: "going out",
        sign: "-",
        amount: 0,
      },
    ],
    total: 2085,
    resultLabel: "left over each month",
    notes: [
      "Money in is your income after tax. Going out is the bills and spending in your budget. Saved is the savings in your budget.",
    ],
  },
  shortfall: null,
  income: {
    kind: "sum",
    figureLabel: "money in each month",
    parts: [
      {
        labelKey: "row-income",
        label: "Salary after tax",
        sign: "+",
        amount: 2085,
      },
    ],
    total: 2085,
    resultLabel: "money in each month",
  },
  goingOut: {
    kind: "sum",
    figureLabel: "going out each month",
    parts: [],
    total: 0,
    resultLabel: "going out each month",
    notes: ["The savings in your budget are shown on their own, as Saved."],
  },
  outgoings: {
    kind: "sum",
    figureLabel: "spending each month",
    parts: [],
    total: 0,
    resultLabel: "spending each month",
    notes: ["Planned savings in your budget are not counted here."],
  },
  saved: null,
};

/** The budget workings when spending is over income (W5). */
const SHORT_BUDGET_WORKINGS = {
  surplus: {
    kind: "sum",
    figureLabel: "short each month",
    resultName: "left over each month",
    parts: [
      {
        labelKey: "moneyIn",
        label: "money in",
        sign: "+",
        amount: 2085,
      },
      {
        labelKey: "goingOut",
        label: "going out",
        sign: "-",
        amount: 1950,
      },
      {
        labelKey: "saved",
        label: "saved",
        sign: "-",
        amount: 150,
      },
    ],
    total: -15,
    resultLabel: "each month",
    notes: [
      "Money in is your income after tax. Going out is the bills and spending in your budget. Saved is the savings in your budget.",
    ],
  },
  shortfall: {
    kind: "sum",
    figureLabel: "short each month",
    parts: [
      {
        labelKey: "goingOut",
        label: "going out",
        sign: "+",
        amount: 1950,
      },
      {
        labelKey: "saved",
        label: "saved",
        sign: "+",
        amount: 150,
      },
      {
        labelKey: "moneyIn",
        label: "money in",
        sign: "-",
        amount: 2085,
      },
    ],
    total: 15,
    resultLabel: "short each month",
    notes: [
      "Money in is your income after tax. Going out is the bills and spending in your budget. Saved is the savings in your budget.",
    ],
  },
  income: {
    kind: "sum",
    figureLabel: "money in each month",
    parts: [
      {
        labelKey: "row-income",
        label: "Salary after tax",
        sign: "+",
        amount: 2085,
      },
    ],
    total: 2085,
    resultLabel: "money in each month",
  },
  goingOut: {
    kind: "sum",
    figureLabel: "going out each month",
    parts: [
      {
        labelKey: "essentials",
        label: "essential bills and debt",
        sign: "+",
        amount: 1950,
      },
    ],
    total: 1950,
    resultLabel: "going out each month",
    notes: ["The savings in your budget are shown on their own, as Saved."],
  },
  outgoings: {
    kind: "sum",
    figureLabel: "spending each month",
    parts: [
      {
        labelKey: "essentials",
        label: "essential bills and debt",
        sign: "+",
        amount: 1950,
      },
    ],
    total: 1950,
    resultLabel: "spending each month",
    notes: ["Planned savings in your budget are not counted here."],
  },
  saved: {
    kind: "sum",
    figureLabel: "saved each month",
    parts: [
      {
        labelKey: "row-savings",
        label: "Easy access",
        sign: "+",
        amount: 150,
      },
    ],
    total: 150,
    resultLabel: "saved each month",
    notes: ["The savings in your budget. They count against what is left over."],
  },
};

/**
 * The employee's take-home in 2026/27. Pension 5% of 36,000 = 1,800 (net pay). Taxable
 * 36,000 - 1,800 - 12,570 = 21,630, tax 4,326. NI (36,000 - 12,570) x 8% = 1,874.40.
 * Take-home 36,000 - 1,800 - 4,326 - 1,874.40 = 27,999.60: 28,000 a year, 2,333 a month.
 */
const EMPLOYEE_TAKE_HOME_VALUE = {
  basis: "worked-out",
  monthly: 2333,
  annual: 28_000,
  incomeTax: 4326,
  nationalInsurance: 1874.4,
  studentLoan: 0,
  pension: 1800,
  taxYear: "2026/27",
  region: "ENGLAND_NI_WALES",
  workings: EMPLOYEE_TAKE_HOME_WORKINGS,
  monthlyParts: EMPLOYEE_MONTHLY_PARTS,
};
const EMPLOYEE_TAKE_HOME = {
  status: "known",
  provenance: "derived",
  value: EMPLOYEE_TAKE_HOME_VALUE,
};

/**
 * The typed income row with the four spending rows: income 2,085; essentials 950 + 250 = 1,200;
 * discretionary 90; savings 150. Left over 2,085 - 1,200 - 90 - 150 = 645.
 */
const TYPED_INCOME_BUDGET = {
  status: "known",
  provenance: "derived",
  value: {
    income: 2085,
    essentials: 1200,
    savings: 150,
    discretionary: 90,
    outgoings: 1290,
    surplus: 645,
    debtPayments: 0,
    hasIncome: true,
    hasEssentials: true,
    workings: TYPED_INCOME_BUDGET_WORKINGS,
  },
};

/** The linked take-home of 2,333 with the same spending: 2,333 - 1,200 - 90 - 150 = 893. */
const LINKED_BUDGET_VALUE = {
  ...TYPED_INCOME_BUDGET.value,
  income: 2333,
  surplus: 893,
  workings: LINKED_BUDGET_WORKINGS,
};

describe("the strip's figures from the picture (characterisation)", () => {
  it("an employee with a linked take-home row", () => {
    expect(stripFigures({ budgetEntries: [TAKE_HOME_ROW, ...SPENDING] })).toEqual({
      budget: { status: "known", provenance: "derived", value: LINKED_BUDGET_VALUE },
      takeHome: EMPLOYEE_TAKE_HOME,
      totalDebt: null,
    });
  });

  it("self-employed, with a linked take-home row", () => {
    // Profit 40,000: tax (40,000 - 12,570) x 20% = 5,486; Class 4 NI 27,430 x 6% = 1,645.80.
    // Take-home 40,000 - 5,486 - 1,645.80 = 32,868.20: 32,868 a year, 2,739 a month.
    // Left over 2,739 - 1,200 - 90 - 150 = 1,299.
    expect(
      stripFigures({
        profile: {
          annualSalary: 40_000,
          employmentType: "self-employed",
          taxRegion: "ENGLAND",
          studentLoanPlans: [],
          pensionPercent: 0,
        },
        budgetEntries: [TAKE_HOME_ROW, ...SPENDING],
      }),
    ).toEqual({
      budget: {
        status: "known",
        provenance: "derived",
        value: {
          ...LINKED_BUDGET_VALUE,
          income: 2739,
          surplus: 1299,
          workings: SELF_EMPLOYED_BUDGET_WORKINGS,
        },
      },
      takeHome: {
        status: "known",
        provenance: "derived",
        value: {
          basis: "worked-out",
          monthly: 2739,
          annual: 32_868,
          incomeTax: 5486,
          nationalInsurance: 1645.8,
          studentLoan: 0,
          pension: 0,
          taxYear: "2026/27",
          region: "ENGLAND_NI_WALES",
          workings: SELF_EMPLOYED_TAKE_HOME_WORKINGS,
          monthlyParts: SELF_EMPLOYED_MONTHLY_PARTS,
        },
      },
      totalDebt: null,
    });
  });

  it("a typed take-home read by the linked row", () => {
    // 2,085 typed as net pay: 2,085 x 12 = 25,020 a year. Left over 645, as the typed income.
    expect(
      stripFigures({
        profile: { monthlyTakeHome: 2085 },
        budgetEntries: [TAKE_HOME_ROW, ...SPENDING],
      }),
    ).toEqual({
      budget: {
        ...TYPED_INCOME_BUDGET,
        value: { ...TYPED_INCOME_BUDGET.value, workings: TYPED_TAKE_HOME_BUDGET_WORKINGS },
      },
      takeHome: {
        status: "known",
        provenance: "user",
        value: {
          basis: "typed",
          monthly: 2085,
          annual: 25_020,
          incomeTax: null,
          nationalInsurance: null,
          studentLoan: null,
          pension: null,
          taxYear: null,
          region: null,
        },
      },
      totalDebt: null,
    });
  });

  it("no budget is unknown, never £0", () => {
    expect(stripFigures({})).toEqual({
      budget: { status: "unknown", missing: ["budget"], reason: "not-set" },
      takeHome: EMPLOYEE_TAKE_HOME,
      totalDebt: null,
    });
  });

  it("income only: the surplus is the whole income", () => {
    // 2,085 with nothing taken off.
    expect(stripFigures({ budgetEntries: [INCOME] })).toEqual({
      budget: {
        status: "known",
        provenance: "derived",
        value: {
          income: 2085,
          essentials: 0,
          savings: 0,
          discretionary: 0,
          outgoings: 0,
          surplus: 2085,
          debtPayments: 0,
          hasIncome: true,
          hasEssentials: false,
          workings: INCOME_ONLY_BUDGET_WORKINGS,
        },
      },
      takeHome: EMPLOYEE_TAKE_HOME,
      totalDebt: null,
    });
  });

  it("short: spending over income gives a negative surplus", () => {
    // Essentials 1,700 + 250 = 1,950; savings 150. 2,085 - 1,950 - 150 = -15.
    expect(
      stripFigures({ budgetEntries: [INCOME, { ...RENT, amount: 1700 }, GROCERIES, SAVINGS] }),
    ).toEqual({
      budget: {
        status: "known",
        provenance: "derived",
        value: {
          income: 2085,
          essentials: 1950,
          savings: 150,
          discretionary: 0,
          outgoings: 1950,
          surplus: -15,
          debtPayments: 0,
          hasIncome: true,
          hasEssentials: true,
          workings: SHORT_BUDGET_WORKINGS,
        },
      },
      takeHome: EMPLOYEE_TAKE_HOME,
      totalDebt: null,
    });
  });

  it("no debts: no consumer debt total", () => {
    expect(stripFigures({ budgetEntries: [INCOME, ...SPENDING] })).toEqual({
      budget: TYPED_INCOME_BUDGET,
      takeHome: EMPLOYEE_TAKE_HOME,
      totalDebt: null,
    });
  });

  it("a credit card only is consumer debt", () => {
    // One card owing 400 (saved Overdraft accounts are current accounts now): the total owed is 400.
    expect(
      stripFigures({
        accounts: [CURRENT, { id: "acc-cc", name: "Card", type: "Credit Card", balance: 400 }],
        budgetEntries: [INCOME, ...SPENDING],
      }),
    ).toEqual({ budget: TYPED_INCOME_BUDGET, takeHome: EMPLOYEE_TAKE_HOME, totalDebt: 400 });
  });

  it("an overdrawn current account alone gives no debt summary", () => {
    // The overdrawn 400 is counted in liabilities, but no debt item is made for it, so the
    // summary (and the strip's debt total) is absent.
    expect(
      stripFigures({
        accounts: [{ ...CURRENT, balance: -400 }],
        budgetEntries: [INCOME, ...SPENDING],
      }),
    ).toEqual({ budget: TYPED_INCOME_BUDGET, takeHome: EMPLOYEE_TAKE_HOME, totalDebt: null });
  });

  it("a credit card beside a pension is the debt total", () => {
    expect(
      stripFigures({ accounts: [CURRENT, CARD, PENSION], budgetEntries: [INCOME, ...SPENDING] }),
    ).toEqual({ budget: TYPED_INCOME_BUDGET, takeHome: EMPLOYEE_TAKE_HOME, totalDebt: 1800 });
  });

  it("a pension and no debt", () => {
    expect(
      stripFigures({ accounts: [CURRENT, PENSION], budgetEntries: [INCOME, ...SPENDING] }),
    ).toEqual({ budget: TYPED_INCOME_BUDGET, takeHome: EMPLOYEE_TAKE_HOME, totalDebt: null });
  });

  it("Scotland in 2027/28, with no Scottish rates, refuses the take-home and the budget is unknown", () => {
    expect(
      stripFigures({
        profile: { ...EMPLOYEE, taxRegion: "SCOTLAND" },
        budgetEntries: [TAKE_HOME_ROW, ...SPENDING],
        today: "2027-06-01T12:00:00Z",
      }),
    ).toEqual({
      budget: { status: "unknown", missing: ["annualSalary"], reason: "not-set" },
      takeHome: {
        status: "unknown",
        missing: [],
        reason: "rates-not-published",
        notice:
          "Scottish Income Tax rates for 2027/28 are not published yet, so there is no estimate for this year.",
      },
      totalDebt: null,
    });
  });

  it("Plan 1 in 2027/28 is left out, and the budget says so", () => {
    // No published Plan 1 threshold for 2027/28: no repayment, so the take-home is the plain
    // employee's 2,333 (the 2027/28 allowance and bands are the same), and left over is 893.
    const notice =
      "The 2027/28 repayment threshold for this student loan plan is not published yet, so repayments are not included.";
    expect(
      stripFigures({
        profile: { ...EMPLOYEE, studentLoanPlans: ["PLAN_1"] },
        budgetEntries: [TAKE_HOME_ROW, ...SPENDING],
        today: "2027-06-01T12:00:00Z",
      }),
    ).toEqual({
      budget: {
        status: "known",
        provenance: "assumption",
        assumptions: [notice],
        value: { ...LINKED_BUDGET_VALUE, workings: PLAN_1_BUDGET_WORKINGS },
      },
      takeHome: {
        status: "known",
        provenance: "assumption",
        assumptions: [notice],
        value: {
          ...EMPLOYEE_TAKE_HOME_VALUE,
          taxYear: "2027/28",
          workings: PLAN_1_TAKE_HOME_WORKINGS,
        },
      },
      totalDebt: null,
    });
  });

  it("a date before the earliest supported year: the take-home is unknown, so is the budget", () => {
    expect(
      stripFigures({ budgetEntries: [TAKE_HOME_ROW, ...SPENDING], today: "2019-06-01T12:00:00Z" }),
    ).toEqual({
      budget: { status: "unknown", missing: ["annualSalary"], reason: "not-set" },
      takeHome: { status: "unknown", missing: [], reason: "unsupported-year" },
      totalDebt: null,
    });
  });

  it("a date after the latest supported year uses that year's rates", () => {
    // 1 June 2028 is in 2028/29; 2027/28 rates stand in, giving the same 2,333 and 893.
    expect(
      stripFigures({ budgetEntries: [TAKE_HOME_ROW, ...SPENDING], today: "2028-06-01T12:00:00Z" }),
    ).toEqual({
      budget: { status: "known", provenance: "derived", value: LINKED_BUDGET_VALUE },
      takeHome: {
        status: "known",
        provenance: "derived",
        value: {
          ...EMPLOYEE_TAKE_HOME_VALUE,
          taxYear: "2027/28",
          workings: LATER_YEAR_TAKE_HOME_WORKINGS,
        },
      },
      totalDebt: null,
    });
  });
});
