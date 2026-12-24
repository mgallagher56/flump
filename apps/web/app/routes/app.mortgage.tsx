import type { ReactElement } from "react";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { data } from "react-router";
import MortgageContainer from "~/containers/mortgage/MortgageContainer";
import { mortgageLineCharts } from "~/features/accounts/accountLines.server";
import { loadWorkspaceSnapshot } from "~/services/backend-client.server";
import { londonMonth } from "~/utils/londonMonth";

export const meta: MetaFunction = () => [{ title: "Mortgage | Flump" }];

export const loader = async (args: LoaderFunctionArgs) => {
  // Tax records give each rental property's rent, entered once in Self Assessment (L22).
  const workspace = await loadWorkspaceSnapshot(args, { includeTax: true });
  const { accounts, accountDetails, userProfile, user, taxRecords } = workspace;
  // The current Europe/London month ends the recorded balances section (E30 v2 V3), as on history.
  return data({
    accounts,
    accountDetails,
    userProfile,
    user,
    taxRecords,
    currentMonth: londonMonth(),
    balanceLines: mortgageLineCharts(workspace),
  });
};

const MortgageRoute = (): ReactElement => {
  return <MortgageContainer />;
};

export default MortgageRoute;

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
