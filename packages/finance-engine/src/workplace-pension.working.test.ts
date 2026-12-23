// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import {
  buildPensionRateShareWorking,
  selectPensionMonthlyGoingIn,
  selectPensionRateShare,
} from "./workplace-pension.js";
import type { PensionMonthlyGoingInInput } from "./workplace-pension.js";

const goingIn = (patch: Partial<PensionMonthlyGoingInInput>) =>
  selectPensionMonthlyGoingIn({
    annualSalary: 36_000,
    employeePercent: 5,
    employerPercent: 3,
    taxYear: "2026/27",
    ...patch,
  });
/** Each part of the sum as [key, sign, amount]. */
const partsOf = (patch: Partial<PensionMonthlyGoingInInput>) => {
  const { working } = goingIn(patch);
  return working?.kind === "sum"
    ? working.parts.map((part) => [part.labelKey, part.sign, part.amount])
    : null;
};

const notes = (isSalarySacrifice: boolean) => goingIn({ isSalarySacrifice }).working?.notes;

describe("the working for what goes into pensions each month", () => {
  // 36,000 x 5% / 12 = 150 from the person and 36,000 x 3% / 12 = 90 from the employer.
  it("adds up the two contributions and leaves out what is nothing", () => {
    const e = goingIn({});
    expect(e).toMatchObject({ monthlyEmployee: 150, monthlyEmployer: 90, monthlyTotal: 240 });
    expect(e.working).toMatchObject({ kind: "sum", total: 240 });
    expect(partsOf({})).toEqual([
      ["employee", "+", 150],
      ["employer", "+", 90],
    ]);
    expect(partsOf({ employeePercent: 0 })).toEqual([["employer", "+", 90]]);
    expect(partsOf({ employerPercent: 0 })).toEqual([["employee", "+", 150]]);
  });

  it("shows the employer's National Insurance saving and pot payments as parts of their own", () => {
    // Salary sacrifice of 1,800 a year saves the employer 15% National Insurance (the 2026/27
    // rate above 5,000 a year, gov.uk/guidance/rates-and-thresholds-for-employers-2026-to-2027):
    // 270 a year, 22.50 a month. With 100 paid straight in: 150 + 90 + 22.50 + 100 = 362.50.
    const patch = { isSalarySacrifice: true, passEmployerNi: true, directMonthly: 100 };
    expect(goingIn(patch).monthlyTotal).toBeCloseTo(362.5, 8);
    expect(partsOf(patch)).toEqual([
      ["employee", "+", 150],
      ["employer", "+", expect.closeTo(90, 8)],
      ["employerNi", "+", expect.closeTo(22.5, 8)],
      ["direct", "+", 100],
    ]);
    const { working } = goingIn(patch);
    const labels = working?.kind === "sum" ? working.parts.map((part) => part.label) : [];
    expect(labels).toHaveLength(4);
    expect(labels[0]).toMatch(/5%/);
    expect(labels[1]).toMatch(/3%/);
    expect(labels[2]).toMatch(/National Insurance/);
    expect(labels[3]).toMatch(/pot/);
  });

  it("notes salary sacrifice only when it is used", () => {
    expect(notes(true)).toEqual([expect.stringMatching(/salary sacrifice/)]);
    expect(notes(false)).toBeUndefined();
  });

  it.each([null, 0])("counts pot payments alone with a salary of %s", (annualSalary) => {
    expect(goingIn({ annualSalary, directMonthly: 100 })).toMatchObject({
      monthlyEmployee: 0,
      monthlyEmployer: 0,
      monthlyTotal: 100,
      working: { kind: "sum", total: 100 },
    });
    expect(partsOf({ annualSalary, directMonthly: 100 })).toEqual([["direct", "+", 100]]);
    expect(goingIn({ annualSalary })).toMatchObject({ monthlyTotal: null, working: null });
  });

  it.each(["employeePercent", "employerPercent"] as const)(
    "gives no total while %s is not set",
    (rate) => {
      expect(goingIn({ [rate]: null, directMonthly: 100 })).toMatchObject({
        directMonthly: 100,
        monthlyTotal: null,
        working: null,
      });
    },
  );
});

const amounts = (employee: number, employer: number) => {
  const w = buildPensionRateShareWorking(employee, employer);
  return w.kind === "formula"
    ? { lines: w.lines?.map((l) => l.amount), result: w.result?.amount, shown: w.layoutNotes }
    : null;
};

describe("the working for the share of pay", () => {
  it("shows whole rates whole, and one decimal place where that is exact", () => {
    expect(amounts(5, 3)).toEqual({ lines: ["5%", "3%"], result: "8%", shown: undefined });
    expect(amounts(5.5, 3.4)).toEqual({
      lines: ["5.5%", "3.4%"],
      result: "8.9%",
      shown: undefined,
    });
  });

  it("goes to two places when a rate is not exact at one, and says what the card shows", () => {
    // 5.25 + 3 = 8.25, which the card shows to one place, half up: 8.3%.
    expect(amounts(5.25, 3)).toEqual({
      lines: ["5.25%", "3%"],
      result: "8.25%",
      shown: [expect.stringContaining("8.3%")],
    });
    // The same the other way round: 3 + 5.25.
    expect(amounts(3, 5.25)).toMatchObject({ lines: ["3%", "5.25%"], result: "8.25%" });
  });

  it("gives no share without both rates, or with one that is not a number", () => {
    expect(selectPensionRateShare(5, 3)?.total).toBe(8);
    for (const missing of [null, undefined, Number.NaN]) {
      expect(selectPensionRateShare(missing, 3)).toBeNull();
      expect(selectPensionRateShare(5, missing)).toBeNull();
    }
  });
});
