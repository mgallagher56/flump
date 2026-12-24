import type { PlanChangeForm } from "./PlanChangeForm";

export type PlanChangeFormComponent = typeof PlanChangeForm;

let fetched: PlanChangeFormComponent | null = null;

export const fetchedPlanChangeForm = (): PlanChangeFormComponent | null => fetched;

export const fetchPlanChangeForm = async (): Promise<PlanChangeFormComponent> => {
  const module = await import("./PlanChangeForm");
  fetched = module.PlanChangeForm;
  return fetched;
};
