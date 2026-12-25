import { describe, expect, it } from "vite-plus/test";
import { mortgageHistoryMonthName, selectMortgageHistory } from "./mortgage-history.js";
import type { MortgageHistoryAccount, MortgageHistoryInput } from "./mortgage-history.js";

const MORTGAGE: MortgageHistoryAccount = {
  id: "M1",
  type: "Mortgage",
  balance: -98_600,
  repaymentType: "repayment",
  interestRate: 6,
  monthlyContribution: 1000,
  linkedAccountId: "p1",
};
const PROPERTY: MortgageHistoryAccount = { id: "p1", type: "Property", balance: 312_000 };
const CURRENT: MortgageHistoryAccount = { id: "c1", type: "Current", balance: -500 };
const SAVER: MortgageHistoryAccount = { id: "s1", type: "Savings", balance: 101_000 };
const ISA: MortgageHistoryAccount = { id: "i1", type: "ISA", balance: 1000 };
const PENSION: MortgageHistoryAccount = { id: "pen", type: "Pension", balance: 500_000 };

const row = (accountId: string, year: number, month: number, value: number | string) => ({
  accountId,
  year,
  month,
  value,
});

const DETAILS = [
  // Mortgage: stored negative or positive, the amount owed is used. March has no row.
  row("m1", 2026, 1, -100_000),
  row("m1", 2026, 2, 99_400),
  row("m1", 2026, 4, 98_600),
  // Property: a value before the mortgage's first month carries into it.
  row("p1", 2025, 12, 300_000),
  row("p1", 2026, 3, 310_000),
  row("c1", 2026, 1, 2000),
  row("c1", 2026, 4, -500),
  row("s1", 2026, 1, 50_000),
  row("s1", 2026, 3, 101_000),
  row("pen", 2026, 1, 500_000),
];

const input = (over: Partial<MortgageHistoryInput> = {}): MortgageHistoryInput => ({
  accounts: [MORTGAGE, PROPERTY, CURRENT, SAVER, ISA, PENSION],
  details: DETAILS,
  mortgageId: "m1",
  currentMonth: "2026-04",
  ...over,
});

const history = (over: Partial<MortgageHistoryInput> = {}) => {
  const result = selectMortgageHistory(input(over));
  if (!result) {
    throw new Error("expected a history");
  }
  return result;
};

