import { describe, expect, it } from "vite-plus/test";
import type { BudgetEntryItem } from "../../ai-context-pack.js";
import { formatFigureWorking } from "../../figure-working.js";
import { isFigureKnown } from "../figure.js";
import { budgetRowMonthly, selectBudgetTotals } from "./budget-totals.js";

const row = (over: Partial<BudgetEntryItem>): BudgetEntryItem => ({
  id: "r",
  category: "bills",
  name: "Row",
  amount: 0,
  frequency: "monthly",
  isIncome: false,
  isEssential: false,
  ...over,
});

describe("budgetRowMonthly", () => {
  it("converts weekly and annual rows to monthly", () => {
    expect(budgetRowMonthly({ amount: 120, frequency: "annual" })).toBe(10);
    expect(budgetRowMonthly({ amount: 12, frequency: "weekly" })).toBe(52);
    expect(budgetRowMonthly({ amount: 40, frequency: "monthly" })).toBe(40);
  });

  it("counts a joint row at the user's share (E34 C1)", () => {
    // £1,200 a month, joint with no share saved: 50%, so £600.
    expect(budgetRowMonthly({ amount: 1200, frequency: "monthly", ownership: "joint" })).toBe(600);
    // £120 a week at 25%: 120 x 52 / 12 = £520 a month, a quarter is £130.
    expect(
      budgetRowMonthly({ amount: 120, frequency: "weekly", ownership: "joint", sharePercent: 25 }),
    ).toBe(130);
    // A sole row keeps every penny, whatever share is stored.
    expect(budgetRowMonthly({ amount: 40, frequency: "monthly", ownership: "sole" })).toBe(40);
  });

  it("treats an unreadable amount as 0", () => {
    expect(budgetRowMonthly({ amount: Number.NaN, frequency: "monthly" })).toBe(0);
  });
});

