import type { ReactElement } from "react";
import { data, useLoaderData } from "react-router";
import type { ActionFunctionArgs, LoaderFunctionArgs, MetaFunction } from "react-router";
import { PlusPage } from "~/features/plus/components/PlusPage/PlusPage";
import { billingAction, readEntitlements } from "~/features/plus/plus.server";
import { useBillingSession } from "~/features/plus/useBillingSession";
import { BackendError } from "~/services/backend-error";
import { throwRouteError } from "~/services/route-error.server";
import { getAuthSession } from "~/utils/auth.server";

export const meta: MetaFunction = () => [{ title: "Flump Plus | Flump" }];

/**
 * The Plus page (rollout area `plus`: the area gate answers "Coming soon" while it is off). It
 * reads the caller's entitlement, so someone with Plus is told so rather than offered Checkout.
 */
export const loader = async (args: LoaderFunctionArgs) => {
  const { accessToken } = await getAuthSession(args, { ensureSignedIn: true });
  if (!accessToken) {
    throwRouteError(new BackendError("unauthorised", "/me/entitlements"));
  }
  try {
    return data({ entitlements: await readEntitlements(accessToken, args.request.signal) });
  } catch (error) {
    throwRouteError(error);
  }
};

/** Opens Stripe Checkout (from this page) or the customer portal (from Settings). */
export const action = (args: ActionFunctionArgs) => billingAction(args);

export default function PlusRoute(): ReactElement {
  const { entitlements } = useLoaderData<typeof loader>();
  const billing = useBillingSession();
  return (
    <PlusPage
      entitlements={entitlements}
      outcome={billing.outcome}
      pending={billing.pending}
      onCheckout={(plan) => billing.start("checkout", plan)}
    />
  );
}

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
