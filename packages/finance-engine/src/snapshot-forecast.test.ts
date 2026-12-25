import { describe, expect, it } from "vite-plus/test";
import type { AccountDetailInput, CheckInAccountInput } from "./check-in.js";
import { DEFAULT_NET_WORTH_BASIS } from "./net-worth-basis.js";
import {
  defaultForecastStartMonth,
  forecastAddedLaterSentence,
  forecastDifferenceParts,
  forecastFlatSentence,
  selectSnapshotForecast,
} from "./snapshot-forecast.js";
import type { SnapshotForecastInput } from "./snapshot-forecast.js";

const row = (accountId: string, ym: string, value: number): AccountDetailInput => ({
  accountId,
  year: Number(ym.slice(0, 4)),
  month: Number(ym.slice(5, 7)),
  value,
});

const forecast = (
  accounts: ReadonlyArray<CheckInAccountInput>,
  details: ReadonlyArray<AccountDetailInput>,
  extra: Partial<SnapshotForecastInput> = {},
) =>
  selectSnapshotForecast({
    accounts,
    details,
    currentMonth: "2026-04",
    basis: DEFAULT_NET_WORTH_BASIS,
    leftOut: [],
    ...extra,
  });

const SAVING = { id: "sav", type: "Saving", monthlyContribution: 100 };
const MORTGAGE = { id: "mort", type: "Mortgage", interestRate: 6, monthlyContribution: 1000 };
const CURRENT = { id: "cur", type: "Current" };

const THREE_MONTHS = [
  row("sav", "2026-01", 1000),
  row("mort", "2026-01", -100_000),
  row("cur", "2026-01", 500),
  row("sav", "2026-02", 1120),
  row("mort", "2026-02", -99_600),
  row("cur", "2026-02", 450),
  row("sav", "2026-03", 1250),
  row("mort", "2026-03", -99_000),
  row("cur", "2026-03", 400),
];

const heldLoan = (id: string) => ({
  id,
  type: "Loan",
  interestRate: 12,
  monthlyContribution: 200,
  heldBefore: true,
});