describe("selectBudgetTotals", () => {
  it("is unknown with no rows, never £0", () => {
    expect(selectBudgetTotals([])).toEqual({
      status: "unknown",
      missing: ["budget"],
      reason: "not-set",
    });
  });

  it("totals joint rows at the user's share, income included (E34 C1)", () => {
    const fig = selectBudgetTotals([
      // Joint rental income £1,000 at 50%: £500 is mine.
      row({ id: "i", category: "income", amount: 1000, isIncome: true, ownership: "joint" }),
      // Joint rent £1,400 at 40%: £560 is mine.
      row({
        id: "r",
        category: "housing",
        amount: 1400,
        isEssential: true,
        ownership: "joint",
        sharePercent: 40,
      }),
      // Sole gym £30 in full.
      row({ id: "g", category: "expenses", amount: 30 }),
      // Joint savings £200 at 50%: £100.
      row({ id: "s", category: "savings", amount: 200, ownership: "joint" }),
    ]);
    if (!isFigureKnown(fig)) {
      throw new Error("expected known");
    }
    expect(fig.value).toMatchObject({
      income: 500,
      essentials: 560,
      discretionary: 30,
      savings: 100,
      outgoings: 590,
      // 500 - 560 - 30 - 100 = -190
      surplus: -190,
    });
  });

  it("splits income, essentials, savings and discretionary", () => {
    const fig = selectBudgetTotals([
      row({ id: "i", category: "income", amount: 2500, isIncome: true }),
      row({ id: "rent", category: "housing", amount: 900, isEssential: true }),
      row({ id: "card", category: "debt", amount: 100, isEssential: true }),
      // Savings is its own line even when flagged essential.
      row({ id: "isa", category: "savings", amount: 200, isEssential: true }),
      row({ id: "gym", category: "expenses", amount: 30 }),
      row({ id: "ins", category: "bills", amount: 120, frequency: "annual", isEssential: true }),
    ]);
    if (!isFigureKnown(fig)) {
      throw new Error("expected known");
    }
    expect(fig.value).toEqual({
      income: 2500,
      essentials: 1010,
      savings: 200,
      discretionary: 30,
      outgoings: 1040,
      surplus: 1260,
      debtPayments: 100,
      hasIncome: true,
      hasEssentials: true,
      workings: expect.objectContaining({
        surplus: expect.objectContaining({ total: 1260 }),
        // Going out is spending only (owner answer 3B): 900 + 100 + 10 + 30 = 1,040.
        goingOut: expect.objectContaining({ total: 1040 }),
        outgoings: expect.objectContaining({ total: 1040 }),
        // Saved is its own figure: the ISA's 200.
        saved: expect.objectContaining({ total: 200 }),
      }),
    });
    expect(fig.provenance).toBe("derived");
  });

  it("shows saved as its own line: left over is money in less going out less saved (3B)", () => {
    // Money in 3,000; rent 1,200 (essential); food 400; ISA 250 and pension top-up 50 (savings).
    // Going out: 1,200 + 400 = 1,600 (spending only). Saved: 250 + 50 = 300.
    // Left over: 3,000 - 1,600 - 300 = 1,100, as before the change.
    const fig = selectBudgetTotals([
      row({ id: "pay", category: "income", name: "Pay", amount: 3000, isIncome: true }),
      row({ id: "rent", category: "housing", name: "Rent", amount: 1200, isEssential: true }),
      row({ id: "food", category: "expenses", name: "Food", amount: 400 }),
      row({ id: "isa", category: "savings", name: "ISA", amount: 250 }),
      row({ id: "top", category: "savings", name: "Top-up", amount: 50 }),
    ]);
    if (!isFigureKnown(fig)) {
      throw new Error("expected known");
    }
    const { workings } = fig.value;
    expect(fig.value.surplus).toBe(1100);
    expect(workings.goingOut.total).toBe(1600);
    expect(
      workings.goingOut.kind === "sum" && workings.goingOut.parts.map((p) => p.labelKey),
    ).toEqual(["essentials", "discretionary"]);
    expect(workings.saved?.total).toBe(300);
    expect(workings.saved?.kind === "sum" && workings.saved.parts.map((p) => p.label)).toEqual([
      "ISA",
      "Top-up",
    ]);
    // The left over working: £3,000 money in - £1,600 going out - £300 saved = £1,100.
    expect(workings.surplus?.kind === "sum" && workings.surplus.parts).toEqual([
      { labelKey: "moneyIn", label: "money in", sign: "+", amount: 3000 },
      { labelKey: "goingOut", label: "going out", sign: "-", amount: 1600 },
      { labelKey: "saved", label: "saved", sign: "-", amount: 300 },
    ]);
  });

  it("shows a short budget's working with saved added to going out (3B)", () => {
    // Money in 1,000; rent 1,100; savings 100. Going out 1,100, saved 100.
    // Short: 1,100 + 100 - 1,000 = 200.
    const fig = selectBudgetTotals([
      row({ id: "pay", category: "income", name: "Pay", amount: 1000, isIncome: true }),
      row({ id: "rent", category: "housing", name: "Rent", amount: 1100, isEssential: true }),
      row({ id: "isa", category: "savings", name: "ISA", amount: 100 }),
    ]);
    if (!isFigureKnown(fig)) {
      throw new Error("expected known");
    }
    const { shortfall } = fig.value.workings;
    expect(shortfall?.total).toBe(200);
    expect(shortfall?.kind === "sum" && shortfall.parts).toEqual([
      { labelKey: "goingOut", label: "going out", sign: "+", amount: 1100 },
      { labelKey: "saved", label: "saved", sign: "+", amount: 100 },
      { labelKey: "moneyIn", label: "money in", sign: "-", amount: 1000 },
    ]);
  });

  it("has no saved working without a savings row", () => {
    const fig = selectBudgetTotals([
      row({ id: "pay", category: "income", amount: 1000, isIncome: true }),
      row({ id: "rent", category: "housing", amount: 500, isEssential: true }),
    ]);
    if (!isFigureKnown(fig)) {
      throw new Error("expected known");
    }
    expect(fig.value.workings.saved).toBeNull();
    // The left over working has no saved part: 1,000 - 500 = 500.
    expect(
      fig.value.workings.surplus?.kind === "sum" &&
        fig.value.workings.surplus.parts.map((p) => p.labelKey),
    ).toEqual(["moneyIn", "goingOut"]);
  });

  it("gives a negative surplus when spending is more than income", () => {
    const fig = selectBudgetTotals([
      row({ category: "income", amount: 1000, isIncome: true }),
      row({ category: "housing", amount: 1200, isEssential: true }),
    ]);
    if (!isFigureKnown(fig)) {
      throw new Error("expected known");
    }
    expect(fig.value.surplus).toBe(-200);
  });

  it("knows the totals but flags missing income rows", () => {
    const fig = selectBudgetTotals([row({ category: "housing", amount: 800, isEssential: true })]);
    if (!isFigureKnown(fig)) {
      throw new Error("expected known");
    }
    expect(fig.value.hasIncome).toBe(false);
    expect(fig.value.income).toBe(0);
  });
});

