import { BadRequestException, ConflictException } from "@nestjs/common";
import { describe, expect, it } from "vite-plus/test";
import { assertPayHistory, currentEntry, payOf, planPayChange } from "./pay-history-rules";
import type { Pay, PayEntry } from "./pay-history-rules";

const salary = (amount: number): Pay => ({ kind: "salary", amount });
const entry = (id: string, startMonth: string | null, pay: Pay): PayEntry => ({
  id,
  startMonth,
  ...pay,
});
const none = {
  country: "GB",
  payBasis: "salary",
  hourlyRate: null,
  annualSalary: null,
  monthlyTakeHome: null,
};

const plan = (over: Partial<Parameters<typeof planPayChange>[0]>) =>
  planPayChange({
    entries: [],
    before: null,
    after: null,
    from: { month: "2026-12", said: false },
    correction: false,
    ...over,
  });
const NOTHING = { insert: [], update: null, remove: null };

describe("payOf", () => {
  it("is the salary, or the take-home only when there is no salary", () => {
    expect(payOf({ ...none, annualSalary: 30_000, monthlyTakeHome: 2000 })).toEqual(salary(30_000));
    expect(payOf({ ...none, monthlyTakeHome: 2000 })).toEqual({ kind: "take_home", amount: 2000 });
    expect(payOf(none)).toBeNull();
  });

  it("is the rate for hourly pay, never the salary the logged hours set", () => {
    const hourly = { ...none, payBasis: "hourly", hourlyRate: 15 };
    expect(payOf({ ...hourly, annualSalary: 15_600 })).toEqual({ kind: "hourly", amount: 15 });
    expect(payOf({ ...hourly, annualSalary: 27_495 })).toEqual({ kind: "hourly", amount: 15 });
    expect(payOf({ ...hourly, hourlyRate: null, annualSalary: 27_495 })).toBeNull();
  });

  it("is the take-home alone outside the UK, whatever salary was saved before a move", () => {
    const abroad = { ...none, country: "IE", annualSalary: 30_000 };
    expect(payOf({ ...abroad, monthlyTakeHome: 2300 })).toEqual({
      kind: "take_home",
      amount: 2300,
    });
    expect(payOf(abroad)).toBeNull();
  });

  it("counts nothing paid, or less than a penny, as no pay", () => {
    expect(payOf({ ...none, annualSalary: 0, monthlyTakeHome: 0 })).toBeNull();
    expect(payOf({ ...none, annualSalary: 0.000000001 })).toBeNull();
  });
});

describe("planPayChange", () => {
  it("adds nothing when the same pay is saved again", () => {
    expect(plan({ before: salary(30_000), after: salary(30_000) })).toEqual(NOTHING);
  });

  it("saves the first pay with no month unless one was said", () => {
    expect(plan({ after: salary(30_000) }).insert).toEqual([
      { ...salary(30_000), startMonth: null },
    ]);
    expect(plan({ after: salary(30_000), from: { month: "2026-04", said: true } }).insert).toEqual([
      { ...salary(30_000), startMonth: "2026-04" },
    ]);
  });

  it("saves the pay held until then with the first change", () => {
    expect(plan({ before: salary(30_000), after: salary(32_000) }).insert).toEqual([
      { ...salary(30_000), startMonth: null },
      { ...salary(32_000), startMonth: "2026-12" },
    ]);
  });

  it("adds a later change and replaces one from the same month", () => {
    const entries = [entry("a", null, salary(30_000)), entry("b", "2026-12", salary(32_000))];
    const change = { entries, before: salary(32_000), after: salary(33_000) };
    expect(plan({ ...change, from: { month: "2027-01", said: false } })).toEqual({
      ...NOTHING,
      insert: [{ ...salary(33_000), startMonth: "2027-01" }],
    });
    expect(plan(change)).toEqual({ ...NOTHING, update: { id: "b", pay: salary(33_000) } });
  });

  it("leaves no trace of a change put back in its own month", () => {
    const entries = [entry("a", null, salary(30_000)), entry("b", "2026-12", salary(32_000))];
    const back = { entries, before: salary(32_000), after: salary(30_000) };
    expect(plan(back)).toEqual({ ...NOTHING, remove: "b" });
    expect(plan({ ...back, from: { month: "2027-02", said: false }, correction: true })).toEqual({
      ...NOTHING,
      remove: "b",
    });
  });

  it("puts right the newest row for a correction, with no rise or cut", () => {
    const entries = [entry("a", "2025-04", salary(3000))];
    expect(
      plan({ entries, before: salary(3000), after: salary(30_000), correction: true }),
    ).toEqual({ ...NOTHING, update: { id: "a", pay: salary(30_000) } });
    expect(plan({ before: salary(3000), after: salary(30_000), correction: true })).toEqual({
      ...NOTHING,
      insert: [{ ...salary(30_000), startMonth: null }],
    });
  });

  it("keeps the history when pay is cleared, and drops pay that was never paid", () => {
    const entries = [entry("a", null, salary(30_000))];
    expect(plan({ entries, before: salary(30_000) })).toEqual(NOTHING);
    // With no history yet, the pay held until then is kept, so new pay later still reads as a change.
    expect(plan({ before: salary(30_000) }).insert).toEqual([
      { ...salary(30_000), startMonth: null },
    ]);
    expect(plan({ entries, before: salary(30_000), correction: true })).toEqual({
      ...NOTHING,
      remove: "a",
    });
  });

  it("adds nothing when cleared pay comes back unchanged", () => {
    const entries = [entry("a", "2026-04", salary(30_000))];
    expect(plan({ entries, after: salary(30_000) })).toEqual(NOTHING);
  });

  it("counts a new kind of pay with the same figure as a change", () => {
    const entries = [entry("a", null, salary(2000))];
    expect(
      plan({ entries, before: salary(2000), after: { kind: "take_home", amount: 2000 } }).insert,
    ).toEqual([{ kind: "take_home", amount: 2000, startMonth: "2026-12" }]);
  });

  it("refuses a month before the pay held now began", () => {
    const entries = [entry("a", "2026-06", salary(30_000))];
    expect(() =>
      plan({
        entries,
        before: salary(30_000),
        after: salary(31_000),
        from: { month: "2026-05", said: true },
      }),
    ).toThrow(BadRequestException);
  });
});

describe("currentEntry and assertPayHistory", () => {
  const old = entry("a", "2024-04", salary(28_000));
  const now = entry("b", "2026-04", salary(30_000));

  it("marks the newest row only while it is the pay on the profile", () => {
    expect(currentEntry([old, now], salary(30_000))).toBe(now);
    expect(currentEntry([old, now], salary(28_000))).toBeNull();
    expect(currentEntry([], salary(28_000))).toBeNull();
  });

  it("refuses a month still to come, a month used twice and pay after the pay held now", () => {
    expect(() => assertPayHistory([old, now], "b", "2026-12")).not.toThrow();
    expect(() => assertPayHistory([old, now], "b", "2026-03")).toThrow(BadRequestException);
    expect(() =>
      assertPayHistory([old, { ...now, startMonth: "2024-04" }], "b", "2026-12"),
    ).toThrow(ConflictException);
    expect(() => assertPayHistory([old, now], "a", "2026-12")).toThrow(ConflictException);
  });

  it("asks for the month the pay held now began before any earlier pay", () => {
    expect(() => assertPayHistory([old, { ...now, startMonth: null }], "b", "2026-12")).toThrow(
      "Add the month your pay now began first.",
    );
  });
});
