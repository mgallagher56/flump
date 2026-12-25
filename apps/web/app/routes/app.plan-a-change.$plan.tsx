import { PLAN_A_CHANGE } from "@flump/copy/planAChange";
import type { ReactElement } from "react";
import type { MetaFunction } from "react-router";
import { useLoaderData } from "react-router";
import { PlanEditor } from "~/features/plans/components/PlanEditor/PlanEditor";
import { NEW_PLAN } from "~/features/plans/plans";
import { loadPlan, plansAction } from "~/features/plans/plans.server";
import { revalidateOnConflict } from "~/services/conflict";

export const meta: MetaFunction = ({ params }) => [
  { title: `${params.plan === NEW_PLAN ? PLAN_A_CHANGE.newPlan : PLAN_A_CHANGE.title} | Flump` },
];

export const loader = loadPlan;
export const action = plansAction;
export const shouldRevalidate = revalidateOnConflict;

export default function PlanRoute(): ReactElement {
  const { plan, tryOption, asksNextYear, ...page } = useLoaderData<typeof loader>();
  return (
    <PlanEditor
      key={plan?.id ?? `${NEW_PLAN}-${tryOption}-${asksNextYear}`}
      plan={plan}
      tryOption={tryOption}
      asksNextYear={asksNextYear}
      {...page}
    />
  );
}

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
