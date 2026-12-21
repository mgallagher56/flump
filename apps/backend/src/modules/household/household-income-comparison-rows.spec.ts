import type { EntityManager } from "typeorm";
import { describe, expect, it, vi } from "vite-plus/test";
import { UserProfile } from "../../entities/user-profile.entity";
import { loadIncomeComparisonFacts } from "./household-income-comparison-rows";

const MEMBER = "user_member";

const managerWith = (profile: Partial<UserProfile> | null) => {
  const findOne = vi.fn(async () => (profile ? Object.assign(new UserProfile(), profile) : null));
  const getRepository = vi.fn(() => ({ findOne }));
  const manager: EntityManager = Object.assign(Object.create(null), { getRepository });
  return { manager, findOne, getRepository };
};

describe("loadIncomeComparisonFacts (E34 C6)", () => {
  it("reads only the member's own profile, and only the take-home columns", async () => {
    const { manager, findOne, getRepository } = managerWith(null);
    await loadIncomeComparisonFacts(manager, MEMBER);
    expect(getRepository).toHaveBeenCalledWith(UserProfile);
    expect(findOne).toHaveBeenCalledWith({
      where: { userId: MEMBER },
      select: {
        employmentType: true,
        annualSalary: true,
        pensionPercent: true,
        isSalarySacrifice: true,
        taxRegion: true,
        studentLoanPlans: true,
      },
    });
  });

  it("gives the saved facts, and no salary for a member with no profile", async () => {
    const saved = managerWith({
      annualSalary: 70_000,
      employmentType: "employed",
      pensionPercent: 5,
      isSalarySacrifice: true,
      taxRegion: "SCOTLAND",
      studentLoanPlans: [],
    });
    expect(await loadIncomeComparisonFacts(saved.manager, MEMBER)).toMatchObject({
      annualSalary: 70_000,
      employmentType: "employed",
      pensionPercent: 5,
      isSalarySacrifice: true,
      taxRegion: "SCOTLAND",
      studentLoanPlans: [],
    });
    const none = managerWith(null);
    expect(await loadIncomeComparisonFacts(none.manager, MEMBER)).toMatchObject({
      annualSalary: null,
      employmentType: null,
      pensionPercent: null,
      isSalarySacrifice: null,
    });
  });
});
