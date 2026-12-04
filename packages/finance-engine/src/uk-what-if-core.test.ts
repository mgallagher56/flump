// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { selectUkWhatIfVectors } from "./test-vectors/uk-whatif.vectors.js";
import type { UkWhatIfVector } from "./test-vectors/uk-whatif.vectors.js";
import { SUPPORTED_UK_TAX_YEARS } from "./types.js";
import type { UkTaxRegion } from "./types.js";
import { computeUkTakeHomeLabelled } from "./uk-take-home-signoff-table.js";
import { computeUkTakeHome } from "./uk-take-home.js";
import type { UkIncomeScenario, UkPensionMethod } from "./uk-take-home.js";
import type { UkStudentLoanPlanKey } from "./uk-tax-year.js";
import { whatIfSacrificeChangeCore } from "./uk-what-if-core.js";
import { whatIfSacrificeChange } from "./uk-what-if.js";

/**
 * Ruling 1 (E12 S12): the pension what-if on the core alone gives the same answer, figures and
 * sign-off label, as `whatIfSacrificeChange` on the vector catalogue. No tax figure changes.
 */

const PLAN_KEYS: ReadonlyArray<UkStudentLoanPlanKey> = [
  "plan1",
  "plan2",
  "plan4",
  "plan5",
  "postgrad",
];
const PENSION_METHODS: ReadonlyArray<UkPensionMethod> = [
  "salary-sacrifice",
  "net-pay",
  "relief-at-source",
];

const plansOf = (joined: unknown): Array<UkStudentLoanPlanKey> =>
  typeof joined === "string" && joined !== ""
    ? joined.split("+").flatMap((part) => PLAN_KEYS.filter((key) => key === part))
    : [];

/** A take-home vector's scenario, as `uk-take-home.test.ts` reads it. */
function scenarioOf(v: UkWhatIfVector): UkIncomeScenario {
  const i = v.input;
  const method = PENSION_METHODS.find((m) => m === i.pensionMethod);
  const children = Number(i.children ?? 0);
  return {
    taxYear: v.taxYear,
    region: v.region,
    salary: Number(i.salary ?? i.grossIncome),
    pension: method ? { method, amount: Number(i.pensionAmount) } : undefined,
    studentLoans: plansOf(i.studentLoanPlans ?? i.plans),
    childBenefit: children > 0 ? { children } : undefined,
  };
}

const VECTORS = [
  ...selectUkWhatIfVectors({ kind: "takeHome" }),
  ...selectUkWhatIfVectors({ kind: "whatIfDelta" }),
  ...selectUkWhatIfVectors({ kind: "scottishMarginal" }),
  ...selectUkWhatIfVectors({ kind: "studentLoanMulti" }),
];

describe("the core what-if equals the catalogue what-if on every take-home vector", () => {
  it.each(VECTORS.map((v) => [v.id, v] as const))("%s", (_id, v) => {
    const s = scenarioOf(v);
    expect(computeUkTakeHomeLabelled(s)).toEqual(computeUkTakeHome(s));
    for (const delta of [-2500, -1, 1, 1160, 8960]) {
      expect(whatIfSacrificeChangeCore(s, delta)).toEqual(whatIfSacrificeChange(s, delta));
    }
  });
});

describe("the core what-if equals the catalogue what-if across a grid", () => {
  const regions: ReadonlyArray<UkTaxRegion> = ["ENGLAND_NI_WALES", "SCOTLAND"];
  const methods: ReadonlyArray<UkPensionMethod | undefined> = [
    undefined,
    "salary-sacrifice",
    "net-pay",
    "relief-at-source",
  ];
  const salaries = [0, 12_570, 32_000, 58_000, 99_000, 112_000, 125_140, 180_000];
  const cases = SUPPORTED_UK_TAX_YEARS.flatMap((taxYear) =>
    regions.flatMap((region) =>
      methods.flatMap((method) => salaries.map((salary) => ({ taxYear, region, method, salary }))),
    ),
  );

  it.each(cases.map((c) => [`${c.taxYear} ${c.region} ${c.method ?? "assumed"} ${c.salary}`, c]))(
    "%s",
    (_name, { taxYear, region, method, salary }) => {
      const s: UkIncomeScenario = {
        taxYear,
        region,
        salary,
        studentLoans: salary > 50_000 ? ["plan2"] : [],
      };
      // Left off, not undefined, when not set: an unset method is the engine's assumption.
      if (method) {
        s.pension = { method, pct: 5 };
      }
      if (salary === 58_000) {
        s.childBenefit = { children: 2 };
      }
      for (const delta of [-3000, 500, Math.round(salary * 0.04)]) {
        let catalogue: unknown;
        let core: unknown;
        try {
          catalogue = whatIfSacrificeChange(s, delta);
        } catch (error) {
          catalogue = error instanceof Error ? error.message : error;
        }
        try {
          core = whatIfSacrificeChangeCore(s, delta);
        } catch (error) {
          core = error instanceof Error ? error.message : error;
        }
        expect(core).toEqual(catalogue);
      }
    },
  );
});

describe("whatIfSacrificeChangeCore by hand", () => {
  it("58,000 by net pay, 8% up to 10%: 1,160 more at 40% relief", () => {
    // 58,000 x 2% = 1,160 more a year from pay before Income Tax; NI is on the full salary (net
    // pay), so it does not move. The whole 1,160 is in the higher rate band: 464 less tax.
    // Take-home falls 1,160 - 464 = 696. 2026/27, England: core and what-if vectors signed.
    const r = whatIfSacrificeChangeCore(
      { taxYear: "2026/27", salary: 58_000, pension: { method: "net-pay", pct: 8 } },
      1160,
    );
    expect(r.components).toEqual({
      incomeTax: -464,
      nationalInsurance: 0,
      studentLoan: 0,
      hicbc: 0,
      pension: 1160,
    });
    expect(r.deltaTakeHome).toBe(-696);
    expect(r.deltaPensionGross).toBe(1160);
    expect(r.before.verification).toEqual({ core: "verified", whatIf: "verified" });
  });

  it("no pension saved: salary sacrifice is assumed and said", () => {
    // 32,000, no pension; 1,000 sacrificed: 20% tax and 8% NI saved = 280, take-home -720.
    const r = whatIfSacrificeChangeCore({ taxYear: "2026/27", salary: 32_000 }, 1000);
    expect(r.deltaTakeHome).toBe(-720);
    expect(r.after.pensionMethod).toBe("salary-sacrifice");
    expect(r.after.assumptions.at(-1)).toEqual({ code: "pensionMethodAssumed", unverified: false });
    expect(r.before.assumptions.some((a) => a.code === "pensionMethodAssumed")).toBe(false);
  });

  it("a cut below nothing stops at no contribution", () => {
    // 1,000 a year paid; a 2,500 cut leaves 0, so the pension falls by 1,000 only.
    const r = whatIfSacrificeChangeCore(
      { taxYear: "2026/27", salary: 40_000, pension: { method: "salary-sacrifice", amount: 1000 } },
      -2500,
    );
    expect(r.components.pension).toBe(-1000);
    expect(r.after.pensionEmployee).toBe(0);
  });

  it("a provisional year is labelled unverified", () => {
    const r = whatIfSacrificeChangeCore({ taxYear: "2027/28", salary: 40_000 }, 500);
    expect(r.before.verification.core).toBe("unverified");
    expect(r.after.isUnverifiedEstimate).toBe(true);
  });
});
