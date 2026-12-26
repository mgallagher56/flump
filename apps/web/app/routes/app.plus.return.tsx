import type { ReactElement } from "react";
import { data, useFetcher, useLoaderData } from "react-router";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { useCarriesOnSetUp } from "~/features/ai-set-up/useCarriesOnSetUp";
import { PlusReturn } from "~/features/plus/components/PlusReturn/PlusReturn";
import { useEntitlementPoll } from "~/features/plus/useEntitlementPoll";
import { BackendError } from "~/services/backend-error";
import { readEntitlements } from "~/services/entitlements.server";
import { throwRouteError } from "~/services/route-error.server";
import { getAuthSession } from "~/utils/auth.server";

export const meta: MetaFunction = () => [{ title: "Confirming your payment | Flump" }];

/** This page's own path: the poll reads its loader again. */
const RETURN_PATH = "/app/plus/return";

/**
 * Where Stripe Checkout sends people back (`?session_id=` is not read: the webhook grants Plus).
 * The entitlement is read here, then again every 2 seconds for up to 30 while it is not Plus yet.
 * A failed read counts as "not yet", so the page keeps waiting calmly.
 */
export const loader = async (args: LoaderFunctionArgs) => {
  const { accessToken } = await getAuthSession(args, { ensureSignedIn: true });
  if (!accessToken) {
    throwRouteError(new BackendError("unauthorised", "/me/entitlements"));
  }
  try {
    const entitlements = await readEntitlements(accessToken, args.request.signal);
    // Their own Plus: somebody whose Plus another person pays for has "plus" before they pay.
    return data({ plus: entitlements.plus && !entitlements.shared });
  } catch (error) {
    // A redirect (sign in again) goes on; a backend failure is "not yet".
    if (!(error instanceof BackendError)) {
      throw error;
    }
    return data({ plus: false });
  }
};

export default function PlusReturnRoute(): ReactElement {
  const first = useLoaderData<typeof loader>();
  const fetcher = useFetcher<typeof loader>();
  const plus = (fetcher.data ?? first).plus;
  const status = useEntitlementPoll(plus, () => {
    void fetcher.load(RETURN_PATH);
  });
  return <PlusReturn carriesOn={useCarriesOnSetUp()} status={status} />;
}

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
