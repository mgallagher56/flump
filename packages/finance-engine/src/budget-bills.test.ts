// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import type { BudgetEntryItem } from "./ai-context-pack.js";
import { selectBudgetBills } from "./budget-bills.js";
import { selectBudgetChangesAhead } from "./budget-changes.js";
import { budgetBillProblem, budgetLinesInMonth, budgetOneOffMonths } from "./budget-dates.js";
import { lineNowRepeating, linkedLineToKeep } from "./budget-kept-line.js";
import { selectBreathingRoomBasis } from "./budget-page.js";
import {
  UNREAD_MONTHLY_PAY_PARTS,
  UNREAD_TAKE_HOME_WORKINGS,
} from "./picture/__fixtures__/workings.js";
import { budgetEntryFromRow } from "./picture/budget-rows.js";
import { figureKnown } from "./picture/figure.js";
import {
  budgetRowLanding,
  budgetRowMonthly,
  selectBudgetTotals,
} from "./picture/selectors/budget-totals.js";
import { withLinkedBudgetRows } from "./picture/selectors/linked-budget-rows.js";
import type { TakeHome } from "./picture/selectors/take-home.js";
import { retirementBudgetLines } from "./retirement-input.js";

const line = (over: Partial<BudgetEntryItem> & { id: string }): BudgetEntryItem => ({
  category: "bills",
  name: over.id,
  amount: 0,
  frequency: "annual",
  isIncome: false,
  isEssential: true,
  ownership: "sole",
  sharePercent: null,
  ...over,
});

const insurance = line({ id: "Car insurance", amount: 600, dueMonths: [3] });
const mot = line({ id: "MOT and service", amount: 180, dueMonths: [9] });
const christmas = line({ id: "Christmas", amount: 480, dueMonths: [12] });
// January to May 2027 is 5 months: 2,000 / 5 = 400 a month.
const boiler = line({
  id: "Boiler",
  amount: 2000,
  oneOff: true,
  startMonth: "2027-01",
  endMonth: "2027-05",
});

describe("a line's monthly share", () => {
  it("is a twelfth of a yearly line whichever months it is paid in", () => {
    // £600 / 12 = £50.
    expect(budgetRowMonthly(insurance)).toBe(50);
    expect(budgetRowMonthly({ ...insurance, dueMonths: [1, 7] })).toBe(50);
    expect(budgetRowMonthly({ ...insurance, dueMonths: undefined })).toBe(50);
  });

  it("splits a one-off evenly from the month it is set aside from to its due month", () => {
    // £2,000 / 5 = £400; in one month it is whole; across a year end, Nov to Feb is 4 months, £500.
    expect(budgetRowMonthly(boiler)).toBe(400);
    expect(budgetRowMonthly({ ...boiler, startMonth: "2027-05" })).toBe(2000);
    expect(budgetRowMonthly({ ...boiler, startMonth: "2026-11", endMonth: "2027-02" })).toBe(500);
    // 400 / 2 = 200.
    expect(budgetRowMonthly({ ...boiler, ownership: "joint", sharePercent: 50 })).toBe(200);
  });

  it("counts a one-off only while it is set aside", () => {
    const months = ["2026-12", "2027-01", "2027-05", "2027-06"];
    expect(months.map((month) => budgetLinesInMonth([boiler], month).length)).toEqual([0, 1, 1, 0]);
  });

  it("knows no span for a line that does not happen once", () => {
    expect(budgetOneOffMonths(boiler)).toBe(5);
    expect(budgetOneOffMonths({ ...boiler, oneOff: undefined })).toBeNull();
    expect(budgetOneOffMonths({ ...boiler, endMonth: null })).toBeNull();
  });
});

