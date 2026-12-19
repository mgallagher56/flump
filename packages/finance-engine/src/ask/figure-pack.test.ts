import { describe, expect, it } from "vite-plus/test";
import type { BudgetEntryItem } from "../ai-context-pack.js";
import { OMITTED_FIGURE_WORKING } from "../figure-workings-switch.js";
import { figureKnown, figureUnknown } from "../picture/figure.js";
import type { BudgetTotals } from "../picture/selectors/budget-totals.js";
import type { AccountFixedRateEnd } from "../picture/selectors/housing-cost.js";
import type { MonthlyPayParts, TakeHome } from "../picture/selectors/take-home.js";
import type { NetWorthPoint } from "../snapshots.js";
import type { UkTaxRegion } from "../types.js";
import { askPackForModel, buildAskFigurePack } from "./figure-pack.js";
import type { AskFigurePack, AskPicture, AskSlot } from "./figure-pack.js";

/**
 * Packs are built from a hand-made picture holding only the fields each pack reads, so every
 * expected value below is worked out by hand from the inputs, never from the engine.
 */
const BASE: AskPicture = {
  budget: figureUnknown(["budget"]),
  budgetRows: [],
  estimatedTaxDue: figureUnknown(["untaxedIncomeRecords"]),
  loanToValue: figureUnknown(["homeValue"]),
  fixedRateEnds: [],
  takeHome: figureUnknown(["annualSalary"]),
};

function picture(fields: Partial<AskPicture>): AskPicture {
  return { ...BASE, ...fields };
}

const NO_WORKING = OMITTED_FIGURE_WORKING;

function workedOut(region: UkTaxRegion, parts: MonthlyPayParts): TakeHome {
  return {
    basis: "worked-out",
    monthly: parts.takeHome,
    annual: parts.takeHome * 12,
    incomeTax: parts.incomeTax * 12,
    nationalInsurance: parts.nationalInsurance * 12,
    studentLoan: parts.studentLoan * 12,
    pension: parts.pension * 12,
    taxYear: "2026/27",
    region,
    monthlyParts: parts,
    workings: {
      takeHome: NO_WORKING,
      payBeforeTax: NO_WORKING,
      secondCard: NO_WORKING,
      thirdCard: NO_WORKING,
    },
  };
}

function fixEnd(date: string, monthsRemaining: number, ended: boolean): AccountFixedRateEnd {
  return { accountId: date, date, monthsRemaining, ended };
}

function point(
  month: string,
  netWorth: number,
  accounts: Array<[string, number, boolean]>,
  added: Array<string> = [],
): NetWorthPoint {
  return {
    month,
    netWorth,
    totalAssets: 0,
    totalLiabilities: 0,
    accounts: accounts.map(([accountId, value, isLiability]) => ({
      accountId,
      value,
      isLiability,
      carried: false,
    })),
    addedAccountIds: added,
    allCarried: false,
  };
}

function ready(pack: AskFigurePack): Extract<AskFigurePack, { status: "ready" }> {
  if (pack.status !== "ready") {
    throw new Error(`expected a ready pack, got missing ${pack.missing.join(", ")}`);
  }
  return pack;
}

function slot(pack: AskFigurePack, id: string): AskSlot | undefined {
  return ready(pack).slots.find((s) => s.id === id);
}

function row(
  over: Partial<BudgetEntryItem> & Pick<BudgetEntryItem, "name" | "category" | "amount">,
): BudgetEntryItem {
  return {
    id: over.name,
    frequency: "monthly",
    isIncome: false,
    isEssential: false,
    ...over,
  };
}

const ROWS: Array<BudgetEntryItem> = [
  row({ name: "Salary", category: "income", amount: 3000, isIncome: true }),
  row({ name: "Rent", category: "housing", amount: 1000, isEssential: true }),
  row({ name: "Netflix", category: "lifestyle", amount: 15.5 }),
  row({ name: "Gym", category: "lifestyle", amount: 42 }),
  row({ name: "ISA", category: "savings", amount: 200 }),
];

