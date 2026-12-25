import { describe, expect, it } from "vite-plus/test";
import { taxRecord } from "../picture/__fixtures__/builders.js";
import { chartData, chartProfile, drawn, recorded } from "./home-charts.fixtures.js";
import { selectHomeChart } from "./index.js";
import type { HomeChartChoice, HomeChartKind, HomeChartRows } from "./index.js";

const chart = (
  type: HomeChartKind,
  source: string,
  months: number | null = null,
  leftOut: HomeChartChoice["leftOut"] = [],
) => ({ type, source, months, leftOut });

const BUDGET: HomeChartRows["budgetEntries"] = [
  { id: "pay", category: "income", name: "Pay", amount: 2400, isIncome: true },
  { id: "rent", category: "housing", name: "Rent", amount: 800 },
  { id: "phone", category: "bills", name: "Phone", amount: 40, endMonth: "2027-05" },
  { id: "gym", category: "Hobbies", name: "Gym", amount: 60, startMonth: "2027-02" },
  { id: "save", category: "savings", name: "Saver", amount: 250 },
];

const pie = (budgetEntries: HomeChartRows["budgetEntries"], leftOut: Array<string> = []) =>
  selectHomeChart(chart("pie", "budget", null, leftOut), chartData({ budgetEntries }));

describe("a pie of the budget", () => {
  it("shares out the money in, with what is left over last", () => {
    const figures = drawn(pie(BUDGET), "pie");
    // 2,400 - 800 - 250 - 40 = 1,310. The gym starts in February, so it is not in December.
    expect(figures.slices.map(({ key, amount, share }) => [key, amount, share])).toEqual([
      ["housing", 800, "33%"],
      ["savings", 250, "10%"],
      ["bills", 40, "2%"],
      ["leftOver", 1310, "55%"],
    ]);
    expect(figures.total).toBe(2400);
    expect(figures.of).toBe("moneyIn");
    expect(figures.largest.key).toBe("housing");
  });

  it("is a pie of money out when more goes out than comes in, or none comes in", () => {
    const short = drawn(
      pie([
        { id: "pay", category: "income", name: "Pay", amount: 500, isIncome: true },
        { id: "rent", category: "housing", name: "Rent", amount: 800 },
      ]),
      "pie",
    );
    expect(short.of).toBe("moneyOut");
    expect(short.total).toBe(800);
    const noIncome = drawn(
      selectHomeChart(
        chart("pie", "budget"),
        chartData({
          profile: null,
          budgetEntries: [{ id: "r", category: "housing", name: "Rent", amount: 800 }],
        }),
      ),
      "pie",
    );
    expect(noIncome.of).toBe("moneyOut");
    expect(noIncome.slices.map(({ key }) => key)).toEqual(["housing"]);
  });

  it("puts the person's own categories together as other", () => {
    const own = drawn(pie([{ id: "h", category: "Hobbies", name: "Gym", amount: 60 }]), "pie");
    // The saved salary stands in for the income line, so there is some left over.
    expect(own.slices.map(({ key }) => key)).toEqual(["other", "leftOver"]);
  });

  it("no longer claims to be the money in once a slice is taken out", () => {
    const figures = drawn(pie(BUDGET, ["leftOver"]), "pie");
    expect(figures.total).toBe(1090);
    expect(figures.of).toBe("moneyOut");
    expect(figures.parts.map(({ key }) => key)).toEqual([
      "housing",
      "savings",
      "bills",
      "leftOver",
    ]);
  });

  it("drops what is left over once a cost is taken out, as it was left over from every cost", () => {
    const figures = drawn(pie(BUDGET, ["housing"]), "pie");
    // 1,090 out less the 800 of housing.
    expect(figures.slices.map(({ key }) => key)).toEqual(["savings", "bills"]);
    expect(figures.total).toBe(290);
    expect(figures.of).toBe("someOut");
    expect(figures.parts.map(({ key }) => key)).toEqual(["housing", "savings", "bills"]);
    expect(pie(BUDGET, ["housing", "savings", "bills"])).toMatchObject({ need: "leftOut" });
  });

  it("says what is missing", () => {
    expect(pie([])).toMatchObject({ kind: "empty", need: "budget" });
    expect(
      pie([{ id: "pay", category: "income", name: "Pay", amount: 500, isIncome: true }]),
    ).toMatchObject({ kind: "empty", need: "budget" });
    expect(pie(BUDGET, ["housing", "savings", "bills", "leftOver"])).toMatchObject({
      kind: "empty",
      need: "leftOut",
    });
  });
});