describe("selectSnapshotForecast", () => {
  it("grows savings with the saved monthly amount, amortises the mortgage and keeps the rest flat", () => {
    const result = forecast([SAVING, MORTGAGE, CURRENT], THREE_MONTHS);
    // Saving: no rate, £100 a month: 1000, 1100, 1200.
    // Mortgage 6% a year is 0.5% a month, £1,000 paid:
    //   Feb 100,000 x 1.005 - 1,000 = 99,500; Mar 99,500 x 1.005 - 1,000 = 98,997.50.
    // Current account stays at 500.
    // Estimate: Jan 1,000 + 500 - 100,000 = -98,500; Feb 1,100 + 500 - 99,500 = -97,900;
    //   Mar 1,200 + 500 - 98,997.50 = -97,297.50.
    // Recorded: Jan -98,500; Feb 1,120 + 450 - 99,600 = -98,030; Mar 1,250 + 400 - 99,000 = -97,350.
    expect(result?.months).toEqual([
      { month: "2026-01", projected: -98_500, recorded: -98_500, difference: 0 },
      // -98,030 - (-97,900) = -130.
      { month: "2026-02", projected: -97_900, recorded: -98_030, difference: -130 },
      { month: "2026-03", projected: -97_297.5, recorded: -97_350, difference: -52.5 },
    ]);
    // Difference: -97,350 - (-97,297.50) = -52.50; its size 52.50.
    expect(result?.latest).toMatchObject({
      month: "2026-03",
      recorded: -97_350,
      projected: -97_297.5,
      difference: -52.5,
      size: 52.5,
    });
    expect(result?.startMonth).toBe("2026-01");
    expect(result?.startMonths).toEqual(["2026-01", "2026-02"]);
    expect(result?.accountsProjected).toBe(2);
    expect(result?.accountsFlat).toBe(1);
    expect(result?.accountsAddedLater).toBe(0);
  });

  it("writes the working from the same run, with its notes", () => {
    const working = forecast([SAVING, MORTGAGE, CURRENT], THREE_MONTHS)?.latest.working;
    // Both figures are below zero: 97,350 below zero less 97,297.50 below zero is 52.50.
    expect(working).toEqual({
      kind: "sum",
      figureLabel: "difference from the estimate",
      parts: [
        {
          labelKey: "lower",
          label: "recorded in March 2026 (below zero)",
          sign: "+",
          amount: 97_350,
        },
        {
          labelKey: "higher",
          label: "estimate for March 2026 (below zero)",
          sign: "-",
          amount: 97_297.5,
        },
      ],
      total: 52.5,
      notes: [
        "The estimate starts from your recorded net worth in January 2026. It uses today's saved rates and payments for every month since.",
        "1 account stays flat because the estimate has no saved rate or payment it can use for it.",
      ],
    });
  });

  it("keeps a closed account in the estimate, and says so", () => {
    // £1,000 moved from the saver to the current account as the saver closed in February.
    const moved = [
      row("sav", "2026-01", 1000),
      row("cur", "2026-01", 500),
      row("sav", "2026-02", 0),
      row("cur", "2026-02", 1500),
      row("cur", "2026-03", 1500),
    ];
    const closed = { id: "sav", type: "Saving", monthlyContribution: 0, closedOn: "2026-02-10" };
    const result = forecast([closed, CURRENT], moved);
    // Estimate 1,000 + 500 every month; recorded 1,500 every month: nothing gained or lost.
    expect(result?.months.map((m) => [m.projected, m.recorded, m.difference])).toEqual([
      [1500, 1500, 0],
      [1500, 1500, 0],
      [1500, 1500, 0],
    ]);
    const words = (accounts: ReadonlyArray<CheckInAccountInput>) =>
      JSON.stringify(forecast(accounts, moved)).match(/[^"]*closed stay[^"]*/g)?.[0];
    expect(words([closed, CURRENT])).toBe(
      "1 account you have closed stays in the estimate, as its money may now be in another account.",
    );
    expect(words([closed, { ...CURRENT, closedOn: "2026-03-10" }])).toBe(
      "2 accounts you have closed stay in the estimate, as their money may now be in other accounts.",
    );
    expect(words([SAVING, CURRENT])).toBeUndefined();
  });

  it("keeps a closed debt as it started, and says why", () => {
    const loan = { id: "loan", type: "Loan", interestRate: 5, monthlyContribution: 0 };
    const rows = ["2026-01", "2026-02"].flatMap((month, i) => [
      row("loan", month, i === 0 ? -500 : 0),
      row("card", month, i === 0 ? -200 : 0),
    ]);
    const card = { ...loan, id: "card", type: "Credit Card" };
    const closedOn = "2026-02-10";
    const result = forecast([{ ...loan, closedOn }, card], rows);
    // 500 + 200 owed throughout the estimate; both recorded as cleared in February.
    expect(result?.months.map((m) => [m.projected, m.recorded])).toEqual([
      [-700, -700],
      [-700, 0],
    ]);
    expect(JSON.stringify(result)).toContain(
      "1 debt you have closed stays in the estimate at what you owed when it started, as its payment is no longer saved.",
    );
    expect(JSON.stringify(result)).not.toContain("may now be in another account");
    expect(
      JSON.stringify(
        forecast(
          [
            { ...loan, closedOn },
            { ...card, closedOn },
          ],
          rows,
        ),
      ),
    ).toContain(
      "2 debts you have closed stay in the estimate at what you owed when it started, as their payments are no longer saved.",
    );
  });

  it("compounds an annual rate monthly, as the savings interest helper does", () => {
    // An AER of (1.01^12 - 1) is exactly 1% a month: 1,000, 1,010, 1,020.10.
    const aer = (1.01 ** 12 - 1) * 100;
    const result = forecast(
      [{ id: "inv", type: "Investment", interestRate: aer }],
      [row("inv", "2026-01", 1000), row("inv", "2026-02", 1000), row("inv", "2026-03", 1000)],
    );
    expect(result?.months.map((m) => m.projected)).toEqual([1000, 1010, 1020.1]);
    // 1,000 - 1,020.10 = -20.10.
    expect(result?.latest.difference).toBe(-20.1);
    expect(result?.accountsProjected).toBe(1);
    // No flat account, so no note about one.
    expect(result?.latest.working.kind === "sum" && result.latest.working.notes).toEqual([
      "The estimate starts from your recorded net worth in January 2026. It uses today's saved rates and payments for every month since.",
    ]);
  });

  it("steps through a month with no check-in without showing it as recorded", () => {
    const result = forecast(
      [SAVING],
      [row("sav", "2026-01", 1000), row("sav", "2026-03", 1300), row("sav", "2026-04", 1350)],
    );
    // Feb has no row: 1,100 estimated, nothing recorded. Mar 1,200 against 1,300; Apr 1,300 against 1,350.
    expect(result?.months).toEqual([
      { month: "2026-01", projected: 1000, recorded: 1000, difference: 0 },
      { month: "2026-02", projected: 1100, recorded: null, difference: null },
      { month: "2026-03", projected: 1200, recorded: 1300, difference: 100 },
      { month: "2026-04", projected: 1300, recorded: 1350, difference: 50 },
    ]);
    // Recorded 1,350 is higher: 1,350 - 1,300 = 50.
    expect(result?.latest.difference).toBe(50);
    expect(result?.latest.working.kind === "sum" && result.latest.working.parts).toEqual([
      { labelKey: "higher", label: "recorded in April 2026", sign: "+", amount: 1350 },
      { labelKey: "lower", label: "estimate for April 2026", sign: "-", amount: 1300 },
    ]);
  });

  it("stops at the latest recorded month: this month's saved balances are never recorded", () => {
    const result = forecast(
      [{ ...SAVING, balance: 9999 }],
      [row("sav", "2026-02", 1000), row("sav", "2026-03", 1150)],
    );
    // April has only the saved balance, so the estimate ends in March: 1,100 against 1,150.
    expect(result?.months.map((m) => m.month)).toEqual(["2026-02", "2026-03"]);
    expect(result?.latest).toMatchObject({ month: "2026-03", projected: 1100, difference: 50 });
  });

  it("never shows a saved balance as recorded when this month is only partly recorded", () => {
    // The reviewer's case. December is the current month and only A is recorded in it. B was
    // recorded at £2,000 in October; its saved balance is now £5,000. Neither has a rate.
    const result = forecast(
      [
        { id: "a", type: "Saving" },
        { id: "b", type: "Saving", balance: 5000 },
      ],
      [row("a", "2026-10", 1000), row("b", "2026-10", 2000), row("a", "2026-12", 1000)],
      { currentMonth: "2026-12" },
    );
    // Recorded: October 1,000 + 2,000 = 3,000. November has no row. December A 1,000 recorded
    // and B carried at its October £2,000 (not its saved £5,000): 3,000.
    // Estimate: both flat at 3,000. Difference 3,000 - 3,000 = 0, not 6,000 - 3,000 = 3,000.
    expect(result?.months).toEqual([
      { month: "2026-10", projected: 3000, recorded: 3000, difference: 0 },
      { month: "2026-11", projected: 3000, recorded: null, difference: null },
      { month: "2026-12", projected: 3000, recorded: 3000, difference: 0 },
    ]);
    expect(result?.latest).toMatchObject({
      month: "2026-12",
      recorded: 3000,
      projected: 3000,
      difference: 0,
      size: 0,
    });
    expect(result?.accountsAddedLater).toBe(0);
  });

  it("leaves out an account with no recorded row, even in a partly recorded current month", () => {
    // Savings recorded in March (1,000) and April, the current month (1,150). The current account
    // has a saved balance of £700 and no recorded row, so it never joins.
    const result = forecast(
      [SAVING, { ...CURRENT, balance: 700 }],
      [row("sav", "2026-03", 1000), row("sav", "2026-04", 1150)],
    );
    // Estimate 1,000, then 1,000 + £100 = 1,100; recorded 1,000 and 1,150: 1,150 - 1,100 = 50.
    expect(result?.months).toEqual([
      { month: "2026-03", projected: 1000, recorded: 1000, difference: 0 },
      { month: "2026-04", projected: 1100, recorded: 1150, difference: 50 },
    ]);
    expect(result?.accountsAddedLater).toBe(0);
    expect(result?.accountsFlat).toBe(0);
    expect(result?.accountsProjected).toBe(1);
  });

  it("rounds each month's difference to the penny and never gives -0", () => {
    const pennies = forecast(
      [SAVING],
      [row("sav", "2026-01", 1000.1), row("sav", "2026-02", 1100.3)],
    );
    // 1,000.10 + £100 = 1,100.10 estimated; 1,100.30 - 1,100.10 = 0.20 (not 0.1999...).
    expect(pennies?.months.map((m) => m.difference)).toEqual([0, 0.2]);
    // A balance of -0.004 rounds to -0 recorded and 0 estimated: the difference is 0, not -0.
    const tiny = forecast(
      [{ id: "s", type: "Saving" }],
      [row("s", "2026-01", -0.004), row("s", "2026-02", -0.004)],
    );
    expect(tiny?.months.every((m) => Object.is(m.difference, 0))).toBe(true);
  });

  it("ignores months after the current month", () => {
    const result = forecast(
      [SAVING],
      [row("sav", "2026-03", 1000), row("sav", "2026-04", 1100), row("sav", "2026-05", 5000)],
    );
    expect(result?.months.map((m) => m.month)).toEqual(["2026-03", "2026-04"]);
    expect(result?.startMonths).toEqual(["2026-03"]);
  });

  it("is null with fewer than two recorded months", () => {
    expect(forecast([SAVING], [])).toBeNull();
    expect(forecast([{ ...SAVING, balance: 2000 }], [row("sav", "2026-03", 1000)])).toBeNull();
  });

  it("starts from the picked month when it is one of the options, else the default", () => {
    const picked = forecast([SAVING, MORTGAGE, CURRENT], THREE_MONTHS, { startMonth: "2026-02" });
    // From February: saving 1,120 + 100 = 1,220; mortgage 99,600 x 1.005 - 1,000 = 99,098;
    // current 450. Estimate 1,220 + 450 - 99,098 = -97,428; recorded -97,350; difference 78.
    expect(picked?.startMonth).toBe("2026-02");
    expect(picked?.months).toEqual([
      { month: "2026-02", projected: -98_030, recorded: -98_030, difference: 0 },
      { month: "2026-03", projected: -97_428, recorded: -97_350, difference: 78 },
    ]);
    expect(picked?.latest.difference).toBe(78);
    // March is the last recorded month, so it cannot start; nor can an unrecorded month.
    expect(
      forecast([SAVING, MORTGAGE, CURRENT], THREE_MONTHS, { startMonth: "2026-03" })?.startMonth,
    ).toBe("2026-01");
    expect(
      forecast([SAVING, MORTGAGE, CURRENT], THREE_MONTHS, { startMonth: "2025-12" })?.startMonth,
    ).toBe("2026-01");
    expect(
      forecast([SAVING, MORTGAGE, CURRENT], THREE_MONTHS, { startMonth: null })?.startMonth,
    ).toBe("2026-01");
  });

  it("counts a joint account and its payment at the user's share", () => {
    const result = forecast(
      [{ ...MORTGAGE, ownership: "joint", sharePercent: 50 }],
      [row("mort", "2026-01", -200_000), row("mort", "2026-02", -199_000)],
    );
    // Half of 200,000 is 100,000 owed; half of £1,000 is £500.
    // 100,000 x 1.005 - 500 = 100,000. Recorded half of 199,000 = 99,500.
    expect(result?.months).toEqual([
      { month: "2026-01", projected: -100_000, recorded: -100_000, difference: 0 },
      { month: "2026-02", projected: -100_000, recorded: -99_500, difference: 500 },
    ]);
    expect(result?.latest.difference).toBe(500);
  });

  it("joins an account first recorded later at its first balance", () => {
    const result = forecast(
      [CURRENT, SAVING],
      [
        row("cur", "2026-01", 500),
        row("cur", "2026-02", 500),
        row("sav", "2026-02", 2000),
        row("cur", "2026-03", 500),
        row("sav", "2026-03", 2150),
      ],
    );
    // Feb: 500 + 2,000 (joins, not stepped). Mar: 500 + 2,100.
    expect(result?.months.map((m) => m.projected)).toEqual([500, 2500, 2600]);
    expect(result?.accountsAddedLater).toBe(1);
    expect(result?.latest.working.kind === "sum" && result.latest.working.notes).toEqual([
      "The estimate starts from your recorded net worth in January 2026. It uses today's saved rates and payments for every month since.",
      "1 account stays flat because the estimate has no saved rate or payment it can use for it.",
      "1 account first recorded later joins the estimate at its first balance.",
    ]);
  });

  it("holds savings already had flat until their first record, then grows them", () => {
    const result = forecast(
      [CURRENT, { id: "old", type: "Saving", monthlyContribution: 500, heldBefore: true }],
      [
        row("cur", "2026-01", 500),
        row("cur", "2026-02", 500),
        row("cur", "2026-03", 500),
        row("old", "2026-03", 10_000),
        row("cur", "2026-04", 500),
        row("old", "2026-04", 10_600),
      ],
    );
    // Held at 10,000 in Jan, Feb and Mar, its first record: 500 + 10,000 = 10,500 in both lines.
    // Apr: one month on, 500 + 10,000 + 500 = 11,000, against 500 + 10,600 = 11,100 recorded.
    expect(result?.months.map((m) => [m.projected, m.recorded, m.difference])).toEqual([
      [10_500, 10_500, 0],
      [10_500, 10_500, 0],
      [10_500, 10_500, 0],
      [11_000, 11_100, 100],
    ]);
    expect(result).toMatchObject({ accountsAddedLater: 0 });
    expect(result?.latest.working.kind === "sum" && result.latest.working.notes?.at(-1)).toBe(
      "Both lines count 1 account you already had at its first balance in the months before you recorded it.",
    );
  });

  it("holds debts already owed flat until their first record, then pays them down", () => {
    const result = forecast(
      [CURRENT, heldLoan("l1"), heldLoan("l2")],
      [
        row("cur", "2026-01", 500),
        row("cur", "2026-02", 500),
        row("l1", "2026-02", -6000),
        row("l2", "2026-02", -1000),
        row("cur", "2026-03", 500),
        row("l1", "2026-03", -5860),
        row("l2", "2026-03", -810),
      ],
    );
    // Jan and Feb: 500 - 6,000 - 1,000 = -6,500 in both lines.
    // Mar, 12% a year is 1% a month: 6,000 x 1.01 - 200 = 5,860; 1,000 x 1.01 - 200 = 810.
    //   500 - 5,860 - 810 = -6,170, as recorded.
    expect(result?.months.map((m) => [m.projected, m.difference])).toEqual([
      [-6500, 0],
      [-6500, 0],
      [-6170, 0],
    ]);
    expect(result?.latest.working.kind === "sum" && result.latest.working.notes?.at(-1)).toBe(
      "Both lines count 2 accounts you already had at their first balances in the months before you recorded them.",
    );
  });

  it("names more than one flat or later account in the plural", () => {
    const result = forecast(
      [CURRENT, { id: "c2", type: "Current" }, SAVING, { id: "s2", type: "Saving" }],
      [
        row("cur", "2026-01", 1),
        row("c2", "2026-01", 2),
        row("sav", "2026-02", 3),
        row("s2", "2026-02", 4),
      ],
    );
    expect(result?.latest.working.kind === "sum" && result.latest.working.notes).toEqual([
      "The estimate starts from your recorded net worth in January 2026. It uses today's saved rates and payments for every month since.",
      "3 accounts stay flat because the estimate has no saved rate or payment it can use for them.",
      "2 accounts first recorded later join the estimate at their first balance.",
    ]);
    expect(result?.accountsFlat).toBe(3);
    expect(result?.accountsProjected).toBe(1);
  });

  it("names what the basis leaves out", () => {
    const result = forecast([SAVING], [row("sav", "2026-01", 10), row("sav", "2026-02", 10)], {
      leftOut: ["property"],
    });
    expect(result?.latest.working.kind === "sum" && result.latest.working.notes?.at(-1)).toBe(
      "Accounts you have chosen not to count (property) are left out.",
    );
  });

  it.each<[string, CheckInAccountInput, number]>([
    ["a debt with a rate but no payment", { type: "Loan", interestRate: 20 }, -1000],
    [
      "a debt with a payment of 0",
      { type: "Loan", interestRate: 20, monthlyContribution: 0 },
      -1000,
    ],
    [
      "a debt with a rate below 0",
      { type: "Credit Card", interestRate: -1, monthlyContribution: 50 },
      -1000,
    ],
    ["a debt with a payment but no rate", { type: "Loan", monthlyContribution: 50 }, -1000],
    [
      "a debt with a rate of null",
      { type: "Loan", interestRate: null, monthlyContribution: 50 },
      -1000,
    ],
    [
      "a debt with a blank rate",
      { type: "Loan", interestRate: "", monthlyContribution: 50 },
      -1000,
    ],
    ["a student loan", { type: "Student Loan", interestRate: 5, monthlyContribution: 50 }, -1000],
    ["a current account with a rate", { type: "Current", interestRate: 5 }, 1000],
    ["property", { type: "Property", interestRate: 5, monthlyContribution: 50 }, 1000],
    ["savings with a rate of 0 and no saving", { type: "Saving", interestRate: 0 }, 1000],
    [
      "savings with a negative saving",
      { type: "Saving", interestRate: "", monthlyContribution: -50 },
      1000,
    ],
    ["savings below zero", { type: "Saving", interestRate: 5, monthlyContribution: 50 }, -10],
  ])("keeps %s flat", (_name, fields, value) => {
    const result = forecast(
      [{ id: "acc", ...fields }],
      [row("acc", "2026-01", value), row("acc", "2026-02", value), row("acc", "2026-03", value)],
      { basis: { countProperty: true, countStudentLoan: true, countPension: true } },
    );
    // Flat: the starting net worth (the value, or minus the amount owed) every month.
    expect(result?.months.map((m) => m.projected)).toEqual([value, value, value]);
    expect(result?.accountsFlat).toBe(1);
    expect(result?.accountsProjected).toBe(0);
  });

  it("grows savings that start at 0 with the monthly saving", () => {
    const result = forecast(
      [SAVING],
      [row("sav", "2026-01", 0), row("sav", "2026-02", 0), row("sav", "2026-03", 150)],
    );
    // 0, 100, 200 against 0, 0, 150: 150 - 200 = -50.
    expect(result?.months.map((m) => m.projected)).toEqual([0, 100, 200]);
    expect(result?.latest.difference).toBe(-50);
  });

  it("amortises a debt with a rate of 0", () => {
    const result = forecast(
      [{ id: "loan", type: "Loan", interestRate: 0, monthlyContribution: 100 }],
      [row("loan", "2026-01", -1000), row("loan", "2026-02", -950)],
    );
    // 1,000 owed less £100 = 900 owed; recorded 950 owed: -950 - (-900) = -50.
    expect(result?.months.map((m) => m.projected)).toEqual([-1000, -900]);
    expect(result?.latest.difference).toBe(-50);
  });

  it("grows an investment with a rate and no monthly amount", () => {
    // A pension, so the pension choice is on for it to count.
    const result = forecast(
      [{ id: "pen", type: "Pension", interestRate: (1.02 ** 12 - 1) * 100 }],
      [row("pen", "2026-01", 500), row("pen", "2026-02", 510)],
      { basis: { ...DEFAULT_NET_WORTH_BASIS, countPension: true } },
    );
    // 500 x 1.02 = 510: no difference, and never "-0".
    expect(result?.months.map((m) => m.projected)).toEqual([500, 510]);
    expect(Object.is(result?.latest.difference, 0)).toBe(true);
    expect(result?.latest.size).toBe(0);
  });

  it("reads string rates and amounts and ignores accounts without an id", () => {
    const result = forecast(
      [{ id: "SAV", type: "Saving", monthlyContribution: "25" }, { type: "Saving" }],
      [row("sav", "2026-01", 100), row("sav", "2026-02", 125)],
    );
    // Ids are lower-cased as the series does: 100 + 25 = 125.
    expect(result?.months.map((m) => m.projected)).toEqual([100, 125]);
    expect(result?.accountsProjected).toBe(1);
  });
});