describe("selectMortgageHistory: against the schedule", () => {
  it("steps the first recorded balance with the saved rate and payment, month by month", () => {
    const h = history();
    // 6% a year is 0.5% a month, payment £1,000, from £100,000 recorded in January:
    // Feb: 100,000 + 500 - 1,000 = 99,500
    // Mar: 99,500 + 497.50 - 1,000 = 98,997.50
    // Apr: 98,997.50 + 494.9875 - 1,000 = 98,492.4875, so 98,492.49
    expect(h.reconciliation.rows.map((r) => r.schedule)).toEqual([
      100_000, 99_500, 98_997.5, 98_492.49,
    ]);
    expect(h.reconciliation.rows.map((r) => r.month)).toEqual([
      "2026-01",
      "2026-02",
      "2026-03",
      "2026-04",
    ]);
    expect(h.firstMonth).toBe("2026-01");
    expect(h.recordedMonths).toBe(3);
    expect(h.reconciliation.schedule).toEqual({
      kind: "repayment",
      baseMonth: "2026-01",
      baseValue: 100_000,
      interestRate: 6,
      monthlyPayment: 1000,
    });
    expect(h.reconciliation.missing).toEqual([]);
  });

  it("gives the difference on recorded months only, recorded less schedule", () => {
    const h = history();
    // Jan 100,000 - 100,000 = 0; Feb 99,400 - 99,500 = -100; Mar carried: none;
    // Apr 98,600 - 98,492.49 = 107.51.
    expect(h.reconciliation.rows.map((r) => r.difference)).toEqual([0, -100, null, 107.51]);
    expect(h.reconciliation.rows.map((r) => r.balanceSource)).toEqual([
      "recorded",
      "recorded",
      "carried",
      "recorded",
    ]);
    // March carries February's 99,400.
    expect(h.reconciliation.rows[2]?.balance).toBe(99_400);
    expect(h.reconciliation.latest?.month).toBe("2026-04");
  });

  it("builds the working from the latest recorded month and says it uses today's saved figures", () => {
    const working = history().reconciliation.working;
    expect(working).toEqual({
      kind: "sum",
      figureLabel: "difference from the repayment schedule",
      parts: [
        {
          labelKey: "recorded",
          label: "Recorded balance in April 2026",
          sign: "+",
          amount: 98_600,
        },
        {
          labelKey: "schedule",
          label: "Repayment schedule in April 2026",
          sign: "-",
          amount: 98_492.49,
        },
      ],
      total: 107.51,
      signDisplay: "always",
      notes: [
        "The repayment schedule starts from the £100,000 recorded in January 2026.",
        "Each month adds interest at today's saved rate of 6% a year, then takes off today's saved payment of £1,000.",
      ],
    });
  });

  it("writes a payment with pence in pence", () => {
    const working = history({
      accounts: [{ ...MORTGAGE, monthlyContribution: 1000.5 }],
    }).reconciliation.working;
    expect(working?.notes?.[1]).toContain("payment of £1,000.50.");
  });

  it("shows the saved balance in the current month without a difference", () => {
    const h = history({
      currentMonth: "2026-05",
      accounts: [{ ...MORTGAGE, balance: -98_000 }],
    });
    const may = h.reconciliation.rows.at(-1);
    // May: 98,492.4875 + 492.4624375 - 1,000 = 97,984.9499..., so 97,984.95
    expect(may).toEqual({
      month: "2026-05",
      balance: 98_000,
      balanceSource: "saved",
      schedule: 97_984.95,
      difference: null,
    });
    expect(h.reconciliation.latest?.month).toBe("2026-04");
  });

  it("carries the last recorded balance into the current month when no balance is saved", () => {
    const may = history({
      currentMonth: "2026-05",
      accounts: [{ ...MORTGAGE, balance: null }],
    }).reconciliation.rows.at(-1);
    expect(may?.balance).toBe(98_600);
    expect(may?.balanceSource).toBe("carried");
  });

  it("keeps an interest-only schedule flat and needs no rate or payment", () => {
    const h = history({
      accounts: [
        { ...MORTGAGE, repaymentType: "interest-only", interestRate: null, monthlyContribution: 0 },
      ],
    });
    expect(h.reconciliation.schedule).toEqual({
      kind: "interest-only",
      baseMonth: "2026-01",
      baseValue: 100_000,
    });
    expect(h.reconciliation.rows.map((r) => r.schedule)).toEqual([
      100_000, 100_000, 100_000, 100_000,
    ]);
    // Feb 99,400 - 100,000 = -600; Apr 98,600 - 100,000 = -1,400.
    expect(h.reconciliation.rows.map((r) => r.difference)).toEqual([0, -600, null, -1400]);
    // An interest-only loan's working never names a repayment schedule.
    const working = h.reconciliation.working;
    expect(working?.figureLabel).toBe("difference from the interest-only schedule");
    expect(working?.kind === "sum" ? working.parts.map((p) => p.label) : null).toEqual([
      "Recorded balance in April 2026",
      "Interest-only schedule in April 2026",
    ]);
    expect(working?.notes).toEqual([
      "The interest-only schedule stays at the £100,000 recorded in January 2026.",
    ]);
    expect(JSON.stringify(working)).not.toContain("epayment");
  });

  it("reads an unsaved repayment type as interest-only on a buy to let mortgage", () => {
    const h = history({
      accounts: [{ ...MORTGAGE, repaymentType: null, accountSubtype: "btl_mortgage" }],
    });
    expect(h.reconciliation.schedule?.kind).toBe("interest-only");
  });

  it("reads an unsaved repayment type as interest-only on a mortgage named buy to let", () => {
    const h = history({ accounts: [{ ...MORTGAGE, repaymentType: null, name: "BTL flat" }] });
    expect(h.reconciliation.schedule?.kind).toBe("interest-only");
  });

  it("keeps a saved repayment type on a buy to let mortgage", () => {
    const h = history({
      accounts: [{ ...MORTGAGE, repaymentType: "repayment", accountSubtype: "btl_mortgage" }],
    });
    expect(h.reconciliation.schedule?.kind).toBe("repayment");
  });

  it("reads an unsaved repayment type as repayment on a residential mortgage", () => {
    const h = history({
      accounts: [{ ...MORTGAGE, repaymentType: null, name: "Home loan" }],
    });
    expect(h.reconciliation.schedule?.kind).toBe("repayment");
  });

  it.each([
    [{ interestRate: null }, ["rate"]],
    [{ interestRate: 0 }, ["rate"]],
    [{ interestRate: "" }, ["rate"]],
    [{ monthlyContribution: null }, ["payment"]],
    [{ monthlyContribution: 0 }, ["payment"]],
    [{ monthlyContribution: "abc" }, ["payment"]],
    [{ interestRate: -1, monthlyContribution: -5 }, ["rate", "payment"]],
  ])("names what is missing and makes no schedule: %o", (over, missing) => {
    const h = history({ accounts: [{ ...MORTGAGE, ...over }] });
    expect(h.reconciliation.missing).toEqual(missing);
    expect(h.reconciliation.schedule).toBeNull();
    expect(h.reconciliation.working).toBeNull();
    expect(h.reconciliation.latest).toBeNull();
    expect(h.reconciliation.rows.map((r) => [r.schedule, r.difference])).toEqual([
      [null, null],
      [null, null],
      [null, null],
      [null, null],
    ]);
    // The recorded balances still show.
    expect(h.reconciliation.rows.map((r) => r.balance)).toEqual([100_000, 99_400, 99_400, 98_600]);
  });

  it("keeps the last of two rows for one month", () => {
    const h = history({ details: [...DETAILS, row("m1", 2026, 2, -99_450)] });
    // 99,450 - 99,500 = -50
    expect(h.reconciliation.rows[1]?.difference).toBe(-50);
  });
});

