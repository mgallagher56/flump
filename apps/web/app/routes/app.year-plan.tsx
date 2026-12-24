import { YEAR_PLAN } from "@flump/copy/yearPlan";
import { yearPlanFactsFromRows } from "@flump/finance-engine";
import type { BudgetPageRows, YearPlanFacts } from "@flump/finance-engine";
import type { ReactElement } from "react";
import { data, useLoaderData } from "react-router";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { YearPlanPage } from "~/features/year-plan/components/YearPlanPage/YearPlanPage";
import { useYearStart } from "~/features/year-plan/useYearStart";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { useUkRules } from "~/hooks/useUkRules";
import { loadWorkspaceSnapshot } from "~/services/backend-client.server";

export const meta: MetaFunction = () => [{ title: `${YEAR_PLAN.title} | Flump` }];

export const loader = async (args: LoaderFunctionArgs) =>
  data({ facts: factsOf(await loadWorkspaceSnapshot(args, { includeBudget: true })) });

function factsOf(rows: {
  accounts: BudgetPageRows["accounts"];
  accountDetails: BudgetPageRows["details"];
  budgetEntries: BudgetPageRows["budgetEntries"];
  userProfile: BudgetPageRows["profile"];
}): YearPlanFacts {
  return yearPlanFactsFromRows({
    accounts: rows.accounts,
    budgetEntries: rows.budgetEntries,
    details: rows.accountDetails,
    profile: rows.userProfile,
    today: new Date(),
  });
}

export default function YearPlanRoute(): ReactElement {
  const { facts } = useLoaderData<typeof loader>();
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