describe("forecast sentences", () => {
  it("counts flat accounts in the singular and plural, and says nothing for none", () => {
    expect(forecastFlatSentence(0)).toBe("");
    expect(forecastFlatSentence(1)).toBe(
      "1 account stays flat because the estimate has no saved rate or payment it can use for it.",
    );
    expect(forecastFlatSentence(2)).toBe(
      "2 accounts stay flat because the estimate has no saved rate or payment it can use for them.",
    );
  });

  it("explains the step when an account is first recorded later, and says nothing for none", () => {
    expect(forecastAddedLaterSentence(0)).toBe("");
    expect(forecastAddedLaterSentence(1)).toBe(
      "Both lines step by a new account's first recorded balance, so the difference does not change.",
    );
  });
});

describe("defaultForecastStartMonth", () => {
  it("takes the earliest start month within 12 months of the current month", () => {
    // 12 months before December 2026 is December 2025: on the edge counts, November 2025 does not.
    expect(defaultForecastStartMonth(["2025-11", "2025-12", "2026-01"], "2026-12")).toBe("2025-12");
    expect(defaultForecastStartMonth(["2025-11", "2026-01"], "2026-12")).toBe("2026-01");
  });

  it("takes the latest start month when every one is older, and null with none", () => {
    expect(defaultForecastStartMonth(["2024-01", "2024-02", "2024-03"], "2026-12")).toBe("2024-03");
    expect(defaultForecastStartMonth([], "2026-12")).toBeNull();
  });

  it("picks the start for a long history in selectSnapshotForecast", () => {
    const details = ["2025-02", "2025-03", "2025-04", "2025-05", "2026-01"].map((m) =>
      row("cur", m, 10),
    );
    // Current April 2026: 12 months back is April 2025, so March and February 2025 are passed over.
    expect(forecast([CURRENT], details)?.startMonth).toBe("2025-04");
  });
});