const ahead = (months: number, leftOut: Array<string> = []) =>
  drawn(
    selectHomeChart(
      chart("inAndOut", "budget", months, leftOut),
      chartData({ budgetEntries: BUDGET }),
    ),
    "inAndOut",
  );

describe("in and out", () => {
  it("follows the dates on the budget lines", () => {
    const { months, firstChange, countsSavings } = ahead(12);
    expect(months).toHaveLength(12);
    // December: 800 + 40 + 250 = 1,090 out. February adds the gym's 60. The phone's last month is May.
    expect(months[0]).toEqual({ month: "2026-12", moneyIn: 2400, moneyOut: 1090, leftOver: 1310 });
    expect(months[1]?.moneyOut).toBe(1090);
    expect(months[2]).toMatchObject({ month: "2027-02", moneyOut: 1150, leftOver: 1250 });
    expect(months[5]).toMatchObject({ month: "2027-05", moneyOut: 1150 });
    expect(months[6]).toMatchObject({ month: "2027-06", moneyOut: 1110, leftOver: 1290 });
    expect(firstChange?.month).toBe("2027-02");
    expect(countsSavings).toBe(true);
  });

  it("can leave savings out of money out", () => {
    const { months, countsSavings, parts } = ahead(6, ["savings"]);
    expect(months).toHaveLength(6);
    expect(months[0]).toMatchObject({ moneyOut: 840, leftOver: 1560 });
    expect(countsSavings).toBe(false);
    expect(parts).toEqual([{ key: "savings", name: null, amount: 250, owed: false }]);
  });

  it("has no change to name when nothing has a date", () => {
    const steady = chartData({ budgetEntries: BUDGET?.slice(0, 2) });
    expect(
      drawn(selectHomeChart(chart("inAndOut", "budget", 6), steady), "inAndOut").firstChange,
    ).toBeNull();
  });

  it("shows nothing in or out once every line has ended", () => {
    const ending = chartData({
      profile: chartProfile({ annualSalary: null }),
      budgetEntries: BUDGET?.map((line) => ({ ...line, startMonth: null, endMonth: "2027-01" })),
    });
    const { months } = drawn(selectHomeChart(chart("inAndOut", "budget", 6), ending), "inAndOut");
    expect(months).toHaveLength(6);
    expect(months[1]?.moneyIn).toBe(2400);
    expect(months[2]).toEqual({ month: "2027-02", moneyIn: 0, moneyOut: 0, leftOver: 0 });
  });

  it("says what is missing", () => {
    expect(selectHomeChart(chart("inAndOut", "budget", 6), chartData())).toMatchObject({
      need: "budget",
    });
    const noIncome = chartData({ profile: null, budgetEntries: BUDGET?.slice(1) });
    expect(selectHomeChart(chart("inAndOut", "budget", 6), noIncome)).toMatchObject({
      need: "income",
    });
  });
});

