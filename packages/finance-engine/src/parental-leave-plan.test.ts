// @vitest-environment node
import { describe, expect, it, vi } from "vite-plus/test";
import {
  defaultLeaveStartMonth,
  defaultParentalLeaveChoices,
  employerPayToFinish,
  keptLeaveChoices,
  leaveStartMonths,
  leaveTypesFor,
  parentalLeaveInputFrom,
  selectParentalLeavePlan,
  withLeaveType,
} from "./parental-leave-plan.js";
import type {
  ParentalLeaveInput,
  ParentalLeaveMonth,
  ParentalLeavePlan,
} from "./parental-leave-plan.js";
import { selectPayPage } from "./pay-page.js";
import type { StoredProfile } from "./picture/input.js";
import type { UkLeaveTypeId } from "./uk-parental-leave-rules.js";
import { studentLoanThresholdNotPublishedNotice } from "./uk-tax-year.js";

// A made-up kind of leave, 3 weeks paid of 5, the first at 90%: a new row must be all it takes.
vi.mock("./uk-parental-leave-rules.js", async (original) => {
  const rules = await original<typeof import("./uk-parental-leave-rules.js")>();
  return {
    ...rules,
    UK_LEAVE_TYPE_IDS: [...rules.UK_LEAVE_TYPE_IDS, "madeUp"],
    UK_LEAVE_TYPES: {
      ...rules.UK_LEAVE_TYPES,
      madeUp: {
        maxWeeksOff: 5,
        maxWeeksPaid: 3,
        pay: { kind: "statutory", earningsRelatedWeeks: 1 },
        source: "https://www.gov.uk/",
        eligibility: "https://www.gov.uk/",
      },
    },
  };
});

/**
 * By-hand values. £32,000 a year is £2,666.67 a month. Rates for England, Wales and Northern
 * Ireland in 2026/27 and 2027/28: a month's Personal Allowance £1,047.50, Income Tax 20% and
 * National Insurance 8% above it, so usual take-home pay is 2,666.67 - 323.83 - 129.53 = £2,213.30.
 * Average weekly earnings are 32,000 / 52 = £615.38, and 90% rounded up to a penny is £553.85.
 * The flat rate is £194.32 a week (£27.76 a day), then £201.11 (£28.73 a day) from 6 April 2027.
 */
const TODAY = "2026-12-22";

const MADE_UP = "madeUp";
const isLeaveType = (id: string): id is UkLeaveTypeId => id.length > 0;

const plan = (
  input: Partial<ParentalLeaveInput>,
  overrides: StoredProfile = {},
  salary: number | null = 32_000,
  today = TODAY,
): ParentalLeavePlan | null =>
  selectParentalLeavePlan(
    selectPayPage({
      profile: {
        employmentType: "employed",
        pensionPercent: 0,
        isSalarySacrifice: false,
        taxRegion: "ENGLAND",
        studentLoanPlans: [],
        ...overrides,
      },
      annualSalary: salary,
      taxYear: "2026/27",
    }),
    { type: "maternity", startMonth: "2027-01", weeksOff: 39, ...input },
    today,
  );

const planned = (...args: Parameters<typeof plan>): ParentalLeavePlan => {
  const result = plan(...args);
  if (!result) {
    throw new Error("expected a plan");
  }
  return result;
};

const column = <K extends keyof ParentalLeaveMonth>(p: ParentalLeavePlan, key: K) =>
  p.months.map((m) => m[key]);

