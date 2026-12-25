import { describe, expect, it } from "vite-plus/test";
import type { BudgetEntryItem } from "./ai-context-pack.js";
import type { PlanChange } from "./plan-change.js";
import { nextYearsFacts } from "./plan-timeline-facts.js";
import type { NextYearsFactsInput } from "./plan-timeline-facts.js";
import { selectNextFewYears } from "./plan-timeline.js";
import type { NextYearsArea } from "./plan-timeline.js";
import type { RawAccount } from "./portfolio.js";
import { yearPlanFactsFromRows } from "./year-plan-facts.js";

const NOTHING: NextYearsFactsInput = {
  now: new Date("2026-12-25T12:00:00Z"),
  lines: [],
  accounts: [],
  details: [],
  goals: [],
};

const list = (input: Partial<NextYearsFactsInput>, planChanges?: ReadonlyArray<PlanChange>) =>
  selectNextFewYears(nextYearsFacts({ ...NOTHING, ...input }), { planChanges });

const rowsOf = (...asked: Parameters<typeof list>) => {
  const { years, later } = list(...asked);
  return [...years.flatMap(({ rows }) => rows), ...later].map(
    ({ month, kind, name }) => `${month} ${kind} ${name}`,
  );
};

const savings = (over: Partial<RawAccount> = {}): RawAccount => ({
  id: "s1",
  name: "Rainy day",
  type: "Saving",
  balance: 1000,
  interestRate: 0,
  monthlyContribution: 200,
  ...over,
});
const goal = (targetAmount: number | null, label: string | null = "New car") => ({
  id: "g1",
  accountId: "s1",
  targetAmount,
  label,
});
const debt = (over: Partial<RawAccount> = {}): RawAccount => ({
  id: "loan",
  name: "Car loan",
  type: "Loan",
  balance: -1000,
  interestRate: 12,
  monthlyContribution: 100,
  ...over,
});
const mortgage = (over: Partial<RawAccount> = {}): RawAccount => ({
  id: "m1",
  name: "Home mortgage",
  type: "Mortgage",
  balance: -150_000,
  interestRate: 4,
  termMonths: 222,
  repaymentType: "repayment",
  ...over,
});
const line = (over: Partial<BudgetEntryItem> = {}): BudgetEntryItem => ({
  id: "l1",
  category: "expenses",
  name: "Nursery",
  amount: 120,
  frequency: "monthly",
  isIncome: false,
  isEssential: false,
  ...over,
});

describe("savings goals", () => {
  it("lists the month the balance reaches the amount", () => {
    // (£3,000 - £1,000) / £200 = 10 months after December 2026 = October 2027.
    expect(rowsOf({ accounts: [savings()], goals: [goal(3000)] })).toEqual([
      "2027-10 goalReached New car",
    ]);
  });

  it("counts the interest", () => {
    // £5,000 at 4% AER with £100 a month: £5,941.69 after 8 months, £6,061.14 after 9.
    expect(
      rowsOf({
        accounts: [savings({ balance: 5000, interestRate: 4, monthlyContribution: 100 })],
        goals: [goal(6000)],
      }),
    ).toEqual(["2027-09 goalReached New car"]);
  });

  it("names the account when the goal has no name", () => {
    expect(rowsOf({ accounts: [savings()], goals: [goal(3000, null)] })).toEqual([
      "2027-10 accountGoalReached Rainy day",
    ]);
  });

  it.each([
    ["the amount is already there", savings(), goal(800)],
    ["no amount is set", savings(), goal(null)],
    ["nothing goes in", savings({ monthlyContribution: 0 }), goal(3000)],
    [
      "it is a child's account",
      savings({ balance: 100, monthlyContribution: 50, childMoney: true }),
      goal(400),
    ],
    ["the account is closed", savings({ closedOn: "2026-11-30" }), goal(3000)],
  ])("lists nothing when %s", (_, account, saved) => {
    expect(rowsOf({ accounts: [account], goals: [saved] })).toEqual([]);
  });

  it.each([
    // £4,800 / £100 = 48 months = December 2030, the last month with its own year.
    [4800, "2030-12", [2030], 0],
    // £4,900 / £100 = 49 months = January 2031.
    [4900, "2031-01", [], 1],
    // £7,000 / £100 = 70 months = October 2032.
    [7000, "2032-10", [], 1],
  ])("puts a goal of %d in the right group", (target, month, years, later) => {
    const input = {
      accounts: [savings({ balance: 0, monthlyContribution: 100 })],
      goals: [goal(target)],
    };
    const result = list(input);
    expect(rowsOf(input)).toEqual([`${month} goalReached New car`]);
    expect(result.lastYear).toBe(2030);
    expect(result.years.map(({ year }) => year)).toEqual(years);
    expect(result.later).toHaveLength(later);
    expect(result.notes.includes("later")).toBe(later === 1);
  });
});

