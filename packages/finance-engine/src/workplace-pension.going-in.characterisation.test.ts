// @vitest-environment node

import { describe, expect, it } from "vite-plus/test";
import { calculateEmployerNISavings } from "./uk-tax.js";
import { selectPensionMonthlyGoingIn } from "./workplace-pension.js";

/**
 * Pre-W5 calculation from apps/web/app/containers/pension/PensionContainer.tsx (commit 58240151b),
 * kept here as an oracle to pin selectPensionMonthlyGoingIn against the original page behaviour.
 */
function legacyPensionContainerMonthlyTotal(input: {
  annualSalary: number | null;
  savedEmployeePercent: number | null;
  savedEmployerPercent: number | null;
  isSalarySacrifice: boolean;
  isSalarySacrificeEmployerNi: boolean;
  directMonthlyContrib: number;
  taxYear: string;
}): number | null {
  const hasSalary = input.annualSalary !== null && input.annualSalary > 0;
  const annualSalary = input.annualSalary ?? 0;
  const ratesNotSet = input.savedEmployeePercent === null || input.savedEmployerPercent === null;
  const employeePercent = input.savedEmployeePercent ?? 0;

  const monthlyEmployeeContrib = (annualSalary * (employeePercent / 100)) / 12;
  const standardMonthlyEmployerContrib =
    (annualSalary * ((input.savedEmployerPercent ?? 0) / 100)) / 12;
  const annualEmployerNiSavings =
    input.isSalarySacrifice && input.isSalarySacrificeEmployerNi
      ? calculateEmployerNISavings(
          annualSalary,
          annualSalary * (employeePercent / 100),
          input.taxYear,
        )
      : 0;
  const monthlyEmployerContrib = standardMonthlyEmployerContrib + annualEmployerNiSavings / 12;

  return hasSalary
    ? ratesNotSet
      ? null
      : monthlyEmployeeContrib + monthlyEmployerContrib + input.directMonthlyContrib
    : input.directMonthlyContrib > 0
      ? input.directMonthlyContrib
      : null;
}

