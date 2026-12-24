import { describe, expect, it } from "vite-plus/test";
import { planBasisFrom, planOutcome } from "./planBasis";
import {
  CAR_CHANGE,
  EMPTY_ROWS,
  NO_SAVINGS_ROWS,
  PAY_STOP,
  PLAN_ROWS,
  RENT_CHANGE,
} from "./plans.fixtures";

describe("planOutcome", () => {
  it("sets the plan beside the person's own figures, from the saved rows", () => {
    const { comparison, stopsIncome } = planOutcome(planBasisFrom(PLAN_ROWS), [
      CAR_CHANGE,
      RENT_CHANGE,
    ]);
    const [next] = comparison.periods;
    expect([next.from, next.to]).toEqual(["2027-01", "2027-12"]);
    expect(next.sides?.yours.leftOver).toBe(3600); // 12 x 300
    expect(next.sides?.withPlan.leftOver).toBe(-1100); // 3,600 - 4,000 car - 7 x 100 rent
    expect(stopsIncome).toBe(false);
  });

  it("knows a plan that stops money coming in from one that stops a cost", () => {
    const basis = planBasisFrom(PLAN_ROWS);
    expect(planOutcome(basis, [PAY_STOP]).stopsIncome).toBe(true);
    expect(planOutcome(basis, [{ ...PAY_STOP, line: RENT_CHANGE.line }]).stopsIncome).toBe(false);
  });

  it("has no balance or breathing room without a savings account", () => {
    const { comparison, breathingRoom } = planOutcome(planBasisFrom(NO_SAVINGS_ROWS), [CAR_CHANGE]);
    expect(comparison.periods[0].sides?.withPlan.balance).toBeNull();
    expect(breathingRoom).toEqual({ yours: null, withPlan: null });
  });

  it("has no left over figure without a budget", () => {
    const { comparison } = planOutcome(planBasisFrom(EMPTY_ROWS), [CAR_CHANGE]);
    expect(comparison.periods[0].sides?.withPlan.leftOver ?? null).toBeNull();
  });
});