function budgetTotals(surplus: number): BudgetTotals {
  // Income 3,000; essentials 1,000 (rent); not Essential 57.50 (15.50 + 42); savings 200.
  return {
    income: 3000,
    essentials: 1000,
    savings: 200,
    discretionary: 57.5,
    outgoings: 1057.5,
    surplus,
    debtPayments: 0,
    hasIncome: true,
    hasEssentials: true,
    workings: {
      surplus: NO_WORKING,
      shortfall: NO_WORKING,
      income: NO_WORKING,
      goingOut: NO_WORKING,
      outgoings: NO_WORKING,
    },
  };
}

describe("budget pack", () => {
  const pack = buildAskFigurePack("budget-look-over", {
    accounts: [],
    picture: picture({ budget: figureKnown(budgetTotals(1742.5)), budgetRows: ROWS }),
  });

  it("gives every budget figure its own slot, in order", () => {
    // Category order: housing 1,000, savings 200, lifestyle 57.50. Lines: Gym 42, Netflix 15.50.
    expect(ready(pack).slots).toEqual([
      { id: "income", kind: "money", value: 3000, sent: 3000 },
      { id: "going_out", kind: "money", value: 1057.5, sent: 1060 },
      { id: "essentials", kind: "money", value: 1000, sent: 1000 },
      { id: "not_essential", kind: "money", value: 57.5, sent: 60 },
      { id: "savings", kind: "money", value: 200, sent: 200 },
      { id: "debt_payments", kind: "money", value: 0, sent: 0 },
      { id: "left_over", kind: "money", value: 1742.5, sent: 1740 },
      { id: "category_1", kind: "label", value: "Housing", sent: "Housing" },
      { id: "category_1_monthly", kind: "money", value: 1000, sent: 1000 },
      { id: "category_1_group", kind: "label", value: "Essential", sent: "Essential" },
      { id: "category_2", kind: "label", value: "Savings", sent: "Savings" },
      { id: "category_2_monthly", kind: "money", value: 200, sent: 200 },
      { id: "category_2_group", kind: "label", value: "savings", sent: "savings" },
      { id: "category_3", kind: "label", value: "Lifestyle", sent: "Lifestyle" },
      { id: "category_3_monthly", kind: "money", value: 57.5, sent: 60 },
      {
        id: "category_3_group",
        kind: "label",
        value: "not marked Essential",
        sent: "not marked Essential",
      },
      { id: "line_1", kind: "label", value: "Gym", sent: "Lifestyle 2" },
      { id: "line_1_monthly", kind: "money", value: 42, sent: 40 },
      { id: "line_2", kind: "label", value: "Netflix", sent: "Lifestyle 1" },
      { id: "line_2_monthly", kind: "money", value: 15.5, sent: 20 },
    ]);
    expect(ready(pack).flags).toEqual({ short: false, has_essentials: true, has_savings: true });
  });

  it("is not short at exactly nothing left over, and says when there is no saving", () => {
    const even = buildAskFigurePack("budget-look-over", {
      accounts: [],
      picture: picture({
        budget: figureKnown({ ...budgetTotals(0), savings: 0, hasEssentials: false }),
        budgetRows: ROWS,
      }),
    });
    expect(slot(even, "left_over")).toMatchObject({ value: 0, sent: 0 });
    expect(ready(even).flags).toEqual({ short: false, has_essentials: false, has_savings: false });
  });

  it("leaves out a £0 line, shows a trimmed name, and the neutral label for a blank one", () => {
    const rows = [
      row({ name: "Gift", category: "lifestyle", amount: 0 }),
      row({ name: "  Climbing  ", category: "lifestyle", amount: 30 }),
      row({ name: " ", category: "bills", amount: 20 }),
    ];
    const pack2 = buildAskFigurePack("budget-look-over", {
      accounts: [],
      picture: picture({ budget: figureKnown(budgetTotals(0)), budgetRows: rows }),
    });
    expect(slot(pack2, "line_1")).toEqual({
      id: "line_1",
      kind: "label",
      value: "Climbing",
      sent: "Lifestyle 2",
    });
    expect(slot(pack2, "line_2")).toMatchObject({ value: "Bills 1", sent: "Bills 1" });
    expect(slot(pack2, "line_3")).toBeUndefined();
  });

  it("shows a loosely typed built-in category by its fixed label", () => {
    const rows = [row({ name: "Water", category: " Bills", amount: 30, isEssential: true })];
    const pack2 = buildAskFigurePack("budget-look-over", {
      accounts: [],
      picture: picture({ budget: figureKnown(budgetTotals(0)), budgetRows: rows }),
    });
    expect(slot(pack2, "category_1")).toMatchObject({ value: "Bills", sent: "Bills" });
  });

  it("caps categories and lines, and shows the neutral label for a line with no name", () => {
    // Nine lifestyle-like categories of 10 to 90, and seven lines of 1 to 7.
    const rows = [
      ...Array.from({ length: 9 }, (_, i) =>
        row({ name: `c${i}`, category: `Custom ${i}`, amount: (i + 1) * 10, isEssential: true }),
      ),
      ...Array.from({ length: 7 }, (_, i) =>
        row({ name: `l${i}`, category: "lifestyle", amount: i + 1 }),
      ),
      row({ name: "", category: "bills", amount: 0.5 }),
    ];
    const capped = ready(
      buildAskFigurePack("budget-look-over", {
        accounts: [],
        picture: picture({ budget: figureKnown(budgetTotals(0)), budgetRows: rows }),
      }),
    );
    const ids = capped.slots.map((s) => s.id);
    expect(ids).toContain("category_8");
    expect(ids).not.toContain("category_9");
    expect(ids).toContain("line_6");
    expect(ids).not.toContain("line_7");
    // Largest line is l6 (7 a month); the 0.50 nameless line is seventh, so it is left out.
    expect(capped.slots.find((s) => s.id === "line_1")?.value).toBe("l6");
  });

  it("sends the left over rounded to £10 and keeps the exact figure to show", () => {
    // 1,742.50 / 10 = 174.25, rounds to 174, so £1,740 is sent.
    expect(slot(pack, "left_over")).toEqual({
      id: "left_over",
      kind: "money",
      value: 1742.5,
      sent: 1740,
    });
    expect(slot(pack, "short_by")).toBeUndefined();
    expect(ready(pack).flags.short).toBe(false);
  });

  it("lists the largest lines not marked Essential, savings left out, with neutral labels sent", () => {
    // Saved order labels: Salary "Income 1", Rent "Housing 1", Netflix "Lifestyle 1",
    // Gym "Lifestyle 2", ISA "Savings 1". Gym (42) is larger than Netflix (15.50).
    expect(slot(pack, "line_1")).toEqual({
      id: "line_1",
      kind: "label",
      value: "Gym",
      sent: "Lifestyle 2",
    });
    expect(slot(pack, "line_1_monthly")?.sent).toBe(40);
    expect(slot(pack, "line_2")).toMatchObject({ value: "Netflix", sent: "Lifestyle 1" });
    // 15.50 / 10 = 1.55, rounds to 2, so £20 is sent.
    expect(slot(pack, "line_2_monthly")?.sent).toBe(20);
    expect(slot(pack, "line_3")).toBeUndefined();
  });

  it("groups categories largest first with their group word", () => {
    // Housing 1,000 (Essential), savings 200, lifestyle 57.50.
    expect(slot(pack, "category_1")).toMatchObject({ value: "Housing", sent: "Housing" });
    expect(slot(pack, "category_1_group")?.value).toBe("Essential");
    expect(slot(pack, "category_2_group")?.value).toBe("savings");
    expect(slot(pack, "category_3")).toMatchObject({ value: "Lifestyle" });
    expect(slot(pack, "category_3_group")?.value).toBe("not marked Essential");
  });

  it("says short and gives the gap as a positive amount when spending is more than income", () => {
    const short = buildAskFigurePack("budget-look-over", {
      accounts: [],
      picture: picture({ budget: figureKnown(budgetTotals(-123)), budgetRows: ROWS }),
    });
    // |-123| = 123, sent as 120.
    expect(slot(short, "short_by")).toMatchObject({ value: 123, sent: 120 });
    expect(slot(short, "left_over")).toBeUndefined();
    expect(ready(short).flags.short).toBe(true);
  });

  it("sends a typed category under a neutral name and shows the person's own", () => {
    const rows = [...ROWS, row({ name: "Pony club", category: "Horse", amount: 2000 })];
    const custom = buildAskFigurePack("budget-look-over", {
      accounts: [],
      picture: picture({ budget: figureKnown(budgetTotals(0)), budgetRows: rows }),
    });
    expect(slot(custom, "category_1")).toEqual({
      id: "category_1",
      kind: "label",
      value: "Horse",
      sent: "Custom category 1",
    });
    expect(slot(custom, "line_1")).toMatchObject({ value: "Pony club", sent: "Entry 1" });
  });

  it("is missing what the budget lacks", () => {
    expect(
      buildAskFigurePack("budget-look-over", {
        accounts: [],
        picture: picture({ budget: figureUnknown(["budget"]), budgetRows: [] }),
      }),
    ).toEqual({ status: "missing", questionId: "budget-look-over", missing: ["budget"] });
    expect(
      buildAskFigurePack("budget-look-over", {
        accounts: [],
        picture: picture({
          budget: figureKnown({ ...budgetTotals(0), hasIncome: false }),
          budgetRows: [],
        }),
      }),
    ).toMatchObject({ status: "missing", missing: ["budgetIncome"] });
  });

  it("gives the model its slots and flags sorted by name, whatever order they were built in", () => {
    const shuffled = {
      ...ready(pack),
      slots: [...ready(pack).slots].reverse(),
      flags: { short: false, has_savings: true, has_essentials: true },
    };
    const forModel = askPackForModel(shuffled);
    expect(Object.keys(forModel.slots).slice(0, 3)).toEqual([
      "category_1",
      "category_1_group",
      "category_1_monthly",
    ]);
    expect(Object.keys(forModel.flags)).toEqual(["has_essentials", "has_savings", "short"]);
  });

  it("sorts by code unit, not by locale: an underscore after a digit, upper case before lower", () => {
    // Code units: "1" is 0x31, "B" 0x42, "_" 0x5F, "a" 0x61. localeCompare puts "_" before "1"
    // and "a" before "B", so it would give a, a_x, a1, B: a different text and hash.
    const base = ready(pack);
    const first = base.slots[0];
    if (!first) {
      throw new Error("the budget pack has slots");
    }
    const slotOf = (id: string): AskSlot => ({ ...first, id });
    const odd = {
      ...base,
      slots: ["a_x", "a1", "a", "B"].map(slotOf),
      flags: { b_x: true, b1: false, B: true },
    };
    const forModel = askPackForModel(odd);
    expect(Object.keys(forModel.slots)).toEqual(["B", "a", "a1", "a_x"]);
    expect(Object.keys(forModel.flags)).toEqual(["B", "b1", "b_x"]);
  });

  it("gives the model sent values only, never a typed name", () => {
    const sent = JSON.stringify(askPackForModel(ready(pack)));
    expect(sent).not.toContain("Gym");
    expect(sent).not.toContain("Netflix");
    expect(sent).not.toContain("1742.5");
    expect(askPackForModel(ready(pack))).toMatchObject({
      question: "budget-look-over",
      slots: { left_over: { kind: "money", value: 1740 } },
      flags: { short: false },
    });
  });
});