describe("selectBudgetTotals essentials flag", () => {
  it("does not count £0 suggested essential rows as essentials entered", () => {
    const fig = selectBudgetTotals([
      row({ category: "housing", name: "Rent / Mortgage", amount: 0, isEssential: true }),
    ]);
    if (!isFigureKnown(fig)) {
      throw new Error("expected known");
    }
    expect(fig.value.hasEssentials).toBe(false);
  });
});

describe("selectBudgetTotals income flag (BU-8)", () => {
  it("does not count a £0 income row as income entered", () => {
    // Wizard saves "Salary" with no amount as £0, plus rent £900.
    // Income is not known, so hasIncome must be false (like hasEssentials),
    // and the page shows left over as unknown rather than "short by £900".
    const fig = selectBudgetTotals([
      row({ category: "income", name: "Salary", amount: 0, isIncome: true }),
      row({ category: "housing", name: "Rent", amount: 900, isEssential: true }),
    ]);
    if (!isFigureKnown(fig)) {
      throw new Error("expected known");
    }
    expect(fig.value.hasIncome).toBe(false);
    expect(fig.value.essentials).toBe(900);
  });

  it("counts income once one row has an amount above £0", () => {
    // £0 Salary plus £1,500 Freelance: income 0 + 1,500 = 1,500; hasIncome true.
    const fig = selectBudgetTotals([
      row({ category: "income", name: "Salary", amount: 0, isIncome: true }),
      row({ category: "income", name: "Freelance", amount: 1500, isIncome: true }),
    ]);
    if (!isFigureKnown(fig)) {
      throw new Error("expected known");
    }
    expect(fig.value.hasIncome).toBe(true);
    expect(fig.value.income).toBe(1500);
  });
});

describe("selectBudgetTotals carries what the take-home leaves out", () => {
  const NOTE = "A loan is left out.";
  const rent = row({ category: "housing", name: "Rent", amount: 900, isEssential: true });
  const linkedPay = (amount: number) =>
    row({ category: "income", name: "Pay", amount, isIncome: true, linked: "take_home" });

  it("adds the note as an assumption when the linked take-home line is counted", () => {
    const fig = selectBudgetTotals([linkedPay(2000), rent], [NOTE]);
    if (!isFigureKnown(fig)) {
      throw new Error("expected known");
    }
    expect(fig.provenance).toBe("assumption");
    expect(fig.assumptions).toEqual([NOTE]);
  });

  it("stays derived when the take-home leaves nothing out", () => {
    const fig = selectBudgetTotals([linkedPay(2000), rent], []);
    if (!isFigureKnown(fig)) {
      throw new Error("expected known");
    }
    expect(fig.provenance).toBe("derived");
    expect(fig.assumptions).toBeUndefined();
  });

  it("adds no note when the linked take-home line counts £0", () => {
    const fig = selectBudgetTotals([linkedPay(0), rent], [NOTE]);
    if (!isFigureKnown(fig)) {
      throw new Error("expected known");
    }
    expect(fig.provenance).toBe("derived");
    expect(fig.assumptions).toBeUndefined();
  });

  it("adds no note when no line is linked to the take-home", () => {
    const pay = row({ category: "income", name: "Pay", amount: 2000, isIncome: true });
    const fig = selectBudgetTotals([pay, rent], [NOTE]);
    if (!isFigureKnown(fig)) {
      throw new Error("expected known");
    }
    expect(fig.provenance).toBe("derived");
  });
});

