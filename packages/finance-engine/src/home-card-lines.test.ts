import { describe, expect, it } from "vite-plus/test";
import type { AccountDetailInput } from "./check-in.js";
import { selectAccountLines, selectHomeCardLines, selectMortgageLines } from "./home-card-lines.js";
import type { HomeCardLineAccount, HomeCardLinesInput } from "./home-card-lines.js";
import type { DebtItem } from "./types.js";

const row = (accountId: string, ym: string, value: number): AccountDetailInput => ({
  accountId,
  year: Number(ym.slice(0, 4)),
  month: Number(ym.slice(5, 7)),
  value,
});

const lines = (
  accounts: Array<HomeCardLineAccount>,
  details: Array<AccountDetailInput> = [],
  extra: Partial<HomeCardLinesInput> = {},
) =>
  selectHomeCardLines({
    accounts,
    details,
    currentMonth: "2026-12",
    checkedIn: true,
    debts: [],
    asOf: new Date("2026-12-15T12:00:00Z"),
    workplacePensionMonthly: 0,
    ...extra,
  });

const SAVING: HomeCardLineAccount = {
  id: "sav",
  type: "Saving",
  balance: 1300,
  monthlyContribution: 100,
};
const valuesOf = (points: ReadonlyArray<{ value: number }> | null | undefined) =>
  points?.map((p) => p.value);