describe("dates ahead", () => {
  const accounts: HomeChartRows["accounts"] = [
    { id: "m", type: "Mortgage", balance: 1, fixedRateEndDate: "2028-06-30" },
    { id: "c", type: "Credit Card", balance: 1, promoZeroPercentUntil: "2027-03-15" },
  ];
  const data = chartData({ accounts, budgetEntries: BUDGET });

  it("lists saved dates soonest first, inside the span", () => {
    const figures = drawn(selectHomeChart(chart("datesAhead", "dates", 18), data), "datesAhead");
    expect(figures.toMonth).toBe("2028-06");
    expect(figures.dates.map(({ kind, date, name, change }) => [kind, date, name, change])).toEqual(
      [
        ["budgetLine", "2027-02", "Gym", "starts"],
        ["zeroPercent", "2027-03-15", null, null],
        ["budgetLine", "2027-05", "Phone", "ends"],
        ["fixedRate", "2028-06-30", null, null],
      ],
    );
    // 24 December to 15 March is 7 + 31 + 28 + 15 = 81 days: 81 / 30.4375 / 18 = 0.148.
    expect(figures.dates[1]?.at).toBeCloseTo(0.148, 3);
    expect(figures.dates.at(-1)?.at).toBe(1);
    const year = drawn(selectHomeChart(chart("datesAhead", "dates", 12), data), "datesAhead");
    expect(year.dates).toHaveLength(3);
  });

  it("leaves out a kind and still offers it", () => {
    const figures = drawn(
      selectHomeChart(chart("datesAhead", "dates", 18, ["budgetLine"]), data),
      "datesAhead",
    );
    expect(figures.dates.map(({ kind }) => kind)).toEqual(["zeroPercent", "fixedRate"]);
    expect(figures.parts.map(({ key }) => key)).toEqual(["fixedRate", "zeroPercent", "budgetLine"]);
  });

  it("keeps a line ending this month and drops one that started this month", () => {
    const lines = chartData({
      accounts: [],
      budgetEntries: [
        { id: "a", category: "bills", name: "Ends now", amount: 1, endMonth: "2026-12" },
        { id: "b", category: "bills", name: "Began now", amount: 1, startMonth: "2026-12" },
        { id: "c", category: "bills", name: "Ended", amount: 1, endMonth: "2026-11" },
      ],
    });
    const figures = drawn(selectHomeChart(chart("datesAhead", "dates", 6), lines), "datesAhead");
    expect(figures.dates.map(({ name, at }) => [name, at])).toEqual([["Ends now", 0]]);
  });

  it("shows the Self Assessment dates only to someone with income to declare", () => {
    const withRent = chartData({
      accounts: [],
      taxRecords: [
        taxRecord({
          id: "rent",
          type: "income",
          source: "rental",
          category: "rental_income",
          name: "Rent",
          amount: 5000,
          frequency: "annual",
          date: "2026-06-01",
        }),
      ],
    });
    expect(withRent.selfAssessment).toBe(true);
    const figures = drawn(
      selectHomeChart(chart("datesAhead", "dates", 12), withRent),
      "datesAhead",
    );
    expect(figures.dates.map(({ date }) => date)).toEqual(["2027-01-31", "2027-07-31"]);
    expect(chartData().selfAssessment).toBe(false);
  });

  it("shows six dates at most and counts the rest", () => {
    const seven = chartData({
      accounts: [],
      budgetEntries: [2, 3, 4, 5, 6, 7, 8].map((month) => ({
        id: `l${month}`,
        category: "bills",
        name: `Line ${month}`,
        amount: 1,
        endMonth: `2027-0${month}`,
      })),
    });
    const figures = drawn(selectHomeChart(chart("datesAhead", "dates", 12), seven), "datesAhead");
    expect(figures.dates.at(-1)?.date).toBe("2027-07");
    expect(figures.notDrawn).toBe(1);
  });

  it("says what is missing", () => {
    expect(
      selectHomeChart(chart("datesAhead", "dates", 12), chartData({ accounts: [] })),
    ).toMatchObject({ need: "dates" });
    expect(
      selectHomeChart(
        chart("datesAhead", "dates", 12, ["zeroPercent", "budgetLine", "fixedRate"]),
        data,
      ),
    ).toMatchObject({ need: "leftOut" });
  });
});

const goal = (id: string, accountId: string, targetAmount: number | null) => ({
  id,
  accountId,
  targetAmount,
  label: id,
});

