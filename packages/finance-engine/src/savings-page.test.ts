// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { formatFigureWorking } from "./figure-working.js";
import type { FigureWorking } from "./figure-working.js";
import type { RawAccount } from "./portfolio.js";
import { estimateRecordedReturn } from "./recorded-return.js";
import type { SavingsInterestEstimate } from "./savings-interest.js";
import {
  defaultDepositTarget,
  depositOutcome,
  depositReachedBy,
  effectiveRateOf,
  formatSavingsDuration,
  formatSavingsYears,
  interestShownParts,
  interestSubtext,
  isRealFigure,
  isSavingsAccountType,
  recordedReturnBalances,
  savingsPageAccounts,
  savingsRowBalance,
  savingsZoneBasis,
  selectRecordedReturns,
  selectSavingsForecast,
  selectSavingsPage,
  selectSavingsPageFromRows,
  selectSavingsStrip,
} from "./savings-page.js";

/**
 * The Savings page's sums and rules (E12 S12). Every expected value is worked out by hand beside
 * it. Web's characterisation tests (`SavingsContainer.characterisation.test.tsx`) pin the same
 * page through web's code.
 */

/** A working to pass through: the strip hands it on unread. */
const WORKING: FigureWorking = { kind: "sum", figureLabel: "a figure", parts: [], total: 0 };

const interest = (total: number, isa: number): SavingsInterestEstimate => ({
  total,
  isa,
  outsideIsa: total - isa,
  accountsCounted: 1,
  accountsWithoutRate: 0,
  working: WORKING,
});

const pounds = (n: number) => `£${n.toLocaleString("en-GB")}`;

describe("which accounts count", () => {
  it("Saving and Investment only", () => {
    expect(
      ["Saving", "Investment", "Current", "Pension", undefined].map(isSavingsAccountType),
    ).toEqual([true, true, false, false, false]);
  });

  it("each balance at the person's share; a row the snapshot lacks keeps its stored balance", () => {
    // Joint 8,001 at 50% = 4,000.50. The account with no id is not in the snapshot: its stored
    // "250" reads 250; one with an unreadable balance reads 0.
    const rows = savingsPageAccounts(
      [
        { id: "j", type: "Saving", balance: 8001, ownership: "joint", sharePercent: 50 },
        { type: "Saving", balance: "250" },
        { type: "Investment", balance: "x" },
        { id: "c", type: "Current", balance: 100 },
      ],
      [],
    );
    expect(rows.map((r) => r.balance)).toEqual([4000.5, 250, 0]);
  });

  it("a row's figure is the balance in whole pounds", () => {
    expect(savingsRowBalance(499.5)).toBe(500);
    expect(savingsRowBalance(4000.49)).toBe(4000);
    expect(savingsRowBalance("12.6")).toBe(13);
    expect(savingsRowBalance("x")).toBe(0);
    expect(savingsRowBalance(null)).toBe(0);
  });
});

const isaAccount = (over: Partial<RawAccount>): RawAccount => ({
  id: "isa",
  name: "Cash ISA",
  type: "Saving",
  balance: 1000,
  monthlyContribution: 100,
  ...over,
});
const pageWith = (closedAccounts: Array<RawAccount>) =>
  selectSavingsPageFromRows({
    accounts: [isaAccount({})],
    closedAccounts,
    details: [],
    today: new Date(2026, 11, 22),
    currentMonth: "2026-12",
  });
const isaCard = (closedAccounts: Array<RawAccount>) =>
  pageWith(closedAccounts).strip.find((card) => card.key === "isa");

