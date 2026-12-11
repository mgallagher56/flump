import { BadRequestException } from "@nestjs/common";
import type { EntityManager } from "typeorm";
import { describe, expect, it, vi } from "vite-plus/test";
import type { RetirementPlan } from "../../entities/retirement-plan.entity";
import { createPlanIn } from "./retirement-plan-writes";

/** A manager whose every repository finds no tombstone and records the rows saved. */
function manager() {
  const save = vi.fn(async (row: Partial<RetirementPlan>) => ({ ...row, updatedAt: new Date() }));
  const em: EntityManager = Object.assign(Object.create(null), {
    getRepository: () => ({
      exists: async () => false,
      create: (row: Partial<RetirementPlan>) => row,
      save,
    }),
  });
  return { em, save };
}

describe("createPlanIn", () => {
  it("refuses ages out of order with a 400 before saving, on the edge", async () => {
    // A caller that skipped the request schema: the database CHECK would answer a 500 instead.
    const refused = manager();
    await expect(
      createPlanIn(refused.em, "user-1", { retirementAge: 70, planToAge: 70 }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(refused.save).not.toHaveBeenCalled();

    const saved = manager();
    await createPlanIn(saved.em, "user-1", { retirementAge: 69, planToAge: 70 });
    expect(saved.save).toHaveBeenCalledTimes(1);
  });
});