describe("goal marks", () => {
  it("marks every goal on its whole account, on one scale", () => {
    const data = chartData({
      goals: [
        goal("Car", "saver", 6000),
        goal("Trip", "saver", 1500),
        goal("Deposit", "isa", 10_000),
      ],
    });
    const figures = drawn(selectHomeChart(chart("goalMarks", "goals"), data), "goalMarks");
    // The scale ends at 10,000 x 1.05 = 10,500.
    expect(figures.columns.map(({ name, saved }) => [name, saved])).toEqual([
      ["Easy access", 4300],
      ["Shares ISA", 8200],
    ]);
    expect(figures.columns[0]?.filled).toBeCloseTo(4300 / 10_500, 10);
    expect(figures.columns[0]?.marks.map(({ label }) => label)).toEqual(["Trip", "Car"]);
    expect(figures.columns[0]?.marks[0]?.at).toBeCloseTo(1500 / 10_500, 10);
    expect(figures.saved).toBe(12_500);
    expect(figures.goals).toBe(3);
    expect(figures.notDrawn).toBe(0);
  });

  it("leaves out an account, and a goal with no amount", () => {
    const data = chartData({
      goals: [goal("Car", "saver", 6000), goal("Some day", "isa", null), goal("Nil", "isa", 0)],
    });
    expect(selectHomeChart(chart("goalMarks", "goals", null, ["saver"]), data)).toMatchObject({
      need: "leftOut",
      parts: [{ key: "saver", name: "Easy access", amount: 4300 }],
    });
  });

  it("shows four accounts at most", () => {
    const ids = ["a", "b", "c", "d", "e"];
    const data = chartData({
      accounts: ids.map((id) => ({ id, name: id, type: "Saving", balance: 10 })),
      goals: ids.map((id) => goal(id, id, 100)),
    });
    const figures = drawn(selectHomeChart(chart("goalMarks", "goals"), data), "goalMarks");
    expect(figures.columns.map(({ accountId }) => accountId)).toEqual(["a", "b", "c", "d"]);
    expect(figures.notDrawn).toBe(1);
  });

  it.each([
    [[], "goals"],
    [null, "notRead"],
  ])("tells no goals from goals it could not read: %j", (goals, need) => {
    expect(selectHomeChart(chart("goalMarks", "goals"), chartData({ goals }))).toMatchObject({
      need,
    });
  });
});

