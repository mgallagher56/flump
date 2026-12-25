import { describe, expect, it } from "vite-plus/test";
import type { BudgetEntryItem } from "./ai-context-pack.js";
import { selectMoneyInOut } from "./money-in-out.js";
import { isFigureKnown } from "./picture/figure.js";
import type { Figure } from "./picture/figure.js";
import { selectBudgetTotals } from "./picture/selectors/budget-totals.js";
import { yearPlanFactsFromRows } from "./year-plan-facts.js";
import { selectYearPlan, yearPlanFromMonth } from "./year-plan.js";
import type { YearPlan, YearPlanInput } from "./year-plan.js";

const line = (over: Partial<BudgetEntryItem> & { id: string }): BudgetEntryItem => ({
  category: "expenses",
  name: over.id,
  amount: 0,
  frequency: "monthly",
  isIncome: false,
  isEssential: true,
  ...over,
});

// 2,400 in - 950 - 790 - 310 - 150 saved = 200 left over. Yearly bills 600 + 180 + 480 = 1,260.
const HOUSEHOLD = [
  line({ id: "pay", category: "income", amount: 2400, isIncome: true }),
  line({ id: "rent", category: "housing", amount: 950 }),
  line({ id: "bills", category: "bills", amount: 790 }),
  line({ id: "food", category: "expenses", amount: 310 }),
  line({ id: "isa", category: "savings", amount: 150 }),
  line({ id: "car", category: "bills", amount: 600, frequency: "annual", dueMonths: [3] }),
  line({ id: "mot", category: "bills", amount: 180, frequency: "annual", dueMonths: [9] }),
  line({ id: "xmas", category: "bills", amount: 480, frequency: "annual", dueMonths: [12] }),
];

const plan = (lines: Array<BudgetEntryItem>, over: Partial<YearPlanInput> = {}): YearPlan =>
  selectYearPlan({
    lines,
    fromMonth: "2027-01",
    thisMonth: "2027-01",
    savings: 5000,
    ...over,
  });
const known = <T>(figure: Figure<T> | null): T => {
  if (!figure || !isFigureKnown(figure)) {
    throw new Error("not known");
  }
  return figure.value;
};
const marked = (p: YearPlan) =>
  p.months.map((m) => m.lines.filter((l) => l.lands).map((l) => [l.id, l.amount]));
const leftOvers = (p: YearPlan) => p.months.map((m) => known(m.figures).leftOver);

describe("yearPlanFromMonth", () => {
  it("starts at this month, or at the latest start of the person's own year", () => {
    expect(yearPlanFromMonth(null, "2026-12")).toBe("2026-12");
    expect(yearPlanFromMonth(1, "2026-12")).toBe("2026-01");
    expect(yearPlanFromMonth(12, "2026-12")).toBe("2026-12");
    expect(yearPlanFromMonth(4, "2027-03")).toBe("2026-04");
    expect(yearPlanFromMonth(4, "2027-04")).toBe("2027-04");
  });

  it("moves on by whole years", () => {
    expect(yearPlanFromMonth(1, "2026-12", 1)).toBe("2027-01");
    expect(yearPlanFromMonth(null, "2026-12", 1)).toBe("2027-12");
  });
});