describe("an ISA closed this tax year", () => {
  it("reads not known, with no working, as what went into it still counts", () => {
    expect(isaCard([isaAccount({ id: "old", balance: 0, closedOn: "2026-11-02" })])).toEqual({
      key: "isa",
      value: null,
      notKnown: true,
      working: null,
    });
  });

  it("still reads not known when it was the only ISA", () => {
    const page = selectSavingsPageFromRows({
      accounts: [{ id: "s", name: "Saver", type: "Saving", balance: 500, monthlyContribution: 50 }],
      closedAccounts: [isaAccount({ balance: 0, closedOn: "2026-11-02" })],
      details: [],
      today: new Date(2026, 11, 22),
      currentMonth: "2026-12",
    });
    expect(page.strip.find((card) => card.key === "isa")).toMatchObject({ notKnown: true });
  });

  it("keeps the estimate when the ISA closed in an earlier tax year", () => {
    // £100 a month for the 9 months started since 6 April.
    expect(isaCard([isaAccount({ id: "old", balance: 0, closedOn: "2026-04-05" })])).toMatchObject({
      value: 900,
      notKnown: false,
    });
  });

  it("never shows an amount beside not known", () => {
    expect(
      selectSavingsStrip({
        monthlySaving: 100,
        interest: null,
        isaUsed: 800,
        isaClosedThisTaxYear: true,
        hasIsaAccount: true,
        workings: { isa: WORKING },
      }).at(-1),
    ).toEqual({ key: "isa", value: null, notKnown: true, working: null });
  });
});

describe("the strip", () => {
  it("a real figure is finite and above 0", () => {
    expect(
      [0.01, 0, -1, Number.NaN, Number.POSITIVE_INFINITY, null, undefined].map(isRealFigure),
    ).toEqual([true, false, false, false, false, false, false]);
  });

  it("the ISA part is rounded and the other part is the rounded total less it", () => {
    // 790.6 rounds to 791; ISA 442.5 rounds to 443; other 791 - 443 = 348.
    expect(interestShownParts(interest(790.6, 442.5))).toEqual({
      total: 791,
      isa: 443,
      other: 348,
    });
    // An ISA part above the total is held to it; a negative one to 0.
    expect(interestShownParts(interest(100, 120))).toEqual({ total: 100, isa: 100, other: 0 });
    expect(interestShownParts(interest(100, -5))).toEqual({ total: 100, isa: 0, other: 100 });
  });

  it("the interest sentence: both parts, ISA only, or before tax", () => {
    expect(interestSubtext(interest(791, 443))).toBe(
      "An estimate, before tax. ISA interest is tax-free.",
    );
    expect(interestSubtext(interest(420, 420))).toBe("An estimate. ISA interest is tax-free.");
    expect(interestSubtext(interest(161, 0))).toBe("An estimate, before tax.");
    // An ISA part that rounds to £0 is absent: 0.4 rounds to 0.
    expect(interestSubtext(interest(161, 0.4))).toBe("An estimate, before tax.");
  });

  it("the three cards in order, rounded, with their workings", () => {
    const w = WORKING;
    expect(
      selectSavingsStrip({
        monthlySaving: 299.6,
        interest: { ...interest(790.6, 442.5), working: w },
        isaUsed: 800,
        hasIsaAccount: true,
        workings: { monthly: w, interest: w, isa: w },
      }),
    ).toEqual([
      { key: "monthly", value: 300, working: w },
      {
        key: "interest",
        value: 791,
        subtext: "An estimate, before tax. ISA interest is tax-free.",
        working: w,
      },
      { key: "isa", value: 800, notKnown: false, working: w },
    ]);
  });

  it("leaves out a card with no real value; interest under 50p reads as none", () => {
    expect(
      selectSavingsStrip({
        monthlySaving: 0,
        interest: interest(0.49, 0),
        isaUsed: null,
        hasIsaAccount: true,
      }),
    ).toEqual([]);
    expect(
      selectSavingsStrip({
        monthlySaving: null,
        interest: interest(0.5, 0),
        isaUsed: 0,
        hasIsaAccount: false,
      }),
    ).toEqual([{ key: "interest", value: 1, subtext: "An estimate, before tax.", working: null }]);
  });

  it("the ISA card only beside another card and with an ISA; none paid in reads None", () => {
    expect(
      selectSavingsStrip({ monthlySaving: 100, interest: null, isaUsed: 0, hasIsaAccount: true }),
    ).toEqual([
      { key: "monthly", value: 100, working: null },
      { key: "isa", value: null, notKnown: false, working: null },
    ]);
    expect(
      selectSavingsStrip({
        monthlySaving: 100,
        interest: null,
        isaUsed: 800,
        hasIsaAccount: false,
      }),
    ).toEqual([{ key: "monthly", value: 100, working: null }]);
  });
});

