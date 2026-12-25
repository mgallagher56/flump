import { PlanDto } from "@flump/api-contract";
import type { PlanChange } from "@flump/api-contract";

export const PLAN_ID = "77777777-7777-4777-8777-777777777701";
export const SOFA: PlanChange = {
  id: "77777777-7777-4777-8777-777777777711",
  kind: "add",
  name: "Sofa",
  category: "expenses",
  isIncome: false,
  isEssential: false,
  amount: 900,
  frequency: "monthly",
  startMonth: "2027-02",
  endMonth: "2027-02",
};

export const savedPlan = (over: Partial<PlanDto> = {}): PlanDto =>
  PlanDto.parse({
    id: PLAN_ID,
    name: "New sofa",
    changes: [SOFA],
    createdAt: "2026-11-01T09:00:00.000Z",
    updatedAt: "2026-11-12T09:00:00.000Z",
    ...over,
  });
