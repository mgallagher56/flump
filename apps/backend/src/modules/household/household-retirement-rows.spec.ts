// @vitest-environment node
import { computeRetirementPlan, retirementArgsFromRows } from "@flump/finance-engine/retirement";
import type { EntityManager, EntityTarget } from "typeorm";
import { describe, expect, it, vi } from "vite-plus/test";
import { Account } from "../../entities/account.entity";
import { BudgetEntry } from "../../entities/budget-entry.entity";
import { RetirementPlan } from "../../entities/retirement-plan.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import { savedPlanInputFromRow } from "../retirement/retirement.service";
import { computeMemberRetirement, loadRetirementRows } from "./household-retirement-rows";

const MEMBER = "user_member";
const NOW = new Date("2026-12-20T12:00:00Z");

const planRow = (): RetirementPlan =>
  Object.assign(new RetirementPlan(), {
    id: "plan-1",
    userId: MEMBER,
    retirementAge: 66,
    planToAge: 92,
    target: { kind: "typed", yearlyAmount: 24_000 },
    housingOverride: null,
    statePensionAge: 67,
    statePensionAnnualForecastGbp: 11_502.4,
    statePensionQualifyingYears: null,
    growthRates: { lower: 0.01, middle: 0.04, higher: 0.07 },
    inflationRate: 0.025,
    cashSavingsNominalRate: 0.03,
    realRentGrowthRate: 0,
    excludedAccountIds: [],
    createdAt: NOW,
    updatedAt: NOW,
  });

const profile = { birthYear: 1979, employmentType: "employed", annualSalary: 52_000 };
const pension = Object.assign(new Account(), {
  id: "acc-1",
  userId: MEMBER,
  name: "Workplace pension",
  type: "Pension",
  balance: 85_000,
  monthlyContribution: 400,
  isCurrent: true,
  currency: "GBP",
  ownership: "sole",
});

/** What the loader passes to a repository read. */
interface RepoOptions {
  where?: unknown;
  select?: Record<string, boolean>;
}

/** A manager whose repositories answer for one member and record what they were asked. */
const fakeManager = (plan: RetirementPlan | null) => {
  const calls: Array<{ entity: string; options: RepoOptions }> = [];
  const repo = (entity: string, one: unknown, many: Array<unknown>) => ({
    findOne: vi.fn(async (options: RepoOptions) => {
      calls.push({ entity, options });
      return one;
    }),
    find: vi.fn(async (options: RepoOptions) => {
      calls.push({ entity, options });
      return many;
    }),
  });
  const repos = new Map<EntityTarget<unknown>, ReturnType<typeof repo>>([
    [UserProfile, repo("UserProfile", profile, [])],
    [Account, repo("Account", null, [pension])],
    [BudgetEntry, repo("BudgetEntry", null, [])],
    [RetirementPlan, repo("RetirementPlan", plan, [])],
  ]);
  const manager: EntityManager = Object.assign(Object.create(null), {
    getRepository: (entity: EntityTarget<unknown>) => repos.get(entity),
  });
  return { manager, calls };
};

describe("household retirement rows (E34 C6)", () => {
  it("reads each table filtered by the member's own id, and only the profile facts the plan uses", async () => {
    const { manager, calls } = fakeManager(planRow());
    await loadRetirementRows(manager, MEMBER);
    expect(calls.map((c) => c.entity)).toEqual([
      "UserProfile",
      "Account",
      "BudgetEntry",
      "RetirementPlan",
    ]);
    for (const call of calls) {
      expect(call.options, call.entity).toMatchObject({ where: { userId: MEMBER } });
    }
    const profileSelect = calls[0]?.options.select ?? {};
    expect(profileSelect.birthYear).toBe(true);
    for (const personal of [
      "firstName",
      "lastName",
      "displayName",
      "avatarUrl",
      "monthlyTakeHome",
    ]) {
      expect(profileSelect[personal], personal).toBeUndefined();
    }
  });

  it("gives the same figures as the member's own page reading the plan through the retirement module", async () => {
    const row = planRow();
    const { manager } = fakeManager(row);
    const viaHousehold = await computeMemberRetirement(manager, MEMBER, NOW);
    const viaOwnPage = computeRetirementPlan(
      retirementArgsFromRows(
        {
          userProfile: profile,
          accounts: [pension],
          budgetEntries: [],
          retirementPlan: savedPlanInputFromRow(row),
        },
        NOW,
      ),
    );
    expect(viaHousehold.plan).not.toBeNull();
    expect(viaHousehold.plan).toEqual(viaOwnPage.plan);
  });

  it("no saved plan is no estimate (the fake has no write method, so nothing is created)", async () => {
    const { manager } = fakeManager(null);
    const computed = await computeMemberRetirement(manager, MEMBER, NOW);
    expect(computed.plan).toBeNull();
    expect(computed.built).toMatchObject({ ok: false, missing: ["retirementAge", "planToAge"] });
  });
});