describe("selectMortgageHistory: when it shows", () => {
  it("needs two recorded months", () => {
    const one = DETAILS.filter((d) => d.accountId !== "m1" || d.month === 1);
    expect(selectMortgageHistory(input({ details: one }))).toBeNull();
    const two = DETAILS.filter((d) => d.accountId !== "m1" || d.month !== 4);
    expect(selectMortgageHistory(input({ details: two }))?.recordedMonths).toBe(2);
  });

  it("skips rows that cannot be read", () => {
    const bad = [
      row("m1", 2026, 1, -100_000),
      row("m1", 2026, 13, 1),
      row("m1", 2026, 0, 1),
      row("m1", 2026.5, 2, 1),
      row("m1", 2026, 2.5, 1),
      row("m1", 2026, 3, "x"),
      row("m1", 2026, 4, ""),
      { accountId: null, year: 2026, month: 5, value: 1 },
    ];
    expect(selectMortgageHistory(input({ details: bad }))).toBeNull();
  });

  it("returns null with no mortgage id, an unknown id, a non-mortgage or a bad month", () => {
    expect(selectMortgageHistory(input({ mortgageId: null }))).toBeNull();
    expect(selectMortgageHistory(input({ mortgageId: "nope" }))).toBeNull();
    expect(selectMortgageHistory(input({ mortgageId: "s1" }))).toBeNull();
    expect(selectMortgageHistory(input({ currentMonth: "2026-4" }))).toBeNull();
  });

  it("matches the mortgage id whatever its case", () => {
    expect(selectMortgageHistory(input({ mortgageId: "M1" }))?.firstMonth).toBe("2026-01");
  });
});

