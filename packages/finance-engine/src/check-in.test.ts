import { describe, expect, it } from "vite-plus/test";
import {
  addCheckInMonths,
  answerValue,
  buildCheckInRows,
  buildCheckInSteps,
  buildCheckInSummary,
  buildSnapshotPayload,
  CHECK_IN_TYPE_ORDER,
  calculateCheckInBalance,
  checkInHistoryFor,
  checkInPayload,
  compareCheckInMonths,
  doneKind,
  hasSource,
  isCheckInMonth,
  restAnswer,
  resumeIndex,
  selectCheckInPartDone,
  selectRecordedNetWorthSeries,
  holdPendingMonth,
  selectSavedNetWorthSeries,
  statementPromptFor,
  stepFigure,
  toSnapshotRows,
  withoutSource,
} from "./check-in.js";
import type { AccountDetailInput, CheckInAccountInput } from "./check-in.js";
import { DEFAULT_NET_WORTH_BASIS } from "./net-worth-basis.js";
import { selectNetWorthChange } from "./net-worth-change.js";
import { PortfolioSnapshot } from "./portfolio.js";

/** The value, or a clear test failure when it is missing. */
function defined<T>(value: T | null | undefined): T {
  if (value === undefined || value === null) {
    throw new Error(`expected a value, got ${String(value)}`);
  }
  return value;
}

const MONTH = "2026-11";

const accounts: Array<CheckInAccountInput> = [
  {
    id: "M",
    name: "Residential mortgage",
    type: "Mortgage",
    balance: -186_000,
    interestRate: 4.5,
    monthlyContribution: 1250,
  },
  { id: "P", name: "Workplace pension", type: "Pension", balance: 96_000 },
  { id: "C", name: "Current account", type: "Current", balance: 3400 },
  { id: "S", name: "Student loan", type: "Student Loan", balance: -38_500 },
  { id: "L", name: "Car loan", type: "Loan", balance: -8400, interestRate: 7.9 },
  { id: "V", name: "Easy access savings", type: "Saving", balance: 7600 },
];

/** The mortgage with its saved balance equal to October's record, so a figure is calculated. */
const synced: Array<CheckInAccountInput> = accounts.map((a) =>
  a.id === "M" ? { ...a, balance: -186_550 } : a,
);
const syncedMortgage = defined(synced[0]);

const row = (
  accountId: string,
  month: number,
  value: number,
  source = "manual",
): AccountDetailInput => ({
  accountId: accountId.toLowerCase(),
  year: 2026,
  month,
  value,
  source,
});

const details: Array<AccountDetailInput> = [
  row("M", 10, -186_550),
  row("P", 10, 95_100),
  row("C", 10, 3360),
  row("S", 10, -38_400),
  row("L", 10, -8610),
  row("V", 10, 7380),
];

describe("month keys", () => {
  it("recognises, moves and compares months across a year end", () => {
    expect(isCheckInMonth("2026-11")).toBe(true);
    expect(isCheckInMonth("2026-13")).toBe(false);
    expect(addCheckInMonths("2026-12", 1)).toBe("2027-01");
    expect(addCheckInMonths("2026-01", -1)).toBe("2025-12");
    expect(compareCheckInMonths("2025-12", "2026-01")).toBeLessThan(0);
    expect(compareCheckInMonths("2026-01", "2026-01")).toBe(0);
    expect(() => addCheckInMonths("nope", 1)).toThrow();
  });
});

const figureAccount = (n: number): CheckInAccountInput => ({
  id: `a${n}`,
  name: `Account ${n}`,
  type: "Current",
  balance: 100,
});
const FIGURE_ACCOUNTS = Array.from({ length: 22 }, (_, i) => figureAccount(i + 1));
const figure = (accountId: string, month: number, value: number, source = "manual") => ({
  accountId,
  year: 2026,
  month,
  value,
  source,
});
const monthRows = (month: number, count: number, source?: string) =>
  FIGURE_ACCOUNTS.slice(0, count).map((a) => figure(String(a.id), month, 100, source));
/** Each month's net worth and whether it is held as not recorded, for December 2026. */
const held = (
  heldAccounts: ReadonlyArray<CheckInAccountInput>,
  heldDetails: ReadonlyArray<AccountDetailInput>,
  checkedIn = false,
) =>
  holdPendingMonth(
    selectSavedNetWorthSeries(heldAccounts, heldDetails, "2026-12", DEFAULT_NET_WORTH_BASIS),
    { accounts: heldAccounts, details: heldDetails, currentMonth: "2026-12", checkedIn },
  ).map((p) => [p.month, p.netWorth, p.allCarried]);
const decemberHeld = (...args: Parameters<typeof held>) => held(...args).at(-1)?.[2];