/** The homeowner's savings rows. */
const OWNER: Array<RawAccount> = [
  { id: "c", name: "Current account", type: "Current", balance: 3400 },
  {
    id: "s",
    name: "Easy access savings",
    type: "Saving",
    balance: 7600,
    interestRate: 4,
    monthlyContribution: 200,
  },
  {
    id: "i",
    name: "Cash ISA",
    type: "Saving",
    balance: 10_000,
    interestRate: 4.2,
    monthlyContribution: 100,
  },
  { id: "j", name: "Junior ISA", type: "Saving", balance: 500 },
];

describe("the page", () => {
  it("the loader's total and ISA figure, the engine's sums and the rate to one place", () => {
    // Monthly 200 + 100 = 300. Rate over the rated accounts: (7,600 x 4 + 10,000 x 4.2) / 17,600
    // = 4.1136, 4.1 to one place. The Cash ISA is an adult ISA; the Junior ISA is not.
    const page = selectSavingsPage({
      accounts: OWNER,
      details: [],
      savingsBalance: 18_100,
      savingsBalanceWorking: null,
      isaAllowanceUsed: 800,
      isaAllowanceWorking: null,
    });
    expect(page.accountCount).toBe(3);
    expect(page.savedAccounts.map((a) => a.id)).toEqual(["s", "i", "j"]);
    expect(page.total).toBe(18_100);
    expect(page.monthly).toBe(300);
    expect(page.averageRate).toBeCloseTo(4.1136, 4);
    expect(page.seedRate).toBe(4.1);
    expect(page.hasIsaAccount).toBe(true);
    expect(page.isaUsed).toBe(800);
    expect(page.strip.map((c) => c.key)).toEqual(["monthly", "interest", "isa"]);
  });

  it("no rate anywhere: no seed rate; only a Junior ISA: no ISA account", () => {
    const page = selectSavingsPage({
      accounts: [{ id: "j", name: "Junior ISA", type: "Saving", balance: 500 }],
      details: [],
      savingsBalance: 500,
      savingsBalanceWorking: null,
      isaAllowanceUsed: null,
      isaAllowanceWorking: null,
    });
    expect(page.seedRate).toBeNull();
    expect(page.hasIsaAccount).toBe(false);
    expect(page.monthly).toBeNull();
  });

  it("from the API rows: the picture's total and ISA figure for the date, and the rates year", () => {
    // Total 7,600 + 10,000 + 500 = 18,100. ISA: 100 a month x 8 months since 6 April (4 December
    // 2026 is before the 6th) = 800. The 2026/27 rules apply.
    const page = selectSavingsPageFromRows({
      accounts: OWNER,
      details: null,
      today: new Date("2026-12-04T12:00:00Z"),
      currentMonth: "2026-12",
    });
    expect(page.total).toBe(18_100);
    expect(page.totalWorking).not.toBeNull();
    expect(page.isaUsed).toBe(800);
    expect(page.isaWorking && formatFigureWorking(page.isaWorking).text).toContain("£800");
    expect(page.monthlyWorking).not.toBeNull();
    expect(page.ratesContext.ratesYear).toBe("2026/27");
    expect(page.recordedReturns).toEqual([]);
    expect(
      selectSavingsPageFromRows({ today: new Date("2026-12-04"), currentMonth: "2026-12" })
        .accountCount,
    ).toBe(0);
  });
});

describe("the zone's starting line", () => {
  it("the saved total, with the monthly amount only when above 0", () => {
    expect(savingsZoneBasis(17_600, 300, pounds)).toBe(
      "Starting from your savings of £17,600 and £300 a month going in.",
    );
    expect(savingsZoneBasis(2500, 0, pounds)).toBe("Starting from your savings of £2,500.");
    expect(savingsZoneBasis(2500, null, pounds)).toBe("Starting from your savings of £2,500.");
  });
});