describe("the worked example: £32,000, 39 weeks of maternity leave from January 2027", () => {
  it("gives each month's pay before tax and take-home pay across 6 April", () => {
    const p = planned({});
    expect(p.basis).toBe("take-home");
    expect(column(p, "month")).toEqual([
      "2027-01",
      "2027-02",
      "2027-03",
      "2027-04",
      "2027-05",
      "2027-06",
      "2027-07",
      "2027-08",
      "2027-09",
    ]);
    // January: 31 days at 553.85 / 7. February: 11 more days of it, then 17 at £27.76. March: 31
    // at £27.76. April: 5 at £27.76 and 25 at £28.73. Then £28.73 a day, to day 273, 30 September.
    expect(column(p, "payBeforeTax")).toEqual([2453, 1342, 861, 857, 891, 862, 891, 891, 862]);
    // January: 2,452.76 - 281.05 - 112.42. February: 1,342.26 - 58.95 - 23.58. March is £186.94
    // under a month's allowance, so 20% of that (£37.39) comes back. April starts a new tax year:
    // under the allowance with nothing paid yet, so no tax and nothing to come back.
    expect(column(p, "pay")).toEqual([2059, 1260, 898, 857, 891, 862, 891, 891, 862]);
    expect(column(p, "taxBack")).toEqual([0, 0, 37, 0, 0, 0, 0, 0, 0]);
    expect(new Set(column(p, "usualPay"))).toEqual(new Set([2213]));
    expect(column(p, "shortfall")).toEqual([154, 953, 1315, 1356, 1322, 1351, 1322, 1322, 1351]);
    // 9 x 2,213 = 19,917, and the rows' pay adds up to 9,471.
    expect(p.totals).toEqual({ pay: 9471, usualPay: 19_917, shortfall: 10_446 });
    expect(p.monthsWithNoPay).toBe(0);
    expect(p.notes).toEqual([{ code: "proposedRate", taxYear: "2027/28", weekly: 201.11 }]);
  });

  it("counts unpaid days and whole months with no pay after week 39", () => {
    // From 1 March 2027, day 273 is 28 November; 52 weeks end on 27 February 2028.
    const p = planned({ startMonth: "2027-03", weeksOff: 52 });
    expect(column(p, "unpaidDays")).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 2, 31, 31, 27]);
    expect(column(p, "daysOnLeave").at(-1)).toBe(27);
    expect(column(p, "pay").slice(9, 11)).toEqual([0, 0]);
    // February 2028 has 29 days, so 2 are worked: 2,666.67 x 2 / 29 = £183.91, under the allowance.
    expect(p.months.at(-1)).toMatchObject({ daysInMonth: 29, pay: 184, unpaidDays: 27 });
    expect(p.monthsWithNoPay).toBe(2);
  });
});

describe("the kinds of leave", () => {
  it("pays shared parental leave at the flat rate from the first day, for 37 weeks", () => {
    const p = planned({ type: "sharedParental", weeksOff: 50 });
    // 37 weeks are 259 days: 1 January to 16 September 2027.
    expect(p.months[0]).toMatchObject({ payBeforeTax: 861, unpaidDays: 0 });
    expect(p.months[8]).toMatchObject({ month: "2027-09", unpaidDays: 14 });
  });

  it("pays adoption leave like maternity leave", () => {
    expect(planned({ type: "adoption" }).months).toEqual(planned({}).months);
  });

  it("pays paternity leave for 2 weeks and the salary for the rest of the month", () => {
    const p = planned({ type: "paternity", weeksOff: 2 });
    // 14 days at £27.76 and 17 of 31 days' salary: 388.64 + 1,462.37 = £1,851.01.
    expect(p.months).toHaveLength(1);
    expect(p.months[0]).toMatchObject({ daysOnLeave: 14, payBeforeTax: 1851 });
  });

  it("pays 90% of earnings throughout when that is under the flat rate", () => {
    // 8,000 / 52 x 90% = 138.4615, up to £138.47 a week: 31 days are £613.22.
    const p = planned({}, {}, 8000);
    expect(p.months[2]).toMatchObject({ payBeforeTax: 613 });
    expect(p.notes).toEqual([]);
  });

  it("holds the weeks at the most the kind of leave allows, and drops part weeks", () => {
    expect(planned({ type: "paternity", weeksOff: 9 }).weeksOff).toBe(2);
    expect(planned({ weeksOff: 4.9 }).weeksOff).toBe(4);
  });

  it("works out a made-up kind of leave from its row alone", () => {
    if (!isLeaveType(MADE_UP)) {
      throw new Error("not a kind of leave");
    }
    const p = planned({ type: MADE_UP, weeksOff: 5 });
    // 7 days at 553.85 / 7, 14 at £27.76, 10 unpaid: 553.85 + 388.64 = £942.49. Then 4 more unpaid.
    expect(p.months[0]).toMatchObject({ payBeforeTax: 942, unpaidDays: 10 });
    expect(p.months[1]).toMatchObject({ daysOnLeave: 4, unpaidDays: 4 });
  });

  it("offers a self-employed person only the allowance", () => {
    expect(leaveTypesFor("self-employed")).toEqual(["maternityAllowance"]);
    expect(leaveTypesFor("employed")).toContain("maternityAllowance");
    expect(leaveTypesFor("employed")).toContain("paternity");
  });
});