describe("selectBudgetTotals money in working shows a negative income row as itself", () => {
  // Pay £2,400 and a Refund row of -£0.01, both monthly. Money in: 2,400.00 - 0.01 = £2,399.99.
  // One positive part and the total are 2 roundings, so rounding can give at most 1p: a parts list
  // of Pay alone misses by exactly 1p and would wrongly call the -1p row "rounding".
  // The working must write the row: £2,400.00 Pay - £0.01 Refund = £2,399.99, with no rounding.
  const pennyRows = [
    row({ id: "pay", category: "income", name: "Pay", amount: 2400, isIncome: true }),
    row({ id: "refund", category: "income", name: "Refund", amount: -0.01, isIncome: true }),
  ];

  it("lists the -1p row as a subtracted part, not a rounding part", () => {
    const fig = selectBudgetTotals(pennyRows);
    if (!isFigureKnown(fig) || fig.value.workings.income?.kind !== "sum") {
      throw new Error("expected a money in sum");
    }
    expect(fig.value.income).toBe(2399.99);
    const income = fig.value.workings.income;
    expect(income.parts).toEqual([
      { labelKey: "pay", label: "Pay", sign: "+", amount: 2400 },
      { labelKey: "refund", label: "Refund", sign: "-", amount: 0.01 },
    ]);
    expect(income.notes).toBeUndefined();
    expect(formatFigureWorking(income).text).toBe(
      "\u00a32,400.00 Pay \u2212 \u00a30.01 Refund = \u00a32,399.99 money in each month.",
    );
  });

  it("still states real rounding beside a negative row", () => {
    // Three weekly £1 rows: each 1 x 52 / 12 = 4.3333 a month, shown as £4.33. A -£0.02 row.
    // Money in: 3 x 4.33333 - 0.02 = 12.98 (12.97999 rounded once). Parts: 4.33 x 3 - 0.02 =
    // 12.97, so 1p is real rounding (5 roundings allow 2p) and the -2p row is its own part.
    const fig = selectBudgetTotals([
      row({
        id: "a",
        category: "income",
        name: "A",
        amount: 1,
        frequency: "weekly",
        isIncome: true,
      }),
      row({
        id: "b",
        category: "income",
        name: "B",
        amount: 1,
        frequency: "weekly",
        isIncome: true,
      }),
      row({
        id: "c",
        category: "income",
        name: "C",
        amount: 1,
        frequency: "weekly",
        isIncome: true,
      }),
      row({ id: "fee", category: "income", name: "Fee", amount: -0.02, isIncome: true }),
    ]);
    if (!isFigureKnown(fig) || fig.value.workings.income?.kind !== "sum") {
      throw new Error("expected a money in sum");
    }
    expect(fig.value.income).toBe(12.98);
    expect(fig.value.workings.income.parts.map((p) => [p.labelKey, p.sign, p.amount])).toEqual([
      ["a", "+", 4.33],
      ["b", "+", 4.33],
      ["c", "+", 4.33],
      ["fee", "-", 0.02],
      ["rounding", "+", 0.01],
    ]);
  });
});

function incomeOf(rows: Array<BudgetEntryItem>) {
  const fig = selectBudgetTotals(rows);
  if (!isFigureKnown(fig) || fig.value.workings.income?.kind !== "sum") {
    throw new Error("expected a money in sum");
  }
  return fig.value.workings.income;
}

describe("selectBudgetTotals money in working: which rows are parts, and its notes", () => {
  it("leaves a £0 income row out of the parts", () => {
    // £0 Salary and £1,500 Freelance: money in 1,500, one part.
    const income = incomeOf([
      row({ id: "salary", category: "income", name: "Salary", amount: 0, isIncome: true }),
      row({ id: "free", category: "income", name: "Freelance", amount: 1500, isIncome: true }),
    ]);
    expect(income.parts.map((p) => p.labelKey)).toEqual(["free"]);
  });

  it("says a weekly or yearly row is shown as a monthly amount, a negative one included", () => {
    // Pay £2,000 a month; a -£12 a year fee is -£1 a month. Money in: 2,000 - 1 = 1,999.
    const income = incomeOf([
      row({ id: "pay", category: "income", name: "Pay", amount: 2000, isIncome: true }),
      row({
        id: "fee",
        category: "income",
        name: "Fee",
        amount: -12,
        frequency: "annual",
        isIncome: true,
      }),
    ]);
    expect(income.total).toBe(1999);
    expect(income.notes).toEqual(["Weekly and yearly entries are shown as a monthly amount."]);
  });

  it("says a weekly row is shown as a monthly amount", () => {
    // £100 a week: 100 x 52 / 12 = 433.33 a month.
    const income = incomeOf([
      row({
        id: "w",
        category: "income",
        name: "Shifts",
        amount: 100,
        frequency: "weekly",
        isIncome: true,
      }),
    ]);
    expect(income.notes).toEqual(["Weekly and yearly entries are shown as a monthly amount."]);
  });

  it("says joint income counts the user's share only", () => {
    // Joint rent received £1,000 at 50%: £500.
    const income = incomeOf([
      row({
        id: "j",
        category: "income",
        name: "Rent",
        amount: 1000,
        isIncome: true,
        ownership: "joint",
      }),
    ]);
    expect(income.total).toBe(500);
    expect(income.notes).toEqual(["Joint income counts your share only."]);
  });

  it("adds no note for a sole monthly row", () => {
    const income = incomeOf([
      row({ id: "pay", category: "income", name: "Pay", amount: 2000, isIncome: true }),
    ]);
    expect(income.notes).toBeUndefined();
  });
});