describe("pay pack", () => {
  it("adds the monthly parts back up to pay before tax", () => {
    const pack = buildAskFigurePack("pay-explained", {
      accounts: [],
      picture: picture({
        takeHome: figureKnown(
          workedOut("SCOTLAND", {
            takeHome: 2500,
            incomeTax: 300,
            nationalInsurance: 100,
            pension: 150,
            studentLoan: 50,
          }),
        ),
      }),
    });
    // 2,500 + 300 + 100 + 150 + 50 = 3,100.
    expect(ready(pack).slots).toEqual([
      { id: "pay_before_tax", kind: "money", value: 3100, sent: 3100 },
      { id: "income_tax", kind: "money", value: 300, sent: 300 },
      { id: "national_insurance", kind: "money", value: 100, sent: 100 },
      { id: "pension", kind: "money", value: 150, sent: 150 },
      { id: "student_loan", kind: "money", value: 50, sent: 50 },
      { id: "take_home", kind: "money", value: 2500, sent: 2500 },
      { id: "tax_region", kind: "label", value: "Scotland", sent: "Scotland" },
      { id: "tax_year", kind: "label", value: "2026/27", sent: "2026/27" },
    ]);
    expect(ready(pack).flags).toEqual({
      has_pension: true,
      has_student_loan: true,
      scottish_rates: true,
    });
  });

  it("says no pension or student loan when both are 0, outside Scotland", () => {
    const pack = buildAskFigurePack("pay-explained", {
      accounts: [],
      picture: picture({
        takeHome: figureKnown(
          workedOut("ENGLAND_NI_WALES", {
            takeHome: 2000,
            incomeTax: 200,
            nationalInsurance: 80,
            pension: 0,
            studentLoan: 0,
          }),
        ),
      }),
    });
    expect(slot(pack, "tax_region")?.value).toBe("England, Wales and Northern Ireland");
    expect(ready(pack).flags).toEqual({
      has_pension: false,
      has_student_loan: false,
      scottish_rates: false,
    });
  });

  it("passes an unknown take-home's missing facts through", () => {
    expect(
      buildAskFigurePack("pay-explained", {
        accounts: [],
        picture: picture({ takeHome: figureUnknown(["annualSalary", "taxRegion"]) }),
      }),
    ).toEqual({
      status: "missing",
      questionId: "pay-explained",
      missing: ["annualSalary", "taxRegion"],
    });
  });

  it("has nothing to explain for a typed take-home", () => {
    const pack = buildAskFigurePack("pay-explained", {
      accounts: [],
      picture: picture({
        takeHome: figureKnown<TakeHome>({
          basis: "typed",
          monthly: 2000,
          annual: 24_000,
          incomeTax: null,
          nationalInsurance: null,
          studentLoan: null,
          pension: null,
          taxYear: null,
          region: null,
        }),
      }),
    });
    expect(pack).toEqual({
      status: "missing",
      questionId: "pay-explained",
      missing: ["annualSalary"],
    });
  });
});

