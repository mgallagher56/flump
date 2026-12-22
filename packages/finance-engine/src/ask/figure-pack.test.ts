import { describe, expect, it } from "vite-plus/test";
import type { BudgetEntryItem } from "../ai-context-pack.js";
import { OMITTED_FIGURE_WORKING } from "../figure-workings-switch.js";
import { figureKnown, figureUnknown } from "../picture/figure.js";
import type { BudgetTotals } from "../picture/selectors/budget-totals.js";
import { askPackForModel, buildAskFigurePack } from "./figure-pack.js";
import type { AskFigurePack, AskPicture, AskSlot } from "./figure-pack.js";

/**
 * Packs are built from a hand-made picture holding only the fields the pack reads, so every
 * expected value below is worked out by hand from the inputs, never from the engine.
 */
const BASE: AskPicture = {
  budget: figureUnknown(["budget"]),
  budgetRows: [],
  housingPayment: null,
};

function picture(fields: Partial<AskPicture>): AskPicture {
  return { ...BASE, ...fields };
}

const NO_WORKING = OMITTED_FIGURE_WORKING;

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
      saved: NO_WORKING,
      outgoings: NO_WORKING,
    },
  };
}

describe("budget pack", () => {
  const pack = buildAskFigurePack("budget-improve", {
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
    const even = buildAskFigurePack("budget-improve", {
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
    const pack2 = buildAskFigurePack("budget-improve", {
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
    const pack2 = buildAskFigurePack("budget-improve", {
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
      buildAskFigurePack("budget-improve", {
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
    const short = buildAskFigurePack("budget-improve", {
      picture: picture({ budget: figureKnown(budgetTotals(-123)), budgetRows: ROWS }),
    });
    // |-123| = 123, sent as 120.
    expect(slot(short, "short_by")).toMatchObject({ value: 123, sent: 120 });
    expect(slot(short, "left_over")).toBeUndefined();
    expect(ready(short).flags.short).toBe(true);
  });

  it("sends a typed category under a neutral name and shows the person's own", () => {
    const rows = [...ROWS, row({ name: "Pony club", category: "Horse", amount: 2000 })];
    const custom = buildAskFigurePack("budget-improve", {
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
      buildAskFigurePack("budget-improve", {
        picture: picture({ budget: figureUnknown(["budget"]), budgetRows: [] }),
      }),
    ).toEqual({ status: "missing", questionId: "budget-improve", missing: ["budget"] });
    expect(
      buildAskFigurePack("budget-improve", {
        picture: picture({
          budget: figureKnown({ ...budgetTotals(0), hasIncome: false }),
          budgetRows: [],
        }),
      }),
    ).toMatchObject({ status: "missing", missing: ["budgetIncome"] });
  });

  it("passes the budget figure's notice through when it gives one", () => {
    expect(
      buildAskFigurePack("budget-keep-to", {
        picture: picture({
          budget: figureUnknown(["budget"], "not-set", "A notice line."),
          budgetRows: [],
        }),
      }),
    ).toEqual({
      status: "missing",
      questionId: "budget-keep-to",
      missing: ["budget"],
      notice: "A notice line.",
    });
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
      question: "budget-improve",
      slots: { left_over: { kind: "money", value: 1740 } },
      flags: { short: false },
    });
  });

  it("leaves debt out: no debt payments slot, and no Debt category or line", () => {
    // Debt rows of 150 + 150 = 300 would be the second category (after housing 1,000, before
    // savings 200), and the 150 card not marked Essential the largest line, so their absence shows
    // the filter, not the caps. "debt " checks the category is matched loosely.
    const rows = [
      ...ROWS,
      row({ name: "Card", category: "debt ", amount: 150 }),
      row({ name: "Car loan", category: "Debt", amount: 150, isEssential: true }),
    ];
    const withDebt = ready(
      buildAskFigurePack("budget-improve", {
        picture: picture({
          budget: figureKnown({ ...budgetTotals(0), debtPayments: 300 }),
          budgetRows: rows,
        }),
      }),
    );
    const ids = withDebt.slots.map((s) => s.id);
    expect(ids).not.toContain("debt_payments");
    expect(withDebt.slots.map((s) => s.value)).not.toContain("Debt");
    expect(withDebt.slots.map((s) => s.value)).not.toContain("Card");
    expect(withDebt.slots.map((s) => s.value)).not.toContain("Car loan");
    // Same categories and lines as without the debt rows: housing, savings, lifestyle; Gym, Netflix.
    expect(
      withDebt.slots.filter((s) => /^(category|line)_\d$/.test(s.id)).map((s) => s.value),
    ).toEqual(["Housing", "Savings", "Lifestyle", "Gym", "Netflix"]);
  });

  it("leaves out a category named for debt, and a line named for debt in another category", () => {
    // A custom "Credit card" category of 500 would be the second category (after housing 1,000),
    // and the Car loan of 120 (not marked Essential) the largest line. The Car loan stays inside
    // the Bills figure, 120 + 30 = 150, third after savings 200; Broadband 30 is its only line.
    const rows = [
      ...ROWS,
      row({ name: "Visa", category: "Credit card", amount: 500 }),
      row({ name: "Car loan", category: "bills", amount: 120 }),
      row({ name: "Broadband", category: "bills", amount: 30 }),
    ];
    const withDebt = ready(
      buildAskFigurePack("budget-improve", {
        picture: picture({ budget: figureKnown(budgetTotals(0)), budgetRows: rows }),
      }),
    );
    const shown = withDebt.slots.map((s) => s.value);
    expect(shown).not.toContain("Credit card");
    expect(shown).not.toContain("Visa");
    expect(shown).not.toContain("Car loan");
    expect(
      withDebt.slots
        .filter((s) => /^(category|line)_\d(_monthly)?$/.test(s.id))
        .map((s) => s.value),
    ).toEqual([
      "Housing",
      1000,
      "Savings",
      200,
      "Bills",
      150,
      "Lifestyle",
      57.5,
      "Gym",
      42,
      "Broadband",
      30,
      "Netflix",
      15.5,
    ]);
  });

  it.each([
    "Debt",
    "Debts",
    "Loan",
    "Student loans",
    "Credit card",
    "Credit cards",
    "Store card",
    "Store cards",
    "Overdraft",
    "Overdrafts",
    "Car finance",
    "Hire purchase",
    "BNPL",
    "Buy now pay later",
    "Buy now, pay later",
    "Repayment",
    "Repayments",
    "Arrears",
    "Mortgage",
    "Mortgages",
  ])("leaves out a line named %j, and a category named the same", (name) => {
    const rows = [
      ...ROWS,
      row({ name, category: "lifestyle", amount: 90 }),
      row({ name: "Coffee", category: name, amount: 80 }),
    ];
    const pack = ready(
      buildAskFigurePack("budget-improve", {
        picture: picture({ budget: figureKnown(budgetTotals(0)), budgetRows: rows }),
      }),
    );
    const shown = pack.slots.map((s) => s.value);
    expect(shown).not.toContain(name);
    expect(shown).not.toContain("Coffee");
    // The lifestyle line stays in its category: 57.50 + 90 = 147.50.
    expect(pack.slots).toContainEqual({
      id: "category_3",
      kind: "label",
      value: "Lifestyle",
      sent: "Lifestyle",
    });
    expect(pack.slots).toContainEqual({
      id: "category_3_monthly",
      kind: "money",
      value: 147.5,
      sent: 150,
    });
  });

  it.each(["Debtless fun", "Loaner bike", "Financed", "Mortgageable", "Arrearsy"])(
    "keeps a line whose name only holds a debt word inside a longer one: %j",
    (name) => {
      const rows = [...ROWS, row({ name, category: "lifestyle", amount: 90 })];
      const pack = ready(
        buildAskFigurePack("budget-improve", {
          picture: picture({ budget: figureKnown(budgetTotals(0)), budgetRows: rows }),
        }),
      );
      expect(pack.slots).toContainEqual({
        id: "line_1",
        kind: "label",
        value: name,
        sent: "Lifestyle 3",
      });
    },
  );

  it("gives the keep-to question the same figures under its own id", () => {
    const keepTo = ready(
      buildAskFigurePack("budget-keep-to", {
        picture: picture({ budget: figureKnown(budgetTotals(1742.5)), budgetRows: ROWS }),
      }),
    );
    expect(keepTo.questionId).toBe("budget-keep-to");
    expect(keepTo.slots).toEqual(ready(pack).slots);
    expect(keepTo.flags).toEqual(ready(pack).flags);
  });

  it("sends a small negative amount as 0, never minus 0", () => {
    // Savings of -3: -3 / 10 = -0.3, rounds to -0, sent as 0.
    const odd = buildAskFigurePack("budget-improve", {
      picture: picture({
        budget: figureKnown({ ...budgetTotals(0), savings: -3 }),
        budgetRows: [],
      }),
    });
    expect(Object.is(slot(odd, "savings")?.sent, 0)).toBe(true);
  });
});