describe("Balance over time", () => {
  it("the rate: as typed, never below 0, or the real rate after 2% inflation", () => {
    expect(effectiveRateOf(4, false)).toBe(4);
    expect(effectiveRateOf(-3, false)).toBe(0);
    expect(effectiveRateOf(Number.NaN, false)).toBe(0);
    // (1.05 / 1.02) - 1 = 2.9412%.
    expect(effectiveRateOf(5, true)).toBeCloseTo(2.9412, 4);
    // 1% is below inflation: the real rate is held at 0.
    expect(effectiveRateOf(1, true)).toBe(0);
  });

  it("puts the monthly amount in each month, and the goal on the same rate", () => {
    // 0% for 1 year: 1,000 + 200 x 12 = 3,400, paid in 2,400. Goal 2,000: 1,000 / 200 = 5 months.
    const f = selectSavingsForecast(
      { monthly: 200, rate: 0, years: 1, todaysMoney: false, goal: 2000 },
      1000,
    );
    expect(f.projection.final).toBe(3400);
    expect(f.projection.paidIn).toBe(2400);
    expect(f.goal).toEqual({ status: "months", months: 5 });
    expect(f.goalSearchYears).toBe(50);
  });

  it("a monthly amount below £0 puts in £0, never a draw-down", () => {
    // -84 a month is held at 0, so 1,000 stays 1,000 at 0%.
    const f = selectSavingsForecast(
      { monthly: -84, rate: 0, years: 3, todaysMoney: false, goal: null },
      1000,
    );
    expect(f.projection.final).toBe(1000);
    expect(f.projection.paidIn).toBe(0);
    expect(f.projection.flat).toBe(true);
  });

  it("no goal above 0 means no goal line; an empty monthly amount and rate are 0", () => {
    const f = selectSavingsForecast(
      { monthly: null, rate: null, years: 2, todaysMoney: false, goal: 0 },
      500,
    );
    expect(f.goal).toBeNull();
    expect(f.projection.final).toBe(500);
    expect(f.projection.flat).toBe(true);
    expect(
      selectSavingsForecast({ monthly: 0, rate: 0, years: 2, todaysMoney: false, goal: null }, 500)
        .goal,
    ).toBeNull();
  });

  it("durations and years", () => {
    expect(formatSavingsDuration(0)).toBe("0 months");
    expect(formatSavingsDuration(1)).toBe("1 month");
    expect(formatSavingsDuration(23.6)).toBe("2 years");
    expect(formatSavingsDuration(23)).toBe("23 months");
    expect(formatSavingsDuration(25)).toBe("2 years 1 month");
    expect(formatSavingsDuration(-5)).toBe("0 months");
    expect(formatSavingsDuration(12_012)).toBe("1,001 years");
    expect(formatSavingsYears(1)).toBe("1 year");
    expect(formatSavingsYears(50)).toBe("50 years");
  });
});

