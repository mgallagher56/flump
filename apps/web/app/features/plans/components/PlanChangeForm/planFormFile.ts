import type { planForm } from "./planForm";

export type PlanForm = typeof planForm;

let fetched: PlanForm | null = null;

export const fetchedPlanForm = (): PlanForm | null => fetched;

export const fetchPlanForm = async (): Promise<PlanForm> => {
  const module = await import("./planForm");
  fetched = module.planForm;
  return fetched;
};