describe("holdPendingMonth: this month is recorded once checked in or every account has a figure", () => {
  const a1 = figureAccount(1);
  const a2 = figureAccount(2);

  it("counts 22 of 22 accounts as recorded and 21 of 22 as not, figures unchanged", () => {
    const november = monthRows(11, 22);
    // 22 accounts of 100 each: 2,200 in both months.
    expect(held(FIGURE_ACCOUNTS, [...november, ...monthRows(12, 22)])).toEqual([
      ["2026-11", 2200, false],
      ["2026-12", 2200, false],
    ]);
    expect(held(FIGURE_ACCOUNTS, [...november, ...monthRows(12, 21)])).toEqual([
      ["2026-11", 2200, false],
      ["2026-12", 2200, true],
    ]);
  });

  it("counts a finished check-in whatever is missing", () => {
    expect(decemberHeld(FIGURE_ACCOUNTS, [...monthRows(11, 22), ...monthRows(12, 1)], true)).toBe(
      false,
    );
  });

  it("does not count one edited balance, or a month with no figure at all", () => {
    expect(decemberHeld(FIGURE_ACCOUNTS, [...monthRows(11, 22), ...monthRows(12, 1)])).toBe(true);
    expect(decemberHeld(FIGURE_ACCOUNTS, monthRows(11, 22))).toBe(true);
  });

  it("leaves a first month recorded when no earlier month is", () => {
    expect(held(FIGURE_ACCOUNTS, monthRows(12, 1)).map((p) => p[2])).toEqual([false]);
  });

  it("does not wait for an account that is and was at zero, but does for one that had money", () => {
    const zero = { ...a2, balance: 0 };
    const rows = [figure("a1", 11, 100), figure("a1", 12, 100)];
    expect(decemberHeld([a1, zero], [...rows, figure("a2", 11, 0)])).toBe(false);
    expect(decemberHeld([a1, zero], [...rows, figure("a2", 10, 0), figure("a2", 11, 50)])).toBe(
      true,
    );
    expect(decemberHeld([a1, a2], [...rows, figure("a2", 11, 0)])).toBe(true);
  });

  it("reads the last figure by date, whatever order the rows come in", () => {
    const zero = { ...a2, balance: 0 };
    const rows = [figure("a1", 11, 100), figure("a1", 12, 100)];
    expect(decemberHeld([a1, zero], [...rows, figure("a2", 11, 0), figure("a2", 10, 50)])).toBe(
      false,
    );
  });

  it("waits for an account whose balance was never set", () => {
    const unset = { ...a2, balance: null };
    expect(decemberHeld([a1, unset], [figure("a1", 11, 100), figure("a1", 12, 100)])).toBe(true);
  });

  it("counts figures from a bank, an import and adding the account", () => {
    const november = monthRows(11, 22);
    for (const source of ["connected", "agent", "backfill"]) {
      expect(decemberHeld(FIGURE_ACCOUNTS, [...november, ...monthRows(12, 22, source)])).toBe(
        false,
      );
    }
  });

  it("leaves closed accounts out", () => {
    const closed = { ...a2, closedOn: "2026-11-20" };
    const rows = [figure("a1", 11, 100), figure("a2", 10, 100), figure("a1", 12, 100)];
    expect(decemberHeld([a1, closed], rows)).toBe(false);
    expect(decemberHeld([a1, a2], rows)).toBe(true);
    // Only the closed account has a figure this month: nothing open is recorded.
    const closedNow = { ...a1, closedOn: "2026-12-10" };
    expect(decemberHeld([closedNow], [figure("a1", 11, 100), figure("a1", 12, 0)])).toBe(true);
  });

  it("counts an account added this month through the figure it was added with", () => {
    const rows = [figure("a1", 11, 100), figure("a1", 12, 100)];
    expect(decemberHeld([a1, a2], [...rows, figure("a2", 12, 100, "backfill")])).toBe(false);
    expect(decemberHeld([a1, a2], rows)).toBe(true);
    expect(decemberHeld([a1, a2], [figure("a1", 11, 100), figure("a2", 12, 100, "backfill")])).toBe(
      true,
    );
  });

  it("matches ids in either case and either field, and skips a row with no usable value", () => {
    const upper = { ...a1, id: "A1" };
    const november = figure("a1", 11, 100);
    expect(
      decemberHeld([upper], [november, { account_id: "a1", year: "2026", month: "12", value: 9 }]),
    ).toBe(false);
    expect(
      decemberHeld([upper], [november, { accountId: "a1", year: 2026, month: 12, value: "" }]),
    ).toBe(true);
  });
});

describe("history rows", () => {
  it("lower-cases ids, drops rows without one and reads either id field", () => {
    expect(
      toSnapshotRows([
        { account_id: "ABC", year: 2026, month: 10, value: "12.5" },
        { accountId: "", year: 2026, month: 10, value: 1 },
      ]),
    ).toEqual([{ accountId: "abc", year: 2026, month: 10, value: "12.5" }]);
  });

  it("gives one account's valid months oldest first", () => {
    const rows = checkInHistoryFor("M", [
      row("M", 10, -1),
      row("M", 4, -2, "onboarding"),
      { accountId: "m", year: 2026, month: 13, value: 5 },
      row("C", 9, 3),
    ]);
    expect(rows).toEqual([
      { month: "2026-04", value: -2, source: "onboarding" },
      { month: "2026-10", value: -1, source: "manual" },
    ]);
  });
});

describe("buildCheckInSteps", () => {
  const steps = buildCheckInSteps(accounts, details, MONTH);
  const byId = (id: string) => steps.find((s) => s.accountId === id);

  it("leaves a step open when this month holds only the balance an account was added with (slice 4, CH-3)", () => {
    // Account created this month at 500: its first row has source "backfill". A typed answer
    // ("manual") this month is a check-in answer and closes the step.
    const added = [{ id: "N", name: "New saver", type: "Saving", balance: 500 }];
    const asAdded = buildCheckInSteps(
      added,
      [{ accountId: "N", year: 2026, month: 11, value: 500, source: "backfill" }],
      MONTH,
    );
    expect(asAdded[0]?.recorded).toBeNull();
    const answered = buildCheckInSteps(
      added,
      [{ accountId: "N", year: 2026, month: 11, value: 500, source: "manual" }],
      MONTH,
    );
    expect(answered[0]?.recorded).toEqual({ value: 500, source: "manual" });
  });

  it("orders day-to-day money first and slow-moving balances last", () => {
    expect(steps.map((s) => s.name)).toEqual([
      "Current account",
      "Easy access savings",
      "Car loan",
      "Workplace pension",
      "Residential mortgage",
      "Student loan",
    ]);
    expect(CHECK_IN_TYPE_ORDER[0]).toBe("Current");
  });

  it("skips connected accounts and puts unknown types last in saved order", () => {
    const s = buildCheckInSteps(
      [
        { id: "X", name: "Odd one", type: "Mystery" },
        { id: "B", name: "Bank", type: "Current", connectionId: "c1" },
        { id: "C", name: "Cash", type: "Current" },
      ],
      [],
      MONTH,
    );
    expect(s.map((x) => x.accountId)).toEqual(["c", "x"]);
  });

  it("shows the saved balance with debts as the positive amount owed, and the last recorded month", () => {
    expect(byId("m")).toMatchObject({
      lastValue: 186_000,
      lastMonth: "2026-10",
      isLiability: true,
    });
  });

  it("calculates a mortgage from the latest recorded figure when the saved balance matches it", () => {
    // 186,550 + 4.5%/12 interest (699.56) - 1,250 = 185,999.56.
    const m = buildCheckInSteps(synced, details, MONTH).find((x) => x.accountId === "m");
    expect(m?.calculated).toEqual({
      value: 185_999.56,
      baseValue: 186_550,
      baseMonth: "2026-10",
      interestRate: 4.5,
      monthlyPayment: 1250,
    });
  });

  it("does not guess: a loan with no payment, and a student loan, have no calculated figure", () => {
    expect(byId("l")?.calculated).toBeNull();
    expect(byId("s")?.calculated).toBeNull();
    expect(byId("s")).toMatchObject({ isLiability: true, lastValue: 38_500 });
  });

  it("calculates across a missed month from the latest recorded figure", () => {
    const [m] = buildCheckInSteps(
      [{ ...defined(accounts[0]), balance: -187_100 }],
      [row("M", 9, -187_100)],
      MONTH,
    );
    expect(m?.calculated?.baseMonth).toBe("2026-09");
    expect(m?.calculated?.value).toBe(186_001.19);
  });
});