describe("Time to a target", () => {
  it("opens on the next round 5,000 above the starting amount", () => {
    // floor(17,600 / 5,000) + 1 = 4, 20,000. 4,999: 5,000. Below 0 or none: 5,000.
    expect(defaultDepositTarget(17_600)).toBe(20_000);
    expect(defaultDepositTarget(4999)).toBe(5000);
    expect(defaultDepositTarget(-100)).toBe(5000);
    expect(defaultDepositTarget(null)).toBe(5000);
  });

  it("empty, met, never met and months with what is still to save", () => {
    expect(depositOutcome({ targetDeposit: null, monthlySaving: 300, startingAmount: 0 })).toEqual({
      kind: "empty",
    });
    expect(depositOutcome({ targetDeposit: 0, monthlySaving: 300, startingAmount: 0 })).toEqual({
      kind: "empty",
    });
    expect(
      depositOutcome({ targetDeposit: 15_000, monthlySaving: 300, startingAmount: 17_600 }),
    ).toEqual({
      kind: "reached",
    });
    expect(
      depositOutcome({ targetDeposit: 20_000, monthlySaving: null, startingAmount: 17_600 }),
    ).toEqual({
      kind: "not-reachable",
    });
    // 20,000 - 17,600 = 2,400 at 300 a month = 8 months.
    expect(
      depositOutcome({ targetDeposit: 20_000, monthlySaving: 300, startingAmount: 17_600 }),
    ).toEqual({
      kind: "months",
      months: 8,
      target: 20_000,
      stillToSave: 2400,
    });
    // With the accounts' 4% AER: 7 months, not 8 (deposit-timeline.test.ts works it month by
    // month: 19,763.34 after 6, 20,128.04 after 7). Still to save stays 2,400.
    expect(
      depositOutcome({ targetDeposit: 20_000, monthlySaving: 300, startingAmount: 17_600 }, 4),
    ).toEqual({ kind: "months", months: 7, target: 20_000, stillToSave: 2400 });
    // A null rate (no account has one) counts no interest: 8 months.
    expect(
      depositOutcome({ targetDeposit: 20_000, monthlySaving: 300, startingAmount: 17_600 }, null),
    ).toMatchObject({ kind: "months", months: 8 });
    // Interest alone at 4%: 17,600 x 1.04^y >= 20,000 needs 1.04^y >= 1.13636; 1.04^3 = 1.12486,
    // 1.04^4 = 1.16986, so between 3 and 4 years: in months, 12 x ln(1.13636) / ln(1.04) =
    // 12 x 0.127833 / 0.039221 = 39.11, so the 40th month. Without a rate: never reached.
    expect(
      depositOutcome({ targetDeposit: 20_000, monthlySaving: null, startingAmount: 17_600 }, 4),
    ).toMatchObject({ kind: "months", months: 40 });
    // £25 a month to £500,000 with no rate: 20,000 months, past the 50-year search.
    expect(
      depositOutcome({ targetDeposit: 500_000, monthlySaving: 25, startingAmount: 0 }),
    ).toEqual({ kind: "not-within", years: 50 });
    // No starting amount counts as 0: 1,000 / 300 = 3.33, 4 months.
    expect(
      depositOutcome({ targetDeposit: 1000, monthlySaving: 300, startingAmount: null }),
    ).toEqual({
      kind: "months",
      months: 4,
      target: 1000,
      stillToSave: 1000,
    });
  });

  it("the month reached, across a year end", () => {
    // December 2026 + 8 = August 2027; November 2026 + 2 = January 2027; + 12 = December 2027.
    expect(depositReachedBy({ year: 2026, month: 12 }, 8)).toEqual({ year: 2027, month: 8 });
    expect(depositReachedBy({ year: 2026, month: 11 }, 2)).toEqual({ year: 2027, month: 1 });
    expect(depositReachedBy({ year: 2026, month: 12 }, 12)).toEqual({ year: 2027, month: 12 });
    expect(depositReachedBy({ year: 2026, month: 1 }, 0)).toEqual({ year: 2026, month: 1 });
  });
});

describe("recordedReturnBalances", () => {
  it("uses recorded months up to now only", () => {
    expect(
      recordedReturnBalances(
        [
          { month: 1, year: 2026, value: "100" },
          { month: 1, year: 2999, value: 100 },
          { month: 2, year: 2026, value: "not a number" },
        ],
        "2026-12",
      ),
    ).toEqual([{ month: 1, year: 2026, value: 100 }]);
  });

  it('leaves out "No change" months, so they never read as 0% growth', () => {
    // Recorded January 2024 to January 2025, growing 1% a month from £10,000: 13 balances, 12
    // measured months, total 1.01^12 - 1 = 12.68%. Then February 2025 to January 2026 confirmed
    // "No change" at the last balance. Counted as 0% months, the overall figure would be 24
    // months annualised, 1.1268^(12/24) - 1 = 6.15%. Left out, it is the 12 months: 12.68%.
    const recorded = Array.from({ length: 13 }, (_, i) => ({
      year: 2024 + Math.floor(i / 12),
      month: (i % 12) + 1,
      value: 10_000 * 1.01 ** i,
      source: "manual",
    }));
    const last = recorded[12]?.value ?? 0;
    const confirmed = Array.from({ length: 12 }, (_, i) => ({
      year: 2025 + Math.floor((i + 1) / 12),
      month: ((i + 1) % 12) + 1,
      value: last,
      source: "confirmed",
    }));
    const balances = recordedReturnBalances([...recorded, ...confirmed], "2026-12");
    expect(balances).toHaveLength(13);
    const result = estimateRecordedReturn({ balances, monthlyContribution: null });
    if (result.status !== "ok") {
      throw new Error(`expected ok, got ${result.status}`);
    }
    expect(result.overall.months).toBe(12);
    expect(result.overall.return).toBeCloseTo(0.1268, 4);
  });
});

