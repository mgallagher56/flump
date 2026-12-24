import type { PlanUseDialog } from "./PlanUseDialog";

export type PlanUseDialogComponent = typeof PlanUseDialog;

export const fetchPlanUseDialog = async (): Promise<PlanUseDialogComponent> =>
  (await import("./PlanUseDialog")).PlanUseDialog;