describe("selectMortgageHistory: equity", () => {
  it("takes the linked property's value less the balance, with carried and saved values marked", () => {
    const equity = history().equity;
    // Jan: 300,000 (carried from December) - 100,000 = 200,000
    // Feb: 300,000 (carried) - 99,400 = 200,600
    // Mar: 310,000 - 99,400 (carried) = 210,600
    // Apr: 312,000 (saved, nothing recorded in April) - 98,600 = 213,400
    expect(equity?.rows).toEqual([
      {
        month: "2026-01",
        propertyValue: 300_000,
        propertySource: "carried",
        balance: 100_000,
        balanceSource: "recorded",
        equity: 200_000,
      },
      {
        month: "2026-02",
        propertyValue: 300_000,
        propertySource: "carried",
        balance: 99_400,
        balanceSource: "recorded",
        equity: 200_600,
      },
      {
        month: "2026-03",
        propertyValue: 310_000,
        propertySource: "recorded",
        balance: 99_400,
        balanceSource: "carried",
        equity: 210_600,
      },
      {
        month: "2026-04",
        propertyValue: 312_000,
        propertySource: "saved",
        balance: 98_600,
        balanceSource: "recorded",
        equity: 213_400,
      },
    ]);
    expect(equity?.joint).toBe(false);
    expect(equity?.working).toEqual({
      kind: "sum",
      figureLabel: "equity",
      parts: [
        { labelKey: "property", label: "Property value in April 2026", sign: "+", amount: 312_000 },
        {
          labelKey: "mortgage",
          label: "Mortgage balance in April 2026",
          sign: "-",
          amount: 98_600,
        },
      ],
      total: 213_400,
      notes: ["This month uses saved balances where none is recorded yet."],
    });
  });

  it("says when the latest month carries a value, and has no notes when all is recorded", () => {
    const carried = history({ accounts: [MORTGAGE, { ...PROPERTY, balance: null }] }).equity;
    expect(carried?.latest.propertySource).toBe("carried");
    expect(carried?.working.notes).toEqual([
      "A month with no recorded balance uses the last one recorded before it.",
    ]);
    const recorded = history({
      accounts: [MORTGAGE, PROPERTY],
      details: [...DETAILS, row("p1", 2026, 4, 315_000)],
    }).equity;
    expect(recorded?.working.notes).toBeUndefined();
    // 315,000 - 98,600 = 216,400
    expect(recorded?.latest.equity).toBe(216_400);
  });

  it("starts where the property's first value is known", () => {
    const later = DETAILS.filter((d) => d.accountId !== "p1").concat(row("p1", 2026, 2, 305_000));
    const equity = history({
      details: later,
      accounts: [MORTGAGE, { ...PROPERTY, balance: null }],
    }).equity;
    expect(equity?.rows.map((r) => r.month)).toEqual(["2026-02", "2026-03", "2026-04"]);
  });

  it("counts joint accounts at the user's share", () => {
    const equity = history({
      accounts: [{ ...MORTGAGE, ownership: "joint", sharePercent: 50 }, PROPERTY],
    }).equity;
    // Apr: 312,000 at 100% less 98,600 at 50% (49,300) = 262,700
    expect(equity?.latest.balance).toBe(49_300);
    expect(equity?.latest.equity).toBe(262_700);
    expect(equity?.joint).toBe(true);
    expect(equity?.working.notes).toContain("Joint accounts count at your share, as in net worth.");
    const jointHome = history({
      accounts: [MORTGAGE, { ...PROPERTY, ownership: "joint", sharePercent: 40 }],
    }).equity;
    // 312,000 at 40% = 124,800, less 98,600 = 26,200
    expect(jointHome?.latest.propertyValue).toBe(124_800);
    expect(jointHome?.latest.equity).toBe(26_200);
    expect(jointHome?.joint).toBe(true);
  });

  it("rounds each part to whole pounds first, so equity is the rounded parts' difference", () => {
    const equity = history({
      accounts: [MORTGAGE, PROPERTY],
      details: [...DETAILS, row("p1", 2026, 4, 312_000.5), row("m1", 2026, 4, -98_600.49)],
    }).equity;
    // Property 312,000.50 rounds to 312,001; balance 98,600.49 rounds to 98,600;
    // 312,001 - 98,600 = 213,401 (unrounded, 213,400.01 would show as £213,400 and disagree).
    expect(equity?.latest.propertyValue).toBe(312_001);
    expect(equity?.latest.balance).toBe(98_600);
    expect(equity?.latest.equity).toBe(213_401);
    expect(equity?.working.total).toBe(213_401);
  });

  it("rounds a joint share to whole pounds before taking the difference", () => {
    const equity = history({
      accounts: [
        { ...MORTGAGE, ownership: "joint", sharePercent: 33 },
        { ...PROPERTY, ownership: "joint", sharePercent: 33 },
      ],
    }).equity;
    // Property 312,000 x 33% = 102,960; balance 98,600 x 33% = 32,538;
    // 102,960 - 32,538 = 70,422.
    expect(equity?.latest.propertyValue).toBe(102_960);
    expect(equity?.latest.balance).toBe(32_538);
    expect(equity?.latest.equity).toBe(70_422);
    const halves = history({
      accounts: [
        { ...MORTGAGE, ownership: "joint", sharePercent: 50 },
        { ...PROPERTY, ownership: "joint", sharePercent: 50 },
      ],
      details: [...DETAILS, row("p1", 2026, 4, 300_001), row("m1", 2026, 4, -100_001)],
    }).equity;
    // Property 300,001 / 2 = 150,000.5, rounds to 150,001; balance 100,001 / 2 = 50,000.5,
    // rounds to 50,001; 150,001 - 50,001 = 100,000.
    expect(halves?.latest.propertyValue).toBe(150_001);
    expect(halves?.latest.balance).toBe(50_001);
    expect(halves?.latest.equity).toBe(100_000);
  });

  it("shows negative equity as it is", () => {
    const equity = history({
      accounts: [MORTGAGE, { ...PROPERTY, balance: 90_000 }],
    }).equity;
    // 90,000 - 98,600 = -8,600
    expect(equity?.latest.equity).toBe(-8600);
  });

  it("has no equity with no link, a link to a non-property or a property with no value", () => {
    expect(
      history({ accounts: [{ ...MORTGAGE, linkedAccountId: null }, PROPERTY] }).equity,
    ).toBeNull();
    expect(
      history({ accounts: [{ ...MORTGAGE, linkedAccountId: "s1" }, SAVER] }).equity,
    ).toBeNull();
    expect(
      history({
        accounts: [MORTGAGE, { ...PROPERTY, balance: null }],
        details: DETAILS.filter((d) => d.accountId !== "p1"),
      }).equity,
    ).toBeNull();
    expect(
      history({
        accounts: [MORTGAGE, { ...PROPERTY, balance: 0 }],
        details: DETAILS.filter((d) => d.accountId !== "p1"),
      }).equity,
    ).toBeNull();
  });

  it("uses the latest value before the first month, whatever order the rows come in", () => {
    const equity = history({
      accounts: [MORTGAGE, { ...PROPERTY, balance: null }],
      details: [...DETAILS, row("p1", 2025, 11, 290_000)],
    }).equity;
    // January carries December's 300,000, not November's 290,000: 300,000 - 100,000 = 200,000
    expect(equity?.rows[0]?.equity).toBe(200_000);
  });

  it("reads the linked property, not another one", () => {
    const other = { id: "p0", type: "Property", balance: 500_000 };
    const equity = history({ accounts: [MORTGAGE, other, PROPERTY] }).equity;
    // 312,000 - 98,600 = 213,400
    expect(equity?.latest.equity).toBe(213_400);
  });

  it("finds the linked property whatever the id's case", () => {
    expect(
      history({ accounts: [{ ...MORTGAGE, linkedAccountId: "P1" }, PROPERTY] }).equity?.latest
        .equity,
    ).toBe(213_400);
  });
});