describe("ruling (b): no calculated figure once the saved balance has moved on", () => {
  const loan: CheckInAccountInput = {
    id: "L",
    name: "Car loan",
    type: "Loan",
    balance: -8610,
    interestRate: 7.9,
    monthlyContribution: 265,
  };

  it("offers a calculated figure when the saved balance equals the latest record", () => {
    const [step] = buildCheckInSteps([loan], [row("L", 10, -8610)], MONTH);
    expect(step?.calculated?.baseValue).toBe(8610);
    expect(
      calculateCheckInBalance({
        type: "Loan",
        interestRate: 7.9,
        monthlyPayment: 265,
        base: { value: -8610, month: "2026-10" },
        month: MONTH,
        savedBalance: "-8610.00",
      }),
    ).not.toBeNull();
  });

  it("offers none when the saved balance differs, and No change keeps the saved balance", () => {
    const edited = { ...loan, balance: -8400 };
    const [step] = buildCheckInSteps([edited], [row("L", 10, -8610)], MONTH);
    expect(step?.calculated).toBeNull();
    expect(step?.lastValue).toBe(8400);
    expect(
      calculateCheckInBalance({
        type: "Loan",
        interestRate: 7.9,
        monthlyPayment: 265,
        base: { value: -8610, month: "2026-10" },
        month: MONTH,
        savedBalance: -8400,
      }),
    ).toBeNull();
  });

  it("No change to the rest saves the saved balance as confirmed, never an older calculated figure", () => {
    const edited = { ...loan, balance: -8400 };
    const [step] = buildCheckInSteps([edited], [row("L", 10, -8610)], MONTH);
    expect(restAnswer(defined(step))).toEqual({ kind: "noChange" });
    expect(answerValue(defined(step), restAnswer(defined(step)))).toEqual({
      accountId: "l",
      value: 8400,
      source: "confirmed",
    });
  });

  it("offers none with no recorded month yet: the saved balance is what No change confirms", () => {
    const [step] = buildCheckInSteps([loan], [], MONTH);
    expect(step?.calculated).toBeNull();
    expect(step?.lastValue).toBe(8610);
    expect(restAnswer(defined(step))).toEqual({ kind: "noChange" });
  });
});

describe("No change repeats the saved balance", () => {
  it("keeps a seeded pension at its saved figure, not the latest recorded month", () => {
    const pension = { id: "P", name: "Pension", type: "Pension", balance: 9000 };
    const [step] = buildCheckInSteps([pension], [row("P", 10, 8740)], MONTH);
    expect(step).toMatchObject({ lastValue: 9000, lastMonth: "2026-10" });
    expect(answerValue(defined(step), { kind: "noChange" })).toEqual({
      accountId: "p",
      value: 9000,
      source: "confirmed",
    });
  });

  it("falls back to the latest recorded figure before the month with no saved balance", () => {
    const pension = { id: "P", name: "Pension", type: "Pension", balance: null };
    const [step] = buildCheckInSteps(
      [pension],
      [row("P", 9, 8600), row("P", 10, 8740), row("P", 12, 9999)],
      MONTH,
    );
    expect(step).toMatchObject({ lastValue: 8740, lastMonth: "2026-10" });
  });

  it("records nothing with neither a saved balance nor history", () => {
    const [step] = buildCheckInSteps([{ id: "P", name: "Pension", type: "Pension" }], [], MONTH);
    expect(step).toMatchObject({ lastValue: null, lastMonth: null });
    expect(answerValue(defined(step), { kind: "noChange" })).toBeNull();
  });
});

describe("resume", () => {
  it("starts at the first account with nothing recorded this month", () => {
    const resumed = buildCheckInSteps(
      accounts,
      [...details, row("C", 11, 3400), row("V", 11, 7600, "confirmed")],
      MONTH,
    );
    expect(resumeIndex(resumed)).toBe(2);
    expect(resumed[1]?.recorded).toEqual({ value: 7600, source: "confirmed" });
  });

  it("is past the end when every step is recorded", () => {
    const all = buildCheckInSteps([defined(accounts[2])], [row("C", 11, 1)], MONTH);
    expect(resumeIndex(all)).toBe(1);
  });
});

describe("answers and payloads", () => {
  const steps = buildCheckInSteps(accounts, details, MONTH);
  const current = defined(steps[0]);
  const mortgage = defined(
    buildCheckInSteps(synced, details, MONTH).find((s) => s.accountId === "m"),
  );

  it("a typed figure is manual, rounded to pence; No change repeats the saved balance", () => {
    expect(answerValue(current, { kind: "update", value: 3412.505 })).toEqual({
      accountId: "c",
      value: 3412.51,
      source: "manual",
    });
    expect(answerValue(current, { kind: "noChange" })).toEqual({
      accountId: "c",
      value: 3400,
      source: "confirmed",
    });
  });

  it("keeping a calculated figure records it as calculated; typing over it is manual and positive", () => {
    expect(answerValue(mortgage, { kind: "keepCalculated" })).toEqual({
      accountId: "m",
      value: 185_999.56,
      source: "calculated",
    });
    expect(answerValue(mortgage, { kind: "update", value: -185_900 })).toEqual({
      accountId: "m",
      value: 185_900,
      source: "manual",
    });
  });

  it("No change to the rest keeps calculated figures and repeats the others", () => {
    expect(restAnswer(mortgage)).toEqual({ kind: "keepCalculated" });
    expect(restAnswer(current)).toEqual({ kind: "noChange" });
  });

  it("marks the month complete only once every account has a value", () => {
    const one = [defined(answerValue(current, { kind: "noChange" }))];
    expect(checkInPayload(steps, one, new Set(), { withSource: true })).toEqual({
      values: [{ accountId: "c", value: 3400, source: "confirmed" }],
      checkIn: true,
    });
    const all = steps.map((s) => defined(answerValue(s, restAnswer(s))));
    const payload = checkInPayload(steps, all, new Set(), { withSource: false });
    expect(payload.complete).toBe(true);
    expect(payload.values[0]).toEqual({ accountId: "c", value: 3400 });
  });

  it("withoutSource strips every source for an older backend", () => {
    const payload = {
      values: [{ accountId: "c", value: 1, source: "manual" as const }],
      complete: true,
    };
    expect(hasSource(payload)).toBe(true);
    expect(withoutSource(payload)).toEqual({
      values: [{ accountId: "c", value: 1 }],
      complete: true,
    });
    expect(hasSource(withoutSource(payload))).toBe(false);
  });
});