const rec = (amount: number) => ({ amount, label: "recorded" });
const est = (amount: number) => ({ amount, label: "estimate" });

describe("forecastDifferenceParts", () => {
  it("takes the lower figure from the higher one, whichever it is", () => {
    expect(forecastDifferenceParts(rec(300), est(200))).toEqual([
      { labelKey: "higher", label: "recorded", sign: "+", amount: 300 },
      { labelKey: "lower", label: "estimate", sign: "-", amount: 200 },
    ]);
    expect(forecastDifferenceParts(rec(200), est(300))).toEqual([
      { labelKey: "higher", label: "estimate", sign: "+", amount: 300 },
      { labelKey: "lower", label: "recorded", sign: "-", amount: 200 },
    ]);
    // Equal: the recorded figure goes first.
    expect(forecastDifferenceParts(rec(0), est(0))).toEqual([
      { labelKey: "higher", label: "recorded", sign: "+", amount: 0 },
      { labelKey: "lower", label: "estimate", sign: "-", amount: 0 },
    ]);
  });

  it("adds how far below zero the lower figure is when only it is below zero", () => {
    // 100 - (-50) = 150, written 100 + 50.
    expect(forecastDifferenceParts(rec(-50), est(100))).toEqual([
      { labelKey: "higher", label: "estimate", sign: "+", amount: 100 },
      { labelKey: "lower", label: "recorded (below zero)", sign: "+", amount: 50 },
    ]);
  });

  it("treats a higher figure of exactly 0 as at or above zero", () => {
    // 0 - (-40) = 40, written 0 + 40.
    expect(forecastDifferenceParts(rec(0), est(-40))).toEqual([
      { labelKey: "higher", label: "recorded", sign: "+", amount: 0 },
      { labelKey: "lower", label: "estimate (below zero)", sign: "+", amount: 40 },
    ]);
  });

  it("swaps the two sizes when both are below zero", () => {
    // -100 - (-300) = 200, written 300 - 100.
    expect(forecastDifferenceParts(rec(-100), est(-300))).toEqual([
      { labelKey: "lower", label: "estimate (below zero)", sign: "+", amount: 300 },
      { labelKey: "higher", label: "recorded (below zero)", sign: "-", amount: 100 },
    ]);
  });
});
