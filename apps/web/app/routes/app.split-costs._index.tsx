import { SPLIT_COSTS_PAGE, SPLIT_SAVED } from "@flump/copy/splitCosts";
import { displayCurrency } from "@flump/format";
import type { ReactElement } from "react";
import type { MetaFunction } from "react-router";
import { useLoaderData } from "react-router";
import { SplitGroupList } from "~/features/split-costs/components/SplitGroupList/SplitGroupList";
import type { SplitCostsIntent } from "~/features/split-costs/splitCosts";
import { loadSplitGroups, splitCostsAction } from "~/features/split-costs/splitCosts.server";
import { useIntentSave } from "~/hooks/useIntentSave";
import { useUserProfile } from "~/hooks/useUserProfile";
import { revalidateOnRefusal } from "~/services/conflict";

export const meta: MetaFunction = () => [{ title: `${SPLIT_COSTS_PAGE.title} | Flump` }];

export const loader = loadSplitGroups;
export const action = splitCostsAction;
export const shouldRevalidate = revalidateOnRefusal;

export default function SplitCostsRoute(): ReactElement {
  const { groups } = useLoaderData<typeof loader>();
  const { profile } = useUserProfile();
  const { save, state } = useIntentSave<SplitCostsIntent>(SPLIT_SAVED);
  return (
    <SplitGroupList
      currency={displayCurrency()}
      groups={groups}
      state={state}
      yourName={profile.firstName ?? ""}
      onCreate={(payload) => save({ intent: "create-group", payload })}
    />
  );
}

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
