import type { ReactElement } from "react";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { data } from "react-router";
import BudgetContainer from "~/containers/budget/BudgetContainer";
import { loadHouseholdBudget } from "~/features/household/household.server";
import { loadPlanUse } from "~/features/plans/plans.server";
import { loadWorkspaceSnapshot } from "~/services/backend-client.server";
import { getAuthSession, requireAccessToken } from "~/utils/auth.server";

export const meta: MetaFunction = () => [{ title: "Budget | Flump" }];

export const loader = async (args: LoaderFunctionArgs) => {
  const { accessToken } = await getAuthSession(args, { ensureSignedIn: true });
  const token = requireAccessToken({ accessToken });
  const [{ accounts, accountDetails, budgetEntries, userProfile, user }, householdBudget, planUse] =
    await Promise.all([
      loadWorkspaceSnapshot(args, { includeBudget: true }),
      loadHouseholdBudget(token, args.request.signal),
      loadPlanUse(args),
    ]);

  return data({
    accounts,
    accountDetails,
    budgetEntries,
    userProfile,
    user,
    householdBudget,
    planUse,
  });
};

const BudgetRoute = (): ReactElement => {
  return <BudgetContainer />;
};

export default BudgetRoute;

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
