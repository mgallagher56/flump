import { payRiseSavedValues } from "@flump/finance-engine/calculators";
import { selectPayPage } from "@flump/finance-engine/pay";
import type { StoredProfile } from "@flump/finance-engine/pay";
import {
  clearPayRiseHandOver,
  openPayRiseFromPay,
  PAY_RISE_HAND_OVER_MS,
  PAY_RISE_SLUG,
  payRiseHandOver,
  peekPayRiseHandOver,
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
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date("2026-12-04T12:00:00Z") });
    clearPayRiseHandOver();
  });
  afterEach(() => {
    clearPayRiseHandOver();
    jest.useRealTimers();
  });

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

  it("opens the tool's plain route, with nothing of the saved pay in it", () => {
    const push = jest.fn();
    openPayRiseFromPay({ push }, payPage(EMPLOYEE));
    expect(push).toHaveBeenCalledTimes(1);
    expect(push).toHaveBeenCalledWith({
      pathname: "/calculators/[slug]",
      params: { slug: PAY_RISE_SLUG },
    });
  });

  it("leaves the saved pay in memory until the tool takes it, once", () => {
    expect(peekPayRiseHandOver()).toBeUndefined();
    openPayRiseFromPay({ push: jest.fn() }, payPage(EMPLOYEE));
    // Read more than once as the tool first renders: the same details each time.
    expect(peekPayRiseHandOver()).toEqual(payRiseHandOver(payPage(EMPLOYEE)));
    expect(peekPayRiseHandOver()).toEqual(payRiseHandOver(payPage(EMPLOYEE)));
    clearPayRiseHandOver();
    expect(peekPayRiseHandOver()).toBeUndefined();
  });

  it("a hand-over the tool never took is dropped after its wait", () => {
    openPayRiseFromPay({ push: jest.fn() }, payPage(EMPLOYEE));
    jest.advanceTimersByTime(PAY_RISE_HAND_OVER_MS);
    // On the edge: still there.
    expect(peekPayRiseHandOver()).toBeDefined();
    jest.advanceTimersByTime(1);
    expect(peekPayRiseHandOver()).toBeUndefined();
  });

  it("the tool's starting values from the hand-over: the engine's, with the pension in pounds", () => {
    openPayRiseFromPay({ push: jest.fn() }, payPage(EMPLOYEE));
    const saved = peekPayRiseHandOver();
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
});
