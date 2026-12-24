import { describe, expect, it } from "vite-plus/test";
import {
  hasPayLine,
  heldPay,
  pastMonthYears,
  payMonthProblem,
  pickPastMonth,
  selectPayHistory,
  withMonthGiven,
} from "./pay-history.js";
import type { PayKind, SavedPayChange } from "./pay-history.js";

const change = (
  startMonth: string | null,
  amount: number,
  over: Partial<SavedPayChange> & { kind?: PayKind } = {},
): SavedPayChange => ({
  id: `${startMonth}`,
  startMonth,
  kind: "salary",
  amount,
  current: false,
  createdAt: "2026-12-24T09:00:00.000Z",
  updatedAt: "2026-12-24T09:00:00.000Z",
  ...over,
});
const salary = (amount: number) => ({ kind: "salary" as const, amount });

describe("selectPayHistory", () => {
  const entries = [
    change("2022-04", 30_000),
    change("2024-04", 36_000),
    change("2026-04", 40_000, { current: true }),
  ];
  const page = selectPayHistory(entries, salary(40_000), "2026-12");

  it("lists the newest first, each beside the pay before it", () => {
    expect(page.rows.map((row) => [row.startMonth, row.change, row.until])).toEqual([
      ["2026-04", 4000, null],
      ["2024-04", 6000, "2026-04"],
      ["2022-04", null, "2024-04"],
    ]);
    expect(page.now).toEqual({
      pay: salary(40_000),
      since: "2026-04",
      before: salary(36_000),
      change: 4000,
    });
    expect(page.monthNeeded).toBeNull();
  });

  it("draws a step for each pay, from the first month to now", () => {
    // April 2022 to December 2026 is 56 months. The pay covers 30,000 to 40,000, which is at least
    // a quarter of 40,000, so the plot starts another 10,000 below, at 20,000.
    expect(page.line).toEqual({
      kind: "salary",
      steps: [
        { month: "2022-04", amount: 30_000, x: 0, y: 0.5 },
        { month: "2024-04", amount: 36_000, x: 24 / 56, y: 0.8 },
        { month: "2026-04", amount: 40_000, x: 48 / 56, y: 1 },
      ],
      years: [
        { year: "2023", x: 9 / 56 },
        { year: "2024", x: 21 / 56 },
        { year: "2025", x: 33 / 56 },
        { year: "2026", x: 45 / 56 },
      ],
      fromZero: false,
    });
  });

  it("keeps a small rise small, and starts at £0 when the pay covers most of the scale", () => {
    // 40,000 to 40,400: the scale spans a quarter of 40,400 below the lowest, 29,900 to 40,400.
    const small = selectPayHistory(
      [change("2025-04", 40_000), change("2026-04", 40_400, { current: true })],
      salary(40_400),
      "2026-12",
    ).line;
    expect(small?.steps[0]?.y).toBeCloseTo(10_100 / 10_500, 10);
    const big = selectPayHistory(
      [change("2025-04", 10_000), change("2026-04", 40_000, { current: true })],
      salary(40_000),
      "2026-12",
    ).line;
    expect(big).toMatchObject({ fromZero: true, steps: [{ y: 0.25 }, { y: 1 }] });
  });

  it("draws only pay of the kind held now, and says nothing of a rise between kinds", () => {
    const mixed = selectPayHistory(
      [
        change("2023-01", 14, { kind: "hourly" }),
        change("2024-04", 30_000),
        change("2026-04", 28_000, { current: true }),
      ],
      salary(28_000),
      "2026-12",
    );
    expect(mixed.line?.steps.map((step) => step.month)).toEqual(["2024-04", "2026-04"]);
    expect(mixed.rows.map((row) => row.change)).toEqual([-2000, null, null]);
  });

  it("asks for a missing month, and draws no line across it", () => {
    const undated = selectPayHistory(
      [change(null, 36_000, { id: "old" }), change("2026-12", 40_000, { current: true })],
      salary(40_000),
      "2026-12",
    );
    expect(undated.line).toBeNull();
    expect(undated.rows[1]?.until).toBe("2026-12");
    expect(undated.monthNeeded).toMatchObject({ id: "old", amount: 36_000, current: false });
  });

  it("asks first for the month of pay saved before there was a history", () => {
    const none = selectPayHistory([], salary(40_000), "2026-12");
    expect(none).toEqual({
      rows: [],
      now: { pay: salary(40_000), since: null, before: null, change: null },
      line: null,
      monthNeeded: { ...salary(40_000), id: null, updatedAt: null, current: true },
    });
  });

  it("draws nothing when no pay is held now", () => {
    const cleared = selectPayHistory(
      [change("2024-04", 30_000), change("2025-04", 36_000)],
      null,
      "2026-12",
    );
    expect(cleared).toMatchObject({ now: null, line: null, monthNeeded: null });
    expect(cleared.rows).toHaveLength(2);
  });

  it("draws two changes that began this month and last", () => {
    const line = selectPayHistory(
      [change("2026-11", 30_000), change("2026-12", 40_000, { current: true })],
      salary(40_000),
      "2026-12",
    ).line;
    expect(line?.steps.map((step) => step.x)).toEqual([0, 1]);
    expect(line?.years).toEqual([]);
  });
});