describe("Maternity Allowance", () => {
  it("adds the typed weekly amount untaxed, for 39 weeks, and gives an employee tax back", () => {
    const p = planned({ type: "maternityAllowance", allowanceWeekly: 140, weeksOff: 40 });
    // January: 31 days at £20 = £620 and no wages, so £209.50 of tax comes back (20% of £1,047.50).
    expect(p.months[0]).toMatchObject({
      payBeforeTax: 620,
      pay: 830,
      taxBack: 210,
      unpaidDays: 0,
    });
    // Nothing was paid in the tax year from April, so nothing comes back: 30 x 20.
    expect(p.months[3]).toMatchObject({ pay: 600, taxBack: 0 });
    expect(p.months[9]).toMatchObject({ month: "2027-10", unpaidDays: 7 });
  });

  it("takes a self-employed person's share of usual take-home for the days off", () => {
    // Profit of £32,000: 3,886 tax and 6% Class 4 (1,165.80) leave 26,948.20, or £2,245.68 a month.
    const p = planned(
      { type: "maternityAllowance", allowanceWeekly: 194.32, startMonth: "2027-03", weeksOff: 20 },
      { employmentType: "self-employed" },
    );
    expect(p.months[0]).toMatchObject({ pay: 861, usualPay: 2246, taxBack: 0 });
    // July: 18 days at £27.76 (499.68) and 13 of 31 days' take-home (941.74).
    expect(p.months.at(-1)).toMatchObject({ daysOnLeave: 18, pay: 1441 });
  });

  it("adds the allowance to wages when a month is shown before tax", () => {
    const p = planned(
      { type: "maternityAllowance", allowanceWeekly: 140, startMonth: "2027-03", weeksOff: 6 },
      { taxRegion: "SCOTLAND" },
    );
    // April: 11 days at £20 and 19 of 30 days' salary = 220 + 1,688.89.
    expect(column(p, "pay")).toEqual([620, 1909]);
  });

  it("has no plan while no amount is typed, and counts a typed £0 as no pay", () => {
    expect(plan({ type: "maternityAllowance", weeksOff: 5 })).toBeNull();
    expect(plan({ type: "maternityAllowance", weeksOff: 5, allowanceWeekly: null })).toBeNull();
    const p = planned({ type: "maternityAllowance", weeksOff: 5, allowanceWeekly: 0 });
    expect(p.months[0]).toMatchObject({ payBeforeTax: 0, unpaidDays: 31 });
    expect(p.monthsWithNoPay).toBe(1);
  });

  it("can bring in more than usual, as a negative shortfall", () => {
    // £8,000 of profit has no tax: £666.67 a month. January's 31 days at £27.76 are £860.56.
    const p = planned(
      { type: "maternityAllowance", allowanceWeekly: 194.32, weeksOff: 4 },
      { employmentType: "self-employed" },
      8000,
    );
    // Four weeks: 28 x 27.76 = 777.28, and 3 of 31 days' profit, 64.52.
    expect(p.totals).toEqual({ pay: 842, usualPay: 667, shortfall: -175 });
  });
});

describe("an employer's own scheme", () => {
  it("counts statutory pay towards the employer's share, never paying under the statutory amount", () => {
    const p = planned({
      employerPay: [
        { weeks: 12, percent: 100 },
        { weeks: 4, percent: 10 },
      ],
    });
    // January and February are inside 12 weeks at full pay (84 days, to 25 March).
    expect(column(p, "pay").slice(0, 2)).toEqual([2213, 2213]);
    // March: 25 days at 2,666.67 / 31, then 6 at £27.76, since 10% (£8.60 a day) is less.
    expect(p.months[2]).toMatchObject({ payBeforeTax: 2317 });
  });

  it("adds statutory pay on top of the share, up to usual pay", () => {
    const p = planned(
      {
        startMonth: "2026-12",
        weeksOff: 26,
        employerPay: [
          { weeks: 8, percent: 100 },
          { weeks: 18, percent: 50 },
        ],
        statutoryOnTop: true,
      },
      { pensionPercent: 5, isSalarySacrifice: true },
    );
    // December is capped at usual pay. January: 25 days at 86.02, then 6 at 43.01 + 27.76 = 2,575.16.
    expect(column(p, "payBeforeTax").slice(0, 2)).toEqual([2667, 2575]);
    // 5% sacrificed: December (2,533.33) less 297.17 and 118.87; January (2,446.40) less 279.78
    // and 111.91.
    expect(column(p, "pay").slice(0, 2)).toEqual([2117, 2055]);
  });
});

