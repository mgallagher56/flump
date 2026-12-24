import { YEAR_PLAN } from "@flump/copy/yearPlan";
import { yearPlanFactsFromRows } from "@flump/finance-engine";
import { useMemo } from "react";
import type { ReactElement } from "react";
import { data, useLoaderData } from "react-router";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { YearPlanPage } from "~/features/year-plan/components/YearPlanPage/YearPlanPage";
import { useYearStart } from "~/features/year-plan/useYearStart";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { useUkRules } from "~/hooks/useUkRules";
import { loadWorkspaceSnapshot } from "~/services/backend-client.server";

export const meta: MetaFunction = () => [{ title: `${YEAR_PLAN.title} | Flump` }];

export const loader = async (args: LoaderFunctionArgs) => {
  const { accounts, accountDetails, budgetEntries, userProfile } = await loadWorkspaceSnapshot(
    args,
    { includeBudget: true },
  );
  return data({ accounts, accountDetails, budgetEntries, userProfile });
};

export default function YearPlanRoute(): ReactElement {
  const { accounts, accountDetails, budgetEntries, userProfile } = useLoaderData<typeof loader>();
  const facts = useMemo(
    () =>
      yearPlanFactsFromRows({
        accounts,
        budgetEntries,
        details: accountDetails,
        profile: userProfile,
        today: new Date(),
      }),
    [accounts, accountDetails, budgetEntries, userProfile],
  );
  return (
    <YearPlanPage
      facts={facts}
      showsMoneyInOut={useRolloutFeatures()?.includes("moneyInOut") === true}
      ukRules={useUkRules()}
      yearStart={useYearStart()}
    />
  );
}

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