const savingsWith = (heldBefore: boolean) =>
  history({
    accounts: [MORTGAGE, CURRENT, { ...SAVER, heldBefore }],
    details: [
      row("m1", 2026, 1, -100_000),
      row("m1", 2026, 4, -98_600),
      row("c1", 2026, 1, 2000),
      row("s1", 2026, 3, 50_000),
      row("s1", 2026, 4, 51_000),
    ],
  }).savings?.rows.slice(0, 3);

describe("selectMortgageHistory: savings against the mortgage", () => {
  it("adds current, savings and investment balances, each at least 0, and leaves pensions out", () => {
    const savings = history().savings;
    // Jan: 2,000 + 50,000 = 52,000 against 100,000
    // Feb: 2,000 + 50,000 (both carried) = 52,000 against 99,400
    // Mar: 2,000 (carried) + 101,000 = 103,000 against 99,400 (carried): at or above
    // Apr: 0 (overdrawn -500 counts as 0) + 101,000 (carried) + 1,000 (ISA saved) = 102,000
    //      against 98,600: at or above
    expect(savings?.rows.map((r) => [r.month, r.savings, r.balance, r.atOrAbove])).toEqual([
      ["2026-01", 52_000, 100_000, false],
      ["2026-02", 52_000, 99_400, false],
      ["2026-03", 103_000, 99_400, true],
      ["2026-04", 102_000, 98_600, true],
    ]);
    // January: the ISA has no value until April's saved balance, so not every balance is
    // recorded; February to April carry or save at least one.
    expect(savings?.rows.map((r) => r.savingsCarried)).toEqual([true, true, true, true]);
    expect(savings?.rows.map((r) => r.allRecorded)).toEqual([false, false, false, false]);
    // March is the first month at or above, on carried figures (the current account and the
    // mortgage carry February's), so it is not the crossover; no month is all recorded.
    expect(savings?.firstReached?.month).toBe("2026-03");
    expect(savings?.crossover).toBeNull();
    expect(savings?.joint).toBe(false);
  });

  it("counts savings held before they were added in the months before their first balance", () => {
    // Already had: 2,000 + 50,000 from January. New money: 2,000 until March.
    expect(savingsWith(true)?.map((r) => r.savings)).toEqual([52_000, 52_000, 52_000]);
    expect(savingsWith(false)?.map((r) => r.savings)).toEqual([2000, 2000, 52_000]);
    // Not a recorded balance either way.
    expect(savingsWith(true)?.[0]?.savingsCarried).toBe(true);
  });

  it("counts the crossover only in a month where the mortgage and every savings account are recorded", () => {
    const savings = history({
      accounts: [MORTGAGE, CURRENT, SAVER],
      details: [
        row("m1", 2026, 1, -100_000),
        row("m1", 2026, 2, -99_400),
        row("m1", 2026, 3, -99_000),
        row("m1", 2026, 4, -98_600),
        row("c1", 2026, 1, 2000),
        row("c1", 2026, 3, 1000),
        row("c1", 2026, 4, 500),
        row("s1", 2026, 1, 50_000),
        // February: 2,000 (carried) + 98,000 = 100,000 against 99,400, at or above but the
        // current account is carried.
        row("s1", 2026, 2, 98_000),
        // March: 1,000 + 97,000 = 98,000 against 99,000, below, all recorded.
        row("s1", 2026, 3, 97_000),
        // April: 500 + 98,100 = 98,600 against 98,600, equal, all recorded.
        row("s1", 2026, 4, 98_100),
      ],
    }).savings;
    expect(savings?.rows.map((r) => [r.savings, r.balance, r.atOrAbove, r.allRecorded])).toEqual([
      [52_000, 100_000, false, true],
      [100_000, 99_400, true, false],
      [98_000, 99_000, false, true],
      [98_600, 98_600, true, true],
    ]);
    expect(savings?.firstReached?.month).toBe("2026-02");
    expect(savings?.crossover?.month).toBe("2026-04");
  });

  it("does not count a month whose mortgage balance is carried", () => {
    const savings = history({
      accounts: [MORTGAGE, SAVER],
      details: [
        row("m1", 2026, 1, -100_000),
        row("m1", 2026, 3, -99_000),
        row("s1", 2026, 1, 50_000),
        // February: 100,000 against 100,000 carried from January: reached, not all recorded.
        row("s1", 2026, 2, 100_000),
        // March: 100,000 against 99,000, both recorded.
        row("s1", 2026, 3, 100_000),
      ],
      currentMonth: "2026-03",
    }).savings;
    expect(savings?.rows.map((r) => [r.month, r.atOrAbove, r.allRecorded])).toEqual([
      ["2026-01", false, true],
      ["2026-02", true, false],
      ["2026-03", true, true],
    ]);
    expect(savings?.firstReached?.month).toBe("2026-02");
    expect(savings?.crossover?.month).toBe("2026-03");
  });

  it("works out the latest month by kind of account", () => {
    expect(history().savings?.working).toEqual({
      kind: "sum",
      figureLabel: "savings in April 2026",
      parts: [
        { labelKey: "cash", label: "Current accounts", sign: "+", amount: 0 },
        { labelKey: "savings", label: "Savings accounts", sign: "+", amount: 101_000 },
        { labelKey: "investments", label: "Investments", sign: "+", amount: 1000 },
      ],
      total: 102_000,
      notes: [
        "Current, savings and investment accounts count. Pensions do not.",
        "This month uses saved balances where none is recorded yet.",
      ],
    });
  });

  it("counts savings equal to the balance as reached", () => {
    const savings = history({
      accounts: [MORTGAGE, SAVER],
      details: [...DETAILS.filter((d) => d.accountId === "m1"), row("s1", 2026, 2, 99_400)],
    }).savings;
    // Feb: 99,400 against 99,400, both recorded. Jan has no savings value yet: 0 against
    // 100,000, and not all recorded.
    expect(savings?.rows.map((r) => [r.savings, r.atOrAbove, r.allRecorded])).toEqual([
      [0, false, false],
      [99_400, true, true],
      [99_400, true, false],
      [101_000, true, false],
    ]);
    expect(savings?.crossover?.month).toBe("2026-02");
    expect(savings?.firstReached?.month).toBe("2026-02");
  });

  it("has no crossover when savings stay below the balance", () => {
    const savings = history({ accounts: [MORTGAGE, CURRENT] }).savings;
    // Jan to Mar: 2,000; Apr: -500 counts as 0.
    expect(savings?.rows.map((r) => r.savings)).toEqual([2000, 2000, 2000, 0]);
    expect(savings?.crossover).toBeNull();
    expect(savings?.firstReached).toBeNull();
    const working = savings?.working;
    expect(working?.kind === "sum" ? working.parts.map((p) => p.labelKey) : null).toEqual(["cash"]);
    // April is recorded for the current account and the mortgage.
    expect(savings?.working.notes).toEqual([
      "Current, savings and investment accounts count. Pensions do not.",
    ]);
  });

  it("says when the latest month carries a value", () => {
    const savings = history({ accounts: [MORTGAGE, { ...SAVER, balance: null }] }).savings;
    expect(savings?.working.notes).toEqual([
      "Current, savings and investment accounts count. Pensions do not.",
      "A month with no recorded balance uses the last one recorded before it.",
    ]);
  });

  it("counts joint accounts at the user's share", () => {
    const savings = history({
      accounts: [
        { ...MORTGAGE, ownership: "joint", sharePercent: 50 },
        { ...SAVER, ownership: "joint", sharePercent: 30 },
      ],
    }).savings;
    // Apr: 101,000 at 30% = 30,300 against 98,600 at 50% = 49,300
    expect(savings?.latest.savings).toBe(30_300);
    expect(savings?.latest.balance).toBe(49_300);
    expect(savings?.joint).toBe(true);
    expect(savings?.working.notes).toContain(
      "Joint accounts count at your share, as in net worth.",
    );
    const jointSaverOnly = history({
      accounts: [MORTGAGE, { ...SAVER, ownership: "joint", sharePercent: 30 }],
    }).savings;
    expect(jointSaverOnly?.joint).toBe(true);
  });

  it("marks the view joint when any one account counted is joint", () => {
    const savings = history({
      accounts: [MORTGAGE, CURRENT, { ...SAVER, ownership: "joint", sharePercent: 30 }],
    }).savings;
    expect(savings?.joint).toBe(true);
  });

  it("counts a joint ISA in full, as an ISA is never joint", () => {
    const savings = history({
      accounts: [MORTGAGE, { ...ISA, ownership: "joint", sharePercent: 50 }],
    }).savings;
    // The ISA's saved 1,000 in April counts whole.
    expect(savings?.latest.savings).toBe(1000);
    expect(savings?.joint).toBe(false);
  });

  it("leaves out an account with no id and one with nothing known", () => {
    const savings = history({
      accounts: [MORTGAGE, SAVER, { type: "Savings", balance: 5000 }, { id: "e1", type: "ISA" }],
    }).savings;
    // April: 101,000 (carried) only.
    expect(savings?.latest.savings).toBe(101_000);
  });

  it("has no savings view with no current, savings or investment values", () => {
    expect(history({ accounts: [MORTGAGE, PENSION] }).savings).toBeNull();
    expect(
      history({
        accounts: [MORTGAGE, { ...SAVER, balance: null }],
        details: DETAILS.filter((d) => d.accountId !== "s1"),
      }).savings,
    ).toBeNull();
  });
});