describe("what lands in a month", () => {
  it("is all of a yearly line in its one month and nothing in the others", () => {
    expect(budgetRowLanding(insurance, "2027-03")).toBe(600);
    expect(budgetRowLanding(insurance, "2027-02")).toBe(0);
    expect(budgetRowLanding(insurance, "2028-03")).toBe(600);
  });

  it("is an equal part in each of several months", () => {
    // 600 / 2 = 300.
    const twice = { ...insurance, dueMonths: [3, 9] };
    expect(budgetRowLanding(twice, "2027-03")).toBe(300);
    expect(budgetRowLanding(twice, "2027-09")).toBe(300);
    expect(budgetRowLanding(twice, "2027-04")).toBe(0);
  });

  it("is a twelfth every month where no month is picked", () => {
    expect(budgetRowLanding({ ...insurance, dueMonths: undefined }, "2027-04")).toBe(50);
  });

  it("is a whole one-off in its due month only", () => {
    expect(budgetRowLanding(boiler, "2027-04")).toBe(0);
    expect(budgetRowLanding(boiler, "2027-05")).toBe(2000);
    expect(budgetRowLanding(boiler, "2028-05")).toBe(0);
  });

  it("is the monthly share of a weekly or monthly line", () => {
    // £30 a week: 30 x 52 / 12 = £130.
    expect(budgetRowLanding(line({ id: "w", amount: 30, frequency: "weekly" }), "2027-03")).toBe(
      130,
    );
    expect(budgetRowLanding(line({ id: "m", amount: 80, frequency: "monthly" }), "2027-03")).toBe(
      80,
    );
  });

  it("counts the person's share, their dates and the amount in force that month", () => {
    const dated = line({
      id: "d",
      amount: 600,
      dueMonths: [3],
      startMonth: "2027-04",
      endMonth: "2029-12",
      amountChanges: [{ month: "2029-01", amount: 660 }],
      ownership: "joint",
      sharePercent: 25,
    });
    // A quarter of £600 is £150, and of £660 from 2029 is £165.
    expect(budgetRowLanding(dated, "2027-03")).toBe(0);
    expect(budgetRowLanding(dated, "2028-03")).toBe(150);
    expect(budgetRowLanding(dated, "2029-03")).toBe(165);
    expect(budgetRowLanding(dated, "2030-03")).toBe(0);
    expect(
      budgetLinesInMonth([dated], "2029-03").map((r) => budgetRowLanding(r, "2029-03")),
    ).toEqual([165]);
  });
});

describe("the bills card", () => {
  it("matches the worked example in the design", () => {
    // £600 + £180 + £480 = £1,260 a year, £105 a month. By March 3 x £105 = £315 is set aside
    // and £600 is due: £285 short. By September 9 x £105 = £945 against £780, by December £1,260
    // against £1,260. So the largest gap is £285.
    expect(selectBudgetBills([insurance, mot, christmas], "2027-01")).toEqual({
      months: [
        {
          month: "2027-03",
          bills: [{ id: "Car insurance", name: "Car insurance", amount: 600, oneOff: false }],
        },
        {
          month: "2027-09",
          bills: [{ id: "MOT and service", name: "MOT and service", amount: 180, oneOff: false }],
        },
        {
          month: "2027-12",
          bills: [{ id: "Christmas", name: "Christmas", amount: 480, oneOff: false }],
        },
      ],
      monthly: 105,
      startingAmount: 285,
      noMonth: [],
    });
  });

  it("needs nothing put by when the monthly amounts reach every bill first", () => {
    // From January, 12 x £40 = £480 by December.
    expect(selectBudgetBills([christmas], "2027-01").startingAmount).toBe(0);
    // From February only 11 x £40 = £440 by December: £40 short.
    expect(selectBudgetBills([christmas], "2027-02").startingAmount).toBe(40);
  });

  it("counts what a one-off already under way should have put by", () => {
    // April and May: 2,000 - 2 * 400 = 1,200.
    const bills = selectBudgetBills([boiler], "2027-04");
    expect(bills.startingAmount).toBe(1200);
    expect(bills.monthly).toBe(400);
    expect(bills.months).toEqual([
      { month: "2027-05", bills: [{ id: "Boiler", name: "Boiler", amount: 2000, oneOff: true }] },
    ]);
  });

  it("needs nothing put by for a bill spread evenly over the year", () => {
    // 200 / 3 = 66.67 and 4 x 200 / 12 = 66.67.
    const thirds = line({ id: "Water", amount: 200, dueMonths: [4, 8, 12] });
    expect(selectBudgetBills([thirds], "2027-01").startingAmount).toBe(0);
    // 99.50 due, 12 x 99.50 / 12 set aside; 500 due, 6 x 500 / 6 set aside.
    const half = { ownership: "joint", sharePercent: 50 } as const;
    const water = { ...thirds, amount: 199, dueMonths: [12], ...half };
    expect(selectBudgetBills([water], "2027-01").startingAmount).toBe(0);
    const roof = { ...boiler, amount: 1000, endMonth: "2027-06", ...half };
    expect(selectBudgetBills([roof], "2027-01").startingAmount).toBe(0);
    const every = { ...thirds, dueMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] };
    expect(selectBudgetBills([every], "2027-01").startingAmount).toBe(0);
  });

  it("rounds what needs to be put by up to a whole pound", () => {
    // 100.40 - 1 x 100.40 / 12 = 92.03.
    const bill = line({ id: "a", amount: 100.4, dueMonths: [1] });
    expect(selectBudgetBills([bill], "2027-01").startingAmount).toBe(93);
  });

  it("leaves out what a line sets aside for a bill that never falls due", () => {
    const ending = { ...insurance, dueMonths: [9], endMonth: "2027-05" };
    const licence = line({ id: "Licence", amount: 120, dueMonths: [3] });
    expect(selectBudgetBills([ending, licence], "2027-01").monthly).toBe(10);
  });

  it("takes a share of the whole bill, not of each month", () => {
    // 199 / 2 = 99.50.
    const half = { ownership: "joint", sharePercent: 50 } as const;
    const water = line({ id: "Water", amount: 199, dueMonths: [3], ...half });
    expect(budgetRowLanding(water, "2027-03")).toBe(99.5);
    const roof = { ...boiler, amount: 1000, startMonth: "2027-01", endMonth: "2029-06", ...half };
    expect(budgetRowLanding(roof, "2029-06")).toBe(500);
  });

  it("leaves a cost due after the 12 months out of the card's amounts", () => {
    // £2,400 over 24 months is £100 a month, all of it for January 2029. It is not there for the
    // insurance, which is £600 less 3 x £50 = £450 short.
    const wedding = line({
      id: "Wedding",
      amount: 2400,
      oneOff: true,
      startMonth: "2027-01",
      endMonth: "2028-12",
    });
    const bills = selectBudgetBills([insurance, wedding], "2027-01");
    expect(bills.startingAmount).toBe(450);
    expect(bills.monthly).toBe(50);
    expect(bills.months.map((m) => m.month)).toEqual(["2027-03"]);
    expect(
      selectBudgetBills([{ ...wedding, endMonth: "2027-12" }], "2027-01").months.map(
        (m) => m.month,
      ),
    ).toEqual(["2027-12"]);
  });

  it("does not set aside for a cost paid in one go, and lists it in its month", () => {
    const sofa = { ...boiler, startMonth: "2027-01", endMonth: "2027-01" };
    const bills = selectBudgetBills([sofa, insurance], "2027-01");
    expect(bills.monthly).toBe(50);
    expect(bills.startingAmount).toBe(450);
    expect(bills.months[0]).toEqual({
      month: "2027-01",
      bills: [{ id: "Boiler", name: "Boiler", amount: 2000, oneOff: true }],
    });
  });

  it("lists yearly bills with no month apart, and leaves money in and empty lines out", () => {
    const bills = selectBudgetBills(
      [
        line({ id: "TV licence", amount: 180 }),
        line({ id: "Uniform", amount: 0 }),
        line({ id: "Bonus", amount: 1200, isIncome: true, category: "income", dueMonths: [3] }),
        line({ id: "Rent", amount: 900, frequency: "monthly" }),
      ],
      "2027-01",
    );
    expect(bills).toEqual({
      months: [],
      monthly: 0,
      startingAmount: 0,
      noMonth: [{ id: "TV licence", name: "TV licence", amount: 180 }],
    });
  });
});

