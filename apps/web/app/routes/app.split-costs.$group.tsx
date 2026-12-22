import { SPLIT_COSTS_PAGE, SPLIT_SAVED } from "@flump/copy/splitCosts";
import type { ReactElement } from "react";
import type { MetaFunction } from "react-router";
import { useLoaderData } from "react-router";
import { SplitGroupView } from "~/features/split-costs/components/SplitGroupView/SplitGroupView";
import type { SplitCostsIntent } from "~/features/split-costs/splitCosts";
import { loadSplitGroup, splitCostsAction } from "~/features/split-costs/splitCosts.server";
import { useIntentSave } from "~/hooks/useIntentSave";
import { revalidateOnRefusal } from "~/services/conflict";

// The group's own name stays out of the browser's history and tab titles.
export const meta: MetaFunction = () => [{ title: `${SPLIT_COSTS_PAGE.title} | Flump` }];

export const loader = loadSplitGroup;
export const action = splitCostsAction;

export const shouldRevalidate = revalidateOnRefusal;

export default function SplitGroupRoute(): ReactElement {
  const { group, activity, link, today } = useLoaderData<typeof loader>();
  const { save, state } = useIntentSave<SplitCostsIntent>(SPLIT_SAVED);
  return (
    <SplitGroupView
      activity={activity}
      group={group}
      key={group.id}
      linkToken={link?.token ?? null}
      save={save}
      state={state}
      today={today}
    />
  );
}

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