describe("mortgage pack", () => {
  const ltv = figureKnown({ percent: 74.6, homeValue: 300_050, mortgageBalance: 223_838 });

  it("picks the soonest fix still to end", () => {
    const pack = buildAskFigurePack("mortgage-fix-end", {
      accounts: [],
      picture: picture({
        loanToValue: ltv,
        fixedRateEnds: [
          fixEnd("2028-03-01", 27, false),
          fixEnd("2025-01-01", 0, true),
          fixEnd("2027-05-01", 17, false),
        ],
      }),
    });
    // 74.6 rounds to 75; 300,050 / 100 = 3,000.5 rounds to 3,001, so £300,100 is sent;
    // 223,838 / 100 = 2,238.38 rounds to 2,238, so £223,800.
    expect(ready(pack).slots).toEqual([
      { id: "loan_to_value", kind: "percent", value: 74.6, sent: 75 },
      { id: "home_value", kind: "money", value: 300_050, sent: 300_100 },
      { id: "mortgage_balance", kind: "money", value: 223_838, sent: 223_800 },
      { id: "months_to_fix_end", kind: "months", value: 17, sent: 17 },
    ]);
    expect(ready(pack).flags).toEqual({ fix_ended: false, more_than_one_fix: true });
  });

  it("uses the latest ended fix when none is still to come", () => {
    const pack = buildAskFigurePack("mortgage-fix-end", {
      accounts: [],
      picture: picture({
        loanToValue: ltv,
        fixedRateEnds: [
          fixEnd("2025-06-01", 0, true),
          fixEnd("2025-01-01", 0, true),
          fixEnd("2024-01-01", 0, true),
        ],
      }),
    });
    expect(ready(pack).flags).toEqual({ fix_ended: true, more_than_one_fix: true });
    const one = buildAskFigurePack("mortgage-fix-end", {
      accounts: [],
      picture: picture({ loanToValue: ltv, fixedRateEnds: [fixEnd("2027-05-01", 17, false)] }),
    });
    expect(ready(one).flags).toEqual({ fix_ended: false, more_than_one_fix: false });
  });

  it("uses a single fix that has already ended", () => {
    const pack = buildAskFigurePack("mortgage-fix-end", {
      accounts: [],
      picture: picture({ loanToValue: ltv, fixedRateEnds: [fixEnd("2025-01-01", 0, true)] }),
    });
    expect(ready(pack).flags).toEqual({ fix_ended: true, more_than_one_fix: false });
  });

  it("leaves out a buy-to-let mortgage's fix, which loan to value does not count", () => {
    const pack = buildAskFigurePack("mortgage-fix-end", {
      accounts: [
        { id: "2026-06-01", name: "Flat", accountSubtype: "btl_mortgage" },
        { id: "2027-05-01", name: "Home loan", accountSubtype: "residential_mortgage" },
      ],
      picture: picture({
        loanToValue: ltv,
        fixedRateEnds: [fixEnd("2026-06-01", 6, false), fixEnd("2027-05-01", 17, false)],
      }),
    });
    // The buy-to-let fix ends sooner but is not the home's: the home's 17 months is used.
    expect(slot(pack, "months_to_fix_end")?.value).toBe(17);
    expect(ready(pack).flags.more_than_one_fix).toBe(false);
    const onlyBtl = buildAskFigurePack("mortgage-fix-end", {
      accounts: [{ id: "2026-06-01", name: "Flat", accountSubtype: "btl_mortgage" }],
      picture: picture({ loanToValue: ltv, fixedRateEnds: [fixEnd("2026-06-01", 6, false)] }),
    });
    expect(onlyBtl).toMatchObject({ status: "missing", missing: ["fixedRateEnd"] });
  });

  it("is missing a fix end date or the loan to value", () => {
    expect(
      buildAskFigurePack("mortgage-fix-end", {
        accounts: [],
        picture: picture({ loanToValue: ltv, fixedRateEnds: [] }),
      }),
    ).toMatchObject({ status: "missing", missing: ["fixedRateEnd"] });
    expect(
      buildAskFigurePack("mortgage-fix-end", {
        accounts: [],
        picture: picture({ loanToValue: figureUnknown(["homeValue"]), fixedRateEnds: [] }),
      }),
    ).toMatchObject({ status: "missing", missing: ["homeValue"] });
  });
});