describe("a one-off beside the saved figures", () => {
  const sources = {
    takeHome: figureKnown<TakeHome>({
      basis: "worked-out",
      monthly: 2400,
      annual: 28_800,
      incomeTax: 0,
      nationalInsurance: 0,
      studentLoan: 0,
      pension: 0,
      taxYear: "2026/27",
      region: "ENGLAND_NI_WALES",
      monthlyParts: UNREAD_MONTHLY_PAY_PARTS,
      workings: UNREAD_TAKE_HOME_WORKINGS,
    }),
    housing: {
      kind: "rent" as const,
      monthly: 950,
      paymentEstimated: false,
    },
    month: "2027-01",
  };

  it("never stands in for take-home pay or rent", () => {
    const bonus = line({
      id: "Bonus",
      amount: 1000,
      category: "income",
      isIncome: true,
      oneOff: true,
      startMonth: "2027-01",
      endMonth: "2027-01",
    });
    const carpet = { ...boiler, id: "Carpet", category: "housing" };
    const { rows, offers } = withLinkedBudgetRows([bonus, carpet], sources);
    expect(rows.map((row) => [row.name, budgetRowMonthly(row)])).toEqual([
      ["Take-home pay", 2400],
      ["Bonus", 1000],
      ["Boiler", 400],
      ["Rent", 950],
    ]);
    expect(offers).toEqual([]);
  });

  it("does not make the page save the take-home line first", () => {
    const lines = { takeHome: sources.takeHome, housingPayment: null, everyMonth: [] };
    const entry = { category: "income", isIncome: true };
    const saved = [{ category: "bills", isIncome: false }];
    expect(linkedLineToKeep({ ...entry, oneOff: true }, saved, lines, "2027-01")).toBeNull();
    expect(
      linkedLineToKeep(entry, [...saved, { ...entry, oneOff: true }], lines, "2027-01")?.linkKind,
    ).toBe("take_home");
  });

  it("is not income that carries on", () => {
    const bonus = line({
      id: "Bonus",
      amount: 1500,
      category: "income",
      isIncome: true,
      oneOff: true,
      startMonth: "2027-01",
      endMonth: "2027-01",
    });
    expect(selectBreathingRoomBasis([bonus], [], []).income).toEqual([]);
  });

  it("is a line to keep a saved figure beside once it repeats", () => {
    const carpet = { category: "housing", isIncome: false, oneOff: true, startMonth: "2027-05" };
    const repeating = { ...carpet, oneOff: false, startMonth: null, endMonth: null };
    expect(lineNowRepeating(carpet, { oneOff: false })).toEqual(repeating);
    expect(lineNowRepeating(carpet, {})).toBeNull();
    expect(lineNowRepeating({ ...carpet, oneOff: false }, { oneOff: false })).toBeNull();
    expect(lineNowRepeating(undefined, { oneOff: false })).toBeNull();
  });

  it("is never counted in retirement", () => {
    const timing = { month: "2027-01", retirementYear: 2050 };
    expect(retirementBudgetLines([insurance, boiler], [], timing).map((l) => l.id)).toEqual([
      "Car insurance",
    ]);
  });

  it("says when it is set aside from and when it was due in what changes next", () => {
    const ahead = selectBudgetChangesAhead([boiler], "2026-12");
    expect(
      ahead.map(({ month, changes }) => [month, changes[0]?.kind, changes[0]?.oneOff]),
    ).toEqual([
      ["2027-01", "starts", { month: "2027-05", amount: 2000 }],
      ["2027-06", "ends", { month: "2027-05", amount: 2000 }],
    ]);
  });
});

