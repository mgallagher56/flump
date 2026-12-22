import { SPLIT_COSTS_PAGE } from "@flump/copy/splitCosts";
import type { ReactElement } from "react";
import type { MetaFunction } from "react-router";
import { useLoaderData } from "react-router";
import { SplitGroupView } from "~/features/split-costs/components/SplitGroupView/SplitGroupView";
import { loadSplitGroup, splitCostsAction } from "~/features/split-costs/splitCosts.server";
import { revalidateSplitCosts, useSplitCostsSave } from "~/features/split-costs/useSplitCostsSave";

// The group's own name stays out of the browser's history and tab titles.
export const meta: MetaFunction = () => [{ title: `${SPLIT_COSTS_PAGE.title} | Flump` }];

export const loader = loadSplitGroup;
export const action = splitCostsAction;

export const shouldRevalidate = revalidateSplitCosts;

export default function SplitGroupRoute(): ReactElement {
  const { group, activity, today } = useLoaderData<typeof loader>();
  const { save, state } = useSplitCostsSave();
  return (
    <SplitGroupView
      activity={activity}
      group={group}
      key={group.id}
      save={save}
      state={state}
      today={today}
    />
  );
}

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