describe("bars", () => {
  const history: HomeChartRows["payHistory"] = [
    {
      id: "a",
      kind: "salary",
      amount: 30_000,
      startMonth: "2026-08",
      current: false,
      createdAt: "",
      updatedAt: "",
    },
    {
      id: "b",
      kind: "salary",
      amount: 38_400,
      startMonth: "2026-11",
      current: true,
      createdAt: "",
      updatedAt: "",
    },
  ];

  it("shows take-home pay from the pay in force each month", () => {
    const data = chartData({ payHistory: history });
    const figures = drawn(selectHomeChart(chart("bar", "pay", 12), data), "bar");
    // 2026/27, 5% net pay pension. £30,000: pension 1,500, tax (28,500 - 12,570) x 20% = 3,186,
    // NI (30,000 - 12,570) x 8% = 1,394.40, so 23,919.60 a year, 1,993 a month.
    // £38,400: pension 1,920, tax (36,480 - 12,570) x 20% = 4,782, NI 25,830 x 8% = 2,066.40, so
    // 29,631.60 a year, 2,469 a month.
    expect(figures.bars).toEqual([
      { month: "2026-08", value: 1993 },
      { month: "2026-09", value: 1993 },
      { month: "2026-10", value: 1993 },
      { month: "2026-11", value: 2469 },
      { month: "2026-12", value: 2469 },
    ]);
    expect(figures.latest).toEqual({ month: "2026-12", value: 2469 });
    expect(figures.estimated).toBe(true);
    expect(figures.of).toBe("takeHome");
  });

  it("shows a typed take-home as it is", () => {
    const typed = chartData({
      profile: chartProfile({ annualSalary: null, monthlyTakeHome: 1850 }),
      payHistory: [
        {
          id: "a",
          kind: "take_home",
          amount: 1850,
          startMonth: "2026-10",
          current: true,
          createdAt: "",
          updatedAt: "",
        },
      ],
    });
    const figures = drawn(selectHomeChart(chart("bar", "pay", 12), typed), "bar");
    expect(figures.bars.map(({ value }) => value)).toEqual([1850, 1850, 1850]);
    expect(figures.estimated).toBe(false);
  });

  it("draws no bar for an earlier salary outside the UK, where no tax is worked out", () => {
    const abroad = chartData({
      profile: chartProfile({ country: "IE", monthlyTakeHome: 1850 }),
      payHistory: history,
    });
    expect(abroad.facts.ukRules).toBe(false);
    expect(selectHomeChart(chart("bar", "pay", 12), abroad)).toMatchObject({ kind: "empty" });
  });

  it("asks for take-home pay outside the UK, where a salary is not enough", () => {
    const abroad = chartData({ profile: chartProfile({ country: "IE" }), payHistory: [] });
    expect(selectHomeChart(chart("bar", "pay", 12), abroad)).toMatchObject({ need: "takeHome" });
  });

  it("draws no bar for a month paid at an earlier hourly rate", () => {
    const hourly = chartData({
      payHistory: [
        {
          id: "z",
          kind: "salary",
          amount: 30_000,
          startMonth: "2026-06",
          current: false,
          createdAt: "",
          updatedAt: "",
        },
        {
          id: "a",
          kind: "hourly",
          amount: 14,
          startMonth: "2026-10",
          current: false,
          createdAt: "",
          updatedAt: "",
        },
        {
          id: "b",
          kind: "salary",
          amount: 38_400,
          startMonth: "2026-12",
          current: true,
          createdAt: "",
          updatedAt: "",
        },
      ],
    });
    const { bars } = drawn(selectHomeChart(chart("bar", "pay", 5), hourly), "bar");
    expect(bars.map(({ value }) => value)).toEqual([1993, 1993, null, null, 2469]);
  });

  it("says what is missing", () => {
    const noPay = chartData({ profile: chartProfile({ annualSalary: null }) });
    expect(selectHomeChart(chart("bar", "pay", 12), noPay)).toMatchObject({ need: "pay" });
    expect(
      selectHomeChart(chart("bar", "netWorth", 12), chartData({ accountDetails: [] })),
    ).toMatchObject({ need: "threeMonths" });
    const began = history?.map((pay) => ({ ...pay, startMonth: "2026-11" })).slice(1) ?? null;
    expect(
      selectHomeChart(chart("bar", "pay", 12), chartData({ payHistory: began })),
    ).toMatchObject({ need: "payMonths" });
    expect(selectHomeChart(chart("bar", "pay", 12), chartData({ payHistory: null }))).toMatchObject(
      { need: "notRead" },
    );
  });

  it("puts gaps where no balance was recorded", () => {
    const data = chartData({
      accountDetails: [recorded("saver", "2026-08", 4000), recorded("saver", "2026-10", 4100)],
      accounts: [{ id: "saver", name: "Saver", type: "Saving", balance: 4300 }],
    });
    const figures = drawn(selectHomeChart(chart("bar", "netWorth", 6), data), "bar");
    expect(figures.bars.map(({ value }) => value)).toEqual([4000, null, 4100, null, 4300]);
    expect(figures.estimated).toBe(false);
  });
});

describe("days worked", () => {
  const work = [
    { date: "2026-10-01", hours: 3, amount: 90 },
    { date: "2026-10-02", hours: 5, amount: 150 },
    { date: "2026-12-24", hours: 2.5, amount: 100 },
    { date: "2026-12-24", hours: 3, amount: 200 },
    { date: "2026-09-30", hours: 8, amount: 999 },
    { date: "2026-12-25", hours: 8, amount: 999 },
  ];

  it("lays out every day from the first month, with Monday first", () => {
    const figures = drawn(
      selectHomeChart(chart("daysWorked", "hours", 3), chartData({ work })),
      "daysWorked",
    );
    // October 31, November 30 and 24 days of December.
    expect(figures.days).toHaveLength(85);
    // 1 October 2026 is a Thursday.
    expect(figures.days[0]).toEqual({
      date: "2026-10-01",
      hours: 3,
      amount: 90,
      level: 1,
      week: 0,
      weekday: 3,
    });
    expect(figures.days[1]?.level).toBe(2);
    expect(figures.days[2]?.level).toBe(0);
    expect(figures.days[4]).toMatchObject({ date: "2026-10-05", week: 1, weekday: 0 });
    // Two entries on the 24th make 5.5 hours.
    expect(figures.days.at(-1)).toMatchObject({ hours: 5.5, amount: 300, level: 3, week: 12 });
    expect(figures.weeks).toBe(13);
    expect(figures.hours).toBe(13.5);
    expect(figures.earnings).toBe(540);
    expect(figures.daysWithWork).toBe(3);
    expect(figures.limits).toEqual([3, 5]);
  });

  it("grades earnings against the most earned in a day, in round amounts", () => {
    const figures = drawn(
      selectHomeChart(chart("daysWorked", "earnings", 3), chartData({ work })),
      "daysWorked",
    );
    // The most is 300: a third is 100, already round, so 100 and 200.
    expect(figures.limits).toEqual([100, 200]);
    expect([0, 1].map((i) => figures.days[i]?.level)).toEqual([1, 2]);
    expect(figures.days.at(-1)?.level).toBe(3);
  });

  it.each([
    [[], "work"],
    [null, "notRead"],
  ])("tells no entries from entries it could not read: %j", (none, need) => {
    expect(
      selectHomeChart(chart("daysWorked", "hours", 3), chartData({ work: none })),
    ).toMatchObject({ need });
  });
});