describe("recorded months up to the current month", () => {
  it("keeps the current month, leaves out the next, and reads a bad key as no limit", () => {
    const rows = [
      { month: 12, year: 2026, value: 1 },
      { month: 1, year: 2027, value: 2 },
      { month: 11, year: 2027, value: 3 },
      { month: 13, year: 2025, value: 4 },
    ];
    expect(recordedReturnBalances(rows, "2026-12").map((r) => r.value)).toEqual([1, 4]);
    expect(recordedReturnBalances(rows, "2027-01").map((r) => r.value)).toEqual([1, 2, 4]);
    expect(recordedReturnBalances(rows, "December").map((r) => r.value)).toEqual([1, 2, 3, 4]);
    expect(recordedReturnBalances([{ month: 1.5, year: 2026, value: 1 }], "2026-12")).toEqual([]);
    expect(recordedReturnBalances([{ month: 1, year: 2026.5, value: 1 }], "2026-12")).toEqual([]);
  });

  it("one row per saved investment account, with its months and its return", () => {
    const details = [
      { accountId: "ss", month: 1, year: 2026, value: 10_000 },
      { account_id: "ss", month: 2, year: 2026, value: 10_100 },
      { accountId: "other", month: 2, year: 2026, value: 5 },
    ];
    const rows = selectRecordedReturns(
      [
        { id: "ss", name: "", type: "Investment", interestRate: "6", monthlyContribution: "" },
        { name: "Unsaved", type: "Investment" },
        { id: "sv", name: "Saver", type: "Saving" },
        { id: "gia", name: "GIA", type: "Investment", interestRate: "x", monthlyContribution: 50 },
      ],
      details,
      "2026-12",
    );
    expect(rows.map((r) => [r.id, r.name, r.assumed, r.monthly])).toEqual([
      ["ss", "Investment account", 6, null],
      ["gia", "GIA", null, 50],
    ]);
    expect(rows[0]?.balances).toEqual([
      { month: 1, year: 2026, value: 10_000 },
      { month: 2, year: 2026, value: 10_100 },
    ]);
    expect(rows[0]?.result).toEqual(
      estimateRecordedReturn({ balances: rows[0]?.balances ?? [], monthlyContribution: null }),
    );
    expect(rows[1]?.balances).toEqual([]);
  });
});

describe("a closed investment account", () => {
  const months = [
    { accountId: "gia", month: 9, year: 2026, value: 10_000 },
    { accountId: "gia", month: 10, year: 2026, value: 10_100 },
    { accountId: "gia", month: 11, year: 2026, value: 10_201 },
    { accountId: "gia", month: 12, year: 2026, value: 0 },
  ];
  const account = { id: "gia", name: "GIA", type: "Investment" };

  it("leaves out the month it closed and later, so £0 never reads as a loss", () => {
    const [closed] = selectRecordedReturns(
      [{ ...account, closedOn: "2026-12-20" }],
      [...months, { accountId: "gia", month: 1, year: 2027, value: 0 }],
      "2027-01",
    );
    expect(closed?.balances.map((b) => b.value)).toEqual([10_000, 10_100, 10_201]);
    // 1% then 1%: 10,201 / 10,000 - 1 = 2.01% over two months.
    expect(closed?.result).toMatchObject({ status: "ok", overall: { months: 2 } });
    expect(closed?.result.status === "ok" && closed.result.overall.return).toBeCloseTo(0.0201, 10);
  });

  it("keeps every month while the account is open", () => {
    const [open] = selectRecordedReturns([{ ...account, closedOn: null }], months, "2026-12");
    expect(open?.balances.map((b) => b.value)).toEqual([10_000, 10_100, 10_201, 0]);
  });
});