describe("selectHomeCardLines", () => {
  it("draws an estimate alone when there is no history", () => {
    const line = lines([SAVING]).savings;
    expect(line?.recorded).toEqual([{ month: "2026-12", value: 1300, x: 0, y: 0 }]);
    // £1,300 now, £100 a month, no rate: £1,400 after one month, 1,300 + 12 x 100 = £2,500.
    expect(line?.estimate).toHaveLength(13);
    expect(line?.estimate?.[0]).toEqual({ month: "2026-12", value: 1300, x: 0, y: 0 });
    expect(line?.estimate?.[1]?.value).toBe(1400);
    expect(line?.estimate?.at(-1)).toEqual({ month: "2027-12", value: 2500, x: 1, y: 1 });
    expect(line?.monthly).toBe(100);
    expect(line?.accountsFlat).toBe(0);
  });

  it("joins the recorded months to the estimate at this month's saved balance", () => {
    const line = lines([SAVING], [row("sav", "2026-08", 1000), row("sav", "2026-10", 1150)], {
      checkedIn: false,
    }).savings;
    // September and November carry the month before; December is the saved £1,300.
    expect(line?.recorded.map((p) => [p.month, p.value])).toEqual([
      ["2026-08", 1000],
      ["2026-09", 1000],
      ["2026-10", 1150],
      ["2026-11", 1150],
      ["2026-12", 1300],
    ]);
    // 4 months back and 12 ahead: now is 4/16 along. £1,000 to £2,500: now is 300/1,500 up.
    expect(line?.recorded.at(-1)).toMatchObject({ x: 0.25, y: 0.2 });
    expect(line?.estimate?.[0]).toMatchObject({ x: 0.25, y: 0.2 });
    expect(line?.checkedIn).toBe(false);
  });

  it("keeps 12 months back and drops the 13th", () => {
    const line = lines([SAVING], [row("sav", "2025-11", 100), row("sav", "2025-12", 200)]).savings;
    expect(line?.recorded).toHaveLength(13);
    expect(line?.recorded[0]).toMatchObject({ month: "2025-12", value: 200 });
  });

  it("starts at the first month recorded in the window, not at a carried one", () => {
    const line = lines([SAVING], [row("sav", "2025-06", 100), row("sav", "2026-10", 900)]).savings;
    expect(line?.recorded.map((p) => p.month)).toEqual(["2026-10", "2026-11", "2026-12"]);
  });

  it("uses this month's recorded value over the saved balance, and ignores later months", () => {
    const line = lines([SAVING], [row("sav", "2026-12", 1250), row("sav", "2027-01", 9)]).savings;
    expect(valuesOf(line?.recorded)).toEqual([1250]);
  });

  it("draws history alone when nothing saved gives an estimate", () => {
    const line = lines(
      [{ id: "sav", type: "Saving", balance: 300 }],
      [row("sav", "2026-11", 100)],
    ).savings;
    expect(line?.estimate).toBeNull();
    expect(line?.recorded).toEqual([
      { month: "2026-11", value: 100, x: 0, y: 0 },
      { month: "2026-12", value: 300, x: 1, y: 1 },
    ]);
    expect(line?.monthly).toBe(0);
  });

  it("draws nothing with neither, or with no such account", () => {
    const result = lines([{ id: "sav", type: "Saving", balance: 300 }]);
    expect(result).toEqual({ debt: null, mortgage: null, savings: null, pension: null });
  });

  it("adds savings and investments, counts the flat one and leaves out a child's money", () => {
    const line = lines([
      SAVING,
      { id: "inv", type: "Investment", balance: 500 },
      { id: "kid", type: "Saving", balance: 70, monthlyContribution: 10, childMoney: true },
    ]).savings;
    // 1,300 + 500 = 1,800; only the first grows: 1,800 + 1,200 = 3,000.
    expect(line?.recorded[0]?.value).toBe(1800);
    expect(line?.estimate?.at(-1)?.value).toBe(3000);
    expect(line?.accountsFlat).toBe(1);
  });

  it("keeps a rise of pennies level", () => {
    const line = lines([{ ...SAVING, balance: 1000, monthlyContribution: 0.01 }]).savings;
    // 12p on £1,000: the scale is a quarter of 1,000.12, 250.03, so the rise is 0.12 / 250.03.
    expect(line?.estimate?.[0]?.y).toBeCloseTo(0.49976, 5);
    expect(line?.estimate?.at(-1)?.y).toBeCloseTo(0.50024, 5);
  });

  it("compounds a saved rate to the yearly rate", () => {
    const line = lines([{ id: "sav", type: "Saving", balance: 1000, interestRate: 5 }]).savings;
    // 5% AER on £1,000 for 12 months is £50.
    expect(line?.estimate?.at(-1)?.value).toBe(1050);
    expect(line?.growth).toBe(true);
  });

  it("pays a mortgage down at its rate and payment, at the person's share", () => {
    const line = lines([
      {
        id: "mort",
        type: "Mortgage",
        balance: -100_000,
        interestRate: 6,
        monthlyContribution: 1000,
        ownership: "joint",
        sharePercent: 50,
      },
    ]).mortgage;
    // Half: £50,000 at 0.5% a month less £500: 50,000 + 250 - 500 = 49,750;
    // then 49,750 + 248.75 - 500 = 49,498.75.
    expect(valuesOf(line?.estimate?.slice(0, 3))).toEqual([50_000, 49_750, 49_498.75]);
    expect(line?.monthly).toBe(500);
  });

  it("gives an interest-only mortgage no estimate, and holds it level beside another", () => {
    const interestOnly: HomeCardLineAccount = {
      id: "io",
      type: "Mortgage",
      balance: 80_000,
      interestRate: 6,
      monthlyContribution: 900,
      repaymentType: "interest-only",
    };
    expect(lines([interestOnly]).mortgage).toBeNull();
    const line = lines([
      interestOnly,
      { id: "m", type: "Mortgage", balance: 10_000, interestRate: 0, monthlyContribution: 100 },
    ]).mortgage;
    // 80,000 level + (10,000 - 12 x 100) = 88,800.
    expect(line?.estimate?.at(-1)?.value).toBe(88_800);
    expect(line?.accountsFlat).toBe(0);
    expect(line?.interestOnly).toBe(1);
  });

  it("adds workplace payments and pays nothing more into a past pot", () => {
    const pots: Array<HomeCardLineAccount> = [
      { id: "now", type: "Pension", balance: 5000, monthlyContribution: 50 },
      { id: "old", type: "Pension", balance: 2000, monthlyContribution: 30, isCurrent: false },
    ];
    const line = lines(pots, [], { workplacePensionMonthly: 200 }).pension;
    // 7,000 + 12 x (50 + 200) = 10,000. The past pot's £30 is not paid.
    expect(line?.estimate?.at(-1)?.value).toBe(10_000);
    expect(line?.monthly).toBe(250);
    expect(line?.accountsFlat).toBe(1);
    expect(line?.growth).toBe(false);
  });

  it("does not add workplace payments when every pot is a past one", () => {
    const line = lines([{ id: "old", type: "Pension", balance: 2000, isCurrent: false }], [], {
      workplacePensionMonthly: 200,
    });
    expect(line.pension).toBeNull();
  });

  it("follows the minimum payments, from a scale that starts at £0", () => {
    const debt: DebtItem = {
      id: "loan",
      name: "Loan",
      balance: 2000,
      apr: 0,
      minimumPayment: 100,
      type: "loan",
    };
    const line = lines(
      [{ id: "loan", type: "Loan", balance: -2000 }],
      [row("loan", "2026-11", -2500)],
      { debts: [debt] },
    ).debt;
    expect(valuesOf(line?.recorded)).toEqual([2500, 2000]);
    // 2,000 - 12 x 100 = 800, and 800 of 2,500 is 0.32 up from £0.
    expect(line?.estimate?.at(-1)).toMatchObject({ month: "2027-12", value: 800, y: 0.32 });
    expect(line?.recorded[0]?.y).toBe(1);
    expect(line?.monthly).toBe(100);
  });

  it("stays at £0 once the debts are paid off", () => {
    const debt: DebtItem = {
      id: "loan",
      name: "Loan",
      balance: 200,
      apr: 0,
      minimumPayment: 100,
      type: "loan",
    };
    const line = lines([{ id: "loan", type: "Loan", balance: 200 }], [], { debts: [debt] }).debt;
    expect(valuesOf(line?.estimate?.slice(0, 5))).toEqual([200, 100, 0, 0, 0]);
  });

  it("counts a closed account in the months before it closed, and not in the estimate", () => {
    const line = lines(
      [SAVING, { id: "old", type: "Saving", balance: 0, closedOn: "2026-11-10" }],
      [row("sav", "2026-10", 1000), row("old", "2026-10", 400)],
    ).savings;
    expect(valuesOf(line?.recorded)).toEqual([1400, 1000, 1300]);
    expect(line?.estimate?.at(-1)?.value).toBe(2500);
    expect(line?.accountsFlat).toBe(0);
  });

  it("keeps the four cards apart", () => {
    const loan: DebtItem = {
      id: "loan",
      name: "Loan",
      balance: 600,
      apr: 0,
      minimumPayment: 50,
      type: "loan",
    };
    const result = lines(
      [
        SAVING,
        { id: "pot", type: "Pension", balance: 5000 },
        {
          id: "home",
          type: "Mortgage",
          balance: 10_000,
          interestRate: 0,
          monthlyContribution: 100,
        },
        { id: "loan", type: "Loan", balance: 600 },
        { id: "bank", type: "Current", balance: 77 },
      ],
      [row("sav", "2026-11", 1200), row("pot", "2026-10", 4000)],
      { debts: [loan], workplacePensionMonthly: 200 },
    );
    expect(valuesOf(result.savings?.recorded)).toEqual([1200, 1300]);
    expect(valuesOf(result.pension?.recorded)).toEqual([4000, 4000, 5000]);
    expect(valuesOf(result.mortgage?.recorded)).toEqual([10_000]);
    expect(valuesOf(result.debt?.recorded)).toEqual([600]);
    // A year on: 1,300 + 1,200; 5,000 + 2,400; 10,000 - 1,200; 600 - 600.
    expect(result.savings?.estimate?.at(-1)?.value).toBe(2500);
    expect(result.pension?.estimate?.at(-1)?.value).toBe(7400);
    expect(result.mortgage?.estimate?.at(-1)?.value).toBe(8800);
    expect(result.debt?.estimate?.at(-1)?.value).toBe(0);
    expect(result.savings?.monthly).toBe(100);
    expect(result.pension?.accountsFlat).toBe(0);
  });

  it("draws an estimate from workplace payments alone", () => {
    const line = lines([{ id: "pot", type: "Pension", balance: 5000 }], [], {
      workplacePensionMonthly: 10,
    }).pension;
    expect(line?.estimate?.at(-1)?.value).toBe(5120);
    expect(line?.monthly).toBe(10);
    expect(line?.accountsFlat).toBe(0);
  });

  it("does not take the same month a year ago for this month", () => {
    const line = lines([SAVING], [row("sav", "2025-12", 100)]).savings;
    expect(line?.recorded.at(-1)).toMatchObject({ month: "2026-12", value: 1300 });
  });

  it("starts at a month where any one account was recorded", () => {
    const line = lines(
      [SAVING, { id: "isa", type: "Saving", balance: 500 }],
      [row("isa", "2025-06", 400), row("sav", "2026-10", 1000)],
    ).savings;
    // October: 1,000 recorded and 400 carried.
    expect(line?.recorded[0]).toMatchObject({ month: "2026-10", value: 1400 });
  });

  it("leaves out an account with no saved balance, and a closed one with a balance left", () => {
    const line = lines([
      SAVING,
      { id: "new", type: "Saving", balance: null },
      { id: "old", type: "Saving", balance: 900, closedOn: "2026-11-10" },
    ]).savings;
    expect(valuesOf(line?.recorded)).toEqual([1300]);
    expect(line?.accountsFlat).toBe(0);
  });

  it("draws the debt's history alone when there is no debt-free date", () => {
    const line = lines(
      [{ id: "loan", type: "Loan", balance: 200, monthlyContribution: 50 }],
      [row("loan", "2026-11", 300)],
    ).debt;
    expect(valuesOf(line?.recorded)).toEqual([300, 200]);
    expect(line?.estimate).toBeNull();
  });

  it("draws no debt estimate when nothing is owed", () => {
    const debt: DebtItem = {
      id: "card",
      name: "Card",
      balance: 0,
      apr: 0,
      minimumPayment: 0,
      type: "credit_card",
    };
    const line = lines([{ id: "card", type: "Loan", balance: 0 }], [], { debts: [debt] }).debt;
    expect(line).toBeNull();
  });

  it("counts an interest-only setting on a mortgage only", () => {
    const line = lines([{ ...SAVING, repaymentType: "interest-only" }]).savings;
    expect(line?.estimate?.at(-1)?.value).toBe(2500);
  });
});

