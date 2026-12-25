import type { PlanChange, PlanTry } from "@flump/finance-engine/plans";

export const PLANS_ROUTE = "/app/plan-a-change";
export const NEW_PLAN = "new";
export const NEW_PLAN_ROUTE = `${PLANS_ROUTE}/${NEW_PLAN}`;
export const TRY_PARAM = "try";
export const planTryPath = (option: PlanTry): string => `${NEW_PLAN_ROUTE}?${TRY_PARAM}=${option}`;
const START_PARAM = "start";
const NEXT_YEAR = "next-year";
export const NEXT_YEAR_PATH = `${NEW_PLAN_ROUTE}?${START_PARAM}=${NEXT_YEAR}`;
export const startsNextYear = (search: URLSearchParams): boolean =>
  search.get(START_PARAM) === NEXT_YEAR;
export const planPath = (id: string): string => `${PLANS_ROUTE}/${encodeURIComponent(id)}`;

export const PLAN_INTENTS = ["create-plan", "save-plan", "delete-plan"] as const;
export type PlanIntent = (typeof PLAN_INTENTS)[number];

export const PLAN_PARAM = "plan";
export const PLAN_CHANGE_PARAM = "change";

export const planUsePath = (planId: string, changeId: string): string =>
  `/app/budget?${new URLSearchParams({ [PLAN_PARAM]: planId, [PLAN_CHANGE_PARAM]: changeId })}`;

export interface PlanUseRequest {
  planId: string;
  changeId: string;
  change: PlanChange | null;
  failed: boolean;
}