describe("selectYearPlan", () => {
  it("counts yearly bills in the month they land", () => {
    // March 200 - 600 = -400; September 200 - 180 = 20; December 200 - 480 = -280.
    expect(leftOvers(plan(HOUSEHOLD))).toEqual([
      200, 200, -400, 200, 200, 200, 200, 200, 20, 200, 200, -280,
    ]);
    expect(known(plan(HOUSEHOLD).months[2]?.figures ?? null)).toEqual({
      income: 2400,
      goingOut: 2650, // 950 + 790 + 310 + 600 = 2,650
      saved: 150,
      leftOver: -400,
    });
  });

  it("spreads them as Budget does, to the penny", () => {
    const spread = plan(HOUSEHOLD, { bills: "spread" });
    // 1,260 / 12 = 105 a month: 200 - 105 = 95.
    expect(leftOvers(spread)).toEqual(Array.from({ length: 12 }, () => 95));
    const odd = [
      ...HOUSEHOLD,
      ...["a", "b", "c"].map((id) =>
        line({ id, amount: 10, frequency: "weekly", ownership: "joint", sharePercent: 33 }),
      ),
    ];
    const budget = known(selectBudgetTotals(odd));
    expect(known(plan(odd, { bills: "spread" }).months[0]?.figures ?? null)).toEqual({
      income: budget.income,
      goingOut: budget.outgoings,
      saved: budget.savings,
      leftOver: budget.surplus,
    });
  });

  it("adds the months up to the year", () => {
    // 2,400 x 12 = 28,800; 2,050 x 12 + 1,260 = 25,860; 150 x 12 = 1,800; 200 x 12 - 1,260 = 1,140
    const year = { income: 28_800, goingOut: 25_860, saved: 1800, leftOver: 1140 };
    expect(known(plan(HOUSEHOLD).totals)).toEqual(year);
    expect(known(plan(HOUSEHOLD, { bills: "spread" }).totals)).toEqual(year);
  });

  it("counts a yearly bill at what was typed, whichever way it is shown", () => {
    const lines = [line({ id: "roof", amount: 1000, frequency: "annual", dueMonths: [6] })];
    for (const bills of ["landing", "spread"] as const) {
      const p = plan(lines, { bills });
      expect(known(p.totals).goingOut).toBe(1000);
      expect(p.lines[0]?.amount).toBe(1000);
    }
    const weekly = ["a", "b", "c"].map((id) =>
      line({ id, amount: 10, frequency: "weekly", isIncome: true }),
    );
    // 10 x 52 = 520 each; 520 x 3 = 1,560
    expect(plan(weekly).lines.map((l) => l.amount)).toEqual([520, 520, 520]);
    expect(known(plan(weekly).totals).income).toBe(1560);
  });

  it("draws a short month on earlier months, then savings, then past them", () => {
    const { months, shortMonths, ending } = plan(HOUSEHOLD, { savings: 100 });
    expect(shortMonths).toBe(2);
    expect(months[2]?.short).toEqual({
      amount: 400,
      fromEarlierMonths: 400,
      needed: 0,
      fromSavings: 0,
      beyondSavings: 0,
    });
    expect(months.map((m) => m.kept)).toEqual([
      200, 400, 0, 200, 400, 600, 800, 1000, 1020, 1220, 1420, 1140,
    ]);
    expect(known(ending).needed).toBe(0);
  });

  it("says what is beyond savings, and never counts the same savings twice", () => {
    // March, from February: 400 short - 200 kept - 100 of savings = 100 beyond
    const early = plan(HOUSEHOLD, {
      fromMonth: "2027-02",
      thisMonth: "2027-02",
      savings: 100,
      months: 2,
    });
    expect(early.months[1]?.short).toEqual({
      amount: 400,
      fromEarlierMonths: 200,
      needed: 200,
      fromSavings: 100,
      beyondSavings: 100,
    });
    const twice = plan(
      HOUSEHOLD.map((l) => (l.id === "xmas" ? { ...l, dueMonths: [4] } : l)),
      { fromMonth: "2027-03", thisMonth: "2027-03", savings: 500, months: 2 },
    );
    expect(twice.months.map((m) => [m.short?.fromSavings, m.short?.beyondSavings])).toEqual([
      [400, 0],
      [100, 180],
    ]);
    expect(known(twice.ending).needed).toBe(680);
  });

  it("follows a later year on from this one", () => {
    const lines = [
      line({ id: "pay", amount: 1000, isIncome: true }),
      line({ id: "rent", amount: 900 }),
      line({ id: "car", amount: 600, frequency: "annual", dueMonths: [1] }),
    ];
    const later = plan(lines, { fromMonth: "2028-01", savings: 1000 });
    expect(later.months[0]?.month).toBe("2028-01");
    expect(later.months).toHaveLength(12);
    // January 2027 needs 500 of savings; February to December leave 100 x 11 = 1,100
    expect(later.months[0]?.short).toMatchObject({ fromEarlierMonths: 500, needed: 0 });
    expect(known(later.ending)).toMatchObject({ from: "2028-01", leftOver: 600, needed: 0 });
    expect(known(later.totals).income).toBe(12_000);

    const always = lines.map((l) => (l.id === "rent" ? { ...l, amount: 1100 } : l)).slice(0, 2);
    // 1,000 of savings is gone after ten months of 100
    expect(plan(always, { fromMonth: "2028-01", savings: 1000 }).months[0]?.short).toMatchObject({
      fromSavings: 0,
      beyondSavings: 100,
    });
  });

  it("does not know what is needed while this month is not known", () => {
    const nest = { linked: "savings", category: "savings", notSet: true } as const;
    const p = plan([...HOUSEHOLD, line({ id: "nest", endMonth: "2027-01", ...nest })]);
    expect(known(p.ending).needed).toBeNull();
  });

  it("counts savings below £0 as none", () => {
    const { months } = plan(HOUSEHOLD, {
      fromMonth: "2027-03",
      thisMonth: "2027-03",
      savings: -50,
    });
    expect(months[0]?.short).toMatchObject({ fromSavings: 0, beyondSavings: 400 });
  });

  it("does not guess at savings that are not known", () => {
    const { months } = plan(HOUSEHOLD, {
      fromMonth: "2027-03",
      thisMonth: "2027-03",
      savings: null,
    });
    expect(months[0]?.short).toEqual({
      amount: 400,
      fromEarlierMonths: 0,
      needed: 400,
      fromSavings: null,
      beyondSavings: null,
    });
  });

  it("leaves past months out of short months and of where the year could end", () => {
    const p = plan(HOUSEHOLD, { thisMonth: "2027-04" });
    expect(p.months.map((m) => m.timing).slice(0, 5)).toEqual([
      "past",
      "past",
      "past",
      "current",
      "ahead",
    ]);
    expect(p.months[2]?.short).toBeNull();
    expect(p.shortMonths).toBe(1);
    expect(p.months[3]?.kept).toBe(200);
    // May to December: 150 x 8 = 1,200 set aside; 200 x 8 - 180 - 480 = 940 left over
    expect(known(p.ending)).toEqual({
      from: "2027-05",
      to: "2027-12",
      setAside: 1200,
      leftOver: 940,
      needed: 0,
    });
    expect(known(p.totals).saved).toBe(1800);
  });

  it("marks the bills that land in a month, never on the year's lines or when spread", () => {
    const landing = plan(HOUSEHOLD);
    expect(marked(landing)[2]).toEqual([["car", 600]]);
    expect(marked(landing).flat()).toHaveLength(3);
    expect(landing.lines.some((l) => l.lands)).toBe(false);
    expect(marked(plan(HOUSEHOLD, { bills: "spread" })).flat()).toEqual([]);
  });

  it("names each line that is not set once", () => {
    const unknown = line({ id: "loan", linked: "debt", category: "debt", notSet: true });
    expect(plan([...HOUSEHOLD, unknown]).notSet).toEqual(["loan"]);
    expect(plan(HOUSEHOLD).notSet).toEqual([]);
  });

  it("has no ending once this is the last month", () => {
    expect(plan(HOUSEHOLD, { thisMonth: "2027-12" }).ending).toBeNull();
    expect(plan(HOUSEHOLD, { thisMonth: "2027-11" }).ending).not.toBeNull();
  });

  it("follows each line's dates, amounts and one-offs", () => {
    const p = plan([
      line({ id: "pay", amount: 1000, isIncome: true, category: "income" }),
      line({ id: "gym", amount: 40, startMonth: "2027-02", endMonth: "2027-03" }),
      line({ id: "club", amount: 0, startMonth: "2028-05" }),
      line({ id: "phone", amount: 20, amountChanges: [{ month: "2027-04", amount: 25 }] }),
      line({
        id: "sofa",
        amount: 300,
        frequency: "annual",
        oneOff: true,
        startMonth: "2027-01",
        endMonth: "2027-05",
      }),
    ]);
    // Jan 1,000 - 20 = 980; Feb and Mar - 40 = 940; Apr 1,000 - 25 = 975; May - 300 = 675
    expect(leftOvers(p).slice(0, 6)).toEqual([980, 940, 940, 975, 675, 975]);
    expect(p.lines).toEqual([
      { id: "pay", name: "pay", category: "income", kind: "in", amount: 12_000 },
      {
        id: "gym",
        name: "gym",
        category: "expenses",
        kind: "out",
        amount: 80,
        startMonth: "2027-02",
        endMonth: "2027-03",
      },
      // 20 x 3 + 25 x 9 = 285
      { id: "phone", name: "phone", category: "expenses", kind: "out", amount: 285 },
      {
        id: "sofa",
        name: "sofa",
        category: "expenses",
        kind: "out",
        amount: 300,
        endMonth: "2027-05",
        oneOff: true,
      },
    ]);
  });

  it("keeps an unknown line's months not known, and the year with them", () => {
    const p = plan([
      ...HOUSEHOLD,
      line({
        id: "nest",
        category: "savings",
        linked: "savings",
        notSet: true,
        endMonth: "2027-02",
      }),
    ]);
    expect(p.months[1]?.figures).toEqual({
      status: "unknown",
      missing: ["linkedAccountMonthly"],
      reason: "not-set",
    });
    expect(p.months[1]?.lines).toEqual([]);
    expect(p.months[2]?.short).toEqual({
      amount: 400,
      fromEarlierMonths: null,
      needed: null,
      fromSavings: null,
      beyondSavings: null,
    });
    expect(p.totals.status).toBe("unknown");
    expect(p.lines).toEqual([]);
    expect(p.ending?.status).toBe("unknown");
  });

  it("has no left over with no money in, and £0 for a month with no lines", () => {
    const spending = plan([line({ id: "rent", amount: 500 })]);
    expect(leftOvers(spending)[0]).toBeNull();
    expect(spending.shortMonths).toBe(0);
    expect(known(spending.totals)).toEqual({
      income: 0,
      goingOut: 6000,
      saved: 0,
      leftOver: null,
    });
    expect(spending.hasIncome).toBe(false);
    const stopped = plan([line({ id: "rent", amount: 500 })], { hasIncome: true });
    expect(leftOvers(stopped)[0]).toBe(-500);
    expect(stopped.shortMonths).toBe(12);
    const stops = plan([
      line({ id: "pay", amount: 900, isIncome: true, endMonth: "2027-03" }),
      line({ id: "rent", amount: 500, endMonth: "2027-05" }),
    ]);
    expect(leftOvers(stops).slice(0, 7)).toEqual([400, 400, 400, -500, -500, 0, 0]);
    const payEnded = plan([
      line({ id: "pay", amount: 900, isIncome: true, endMonth: "2026-12" }),
      line({ id: "rent", amount: 500 }),
    ]);
    expect(leftOvers(payEnded)[0]).toBe(-500);
    expect(payEnded.shortMonths).toBe(12);
    const later = plan([line({ id: "gym", amount: 40, startMonth: "2027-02" })]);
    expect(known(later.months[0]?.figures ?? null)).toMatchObject({ goingOut: 0, leftOver: null });
  });

  it("is not known before a budget is started", () => {
    const p = plan([]);
    expect(p.months).toHaveLength(12);
    expect(p.totals).toEqual({ status: "unknown", missing: ["budget"], reason: "not-set" });
  });

  it("runs on to 24 months in one go", () => {
    const p = plan(HOUSEHOLD, { months: 24 });
    expect(p.months.at(-1)?.month).toBe("2028-12");
    expect(p.months.at(-1)?.kept).toBe(2280);
  });
});