const savings = (
  accounts: Array<HomeCardLineAccount>,
  details: Array<AccountDetailInput>,
  checkedIn?: boolean,
) =>
  selectAccountLines("savings", {
    accounts,
    details,
    currentMonth: "2026-12",
    checkedIn,
    debts: [],
    asOf: new Date("2026-12-15T12:00:00Z"),
    workplacePensionMonthly: 0,
  });

describe("selectAccountLines", () => {
  it("gives a year, and every recorded month beside it", () => {
    const line = savings([SAVING], [row("sav", "2025-06", 100), row("sav", "2026-10", 900)]);
    // The year starts at its first check-in, as on Home. June 2025 to December 2026 is 19 months.
    expect(line?.year.recorded.map((p) => p.month)).toEqual(["2026-10", "2026-11", "2026-12"]);
    expect(line?.all?.recorded).toHaveLength(19);
    // 18 months back and 12 ahead: now is 18/30 along.
    expect(line?.all?.recorded.at(-1)?.x).toBe(0.6);
    expect(line?.all?.estimate?.at(-1)?.value).toBe(2500);
  });

  it("has no second range when a year holds every month", () => {
    expect(savings([SAVING], [row("sav", "2025-12", 200)])?.all).toBeNull();
  });

  it("falls back to every month when the last year alone draws nothing", () => {
    const flat = { id: "sav", type: "Saving", balance: 300 };
    const line = savings([flat], [row("sav", "2025-11", 100)]);
    // November 2025 to December 2026.
    expect(line?.year.recorded).toHaveLength(14);
    expect(line?.all).toBeNull();
  });

  it("says which months had no check-in, this month's too", () => {
    const details = [row("sav", "2026-09", 1000), row("sav", "2026-11", 1100)];
    expect(savings([SAVING], details, true)?.year.carried).toEqual([false, true, false, false]);
    expect(savings([SAVING], details, false)?.year.carried).toEqual([false, true, false, true]);
  });

  it("reads this month from the line's own accounts when not told", () => {
    const november = row("sav", "2026-11", 1100);
    const pot = { id: "pot", type: "Pension", balance: 50 };
    expect(savings([SAVING, pot], [november, row("pot", "2026-12", 50)])?.year.checkedIn).toBe(
      false,
    );
    expect(savings([SAVING, pot], [november, row("sav", "2026-12", 1300)])?.year.checkedIn).toBe(
      true,
    );
  });

  it("counts the open accounts and says where the scale starts", () => {
    const closed = { id: "old", type: "Saving", balance: 0, closedOn: "2026-10-05" };
    const line = savings([SAVING, closed], [row("sav", "2026-09", 1200), row("old", "2026-09", 5)]);
    expect(line?.year.accounts).toBe(1);
    expect(line?.year.fromZero).toBe(false);
    // £0 in November is the lowest value, so the scale starts there.
    expect(savings([SAVING], [row("sav", "2026-11", 0)])?.year.fromZero).toBe(true);
  });

  it("is null with nothing to draw", () => {
    expect(savings([{ id: "sav", type: "Saving", balance: 300 }], [])).toBeNull();
  });
});

describe("selectMortgageLines", () => {
  const input = {
    accounts: [
      {
        id: "joint",
        type: "Mortgage",
        balance: -100_000,
        interestRate: 6,
        monthlyContribution: 1000,
        ownership: "joint",
        sharePercent: 50,
      },
      { id: "other", type: "Mortgage", balance: -40_000 },
    ],
    details: [row("joint", "2026-11", -100_500)],
    currentMonth: "2026-12",
    asOf: new Date("2026-12-15T12:00:00Z"),
  };

  it("draws one mortgage, the whole of a joint loan", () => {
    const line = selectMortgageLines("joint", input)?.year;
    expect(valuesOf(line?.recorded)).toEqual([100_500, 100_000]);
    // A month's interest is 100,000 x 6% / 12 = 500, so 1,000 paid leaves 99,500.
    expect(line?.estimate?.[1]?.value).toBe(99_500);
    expect(line?.monthly).toBe(1000);
  });

  it("is null for no mortgage, or one it does not hold", () => {
    expect(selectMortgageLines(null, input)).toBeNull();
    expect(selectMortgageLines("gone", input)).toBeNull();
  });
});