describe("saved rows", () => {
  const row = { id: "a", name: "A", category: "bills", amount: "600.00", frequency: "annual" };

  it("reads due months in order and a one-off, and only where the line has them", () => {
    expect(budgetEntryFromRow({ ...row, dueMonths: [9, 3], oneOff: false }).dueMonths).toEqual([
      3, 9,
    ]);
    expect(budgetEntryFromRow({ ...row, dueMonths: [0, 13, "4", 2.5, 5] }).dueMonths).toEqual([5]);
    expect(budgetEntryFromRow({ ...row, oneOff: true }).oneOff).toBe(true);
    expect(budgetEntryFromRow({ ...row, dueMonths: [], oneOff: false })).toEqual(
      budgetEntryFromRow(row),
    );
  });

  it("gives the same totals whichever months a yearly line is paid in", () => {
    const plain = line({ id: "a", amount: 600 });
    expect(selectBudgetTotals([{ ...plain, dueMonths: [3] }])).toEqual(selectBudgetTotals([plain]));
  });
});

describe("what a line may hold", () => {
  const yearly = { frequency: "annual" };
  const once = { ...yearly, oneOff: true, startMonth: "2027-01", endMonth: "2027-05" };

  it.each([
    ["a plain line", { frequency: "monthly" }, null],
    [
      "a yearly line with every month",
      { ...yearly, dueMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] },
      null,
    ],
    ["money in that arrives once", { ...once, isIncome: true, startMonth: "2027-05" }, null],
    ["money in over several months", { ...once, isIncome: true }, "oneOffIncome"],
    ["month 0", { ...yearly, dueMonths: [0] }, "dueMonths"],
    ["month 13", { ...yearly, dueMonths: [13] }, "dueMonths"],
    ["half a month", { ...yearly, dueMonths: [1.5] }, "dueMonths"],
    ["a month twice", { ...yearly, dueMonths: [3, 3] }, "dueMonths"],
    ["months on a monthly line", { frequency: "monthly", dueMonths: [3] }, "dueMonthsYearly"],
    [
      "months on a linked line",
      { ...yearly, linkKind: "housing", dueMonths: [3] },
      "dueMonthsYearly",
    ],
    ["months on a one-off", { ...once, dueMonths: [3] }, "dueMonthsYearly"],
    ["a one-off", once, null],
    ["a one-off in one month", { ...once, startMonth: "2027-05" }, null],
    ["a one-off with no due month", { ...once, endMonth: null }, "oneOffMonths"],
    ["a one-off with no first month", { ...once, startMonth: null }, "oneOffMonths"],
    ["a monthly one-off", { ...once, frequency: "monthly" }, "oneOffPlain"],
    ["a linked one-off", { ...once, linkKind: "debt" }, "oneOffPlain"],
    [
      "a one-off that changes",
      { ...once, amountChanges: [{ month: "2027-02", amount: 1 }] },
      "oneOffPlain",
    ],
  ])("%s", (_name, held, problem) => {
    expect(budgetBillProblem(held)).toBe(problem);
  });
});