describe("edges the mutation run found untested", () => {
  it("a joint savings balance is the person's share", () => {
    // 1,000 held jointly at 50% = 500.
    expect(
      savingsPageAccounts(
        [{ id: "j", type: "Saving", balance: 1000, ownership: "joint", sharePercent: 50 }],
        [],
      ).map((a) => a.balance),
    ).toEqual([500]);
  });

  it("the strip carries each figure's working", () => {
    const page = selectSavingsPage({
      accounts: OWNER,
      details: [],
      savingsBalance: 18_100,
      savingsBalanceWorking: null,
      isaAllowanceUsed: 800,
      isaAllowanceWorking: null,
    });
    const working = (key: string) => page.strip.find((c) => c.key === key)?.working ?? null;
    expect(working("monthly")).toBe(page.monthlyWorking);
    expect(working("monthly")).not.toBeNull();
    expect(working("interest")).toBe(page.interest?.working);
    expect(working("interest")).not.toBeNull();
  });

  it("the rows' investment months reach the recorded returns", () => {
    const page = selectSavingsPageFromRows({
      accounts: [{ id: "inv", name: "Fund", type: "Investment", balance: 10_100 }],
      details: [
        { accountId: "inv", month: 1, year: 2026, value: 10_000 },
        { accountId: "inv", month: 2, year: 2026, value: 10_100 },
      ],
      today: new Date("2026-12-04T12:00:00Z"),
      currentMonth: "2026-12",
    });
    expect(page.recordedReturns.map((r) => r.balances.length)).toEqual([2]);
  });

  it("the forecast grows at the rate given", () => {
    // 1,000 at 12% for a year with nothing paid in grows above 1,000.
    const f = selectSavingsForecast(
      { monthly: 0, rate: 12, years: 1, todaysMoney: false, goal: null },
      1000,
    );
    expect(f.projection.final).toBeGreaterThan(1100);
  });

  it("whole years and years with months", () => {
    expect(formatSavingsDuration(36)).toBe("3 years");
    expect(formatSavingsDuration(40)).toBe("3 years 4 months");
    expect(formatSavingsYears(2.4)).toBe("2 years");
  });

  it("a month key with anything around it leaves no month out", () => {
    const rows = [{ month: 12, year: 2026, value: 1 }];
    expect(recordedReturnBalances(rows, "x2026-11")).toHaveLength(1);
    expect(recordedReturnBalances(rows, "2026-11x")).toHaveLength(1);
    expect(recordedReturnBalances(rows, "2026-11")).toHaveLength(0);
  });

  it("an empty or missing monthly amount is none, not £0", () => {
    const rows = selectRecordedReturns(
      [
        { id: "a", name: "A", type: "Investment", monthlyContribution: "" },
        { id: "b", name: "B", type: "Investment", monthlyContribution: null },
      ],
      [],
      "2026-12",
    );
    expect(rows.map((r) => r.monthly)).toEqual([null, null]);
  });
});

const stripOf = (ukRules: boolean) =>
  JSON.stringify(
    selectSavingsPageFromRows({
      accounts: [{ id: "i", name: "Cash ISA", type: "Saving", balance: 10_000, interestRate: 4 }],
      details: null,
      today: new Date("2026-12-04T12:00:00Z"),
      currentMonth: "2026-12",
      ukRules,
    }).strip,
  );

describe("outside the UK", () => {
  it("leaves out the ISA card and the tax-free line, and keeps the rest", () => {
    // Monthly 200 + 100 = 300, as in the UK: only what the ISA rules add goes.
    const page = selectSavingsPageFromRows({
      accounts: OWNER,
      details: null,
      today: new Date("2026-12-04T12:00:00Z"),
      currentMonth: "2026-12",
      ukRules: false,
    });
    expect(page.hasIsaAccount).toBe(false);
    expect(page.monthly).toBe(300);
    expect(page.total).toBe(18_100);
    expect(page.strip.map((c) => c.key)).toEqual(["monthly", "interest"]);
  });

  it("calls no interest tax-free", () => {
    expect(interestSubtext(interest(100, 40), false)).toBe("An estimate, before tax.");
    expect(interestSubtext(interest(100, 40))).toMatch(/tax-free/u);
  });

  it("the interest working of a kept ISA says nothing of tax-free interest", () => {
    expect(stripOf(true)).toContain("Interest in an ISA is tax-free.");
    expect(stripOf(false)).toContain("Figures are before any tax.");
    expect(stripOf(false)).not.toMatch(/tax-free/u);
  });
});