describe("yearPlanFactsFromRows", () => {
  const today = new Date("2027-01-31T12:00:00Z");
  const club = { id: "club", name: "Club", amount: 40, startMonth: "2027-10" };

  it("reads every line whatever its dates, and the Savings page total", () => {
    const facts = yearPlanFactsFromRows({
      budgetEntries: [club],
      accounts: [
        { id: "a", type: "Saving", balance: 1200 },
        { id: "b", type: "Investment", balance: 300 },
        { id: "c", type: "Current", balance: 999 },
      ],
      today,
    });
    expect(facts.lines.map((l) => [l.id, l.startMonth])).toEqual([["club", "2027-10"]]);
    expect(facts.savings).toBe(1500);
    expect(facts.thisMonth).toBe("2027-01");
  });

  it("has no savings figure with no savings account", () => {
    expect(yearPlanFactsFromRows({ budgetEntries: [club], today }).savings).toBeNull();
  });
});

describe("selectMoneyInOut", () => {
  it("groups the year as Budget does, with shares of going out", () => {
    const year = known(selectMoneyInOut(plan(HOUSEHOLD)));
    // Bills 790 x 12 + 1,260 = 10,740. Of 25,860: 44.1%, 41.5%, 14.4%.
    expect(year.groups.map((g) => [g.category, g.total, g.share?.label])).toEqual([
      ["housing", 11_400, "44%"],
      ["bills", 10_740, "42%"],
      ["expenses", 3720, "14%"],
    ]);
    expect(year.groups[1]?.lines.map((l) => [l.id, l.amount])).toEqual([
      ["bills", 9480],
      ["car", 600],
      ["xmas", 480],
      ["mot", 180],
    ]);
    expect(year.largest?.id).toBe("rent");
    expect(year.savedLines.map((l) => l.amount)).toEqual([1800]);
    expect(year.bar).toEqual({
      kind: "parts",
      goingOut: 25_860 / 28_800,
      saved: 1800 / 28_800,
      leftOver: 1140 / 28_800,
    });
  });

  it("puts debt after housing and the person's own groups after the usual ones", () => {
    const year = known(
      selectMoneyInOut(
        plan([
          line({ id: "pets", category: "Pets", amount: 90 }),
          line({ id: "boat", category: "Boat", amount: 95 }),
          line({ id: "food", category: "expenses", amount: 10 }),
          line({ id: "loan", category: "debt", amount: 20 }),
          line({ id: "rent", category: "housing", amount: 30 }),
        ]),
      ),
    );
    expect(year.groups.map((g) => g.category)).toEqual([
      "housing",
      "debt",
      "expenses",
      "Boat",
      "Pets",
    ]);
    expect(year.bar).toBeNull();
  });

  it("adds up to going out when lines round differently", () => {
    // 100 / 12 = 8.33 each for the one month they run; together 300 / 12 = 25
    const year = known(
      selectMoneyInOut(
        plan(
          ["a", "b", "c"].map((id) =>
            line({ id, category: id, amount: 100, frequency: "annual", endMonth: "2027-01" }),
          ),
          { bills: "spread" },
        ),
      ),
    );
    expect(year.goingOut).toBe(25);
    expect(year.groups.map((g) => g.total)).toEqual([8.34, 8.33, 8.33]);
  });

  it("sets money in against what goes out when the year is short", () => {
    const year = known(
      selectMoneyInOut(
        plan([
          line({ id: "pay", amount: 900, isIncome: true }),
          line({ id: "rent", category: "housing", amount: 1100 }),
          line({ id: "isa", category: "savings", amount: 100 }),
        ]),
      ),
    );
    // 900 / (1,100 + 100) = 75%
    expect(year.bar).toEqual({ kind: "against", income: 0.75, out: 1 });
  });

  it("shows no year figure while a line is not set", () => {
    const year = selectMoneyInOut(
      plan([...HOUSEHOLD, line({ id: "home", linked: "housing", notSet: true })]),
    );
    expect(year).toEqual({ status: "unknown", missing: ["monthlyHousingCost"], reason: "not-set" });
  });
});