const steps = (changes: Parameters<typeof chartProfile>[0], source = "thisYear") =>
  drawn(
    selectHomeChart(chart("taxSteps", source), chartData({ profile: chartProfile(changes) })),
    "taxSteps",
  );

describe("tax steps", () => {
  it("fills the bands in England up to the person's income", () => {
    const figures = steps({});
    expect(figures.taxYear).toBe("2026/27");
    // 38,400 less a 5% net pay pension is 36,480. (36,480 - 12,570) x 20% = 4,782.
    expect(figures.income).toBe(36_480);
    expect(figures.tax).toBe(4782);
    expect(
      figures.steps.map(({ rate, from, to, income, tax }) => [rate, from, to, income, tax]),
    ).toEqual([
      [0, 0, 12_570, 12_570, 0],
      [0.2, 12_570, 50_270, 23_910, 4782],
      [0.4, 50_270, 137_710, 0, 0],
    ]);
    expect(figures.reached.rate).toBe(0.2);
    expect(figures.axisEnd).toBeCloseTo(60_324, 6);
    expect(figures.scottish).toBe(false);
  });

  it("uses Scotland's own bands", () => {
    const figures = steps({ taxRegion: "SCOTLAND" });
    expect(figures.scottish).toBe(true);
    expect(figures.reached.rate).toBe(0.21);
    expect(figures.steps.map(({ rate }) => rate)).toEqual([0, 0.19, 0.2, 0.21, 0.42]);
  });

  it.each([
    { annualSalary: 38_400 },
    { annualSalary: 60_000 },
    { annualSalary: 112_000 },
    { annualSalary: 180_000 },
    { annualSalary: 12_000 },
    { annualSalary: 60_000, taxRegion: "SCOTLAND" as const },
    { annualSalary: 60_000, isSalarySacrifice: true },
    { annualSalary: 60_000, employmentType: "self-employed" as const },
  ])("adds up to the tax the Income page shows: %j", (changes) => {
    const figures = steps(changes);
    const sum = figures.steps.reduce((total, { tax }) => total + tax, 0);
    expect(Math.abs(sum - figures.tax)).toBeLessThan(0.05);
    const filled = figures.steps.reduce((total, { income }) => total + income, 0);
    expect(filled).toBeCloseTo(figures.income, 1);
  });

  it("starts at the first band when the allowance is all gone", () => {
    const figures = steps({ annualSalary: 180_000 });
    // The £12,570 allowance is gone from £125,140.
    expect(figures.steps[0]).toMatchObject({ rate: 0.2, from: 0, to: 37_700 });
    expect(figures.reached).toMatchObject({ rate: 0.45, to: null });
  });

  it("puts last year's rates on today's pay", () => {
    expect(steps({}, "lastYear").taxYear).toBe("2025/26");
  });

  it.each([{ annualSalary: null }, { pensionPercent: null }, { country: "IE" }])(
    "needs pay to work from: %j",
    (changes) => {
      expect(
        selectHomeChart(
          chart("taxSteps", "thisYear"),
          chartData({ profile: chartProfile(changes) }),
        ),
      ).toMatchObject({ need: "pay" });
    },
  );
});
