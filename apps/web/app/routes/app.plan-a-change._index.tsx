import { PLAN_A_CHANGE } from "@flump/copy/planAChange";
import type { ReactElement } from "react";
import type { MetaFunction } from "react-router";
import { useLoaderData } from "react-router";
import { PlanList } from "~/features/plans/components/PlanList/PlanList";
import { loadPlanList, plansAction } from "~/features/plans/plans.server";
import { revalidateOnRefusal } from "~/services/conflict";

export const meta: MetaFunction = () => [{ title: `${PLAN_A_CHANGE.title} | Flump` }];

export const loader = loadPlanList;
export const action = plansAction;
export const shouldRevalidate = revalidateOnRefusal;

export default function PlansRoute(): ReactElement {
  return <PlanList {...useLoaderData<typeof loader>()} />;
}

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