describe("statement prompt", () => {
  it("asks once a fixed rate has ended since the last typed figure", () => {
    const [m] = buildCheckInSteps(
      [{ ...syncedMortgage, fixedRateEndDate: "2026-06-30" }],
      [row("M", 5, -188_000), row("M", 10, -186_550, "calculated")],
      MONTH,
    );
    expect(m?.statementPrompt).toEqual({ kind: "fixedRateEnded", endedMonth: "2026-06" });
  });

  it("asks once a year with no typed figure, and not before", () => {
    expect(buildCheckInSteps([syncedMortgage], details, MONTH)[0]?.statementPrompt).toBeNull();
    const old = buildCheckInSteps(
      [syncedMortgage],
      [{ ...row("M", 10, -190_000), year: 2025 }, row("M", 10, -186_550, "calculated")],
      MONTH,
    )[0];
    expect(old?.statementPrompt).toEqual({ kind: "yearSinceTyped" });
  });

  it("counts an onboarding figure as typed, and a typed figure after the fixed-rate end clears it", () => {
    const rows = [
      { month: "2026-05", value: -1, source: "onboarding" },
      { month: "2026-08", value: -1, source: "manual" },
    ];
    expect(statementPromptFor({ fixedRateEndDate: "2026-06-30" }, rows, MONTH)).toBeNull();
    expect(statementPromptFor({}, [], MONTH)).toEqual({ kind: "yearSinceTyped" });
  });
});

describe("done steps", () => {
  const steps = buildCheckInSteps(
    accounts,
    [...details, row("C", 11, 3400), row("V", 11, 7500), row("M", 11, -185_999.56, "calculated")],
    MONTH,
  );
  const byId = (id: string) => defined(steps.find((s) => s.accountId === id));

  it("an answer from this check-in reads by its source", () => {
    const f = defined(stepFigure(byId("c"), { accountId: "c", value: 3400, source: "manual" }));
    expect(f).toEqual({ value: 3400, source: "manual", fromSession: true });
    expect(doneKind(byId("c"), f)).toBe("updated");
  });

  it("a row recorded this month reads by its source, even when the saved balance now matches it", () => {
    // Saving the month moves the saved balance to the typed figure, so a typed (manual) row equal
    // to `lastValue` is still Updated on reopening.
    expect(byId("c").lastValue).toBe(3400);
    expect(doneKind(byId("c"), defined(stepFigure(byId("c"), null)))).toBe("updated");
    expect(doneKind(byId("v"), defined(stepFigure(byId("v"), null)))).toBe("updated");
    expect(doneKind(byId("m"), defined(stepFigure(byId("m"), null)))).toBe("calculated");
    const confirmed = buildCheckInSteps(accounts, [row("C", 11, 3400, "confirmed")], MONTH);
    const c = defined(confirmed.find((s) => s.accountId === "c"));
    expect(doneKind(c, defined(stepFigure(c, null)))).toBe("noChange");
  });

  it("a recorded row with no known source reads as No change when it repeats the saved balance", () => {
    // No source at all (a row from before sources were stored). A `backfill` row this month is
    // the balance an account was added with, and leaves the step open (see buildCheckInSteps).
    const unknown = (id: string, value: number): AccountDetailInput => ({
      accountId: id.toLowerCase(),
      year: 2026,
      month: 11,
      value,
    });
    const old = buildCheckInSteps(accounts, [unknown("C", 3400), unknown("V", 7500)], MONTH);
    const c = defined(old.find((s) => s.accountId === "c"));
    expect(doneKind(c, defined(stepFigure(c, null)))).toBe("noChange");
    const v = defined(old.find((s) => s.accountId === "v"));
    expect(doneKind(v, defined(stepFigure(v, null)))).toBe("updated");
  });

  it("an open step has no figure", () => {
    expect(stepFigure(byId("p"), null)).toBeNull();
  });
});

describe("the month a step's balance was recorded in", () => {
  const savings: CheckInAccountInput = { id: "V", name: "Savings", type: "Saving", balance: 2500 };
  const lastYear = { ...row("V", 12, 2100), year: 2025 };
  const month = (history: Array<AccountDetailInput>, account = savings) =>
    defined(buildCheckInSteps([account], history, MONTH)[0]).lastMonth;

  it("is the check-in month once the balance was saved in it, by the add form or by hand", () => {
    expect(month([lastYear, row("V", 11, 2500, "backfill")])).toBe("2026-11");
    expect(month([lastYear, row("V", 11, 2500)])).toBe("2026-11");
    expect(month([row("V", 11, 2500, "backfill")])).toBe("2026-11");
  });

  it("is the latest earlier month otherwise, whatever a later month holds", () => {
    expect(month([lastYear])).toBe("2025-12");
    expect(month([lastYear, row("V", 12, 2600)])).toBe("2025-12");
    expect(month([])).toBeNull();
    // No saved balance: the figure shown is the earlier month's.
    expect(month([lastYear, row("V", 11, 2500)], { ...savings, balance: null })).toBe("2025-12");
  });
});

const accountsHeld = (heldBefore: boolean): Array<CheckInAccountInput> => [
  { id: "C", name: "Current account", type: "Current", balance: 11_000 },
  { id: "H", name: "Home", type: "Property", balance: 200_000, heldBefore },
  { id: "M", name: "Mortgage", type: "Mortgage", balance: -70_000, heldBefore },
  { id: "V", name: "Savings", type: "Saving", balance: 10_000, heldBefore },
];

const cashAndPension = (heldBefore: boolean): Array<CheckInAccountInput> => [
  { id: "C", name: "Current account", type: "Current", balance: 1000, heldBefore },
  { id: "P", name: "Pension", type: "Pension", balance: 9000 },
];