describe("hasPayLine", () => {
  const now = change("2026-04", 40_000, { current: true });
  it.each([
    [[change("2024-04", 36_000), now], true],
    [[change(null, 36_000), now], false],
    [[change("2024-04", 20, { kind: "hourly" }), now], false],
    [[change("2024-04", 36_000), change("2026-04", 40_000)], false],
    [[now], false],
    [[], false],
  ])("says whether the page draws a line, %#", (entries, drawn) => {
    expect(hasPayLine(entries)).toBe(drawn);
    const held = entries.some((entry) => entry.current) ? salary(40_000) : null;
    expect(selectPayHistory(entries, held, "2026-12").line !== null).toBe(drawn);
  });
});

describe("heldPay", () => {
  it("is the salary, the hourly rate or the typed take-home", () => {
    const saved = { annualSalary: 30_000, hourlyRate: 15, monthlyTakeHome: 2000 };
    expect(heldPay(saved, true)).toEqual(salary(30_000));
    expect(heldPay({ ...saved, payBasis: "hourly" }, true)).toEqual({ kind: "hourly", amount: 15 });
    expect(heldPay({ ...saved, annualSalary: 0 }, true)).toEqual({
      kind: "take_home",
      amount: 2000,
    });
    expect(heldPay(saved, false)).toEqual({ kind: "take_home", amount: 2000 });
    expect(heldPay({}, true)).toBeNull();
  });
});

describe("payMonthProblem", () => {
  const rows = [
    { id: "a", startMonth: "2024-04", current: false },
    { id: "b", startMonth: "2026-04", current: true },
  ];
  const at = (month: string | null, id: string | null, current = false) =>
    payMonthProblem(month, { rows, id, current, thisMonth: "2026-12" });

  it("keeps earlier pay before the pay held now, one row a month and none to come", () => {
    expect(at(null, null)).toBe("missing");
    expect(at("2027-01", null)).toBe("future");
    expect(at("2024-04", null)).toBe("taken");
    expect(at("2024-04", "a")).toBeNull();
    expect(at("2026-05", null)).toBe("afterNow");
    expect(at("2020-01", null)).toBeNull();
    expect(at("2024-03", "b", true)).toBe("beforeEarlier");
    expect(at("2025-01", "b", true)).toBeNull();
  });

  it("checks earlier pay against the month just given to the pay held now", () => {
    const given = withMonthGiven([], { id: null, current: true }, "2026-04");
    const check = (month: string) =>
      payMonthProblem(month, { rows: given, id: null, current: false, thisMonth: "2026-12" });
    expect(check("2026-05")).toBe("afterNow");
    expect(check("2025-04")).toBeNull();
    expect(withMonthGiven(rows, { id: "a", current: false }, "2023-01")[0]?.startMonth).toBe(
      "2023-01",
    );
  });
});

describe("picking a month that has begun", () => {
  it("takes the last time the month came round, then keeps the year chosen", () => {
    expect(pickPastMonth("04", null, "2026-03")).toBe("2025-04");
    expect(pickPastMonth("03", null, "2026-03")).toBe("2026-03");
    expect(pickPastMonth("04", "2019-10", "2026-03")).toBe("2019-04");
  });

  it("offers this year back to 1950", () => {
    const years = pastMonthYears("2026-12");
    expect([years[0], years.at(-1), years.length]).toEqual(["2026", "1950", 77]);
  });
});