describe("selectPensionMonthlyGoingIn characterisation against pre-W5 PensionContainer", () => {
  it.each([
    {
      name: "employed with salary, employee/employer rates and no direct pot payment",
      annualSalary: 60_000,
      savedEmployeePercent: 5,
      savedEmployerPercent: 3,
      isSalarySacrifice: false,
      isSalarySacrificeEmployerNi: false,
      directMonthlyContrib: 0,
    },
    {
      name: "employed with salary, rates and direct pot contributions",
      annualSalary: 48_000,
      savedEmployeePercent: 6,
      savedEmployerPercent: 4,
      isSalarySacrifice: false,
      isSalarySacrificeEmployerNi: false,
      directMonthlyContrib: 125,
    },
    {
      name: "salary sacrifice passing employer NI saving",
      annualSalary: 72_000,
      savedEmployeePercent: 8,
      savedEmployerPercent: 5,
      isSalarySacrifice: true,
      isSalarySacrificeEmployerNi: true,
      directMonthlyContrib: 50,
    },
    {
      name: "salary sacrifice without passing employer NI saving",
      annualSalary: 72_000,
      savedEmployeePercent: 8,
      savedEmployerPercent: 5,
      isSalarySacrifice: true,
      isSalarySacrificeEmployerNi: false,
      directMonthlyContrib: 0,
    },
    {
      name: "salary sacrifice with 0% employee contribution (no NI saving)",
      annualSalary: 50_000,
      savedEmployeePercent: 0,
      savedEmployerPercent: 3,
      isSalarySacrifice: true,
      isSalarySacrificeEmployerNi: true,
      directMonthlyContrib: 0,
    },
    {
      name: "both rates saved as 0% and direct pot payment",
      annualSalary: 35_000,
      savedEmployeePercent: 0,
      savedEmployerPercent: 0,
      isSalarySacrifice: false,
      isSalarySacrificeEmployerNi: false,
      directMonthlyContrib: 200,
    },
    {
      name: "salary set with null employee rate -> unknown (null), even with direct pot payment",
      annualSalary: 40_000,
      savedEmployeePercent: null,
      savedEmployerPercent: 3,
      isSalarySacrifice: false,
      isSalarySacrificeEmployerNi: false,
      directMonthlyContrib: 100,
    },
    {
      name: "salary set with null employer rate -> unknown (null)",
      annualSalary: 40_000,
      savedEmployeePercent: 5,
      savedEmployerPercent: null,
      isSalarySacrifice: false,
      isSalarySacrificeEmployerNi: false,
      directMonthlyContrib: 0,
    },
    {
      name: "no salary, positive direct pot payment -> direct monthly total",
      annualSalary: null,
      savedEmployeePercent: 5,
      savedEmployerPercent: 3,
      isSalarySacrifice: false,
      isSalarySacrificeEmployerNi: false,
      directMonthlyContrib: 180,
    },
    {
      name: "no salary, zero direct pot payment -> null",
      annualSalary: null,
      savedEmployeePercent: 5,
      savedEmployerPercent: 3,
      isSalarySacrifice: false,
      isSalarySacrificeEmployerNi: false,
      directMonthlyContrib: 0,
    },
    {
      name: "fractional percentages at £150,000 salary",
      annualSalary: 150_000,
      savedEmployeePercent: 4.5,
      savedEmployerPercent: 3.25,
      isSalarySacrifice: true,
      isSalarySacrificeEmployerNi: true,
      directMonthlyContrib: 75.5,
    },
  ])("$name", (tc) => {
    const taxYear = "2026/27";
    const expected = legacyPensionContainerMonthlyTotal({ ...tc, taxYear });
    const actual = selectPensionMonthlyGoingIn({
      annualSalary: tc.annualSalary,
      employeePercent: tc.savedEmployeePercent,
      employerPercent: tc.savedEmployerPercent,
      isSalarySacrifice: tc.isSalarySacrifice,
      passEmployerNi: tc.isSalarySacrificeEmployerNi,
      directMonthly: tc.directMonthlyContrib,
      taxYear,
    });
    if (expected === null) {
      expect(actual.monthlyTotal).toBeNull();
    } else {
      expect(actual.monthlyTotal).toBeCloseTo(expected, 10);
    }
  });

  it("guards non-positive salary and negative direct contributions cleanly", () => {
    expect(
      selectPensionMonthlyGoingIn({
        annualSalary: -10_000,
        employeePercent: 5,
        employerPercent: 3,
        directMonthly: -50,
        taxYear: "2026/27",
      }).monthlyTotal,
    ).toBeNull();
  });

  it("a negative contribution rate is invalid data: no figure and no working, never 150", () => {
    // The old page added the negative rate in: 60,000 x -5% / 12 = -250, plus the employer's
    // 60,000 x 3% / 12 = 150, so it showed -100. The engine clamps the employee part to 0 and
    // would show 150. Neither is a real figure, so the selector refuses the input instead and the
    // page reads "Not set". Valid rates are unchanged (the cases above).
    expect(
      legacyPensionContainerMonthlyTotal({
        annualSalary: 60_000,
        savedEmployeePercent: -5,
        savedEmployerPercent: 3,
        isSalarySacrifice: false,
        isSalarySacrificeEmployerNi: false,
        directMonthlyContrib: 0,
        taxYear: "2026/27",
      }),
    ).toBe(-100);
    for (const [employeePercent, employerPercent] of [
      [-5, 3],
      [5, -3],
      [Number.NaN, 3],
    ] as const) {
      const result = selectPensionMonthlyGoingIn({
        annualSalary: 60_000,
        employeePercent,
        employerPercent,
        directMonthly: 0,
        taxYear: "2026/27",
      });
      expect(result.monthlyTotal).toBeNull();
      expect(result.working).toBeNull();
    }
  });
});
