import type { ReactElement } from "react";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { data } from "react-router";
import TakeHomeContainer from "~/containers/takeHome/TakeHomeContainer";
import { loadPayHistory } from "~/features/take-home/payHistory.server";
import { loadWorkspaceSnapshot } from "~/services/backend-client.server";
import { getAuthSession } from "~/utils/auth.server";

export const meta: MetaFunction = () => [{ title: "Income | Flump" }];

export const loader = async (args: LoaderFunctionArgs) => {
  const [{ userProfile, user }, payHistory] = await Promise.all([
    loadWorkspaceSnapshot(args),
    getAuthSession(args, { ensureSignedIn: true }).then(({ accessToken }) =>
      loadPayHistory(accessToken, args.request.signal),
    ),
  ]);
  return data({ userProfile, user, payHistory });
};

const TakeHomeRoute = (): ReactElement => {
  return <TakeHomeContainer />;
};

export default TakeHomeRoute;

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