describe("tax pack", () => {
  it("takes each part from the estimate", () => {
    const pack = buildAskFigurePack("tax-estimate", {
      accounts: [],
      picture: picture({
        estimatedTaxDue: figureKnown({
          amount: 2100,
          taxYear: "2026/27",
          untaxedIncome: 9000,
          parts: { incomeTax: 2400, class4Ni: 300, paidThroughPaye: 600 },
          working: {
            kind: "sum",
            figureLabel: "tax due this tax year",
            total: 2100,
            parts: [
              { labelKey: "incomeTax", sign: "+", amount: 2400 },
              { labelKey: "class4Ni", sign: "+", amount: 300 },
              { labelKey: "paye", sign: "-", amount: 600 },
            ],
          },
        }),
      }),
    });
    // 2,400 + 300 - 600 = 2,100.
    expect(ready(pack).slots).toEqual([
      { id: "estimate", kind: "money", value: 2100, sent: 2100 },
      { id: "income_outside_paye", kind: "money", value: 9000, sent: 9000 },
      { id: "tax_year", kind: "label", value: "2026/27", sent: "2026/27" },
      { id: "income_tax", kind: "money", value: 2400, sent: 2400 },
      { id: "class_4_ni", kind: "money", value: 300, sent: 300 },
      { id: "paid_through_paye", kind: "money", value: 600, sent: 600 },
    ]);
    expect(ready(pack).flags).toEqual({
      nothing_to_pay: false,
      has_class_4_ni: true,
      has_paye: true,
    });
  });

  it("keeps the parts when PAYE covers the whole bill and the working is a sentence", () => {
    const pack = buildAskFigurePack("tax-estimate", {
      accounts: [],
      picture: picture({
        estimatedTaxDue: figureKnown({
          amount: 0,
          taxYear: "2026/27",
          untaxedIncome: 900,
          parts: { incomeTax: 3486, class4Ni: 0, paidThroughPaye: 3486 },
          working: { kind: "formula", figureLabel: "tax due", sentence: "Covered by PAYE." },
        }),
      }),
    });
    expect(slot(pack, "income_tax")?.value).toBe(3486);
    expect(slot(pack, "paid_through_paye")?.value).toBe(3486);
    expect(ready(pack).flags).toEqual({
      nothing_to_pay: true,
      has_class_4_ni: false,
      has_paye: true,
    });
  });

  it("says nothing went through PAYE when none did", () => {
    const pack = buildAskFigurePack("tax-estimate", {
      accounts: [],
      picture: picture({
        estimatedTaxDue: figureKnown({
          amount: 500,
          taxYear: "2026/27",
          untaxedIncome: 15_000,
          parts: { incomeTax: 500, class4Ni: 0, paidThroughPaye: 0 },
          working: OMITTED_FIGURE_WORKING,
        }),
      }),
    });
    expect(ready(pack).flags.has_paye).toBe(false);
  });

  it("passes the refusal notice through when rates are not published", () => {
    const pack = buildAskFigurePack("tax-estimate", {
      accounts: [],
      picture: picture({
        estimatedTaxDue: figureUnknown([], "rates-not-published", "Rates are not published yet."),
      }),
    });
    expect(pack).toEqual({
      status: "missing",
      questionId: "tax-estimate",
      missing: [],
      notice: "Rates are not published yet.",
    });
  });
});