describe("summary", () => {
  const steps = buildCheckInSteps(accounts, details, MONTH);
  // The workings below count the pension, so they run with the pension choice on.
  const withPension = { ...DEFAULT_NET_WORTH_BASIS, countPension: true };
  const answer = (id: string, value: number, source: "manual" | "confirmed" | "calculated") => ({
    accountId: id,
    value,
    source,
  });

  it("lists what the user changed and net worth against last month under the basis", () => {
    const answers = {
      c: answer("c", 3500, "manual"),
      v: answer("v", 7600, "confirmed"),
      m: answer("m", 185_999.56, "calculated"),
    };
    const summary = buildCheckInSummary(steps, answers, accounts, details, MONTH, withPension);
    // Savings is a confirmed No change, and the kept calculated mortgage is within £1 of its
    // saved balance (£186,000), so only the typed current account is listed.
    expect(summary.changed.map((c) => [c.name, c.value, c.calculated])).toEqual([
      ["Current account", 3500, false],
    ]);
    expect(summary.previousMonth).toBe("2026-10");
    // Against October: current +140, savings +220, mortgage 550.44 less owed; accounts not yet
    // checked in count at their saved balance (pension +900, car loan 210 less owed): +2,020.44.
    // The student loan is outside this basis. As on Home, each side is in whole pounds first:
    // -87,299.56 is -£87,300 and October is -£89,320, so +£2,020.
    expect(summary.change).toBe(2020);
    expect(summary.netWorth).toBeCloseTo(3500 + 7600 + 96_000 - 185_999.56 - 8400, 2);
  });

  it("never lists a confirmed No change, though net worth still moves against last month", () => {
    // Every answer No change repeats the saved balance, which differs from October's records.
    const answers = Object.fromEntries(
      steps.map((s) => [s.accountId, defined(answerValue(s, { kind: "noChange" }))]),
    );
    const summary = buildCheckInSummary(steps, answers, accounts, details, MONTH, withPension);
    // Nothing the user changed, so nothing is listed; the net worth line still compares with
    // October's records.
    expect(summary.changed).toEqual([]);
    expect(summary.netWorth).toBe(3400 + 7600 + 96_000 - 186_000 - 8400);
    // The saved balances against October: +40, +220, +550, +900, +210.
    expect(summary.change).toBe(1920);
  });

  it("compares a typed figure with the saved balance, not last month's record", () => {
    const renter: Array<CheckInAccountInput> = [
      { id: "C", name: "Current account", type: "Current", balance: 1465 },
      { id: "K", name: "Credit card", type: "Credit Card", balance: -320 },
    ];
    const history = [row("C", 10, 1000), row("K", 10, -300)];
    const s = buildCheckInSteps(renter, history, MONTH);
    const answers = {
      c: answer("c", 1000, "manual"),
      k: answer("k", 300, "manual"),
    };
    const summary = buildCheckInSummary(
      s,
      answers,
      renter,
      history,
      MONTH,
      DEFAULT_NET_WORTH_BASIS,
    );
    // Both typed figures repeat October but differ from the saved balances (£1,465 and £320).
    // Each change carries the saved balance it replaced, debts positive.
    expect(summary.changed.map((c) => [c.accountId, c.previous, c.value])).toEqual([
      ["c", 1465, 1000],
      ["k", 320, 300],
    ]);
    expect(summary.change).toBe(0);
    // Typed at the saved balances instead: nothing changed.
    const same = buildCheckInSummary(
      s,
      { c: answer("c", 1465, "manual"), k: answer("k", 320, "manual") },
      renter,
      history,
      MONTH,
      DEFAULT_NET_WORTH_BASIS,
    );
    expect(same.changed).toEqual([]);
  });

  it("lists a kept calculated figure that moves £1 or more, and a typed figure with no saved balance", () => {
    const history = [row("M", 10, -186_550)];
    const loose: Array<CheckInAccountInput> = [
      { ...defined(accounts[0]), balance: -186_550 },
      { id: "N", name: "New savings", type: "Saving" },
    ];
    const s = buildCheckInSteps(loose, history, MONTH);
    const summary = buildCheckInSummary(
      s,
      { m: answer("m", 185_999.56, "calculated"), n: answer("n", 250, "manual") },
      loose,
      history,
      MONTH,
      DEFAULT_NET_WORTH_BASIS,
    );
    expect(summary.changed.map((c) => [c.accountId, c.calculated])).toEqual([
      ["n", false],
      ["m", true],
    ]);
  });

  it("does not list a figure recorded before the check-in opened", () => {
    const history = [row("C", 10, 3360), row("C", 11, 5000)];
    const s = buildCheckInSteps([defined(accounts[2])], history, MONTH);
    const summary = buildCheckInSummary(
      s,
      {},
      [defined(accounts[2])],
      history,
      MONTH,
      DEFAULT_NET_WORTH_BASIS,
    );
    expect(summary.changed).toEqual([]);
  });

  it("treats a difference under £1 as unchanged", () => {
    const history = [row("M", 10, -186_000)];
    const [m] = buildCheckInSteps([defined(accounts[0])], history, MONTH);
    const summary = buildCheckInSummary(
      [defined(m)],
      { m: answer("m", 185_999.56, "calculated") },
      [defined(accounts[0])],
      history,
      MONTH,
      DEFAULT_NET_WORTH_BASIS,
    );
    expect(summary.changed).toEqual([]);
    const moved = buildCheckInSummary(
      [defined(m)],
      { m: answer("m", 185_998.9, "calculated") },
      [defined(accounts[0])],
      history,
      MONTH,
      DEFAULT_NET_WORTH_BASIS,
    );
    expect(moved.changed.map((c) => c.accountId)).toEqual(["m"]);
  });

  it.each([
    // Already had: £3,360 and the £5,000 in October too, so nothing changed.
    { heldBefore: true, change: 0 },
    // New money: £3,360 in October, £3,360 and £5,000 now.
    { heldBefore: false, change: 5000 },
  ])("counts savings first recorded this month by heldBefore $heldBefore", (expected) => {
    const pair: Array<CheckInAccountInput> = [
      { id: "C", name: "Current account", type: "Current", balance: 3400 },
      {
        id: "V",
        name: "Savings",
        type: "Saving",
        balance: 5000,
        heldBefore: expected.heldBefore,
      },
    ];
    const history = [row("C", 10, 3360)];
    const s = buildCheckInSteps(pair, history, MONTH);
    const summary = buildCheckInSummary(
      s,
      { c: answer("c", 3360, "manual"), v: answer("v", 5000, "confirmed") },
      pair,
      history,
      MONTH,
      DEFAULT_NET_WORTH_BASIS,
    );
    // The typed current account differs from its saved balance (£3,400), so it is listed.
    expect(summary.changed.map((c) => c.accountId)).toEqual(["c"]);
    expect(summary.netWorth).toBe(8360);
    expect(summary.change).toBe(expected.change);
  });

  it("gives Home's change after accounts are added to a finished check-in, whichever answer", () => {
    // The 24 December 2026 device look: £4,000 in December 2025, £11,000 now, then accounts worth
    // £140,000 net added: a £200,000 home, a £70,000 mortgage and £10,000 of savings.
    const history = [
      { ...row("C", 12, 4000), year: 2025 },
      row("C", 11, 11_000),
      row("H", 11, 200_000, "backfill"),
      row("M", 11, -70_000, "backfill"),
      row("V", 11, 10_000, "backfill"),
    ];
    const both = (heldBefore: boolean) => {
      const list = accountsHeld(heldBefore);
      const summary = buildCheckInSummary(
        buildCheckInSteps(list, history, MONTH),
        {},
        list,
        history,
        MONTH,
        DEFAULT_NET_WORTH_BASIS,
      );
      const home = selectNetWorthChange(
        151_000,
        selectSavedNetWorthSeries(list, history, MONTH, DEFAULT_NET_WORTH_BASIS),
        MONTH,
      );
      return { summary, home };
    };
    const had = both(true);
    // Then: £4,000 + £140,000 = £144,000. Now: £11,000 + £140,000 = £151,000. Up £7,000.
    expect(had.home).toEqual({ priorMonth: "2025-12", change: 7000 });
    expect(had.summary).toMatchObject({
      previousMonth: "2025-12",
      netWorth: 151_000,
      change: 7000,
      debtsChange: 0,
      accountsAdded: 3,
    });
    const isNew = both(false);
    // Then: £4,000. Now: £151,000. Up £147,000, with £70,000 more owed.
    expect(isNew.home).toEqual({ priorMonth: "2025-12", change: 147_000 });
    expect(isNew.summary).toMatchObject({
      previousMonth: "2025-12",
      netWorth: 151_000,
      change: 147_000,
      debtsChange: 70_000,
      accountsAdded: 3,
    });
  });

  it("has no change to show without a month before", () => {
    const summary = buildCheckInSummary(steps, {}, accounts, [], MONTH, DEFAULT_NET_WORTH_BASIS);
    expect(summary.change).toBeNull();
    expect(summary.debtsChange).toBeNull();
    expect(summary.accountsAdded).toBe(0);
  });

  it("compares with the latest month that has a figure, however long ago, and names it", () => {
    // Last recorded in December 2025, then nothing until a check-in in November 2026.
    const pair: Array<CheckInAccountInput> = [
      { id: "C", name: "Current account", type: "Current", balance: 3000 },
      { id: "K", name: "Credit card", type: "Credit Card", balance: -500 },
    ];
    const lastYear = (id: string, month: number, value: number) => ({
      ...row(id, month, value),
      year: 2025,
    });
    const history = [lastYear("C", 10, 2000), lastYear("K", 12, -500), row("C", 11, 3000)];
    const s = buildCheckInSteps(pair, history, MONTH);
    const answers = { c: answer("c", 9000, "manual"), k: answer("k", 300, "manual") };
    const summary = buildCheckInSummary(s, answers, pair, history, MONTH, DEFAULT_NET_WORTH_BASIS);
    // December 2025: £2,000 still standing from October, less £500 owed = £1,500.
    // November 2026: £9,000 less £300 owed = £8,700. Up £7,200, and £200 less owed.
    expect(summary).toMatchObject({
      previousMonth: "2025-12",
      netWorth: 8700,
      change: 7200,
      debtsChange: -200,
    });
  });

  it("counts an account closed since the month compared with, and never one closed before it", () => {
    const three: Array<CheckInAccountInput> = [
      { id: "C", name: "Current account", type: "Current", balance: 1000 },
      { id: "V", name: "Savings", type: "Saving", balance: 0, closedOn: "2026-09-10" },
      { id: "O", name: "Old savings", type: "Saving", balance: 0, closedOn: "2026-03-10" },
    ];
    const history = [row("O", 2, 400), row("C", 8, 1000), row("V", 8, 600)];
    const summary = buildCheckInSummary(
      buildCheckInSteps(three, history, MONTH),
      { c: answer("c", 1700, "manual") },
      three,
      history,
      MONTH,
      DEFAULT_NET_WORTH_BASIS,
    );
    // The closing in September is the latest month recorded: Savings stands at £0 in it, and Old
    // savings had already gone. £1,000 then, £1,700 now.
    expect(summary).toMatchObject({ previousMonth: "2026-09", netWorth: 1700, change: 700 });
  });

  it("leaves out a closed account that was never recorded, with a balance kept from before", () => {
    const pair: Array<CheckInAccountInput> = [
      { id: "C", name: "Current account", type: "Current", balance: 1000 },
      { id: "V", name: "Savings", type: "Saving", balance: 600, closedOn: "2026-09-10" },
    ];
    const history = [row("C", 6, 1000)];
    const summary = buildCheckInSummary(
      buildCheckInSteps(pair, history, MONTH),
      { c: answer("c", 1700, "manual") },
      pair,
      history,
      MONTH,
      DEFAULT_NET_WORTH_BASIS,
    );
    // £1,000 in June, £1,700 now: the £600 was in neither figure.
    expect(summary).toMatchObject({ previousMonth: "2026-06", netWorth: 1700, change: 700 });
  });

  it("has no change to show when only an account outside net worth was recorded before", () => {
    const history = [row("P", 8, 9000)];
    const answers = { c: answer("c", 1200, "manual") };
    const change = (basis: typeof withPension, heldBefore: boolean) => {
      const list = cashAndPension(heldBefore);
      const s = buildCheckInSteps(list, history, MONTH);
      return buildCheckInSummary(s, answers, list, history, MONTH, basis).change;
    };
    expect(change({ ...withPension, countPension: false }, true)).toBeNull();
    expect(change({ ...withPension, countPension: false }, false)).toBeNull();
    // Counted, August stands. Already had: £9,000 and the first recorded £1,200, then and now.
    expect(change(withPension, true)).toBe(0);
    // New money: £9,000 then, £9,000 and £1,200 now.
    expect(change(withPension, false)).toBe(1200);
  });

  it("computes debtsChange and accountsAdded for Month in brief", () => {
    // October: Current £1,000, Mortgage £180,000 owed -> net worth -179,000, debts 180,000.
    // November: Current £1,200, Mortgage £179,680 owed, new Savings £500 (no October history).
    // Net worth in Nov = 1,200 + 500 - 179,680 = -177,980.
    // Savings was held before it was added -> October = 1,000 + 500 - 180,000 = -178,500.
    // Change = -177,980 - (-178,500) = +520.
    // Debts change = 179,680 - 180,000 = -320.
    // Accounts added = 1 (Savings had no earlier history row).
    const pair: Array<CheckInAccountInput> = [
      { id: "C", name: "Current account", type: "Current", balance: 1000 },
      { id: "M", name: "Mortgage", type: "Mortgage", balance: -180_000 },
      { id: "S", name: "Savings", type: "Saving", balance: 500, heldBefore: true },
    ];
    const history = [row("C", 10, 1000), row("M", 10, -180_000)];
    const s = buildCheckInSteps(pair, history, MONTH);
    const summary = buildCheckInSummary(
      s,
      {
        c: answer("c", 1200, "manual"),
        m: answer("m", 179_680, "manual"),
        s: answer("s", 500, "confirmed"),
      },
      pair,
      history,
      MONTH,
      DEFAULT_NET_WORTH_BASIS,
    );
    expect(summary.change).toBe(520);
    expect(summary.debtsChange).toBe(-320);
    expect(summary.accountsAdded).toBe(1);
  });
});

