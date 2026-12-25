import { YEAR_PLAN } from "@flump/copy/yearPlan";
import { goalOrderFactsFromRows, yearPlanFactsFromRows } from "@flump/finance-engine";
import type { BudgetPageRows } from "@flump/finance-engine";
import { lazy, Suspense } from "react";
import type { FC, ReactElement } from "react";
import { data, useLoaderData, useRevalidator } from "react-router";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { readUserGoals } from "~/features/savings/goalActions.server";
import { YearPlanPage } from "~/features/year-plan/components/YearPlanPage/YearPlanPage";
import { useGoalOrder } from "~/features/year-plan/useGoalOrder";
import { useYearStart } from "~/features/year-plan/useYearStart";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { useUkRules } from "~/hooks/useUkRules";
import { loadWorkspaceSnapshot } from "~/services/backend-client.server";
import { loadRootFeatures } from "~/services/root-features.server";

const nothing = { default: () => null };
const ThingsToTry = lazy<FC>(() =>
  import("~/features/plans/components/ThingsToTry/ThingsToTry").then(
    (module) => ({ default: module.ThingsToTry }),
    () => nothing,
  ),
);

export const meta: MetaFunction = () => [{ title: `${YEAR_PLAN.title} | Flump` }];

export const loader = async (args: LoaderFunctionArgs) => {
  const { signal } = args.request;
  const workspace = await loadWorkspaceSnapshot(args, { includeBudget: true });
  const { accessToken } = workspace;
  const features = accessToken ? await loadRootFeatures(accessToken, signal) : null;
  const rows = budgetRowsOf(workspace);
  const goals = features?.includes("goalsInOrder")
    ? await readUserGoals(accessToken, signal)
    : null;
  return data({
    facts: yearPlanFactsFromRows(rows),
    goalFacts: goals && goalOrderFactsFromRows({ ...rows, goals }),
  });
};

function budgetRowsOf(rows: {
  accounts: BudgetPageRows["accounts"];
  accountDetails: BudgetPageRows["details"];
  budgetEntries: BudgetPageRows["budgetEntries"];
  userProfile: BudgetPageRows["profile"];
}): BudgetPageRows {
  return {
    accounts: rows.accounts,
    budgetEntries: rows.budgetEntries,
    details: rows.accountDetails,
    profile: rows.userProfile,
    today: new Date(),
  };
}

export default function YearPlanRoute(): ReactElement {
  const { facts, goalFacts } = useLoaderData<typeof loader>();
  const features = useRolloutFeatures();
  const order = useGoalOrder();
  const { revalidate } = useRevalidator();
  return (
    <YearPlanPage
      facts={facts}
      goals={
        features?.includes("goalsInOrder")
          ? { facts: goalFacts, order, onRetry: () => void revalidate() }
          : undefined
      }
      showsMoneyInOut={features?.includes("moneyInOut") === true}
      showsNextYear={features?.includes("nextYearPlan") === true}
      ukRules={useUkRules()}
      yearStart={useYearStart()}
    >
      {features?.includes("plans") ? (
        <Suspense fallback={null}>
          <ThingsToTry />
        </Suspense>
      ) : null}
    </YearPlanPage>
  );
}

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