describe("pension, student loan and region", () => {
  it("works out 90% after salary sacrifice, and takes no sacrifice from statutory pay", () => {
    const p = planned({}, { pensionPercent: 5, isSalarySacrifice: true });
    // 32,000 x 95% / 52 x 90% = 526.1538, up to £526.16: 31 days are £2,330.14, all statutory, so
    // no pension: less 256.53 tax and 102.61 National Insurance = £1,971.00.
    expect(p.months[0]).toMatchObject({ payBeforeTax: 2330, pay: 1971, usualPay: 2117 });
    // March: £860.56 and £37.39 of tax back.
    expect(p.months[2]).toMatchObject({ pay: 898 });
  });

  it("works out 90% after salary sacrifice when a later year has no tax rates", () => {
    const p = planned(
      { startMonth: "2027-03", weeksOff: 10 },
      { pensionPercent: 10, isSalarySacrifice: true, taxRegion: "SCOTLAND" },
    );
    // 32,000 x 90% / 52 x 90% = 498.4615, up to £498.47: 31 days are £2,207.51.
    expect(p.months[0]).toMatchObject({ payBeforeTax: 2208 });
    // The same when no year of the leave has rates: April's 30 days are £2,136.30.
    const later = planned(
      { startMonth: "2027-04", weeksOff: 6 },
      { pensionPercent: 10, isSalarySacrifice: true, taxRegion: "SCOTLAND" },
    );
    expect(later.months[0]).toMatchObject({ payBeforeTax: 2136 });
  });

  it("gives tax back at the rate it was paid, after the pension already paid that year", () => {
    // £60,000 with 10% to a pension: £4,500 a month is taxed, 628.33 at 20% and 124.33 at 40%, so
    // nine months paid 6,774.00. Over ten months 40,500 less 10,475 is all taxed at 20%, 6,005.00.
    const p = planned(
      { type: "maternityAllowance", allowanceWeekly: 0, weeksOff: 5 },
      { pensionPercent: 10 },
      60_000,
    );
    expect(p.months[0]).toMatchObject({ payBeforeTax: 0, pay: 769, taxBack: 769 });
  });

  it("takes other pension contributions from statutory pay", () => {
    // Net pay arrangement: 5% of £861.90 in June is £43.10, and no tax is due.
    const p = planned({}, { pensionPercent: 5 });
    expect(p.months[5]).toMatchObject({ payBeforeTax: 862, pay: 819 });
  });

  it("reads the pension method over the salary sacrifice answer: relief at source and sacrifice", () => {
    const page = selectPayPage({
      profile: {
        employmentType: "employed",
        pensionPercent: 5,
        isSalarySacrifice: false,
        taxRegion: "ENGLAND",
        studentLoanPlans: [],
      },
      annualSalary: 32_000,
      taxYear: "2026/27",
    });
    // The facts can say so; no saved answer asks for it yet.
    const april = (pensionMethod: "relief-at-source" | "salary-sacrifice", type: UkLeaveTypeId) =>
      selectParentalLeavePlan(
        { ...page, facts: { ...page.facts, pensionMethod } },
        { type, startMonth: "2027-04", weeksOff: 5 },
        TODAY,
      )?.months[0];
    // April: 5 days at £27.76 and 25 at £28.73 = £857.05, under the allowance, less 4% (£34.28).
    expect(april("relief-at-source", "sharedParental")).toMatchObject({
      payBeforeTax: 857,
      pay: 823,
    });
    // 32,000 x 95% / 52 x 90%, up to £526.16 a week: April's 30 days are £2,254.97.
    expect(april("salary-sacrifice", "maternity")).toMatchObject({ payBeforeTax: 2255 });
  });

  it("takes a student loan only from months above the monthly threshold", () => {
    // Plan 2 threshold 29,385 / 12 = £2,448.75. January's £2,452.76 pays 36p; usual pay £19.61.
    const p = planned({}, { studentLoanPlans: ["Plan 2"] });
    expect(p.months[0]).toMatchObject({ pay: 2059, usualPay: 2194 });
    expect(p.months[1]).toMatchObject({ pay: 1260 });
  });

  it("shows every month before tax when Scotland's rates for a later year are not published", () => {
    const p = planned(
      { type: "sharedParental", startMonth: "2027-03", weeksOff: 10 },
      { taxRegion: "SCOTLAND" },
    );
    expect(p.basis).toBe("before-tax");
    // May: 9 days at £28.73 and 22 of 31 days' salary = 258.57 + 1,892.47.
    expect(column(p, "pay")).toEqual([861, 857, 2151]);
    expect(column(p, "usualPay")).toEqual([2667, 2667, 2667]);
    expect(p.notes[0]).toEqual({ code: "beforeTax", taxYear: "2027/28" });
  });

  it("gives a Scottish take-home figure while the leave stays in a published year", () => {
    const p = planned({ type: "paternity", weeksOff: 2 }, { taxRegion: "SCOTLAND" });
    expect(p.basis).toBe("take-home");
    expect(p.notes).toEqual([]);
    // Usual: 2,666.67 less Scottish tax of 3,871.07 / 12 (322.59) and 129.53. January: £1,851.01
    // less 64.28 National Insurance and 151.30 tax (ten months' 3,054.60 less nine months' 2,903.30).
    expect(p.months[0]).toMatchObject({ usualPay: 2215, pay: 1635 });
  });
});