describe("the list form (any month)", () => {
  const CURRENT = "a0000000-0000-4000-8000-000000000001";
  const ISA = "a0000000-0000-4000-8000-000000000002";
  const MORTGAGE = "a0000000-0000-4000-8000-000000000003";
  const BANK = "a0000000-0000-4000-8000-000000000004";
  const LOAN = "a0000000-0000-4000-8000-000000000005";
  const list = [
    { id: CURRENT, name: "Current account", type: "Current", balance: 1500 },
    { id: ISA, name: "Stocks ISA", type: "ISA", balance: 20_000 },
    { id: MORTGAGE, name: "Mortgage", type: "Mortgage", balance: -180_000 },
    { id: BANK, name: "Joint account", type: "Current", balance: 900, connectionId: "c1" },
  ];
  const r = (accountId: string, year: number, month: number, value: number) => ({
    accountId,
    year,
    month,
    value,
  });
  const rowsDetails = [
    r(CURRENT, 2026, 10, 1200),
    r(ISA, 2026, 9, 19_000),
    r(MORTGAGE, 2026, 10, -181_000),
    r(BANK, 2026, 11, 950),
  ];
  const rowsFor = (d: Array<AccountDetailInput>, month: string, current = "2026-11") =>
    buildCheckInRows(list, d, month, current, DEFAULT_NET_WORTH_BASIS);

  it("prefills last month's value and marks each account's state", () => {
    const by = Object.fromEntries(rowsFor(rowsDetails, "2026-11").map((x) => [x.accountId, x]));
    expect(by[CURRENT]).toMatchObject({
      status: "notUpdated",
      lastRecordedMonth: "2026-10",
      prefill: 1200,
    });
    expect(by[ISA]).toMatchObject({ status: "notUpdated", lastRecordedMonth: "2026-09" });
    expect(by[BANK]).toMatchObject({ status: "connected", isConnected: true, prefill: 950 });
    expect(by[MORTGAGE]).toMatchObject({ isLiability: true, prefill: 181_000 });
  });

  it("uses the month's own value when it is already recorded", () => {
    const rows = rowsFor([...rowsDetails, r(CURRENT, 2026, 11, 1600)], "2026-11");
    expect(rows.find((x) => x.accountId === CURRENT)).toMatchObject({
      status: "recorded",
      prefill: 1600,
    });
  });

  it("falls back to the current balance only for the current month", () => {
    expect(rowsFor([], "2026-11").find((x) => x.accountId === ISA)).toMatchObject({
      status: "noHistory",
      prefill: 20_000,
    });
    // Back-filling a month before any record never copies today's balance into the past.
    expect(rowsFor(rowsDetails, "2024-03").find((x) => x.accountId === ISA)?.prefill).toBeNull();
  });

  it("matches account ids whatever their case", () => {
    const rows = rowsFor(
      [{ account_id: CURRENT.toUpperCase(), year: 2026, month: 10, value: "1200.50" }],
      "2026-11",
    );
    expect(rows.find((x) => x.accountId === CURRENT)?.prefill).toBe(1200.5);
  });

  it("shows a student loan as the amount owed, like any other debt, and sends it so", () => {
    const loan = [{ id: LOAN, name: "Student loan", type: "Student Loan", balance: -25_000 }];
    const details = [{ accountId: LOAN, year: 2026, month: 8, value: -25_400 }];
    const row = (month: string) =>
      buildCheckInRows(loan, details, month, "2026-11", DEFAULT_NET_WORTH_BASIS);
    expect(row("2026-09")[0]).toMatchObject({
      isLiability: true,
      prefill: null,
      earlierValue: 25_400,
    });
    expect(row("2026-08")[0]?.prefill).toBe(25_400);
    const { payload } = buildSnapshotPayload(
      row("2026-09"),
      { [LOAN]: 25_300 },
      {
        isCurrentMonth: false,
      },
    );
    expect(payload.values).toEqual([{ accountId: LOAN, value: 25_300 }]);
  });

  it("marks rows outside net worth exactly when the basis leaves their kind out", () => {
    const withLoan = [
      ...list,
      { id: LOAN, name: "Student loan", type: "Student Loan", balance: -25_000 },
    ];
    const outside = (basis: {
      countProperty: boolean;
      countStudentLoan: boolean;
      countPension: boolean;
    }) =>
      buildCheckInRows(withLoan, [], "2026-11", "2026-11", basis)
        .filter((x) => x.outsideNetWorth)
        .map((x) => x.accountId);
    expect(outside(DEFAULT_NET_WORTH_BASIS)).toEqual([LOAN]);
    expect(outside({ countProperty: true, countStudentLoan: true, countPension: true })).toEqual(
      [],
    );
    expect(outside({ countProperty: false, countStudentLoan: false, countPension: true })).toEqual([
      MORTGAGE,
      LOAN,
    ]);
  });

  describe("buildSnapshotPayload", () => {
    const rows = rowsFor([], "2026-11");

    it("sends every manual account, leaves connected ones to the sync, and completes the month", () => {
      const { payload, saved, skipped } = buildSnapshotPayload(
        rows,
        { [CURRENT]: 1500, [ISA]: 20_100, [MORTGAGE]: 179_500, [BANK]: 1 },
        { isCurrentMonth: true },
      );
      expect(saved).toBe(3);
      expect(skipped).toBe(0);
      expect(payload.complete).toBe(true);
      expect(payload.values.map((v) => v.accountId)).not.toContain(BANK);
      // The amount owed goes up positive; the backend signs it by account type (E30 D18).
      expect(payload.values.find((v) => v.accountId === MORTGAGE)?.value).toBe(179_500);
    });

    it("allows a partial save: empty fields are skipped and the month is not complete", () => {
      const { payload, saved, skipped } = buildSnapshotPayload(
        rows,
        { [CURRENT]: 1500, [ISA]: null, [MORTGAGE]: undefined },
        { isCurrentMonth: true },
      );
      expect(saved).toBe(1);
      expect(skipped).toBe(2);
      expect(payload).toEqual({ values: [{ accountId: CURRENT, value: 1500 }] });
    });

    it("never marks a back-filled month complete, and rounds to pence", () => {
      const { payload } = buildSnapshotPayload(
        rows,
        { [CURRENT]: 10.005, [ISA]: 1, [MORTGAGE]: -2 },
        { isCurrentMonth: false },
      );
      expect(payload.complete).toBeUndefined();
      expect(payload.values.find((v) => v.accountId === CURRENT)?.value).toBe(10.01);
      expect(payload.values.find((v) => v.accountId === MORTGAGE)?.value).toBe(2);
    });
  });
});