describe("cards and loans", () => {
  it("lists the month a loan is paid off", () => {
    // £1,000 x 1.01 - £100, ten times over = £58.40 left for month 11, November 2027.
    expect(rowsOf({ accounts: [debt()] })).toEqual(["2027-11 debtPaidOff Car loan"]);
    expect(list({ accounts: [debt()] }).notes).toEqual(["debts"]);
  });

  it("moves a paid-off debt's payment to the next one", () => {
    // Card: £300 / £100 = 3 months = March 2027. Loan: £700 left, then £200 a month = July 2027.
    expect(
      rowsOf({
        accounts: [
          debt({ id: "card", name: "Card", type: "Credit Card", balance: -300, interestRate: 0 }),
          debt({ interestRate: 0 }),
        ],
      }),
    ).toEqual(["2027-03 debtPaidOff Card", "2027-07 debtPaidOff Car loan"]);
  });

  it("uses the assumed rate after a 0% deal and says so", () => {
    // £1,200 - 6 x £100 = £600 after June 2027, then 24.9% a year: month 13 is January 2028.
    const accounts = [
      debt({
        name: "Card",
        type: "Credit Card",
        balance: -1200,
        interestRate: 0,
        promoZeroPercentUntil: "2027-06-30",
      }),
    ];
    expect(rowsOf({ accounts })).toEqual(["2028-01 debtPaidOff Card"]);
    expect(list({ accounts }).notes).toEqual(["debts", "promoRevertAssumed"]);
  });

  it("says when a payment is estimated", () => {
    expect(list({ accounts: [debt({ monthlyContribution: null, balance: -100 })] }).notes).toEqual([
      "debts",
      "minimumEstimated",
    ]);
  });

  it("lists no card or loan while one has no APR", () => {
    const card = debt({ id: "card", name: "Card", type: "Credit Card", interestRate: null });
    expect(rowsOf({ accounts: [debt(), card] })).toEqual([]);
    expect(list({ accounts: [debt(), card] }).notes).toEqual([]);
  });

  it("leaves out only the debt its payments never clear", () => {
    // £10,000 at 24% adds £200 a month, more than the £100 paid.
    const card = debt({
      id: "card",
      name: "Card",
      type: "Credit Card",
      balance: -10_000,
      interestRate: 24,
    });
    expect(rowsOf({ accounts: [card] })).toEqual([]);
    // £300 / £100 = 3 months = March 2027.
    expect(rowsOf({ accounts: [card, debt({ balance: -300, interestRate: 0 })] })).toEqual([
      "2027-03 debtPaidOff Car loan",
    ]);
  });

  it("counts a joint loan at the person's share and no student loan", () => {
    // £600 of £1,200, £50 of £100 = 12 months = December 2027.
    expect(
      rowsOf({
        accounts: [
          debt({ balance: -1200, interestRate: 0, ownership: "joint", sharePercent: 50 }),
          debt({ id: "sl", name: "Student loan", type: "Student Loan" }),
        ],
      }),
    ).toEqual(["2027-12 debtPaidOff Car loan"]);
  });
});