describe("a year with no published rates yet", () => {
  it("keeps the latest leave and tax rates and says so once each", () => {
    const p = planned({ startMonth: "2027-12" });
    // May 2028: 31 days at the 2027/28 flat rate, 31 x 28.73.
    expect(p.months[5]).toMatchObject({ month: "2028-05", payBeforeTax: 891 });
    expect(p.notes).toEqual([
      { code: "latestTaxRatesUsed", taxYear: "2027/28" },
      { code: "proposedRate", taxYear: "2027/28", weekly: 201.11 },
      { code: "latestLeaveRateUsed", taxYear: "2027/28" },
    ]);
  });
});

describe("what the tax was worked out on", () => {
  const leave = { type: "paternity", startMonth: "2027-01", weeksOff: 2 } as const;

  it("leaves out an assumption the page already states", () => {
    expect(planned(leave, { taxRegion: null, studentLoanPlans: null }).notes).toEqual([]);
  });

  it("says a student loan is left out of a later year that has no published threshold", () => {
    // Plan 1 has a 2026/27 threshold, which the page used, and none for 2027/28.
    const p = planned({ startMonth: "2027-03", weeksOff: 10 }, { studentLoanPlans: ["Plan 1"] });
    expect(p.notes).toContainEqual({
      code: "engine",
      text: studentLoanThresholdNotPublishedNotice("2027/28"),
    });
  });
});

it("does not name a proposed rate that 90% of earnings only equals", () => {
  // 11,619.50 / 52 x 90% = 201.1067, up to £201.11: the 2027/28 rate exactly.
  const p = planned({ type: "sharedParental", startMonth: "2027-05", weeksOff: 4 }, {}, 11_619.5);
  expect(p.notes).toEqual([]);
});

describe("the months before leave", () => {
  it.each([
    // January and February are whole months before a March start.
    ["2026-12-22", 2],
    ["2027-01-31", 1],
    ["2027-02-01", 0],
    ["2027-05-10", 0],
  ])("on %s there are %i", (today, months) => {
    const p = planned({ startMonth: "2027-03" }, {}, 32_000, today);
    expect(p.monthsBefore).toBe(months);
    expect(p.shortfallPerMonthBefore).toBe(
      months === 0 ? null : Math.ceil(p.totals.shortfall / months),
    );
  });

  it("asks for nothing when full pay leaves no shortfall", () => {
    const p = planned({
      startMonth: "2027-03",
      weeksOff: 4,
      employerPay: [{ weeks: 4, percent: 100 }],
    });
    expect(p.totals.shortfall).toBe(0);
    expect(p.shortfallPerMonthBefore).toBeNull();
  });
});

