import { describe, expect, it } from "vite-plus/test";
import { AgentUpdateProfileFinanceRequest, PROFILE_FINANCE_FIELDS } from "./domains/profile.js";
import {
  AgentUpdateRetirementPlanRequest,
  UpsertRetirementPlanRequest,
} from "./domains/retirement.js";

const ok = (body: unknown) => UpsertRetirementPlanRequest.safeParse(body).success;

describe("UpsertRetirementPlanRequest ages", () => {
  it("needs the plan-to age to be after the retirement age", () => {
    // The rule: planToAge must be greater than retirementAge, so 68 after 67 passes, and the same
    // age or an earlier one is refused.
    expect(ok({ retirementAge: 67, planToAge: 68 })).toBe(true);
    expect(ok({ retirementAge: 67, planToAge: 67 })).toBe(false);
    expect(ok({ retirementAge: 67, planToAge: 60 })).toBe(false);
  });

  it("names planToAge as the field at fault", () => {
    const result = UpsertRetirementPlanRequest.safeParse({ retirementAge: 67, planToAge: 60 });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path)).toEqual([["planToAge"]]);
  });

  it("checks the order only when both ages are given", () => {
    // Either age left out or cleared to null leaves nothing to compare.
    expect(ok({ retirementAge: 67 })).toBe(true);
    expect(ok({ planToAge: 60 })).toBe(true);
    expect(ok({ retirementAge: null, planToAge: 60 })).toBe(true);
    expect(ok({ retirementAge: 67, planToAge: null })).toBe(true);
  });
});

describe("agent change set schemas (retirement_plan, profile_finance)", () => {
  it("keeps the form's age rule on the retirement plan edit, on the edge", () => {
    expect(
      AgentUpdateRetirementPlanRequest.safeParse({ retirementAge: 67, planToAge: 68 }).success,
    ).toBe(true);
    expect(
      AgentUpdateRetirementPlanRequest.safeParse({ retirementAge: 67, planToAge: 67 }).success,
    ).toBe(false);
  });

  it("never lets an agent set a name, the email or the picture", () => {
    expect(PROFILE_FINANCE_FIELDS).not.toContain("firstName");
    expect(PROFILE_FINANCE_FIELDS).not.toContain("lastName");
    expect(PROFILE_FINANCE_FIELDS).not.toContain("avatarUrl");
    for (const key of ["firstName", "lastName", "avatarUrl"]) {
      expect(
        AgentUpdateProfileFinanceRequest.safeParse({ [key]: "x" }).error?.issues[0]?.path,
      ).toEqual([key]);
    }
    expect(AgentUpdateProfileFinanceRequest.safeParse({ email: "a@b.test" }).success).toBe(false);
  });
});