describe("selectMortgageHistory: whole loan and the user's share", () => {
  it("has no share on a sole mortgage, and every view uses the same balance", () => {
    const h = history();
    expect(h.mortgageSharePercent).toBeNull();
    // April: 98,600 recorded, the whole loan, in all three views.
    expect(h.reconciliation.rows.at(-1)?.balance).toBe(98_600);
    expect(h.equity?.latest.balance).toBe(98_600);
    expect(h.savings?.latest.balance).toBe(98_600);
  });

  it("gives the share of a joint mortgage: the schedule is the whole loan, equity and savings the share", () => {
    const h = history({
      accounts: [{ ...MORTGAGE, ownership: "joint", sharePercent: 40 }, PROPERTY, SAVER],
    });
    expect(h.mortgageSharePercent).toBe(40);
    // April: whole loan 98,600; at 40%, 39,440.
    expect(h.reconciliation.rows.at(-1)?.balance).toBe(98_600);
    expect(h.equity?.latest.balance).toBe(39_440);
    expect(h.savings?.latest.balance).toBe(39_440);
  });

  it("takes a joint mortgage with no share saved as half", () => {
    const h = history({ accounts: [{ ...MORTGAGE, ownership: "joint" }, PROPERTY] });
    expect(h.mortgageSharePercent).toBe(50);
    // 98,600 / 2 = 49,300
    expect(h.equity?.latest.balance).toBe(49_300);
  });
});

describe("mortgageHistoryMonthName", () => {
  it("names the month and year, and leaves a bad key as it is", () => {
    expect(mortgageHistoryMonthName("2026-09")).toBe("September 2026");
    expect(mortgageHistoryMonthName("2025-12")).toBe("December 2025");
    expect(mortgageHistoryMonthName("2026-13")).toBe("2026-13");
    expect(mortgageHistoryMonthName("2026-09x")).toBe("2026-09x");
    expect(mortgageHistoryMonthName("x2026-09")).toBe("x2026-09");
  });
});