describe("when there is no plan", () => {
  it.each<[string, Parameters<typeof plan>]>([
    ["no salary", [{}, {}, null]],
    ["no pension answer", [{}, { pensionPercent: null }]],
    ["no weeks", [{ weeksOff: 0 }]],
    ["statutory pay for a self-employed person", [{}, { employmentType: "self-employed" }]],
    ["weeks that are not a number", [{ weeksOff: Number.NaN }]],
    ["a month that does not exist", [{ startMonth: "2027-13" }]],
    ["a full date", [{ startMonth: "2027-01-15" }]],
    ["text before a month", [{ startMonth: "from 2027-01" }]],
  ])("%s gives null", (_label, args) => {
    expect(plan(...args)).toBeNull();
  });
});

describe("the months offered", () => {
  it("runs from 11 months back to 12 ahead, starting at next month", () => {
    const months = leaveStartMonths(TODAY);
    expect(months).toHaveLength(24);
    expect(months[0]).toBe("2026-01");
    expect(months.at(-1)).toBe("2027-12");
    expect(defaultLeaveStartMonth(TODAY)).toBe("2027-01");
    expect(leaveStartMonths("not a date")).toEqual([]);
  });
});

describe("the form's choices", () => {
  const start = defaultParentalLeaveChoices("employed", TODAY);

  it("starts at maternity leave's paid weeks from next month, or the allowance for the self-employed", () => {
    expect(start).toMatchObject({
      type: "maternity",
      startMonth: "2027-01",
      weeksOff: 39,
      employerPaysMore: false,
      employerPay: [
        { weeks: null, percent: null },
        { weeks: null, percent: null },
      ],
    });
    expect(defaultParentalLeaveChoices("self-employed", TODAY).type).toBe("maternityAllowance");
  });

  it("moves to a new kind of leave's paid weeks and keeps the rest", () => {
    const moved = withLeaveType(
      { ...start, startMonth: "2027-05", weeksOff: 10 },
      "sharedParental",
    );
    expect(moved).toEqual({
      ...start,
      type: "sharedParental",
      startMonth: "2027-05",
      weeksOff: 37,
    });
  });

  it("keeps what was changed until the person is no longer offered that kind of leave", () => {
    const allowance = withLeaveType(start, "maternityAllowance");
    expect(keptLeaveChoices(null, "employed")).toBeNull();
    expect(keptLeaveChoices(start, "employed")).toBe(start);
    expect(keptLeaveChoices(start, "self-employed")).toBeNull();
    expect(keptLeaveChoices(allowance, "self-employed")).toBe(allowance);
  });

  it("says when the employer's pay is not all filled in", () => {
    const blank = { weeks: null, percent: null };
    const full = { weeks: 6, percent: 90 };
    const toFinish = (...employerPay: Array<(typeof start)["employerPay"][number]>) =>
      employerPayToFinish({ ...start, employerPaysMore: true, employerPay });
    expect(toFinish(blank, blank)).toBe(true);
    expect(toFinish({ weeks: null, percent: 90 }, blank)).toBe(true);
    expect(toFinish({ weeks: 6, percent: null }, blank)).toBe(true);
    expect(toFinish(full, { weeks: null, percent: 0 })).toBe(true);
    expect(toFinish(full, blank)).toBe(false);
    expect(toFinish(blank, full)).toBe(false);
    // 0 is an answer, not a blank.
    expect(toFinish({ weeks: 6, percent: 0 }, blank)).toBe(false);
    // Switched off, or an allowance with no employer: nothing to finish.
    expect(employerPayToFinish(start)).toBe(false);
    expect(
      employerPayToFinish({ ...start, type: "maternityAllowance", employerPaysMore: true }),
    ).toBe(false);
  });

  it("counts the employer's runs only while switched on, and a blank as none", () => {
    const typed = {
      ...start,
      employerPay: [
        { weeks: 12, percent: 100 },
        { weeks: null, percent: null },
      ],
    };
    expect(parentalLeaveInputFrom(typed).employerPay).toEqual([]);
    expect(parentalLeaveInputFrom({ ...typed, employerPaysMore: true, weeksOff: null })).toEqual({
      type: "maternity",
      startMonth: "2027-01",
      weeksOff: 0,
      employerPay: [
        { weeks: 12, percent: 100 },
        { weeks: 0, percent: 0 },
      ],
      statutoryOnTop: false,
      allowanceWeekly: null,
    });
  });
});