describe("home pack", () => {
  const series = [
    // 10,000 - 5,000 = 5,000.
    point("2026-11", 5000, [
      ["isa", 10_000, false],
      ["mortgage", 5000, true],
    ]),
    // 10,500 - 4,800 + 1,000 = 6,700.
    point(
      "2026-12",
      6700,
      [
        ["isa", 10_500, false],
        ["mortgage", 4800, true],
        ["new", 1000, false],
      ],
      ["new"],
    ),
  ];
  const accountTypes = new Map([
    ["isa", "ISA"],
    ["mortgage", "Mortgage"],
    ["new", "Jane's pot"],
  ]);

  it("splits the change by account type, with a falling balance owed counted as a rise", () => {
    const pack = buildAskFigurePack("home-month-change", {
      accounts: [],
      picture: picture({}),
      netWorthSeries: series,
      accountTypes,
    });
    // 6,700 - 5,000 = 1,700 up. ISA +500; mortgage owed fell by 200, so net worth +200.
    expect(ready(pack).slots.map((s) => [s.id, s.value])).toEqual([
      ["net_worth_now", 6700],
      ["net_worth_before", 5000],
      ["change", 1700],
      ["new_accounts", 1000],
      ["group_1", "ISA"],
      ["group_1_change", 500],
      ["group_1_direction", "up"],
      ["group_2", "Mortgage"],
      ["group_2_change", 200],
      ["group_2_direction", "up"],
    ]);
    expect(ready(pack).flags).toEqual({
      rose: true,
      fell: false,
      new_accounts_added: true,
      new_accounts_lowered: false,
    });
    // A typed account type never leaves as typed.
    expect(JSON.stringify(ready(pack).slots)).not.toContain("Jane");
  });

  it("orders groups by size, says down for a fall, drops unchanged ones and reads the latest two months", () => {
    const fall = [
      point("2026-10", 0, [["old", 1, false]]),
      point("2026-11", 6000, [
        ["card", 100, true],
        ["cash", 500, false],
        ["loan", 1000, true],
        ["isa", 10_000, false],
      ]),
      // ISA -2,000; loan owed +300 so -300; cash unchanged; card owed 100 to 60, so +40.
      point(
        "2026-12",
        3800,
        [
          ["card", 60, true],
          ["cash", 500, false],
          ["loan", 1300, true],
          ["isa", 8000, false],
          ["owed", 200, true],
        ],
        ["owed"],
      ),
    ];
    const pack = buildAskFigurePack("home-month-change", {
      accounts: [],
      picture: picture({}),
      netWorthSeries: fall,
      accountTypes: new Map([
        ["isa", "ISA"],
        ["loan", "Loan"],
        ["cash", "Current"],
        ["card", "Credit Card"],
      ]),
    });
    expect(ready(pack).slots.map((s) => [s.id, s.value])).toEqual([
      ["net_worth_now", 3800],
      ["net_worth_before", 6000],
      // 6,000 - 3,800 = 2,200 down, sent as a positive amount.
      ["change", 2200],
      // The new account is a 200 balance owed.
      ["new_accounts", 200],
      ["group_1", "ISA"],
      ["group_1_change", 2000],
      ["group_1_direction", "down"],
      ["group_2", "Loan"],
      ["group_2_change", 300],
      ["group_2_direction", "down"],
      ["group_3", "Credit Card"],
      ["group_3_change", 40],
      ["group_3_direction", "up"],
    ]);
    expect(ready(pack).flags).toEqual({
      rose: false,
      fell: true,
      new_accounts_added: true,
      new_accounts_lowered: true,
    });
  });

  it("says neither rose nor fell when nothing changed, and calls an unknown type Other", () => {
    const flat = [
      point("2026-11", 100, [["x", 100, false]]),
      point("2026-12", 100, [["x", 100, false]]),
    ];
    const pack = buildAskFigurePack("home-month-change", {
      accounts: [],
      picture: picture({}),
      netWorthSeries: flat,
    });
    expect(ready(pack).flags).toEqual({
      rose: false,
      fell: false,
      new_accounts_added: false,
      new_accounts_lowered: false,
    });
    expect(slot(pack, "group_1")).toBeUndefined();
    const moved = [
      point("2026-11", 100, [["x", 100, false]]),
      point("2026-12", 150, [["x", 150, false]]),
    ];
    expect(
      slot(
        buildAskFigurePack("home-month-change", {
          accounts: [],
          picture: picture({}),
          netWorthSeries: moved,
        }),
        "group_1",
      )?.value,
    ).toBe("Other");
  });

  it("keeps the four largest account types", () => {
    const types = ["ISA", "Loan", "Current", "Pension", "GIA"];
    const before = point(
      "2026-11",
      0,
      types.map((t): [string, number, boolean] => [t, 100, false]),
    );
    // Changes of 10, 20, 30, 40 and 50: the 10 on ISA is the smallest and is left out.
    const after = point(
      "2026-12",
      150,
      types.map((t, i): [string, number, boolean] => [t, 100 + (i + 1) * 10, false]),
    );
    const pack = buildAskFigurePack("home-month-change", {
      accounts: [],
      picture: picture({}),
      netWorthSeries: [before, after],
      accountTypes: new Map(types.map((t) => [t, t])),
    });
    expect(
      ready(pack)
        .slots.filter((s) => /^group_\d$/.test(s.id))
        .map((s) => s.value),
    ).toEqual(["GIA", "Pension", "Current", "Loan"]);
  });

  it("compares the last two months with a check-in, skipping a month where everything is carried", () => {
    const carried = { ...point("2027-01", 6700, [["isa", 10_500, false]]), allCarried: true };
    const pack = buildAskFigurePack("home-month-change", {
      accounts: [],
      picture: picture({}),
      netWorthSeries: [...series, carried],
    });
    // The January point has no check-in, so the change is still December's 1,700.
    expect(slot(pack, "change")?.value).toBe(1700);
    expect(slot(pack, "net_worth_now")?.value).toBe(6700);
    expect(slot(pack, "net_worth_before")?.value).toBe(5000);
  });

  it("sends a small negative net worth as 0, never minus 0", () => {
    const below = [point("2026-11", -30, []), point("2026-12", -30, [])];
    const pack = buildAskFigurePack("home-month-change", {
      accounts: [],
      picture: picture({}),
      netWorthSeries: below,
    });
    // -30 / 100 = -0.3, rounds to -0, sent as 0.
    expect(Object.is(slot(pack, "net_worth_now")?.sent, 0)).toBe(true);
  });

  it("needs two recorded months", () => {
    expect(
      buildAskFigurePack("home-month-change", {
        accounts: [],
        picture: picture({}),
        netWorthSeries: series.slice(1),
      }),
    ).toMatchObject({ status: "missing", missing: ["checkInHistory"] });
    expect(
      buildAskFigurePack("home-month-change", { accounts: [], picture: picture({}) }),
    ).toMatchObject({
      status: "missing",
      missing: ["checkInHistory"],
    });
  });
});