describe("joint accounts count at the user's share (E34)", () => {
  const joint = [
    { id: "C", name: "Current account", type: "Current", balance: 3400 },
    {
      id: "J",
      name: "Joint saver",
      type: "Saving",
      balance: 10_000,
      ownership: "joint",
      sharePercent: 50,
    },
    {
      id: "M",
      name: "Joint mortgage",
      type: "Mortgage",
      balance: -200_000,
      ownership: "joint",
      sharePercent: 50,
    },
  ] satisfies Array<CheckInAccountInput>;
  const history = [row("C", 10, 3000), row("J", 10, 9000), row("M", 10, -201_000)];

  it("the saved series ends on the dashboard net worth", () => {
    const series = selectSavedNetWorthSeries(joint, history, MONTH, DEFAULT_NET_WORTH_BASIS);
    const dashboard = new PortfolioSnapshot(
      joint.map((a) => ({ ...a, id: String(a.id).toLowerCase(), balance: Number(a.balance) })),
      [],
    ).getTotalNetWorth(DEFAULT_NET_WORTH_BASIS);
    expect(series.at(-1)?.netWorth).toBe(dashboard);
    expect(series.at(-1)?.netWorth).toBe(3400 + 5000 - 100_000);
    expect(series[0]?.netWorth).toBe(3000 + 4500 - 100_500);
  });

  it("the recorded series reads no saved balance and runs to the given month", () => {
    const series = selectRecordedNetWorthSeries(joint, history, MONTH, DEFAULT_NET_WORTH_BASIS);
    // October recorded; November, the given month, carries October's rows at the user's share:
    // 3,000 + half of 9,000 - half of 201,000 = 3,000 + 4,500 - 100,500 = -93,000 both months.
    expect(series.map((p) => [p.month, p.netWorth, p.allCarried])).toEqual([
      ["2026-10", -93_000, false],
      ["2026-11", -93_000, true],
    ]);
  });

  it("the check-in summary counts the share of a typed joint balance", () => {
    const steps = buildCheckInSteps(joint, history, MONTH);
    const summary = buildCheckInSummary(
      steps,
      { j: { accountId: "j", value: 12_000, source: "manual" } },
      joint,
      history,
      MONTH,
      DEFAULT_NET_WORTH_BASIS,
    );
    expect(summary.netWorth).toBe(3400 + 6000 - 100_000);
    expect(summary.change).toBe(3400 + 6000 - 100_000 - (3000 + 4500 - 100_500));
  });
});