describe("mortgages", () => {
  it("counts the years left from this month", () => {
    // 222 months = 18 years 6 months after December 2026 = June 2045.
    const result = list({ accounts: [mortgage()] });
    expect(result.years).toEqual([]);
    expect(result.later.map(({ month, kind }) => [month, kind])).toEqual([
      ["2045-06", "mortgagePaidOff"],
    ]);
    expect(result.notes).toEqual(["mortgage", "later"]);
  });

  it.each([
    ["interest-only", { repaymentType: "interest-only" as const }],
    [
      "a buy-to-let, which the Mortgage page gives no months for",
      { accountSubtype: "btl_mortgage", fixedRateEndDate: "2028-03-01" },
    ],
    ["without a term", { termMonths: null }],
    ["paid off", { balance: 0 }],
  ])("lists no month for one %s", (_, over) => {
    expect(rowsOf({ accounts: [mortgage(over)] })).toEqual([]);
  });

  it.each([
    ["2028-03-01", ["2028-03 fixedRateEnds Home mortgage"]],
    ["2026-12-25", ["2026-12 fixedRateEnds Home mortgage"]],
    ["2026-11-30", []],
    ["2026-12-01", []],
  ])("lists a fixed rate ending %s only while it runs", (fixedRateEndDate, expected) => {
    expect(rowsOf({ accounts: [mortgage({ termMonths: null, fixedRateEndDate })] })).toEqual(
      expected,
    );
  });
});

const yearly = (over: Partial<BudgetEntryItem>) =>
  line({ name: "Insurance", frequency: "annual", ...over });

describe("budget lines", () => {
  it.each([
    [{ dueMonths: [3, 9] }, ["2027-03 yearlyBill Insurance", "2027-09 yearlyBill Insurance"]],
    [
      { dueMonths: [3, 9], endMonth: "2027-05" },
      ["2027-03 yearlyBill Insurance", "2027-05 lineEnds Insurance"],
    ],
    [{ dueMonths: [12] }, ["2026-12 yearlyBill Insurance"]],
    [{ dueMonths: [3], amount: 0 }, []],
    [{}, []],
    [
      { oneOff: true, startMonth: "2027-01", endMonth: "2027-06" },
      ["2027-06 oneOffCost Insurance"],
    ],
    [
      { oneOff: true, isIncome: true, startMonth: "2027-06", endMonth: "2027-06" },
      ["2027-06 oneOffIn Insurance"],
    ],
  ])("lists a yearly line's bills: %j", (over, expected) => {
    expect(rowsOf({ lines: [yearly(over)] })).toEqual(expected);
  });

  it.each([
    [
      { startMonth: "2027-09", endMonth: "2028-06" },
      ["2027-09 lineStarts Nursery", "2028-06 lineEnds Nursery"],
    ],
    [{ startMonth: "2027-09", endMonth: "2027-09" }, ["2027-09 lineOneMonth Nursery"]],
    [{ endMonth: "2026-10" }, []],
    [{ startMonth: "2026-06" }, []],
  ])("lists a line's own months: %j", (over, expected) => {
    expect(rowsOf({ lines: [line(over)] })).toEqual(expected);
  });
});

const linesOf = (budgetEntries: ReadonlyArray<object>) =>
  yearPlanFactsFromRows({
    accounts: [],
    details: [],
    budgetEntries,
    profile: { housingStatus: "renting", monthlyHousingCost: 900, monthlyTakeHome: 2000 },
    today: NOTHING.now,
  }).lines;

describe("lines that read a saved figure", () => {
  it("lists the months a person set on their own linked line", () => {
    const rent = line({
      id: "rent",
      name: "Rent",
      category: "housing",
      linkKind: "housing",
      endMonth: "2027-06",
    });
    expect(rowsOf({ lines: linesOf([rent]) })).toEqual(["2027-06 lineEnds Rent"]);
  });

  it("lists none for a line the engine made", () => {
    const made = line({ id: "linked:take-home", linked: "take_home", endMonth: "2027-06" });
    expect(rowsOf({ lines: [made] })).toEqual([]);
  });
});

