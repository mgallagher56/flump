import { payRiseSavedValues } from "@flump/finance-engine/calculators";
import { selectPayPage } from "@flump/finance-engine/pay";
import type { StoredProfile } from "@flump/finance-engine/pay";
import {
  PAY_RISE_SLUG,
  payRiseFromPayHref,
  payRiseHandOver,
  payRiseHandOverFromParams,
} from "./payRiseHandOver";

/** Pay's page for a saved profile, as `usePayData` builds it. */
const payPage = (profile: StoredProfile & { annualSalary: number }) =>
  selectPayPage({ profile, annualSalary: profile.annualSalary, taxYear: "2026/27" });

const EMPLOYEE: StoredProfile & { annualSalary: number } = {
  annualSalary: 52_000,
  employmentType: "employed",
  taxRegion: "ENGLAND",
  studentLoanPlans: ["PLAN_2"],
  pensionPercent: 5,
  isSalarySacrifice: true,
};

describe("the Pay hand-over to the pay rise tool", () => {
  it("hands over the saved pay facts as web's take-home page does", () => {
    expect(payRiseHandOver(payPage(EMPLOYEE))).toEqual({
      salary: 52_000,
      taxRegion: "ENGLAND",
      studentLoanPlans: ["PLAN_2"],
      isSalarySacrifice: true,
      pensionPercent: 5,
      taxYear: "2026/27",
    });
  });

  it("salary sacrifice is off for a self-employed person, and no pension saved reads 0", () => {
    const saved = payRiseHandOver(
      payPage({ ...EMPLOYEE, employmentType: "self-employed", pensionPercent: null }),
    );
    expect(saved.isSalarySacrifice).toBe(false);
    expect(saved.pensionPercent).toBe(0);
  });

  it("goes through the route's params and back unchanged", () => {
    const page = payPage(EMPLOYEE);
    const href = payRiseFromPayHref(page);
    expect(href.pathname).toBe("/calculators/[slug]");
    expect(href.params).toEqual({
      slug: PAY_RISE_SLUG,
      from: "pay",
      salary: "52000",
      region: "ENGLAND",
      loans: "PLAN_2",
      sacrifice: "1",
      pension: "5",
      year: "2026/27",
    });
    expect(payRiseHandOverFromParams(href.params)).toEqual(payRiseHandOver(page));
  });

  it("the tool's starting values from the hand-over: the engine's, with the pension in pounds", () => {
    const saved = payRiseHandOverFromParams(payRiseFromPayHref(payPage(EMPLOYEE)).params);
    if (!saved) {
      throw new Error("expected the hand-over");
    }
    // 5% of £52,000 = £2,600; "PLAN_2" is Plan 2; England is the England, Wales and NI bands.
    expect(payRiseSavedValues(saved)).toMatchObject({
      grossPay: 52_000,
      region: "ENGLAND_NI_WALES",
      pensionMethod: "salary-sacrifice",
      pensionAmount: 2600,
      studentLoans: "plan2",
      childBenefit: false,
      taxYear: "2026/27",
    });
  });

  it("no hand-over without from=pay: the list and plain links start from web's examples", () => {
    expect(payRiseHandOverFromParams({})).toBeUndefined();
    expect(payRiseHandOverFromParams({ salary: "52000" })).toBeUndefined();
  });

  it("a param that is not a number reads 0, and no plans reads none", () => {
    expect(
      payRiseHandOverFromParams({ from: "pay", salary: "lots", pension: "", loans: "", year: "x" }),
    ).toEqual({
      salary: 0,
      taxRegion: null,
      studentLoanPlans: [],
      isSalarySacrifice: false,
      pensionPercent: 0,
      taxYear: "x",
    });
  });
});