describe("selectCheckInPartDone (CH-3: Continue check-in)", () => {
  // Two manual accounts the check-in asks about, and one connected account it skips.
  const A = { id: "A", name: "Current account", type: "Current", balance: 1000 };
  const B = { id: "B", name: "Easy access savings", type: "Saving", balance: 5000 };
  const K = { id: "K", name: "Bank feed", type: "Current", balance: 200, connectionId: "conn-1" };
  const accts: Array<CheckInAccountInput> = [A, B, K];
  const oct = [row("A", 10, 990), row("B", 10, 4900)];
  const partDone = (over: Partial<Parameters<typeof selectCheckInPartDone>[0]>): boolean =>
    selectCheckInPartDone({
      accounts: accts,
      details: oct,
      currentMonth: MONTH,
      latestStartedMonth: MONTH,
      latestCompletedMonth: "2026-10",
      ...over,
    });

  it("none saved: a started month with no figure yet, or nothing started, is not part done", () => {
    expect(partDone({})).toBe(false);
    expect(partDone({ latestStartedMonth: null })).toBe(false);
  });

  it("one saved through the check-in and one still to do is part done", () => {
    expect(partDone({ details: [...oct, row("A", 11, 1010, "confirmed")] })).toBe(true);
    // A typed figure counts the same as No change.
    expect(partDone({ details: [...oct, row("B", 11, 5100, "manual")] })).toBe(true);
  });

  it("all saved is not part done, finished or not, and the connected account is never a step", () => {
    const all = [...oct, row("A", 11, 1010, "confirmed"), row("B", 11, 5100)];
    expect(partDone({ details: all })).toBe(false);
    expect(partDone({ details: all, latestCompletedMonth: MONTH })).toBe(false);
    // Finished this month with a figure still missing (an account added since) is not part done.
    expect(partDone({ details: [...oct, row("A", 11, 1010)], latestCompletedMonth: MONTH })).toBe(
      false,
    );
  });

  it("a rename, a sync or an agent write alone is not part done: only the check-in starts one", () => {
    // Before the fix a rename re-posted the balance as a current-month manual row.
    const renamed = [...oct, row("A", 11, 1000, "manual")];
    expect(partDone({ details: renamed, latestStartedMonth: null })).toBe(false);
    expect(partDone({ details: renamed, latestStartedMonth: "2026-10" })).toBe(false);
    const synced = [...oct, row("K", 11, 210, "connected")];
    expect(partDone({ details: synced, latestStartedMonth: null })).toBe(false);
    const agent = [...oct, row("B", 11, 5200, "agent")];
    expect(partDone({ details: agent, latestStartedMonth: null })).toBe(false);
  });

  it("a month rollover: last month's unfinished check-in is not this month's", () => {
    // Started in October with A saved, never finished; it is now November with nothing saved.
    const october = [row("A", 9, 980), row("A", 10, 990)];
    expect(
      partDone({ details: october, latestStartedMonth: "2026-10", latestCompletedMonth: null }),
    ).toBe(false);
    // The first November save starts November.
    expect(
      partDone({
        details: [...october, row("A", 11, 1000)],
        latestStartedMonth: MONTH,
        latestCompletedMonth: null,
      }),
    ).toBe(true);
    // A later start month than the current one (a clock edge) is not this month either.
    expect(partDone({ details: [...oct, row("A", 11, 1)], latestStartedMonth: "2026-12" })).toBe(
      false,
    );
  });

  it("an account added mid-month is a step still to do, even with every other one saved", () => {
    const N = { id: "N", name: "New ISA", type: "Saving", balance: 300 };
    const all = [...oct, row("A", 11, 1010), row("B", 11, 5100)];
    // Adding an account writes its first row with source backfill: a figure, not an answer.
    const withNew = [...all, row("N", 11, 300, "backfill")];
    expect(partDone({ accounts: [...accts, N], details: withNew })).toBe(true);
    // Once it is answered, nothing is left.
    expect(
      partDone({ accounts: [...accts, N], details: [...all, row("N", 11, 300, "confirmed")] }),
    ).toBe(false);
  });

  it("a closed account drops out: its saved figure no longer makes the month part done", () => {
    // A was the only account saved this month, then closed (removed with its history).
    expect(partDone({ accounts: [B, K], details: [row("B", 10, 4900)] })).toBe(false);
    // B was the only account left to do, then closed: nothing is left to continue.
    expect(partDone({ accounts: [A, K], details: [row("A", 10, 990), row("A", 11, 1010)] })).toBe(
      false,
    );
  });
});