describe("a picked plan", () => {
  const months = { fromMonth: "2027-02", toMonth: "2027-04" };
  const about = { id: "c1", line: { entryId: "gym" }, lineName: "Gym" };
  const added = {
    id: "c1",
    kind: "add" as const,
    name: "Swimming",
    category: "expenses",
    isIncome: false,
    isEssential: false,
    amount: 30,
    frequency: "monthly" as const,
    startMonth: "2027-02",
  };

  it.each<[string, PlanChange, Array<string>]>([
    [
      "a pause",
      { ...about, ...months, kind: "stop" },
      ["2027-02 planPaused Gym", "2027-04 planPauseEnds Gym"],
    ],
    [
      "a stop",
      { ...about, kind: "stop", fromMonth: "2027-02", toMonth: null },
      ["2027-02 planStops Gym"],
    ],
    [
      "a new amount for a while",
      { ...about, ...months, kind: "amount", to: { percent: 5 } },
      ["2027-02 planChanges Gym", "2027-04 planChangeEnds Gym"],
    ],
    [
      "a new amount for good",
      { ...about, kind: "amount", to: { percent: 5 }, fromMonth: "2027-02", toMonth: null },
      ["2027-02 planChanges Gym"],
    ],
    ["a new line", { ...added, endMonth: null }, ["2027-02 planStarts Swimming"]],
    [
      "a new line that ends",
      { ...added, endMonth: "2027-04" },
      ["2027-02 planStarts Swimming", "2027-04 planEnds Swimming"],
    ],
    [
      "a new line for one month",
      { ...added, endMonth: "2027-02" },
      ["2027-02 planOneMonth Swimming"],
    ],
    ["months that are not in order", { ...added, endMonth: "2027-01" }, []],
    [
      "a change that began before this month",
      { ...about, kind: "stop", fromMonth: "2026-11", toMonth: "2027-01" },
      ["2027-01 planPauseEnds Gym"],
    ],
  ])("lists %s", (_, change, expected) => {
    expect(rowsOf({}, [change])).toEqual(expected);
  });

  it("comes after the saved rows and the estimates of its month", () => {
    const input = {
      lines: [line({ startMonth: "2027-10" })],
      // £1,000 / £100 = 10 months = October 2027.
      accounts: [
        debt({ interestRate: 0 }),
        savings(),
        mortgage({ termMonths: 10, fixedRateEndDate: "2027-10-31" }),
      ],
      goals: [goal(3000)],
    };
    const plan: Array<PlanChange> = [{ ...added, startMonth: "2027-10", endMonth: null }];
    expect(rowsOf(input, plan)).toEqual([
      "2027-10 lineStarts Nursery",
      "2027-10 fixedRateEnds Home mortgage",
      "2027-10 goalReached New car",
      "2027-10 debtPaidOff Car loan",
      "2027-10 mortgagePaidOff Home mortgage",
      "2027-10 planStarts Swimming",
    ]);
    expect(list(input, plan).notes).toEqual(["goals", "debts", "mortgage", "plan"]);
  });
});

it("leaves out the rows and notes of a closed area", () => {
  const facts = nextYearsFacts({
    ...NOTHING,
    accounts: [savings(), debt(), mortgage({ fixedRateEndDate: "2028-03-01" })],
    goals: [goal(3000)],
  });
  const kindsWithout = (closed: ReadonlyArray<NextYearsArea>) => {
    const { years, later, notes } = selectNextFewYears(facts, { closed });
    return [[...years.flatMap(({ rows }) => rows), ...later].map(({ kind }) => kind), notes];
  };
  expect(kindsWithout(["savingsGoals"])).toEqual([
    ["debtPaidOff", "fixedRateEnds", "mortgagePaidOff"],
    ["debts", "mortgage", "later"],
  ]);
  expect(kindsWithout(["debt"])).toEqual([
    ["goalReached", "fixedRateEnds", "mortgagePaidOff"],
    ["goals", "mortgage", "later"],
  ]);
  expect(kindsWithout(["mortgage"])).toEqual([
    ["goalReached", "debtPaidOff"],
    ["goals", "debts"],
  ]);
});

it("is empty with nothing to list", () => {
  expect(list({})).toEqual({ lastYear: 2030, years: [], later: [], notes: [] });
});
