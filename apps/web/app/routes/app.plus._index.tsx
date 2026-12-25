import type { ReactElement } from "react";
import { data, useLoaderData } from "react-router";
import type { ActionFunctionArgs, LoaderFunctionArgs, MetaFunction } from "react-router";
import { useCameFromSetUp } from "~/features/ai-set-up/useCarriesOnSetUp";
import { PlusPage } from "~/features/plus/components/PlusPage/PlusPage";
import { billingAction, readEntitlements } from "~/features/plus/plus.server";
import { readPlusSharing } from "~/features/plus/plusSharing.server";
import { useBillingSession } from "~/features/plus/useBillingSession";
import { useRootData } from "~/hooks/useRootData";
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
    const [entitlements, sharing] = await Promise.all([
      readEntitlements(accessToken, args.request.signal),
      // Only which plans for two this person can move to: without it the page offers no move.
      readPlusSharing(accessToken, args.request.signal).catch((): null => null),
    ]);
    return data({ entitlements, canMoveTo: sharing?.canMoveTo ?? [] });
  } catch (error) {
    throwRouteError(error);
  }
};

/** Opens Stripe Checkout (from this page) or the customer portal (from Settings). */
export const action = (args: ActionFunctionArgs) => billingAction(args);

export default function PlusRoute(): ReactElement {
  const { entitlements, canMoveTo } = useLoaderData<typeof loader>();
  const billing = useBillingSession();
  const profile = useRootData()?.userProfile;
  return (
    <PlusPage
      cameFromSetUp={useCameFromSetUp()}
      canMoveTo={canMoveTo}
      enabledPages={profile?.enabledPages}
      entitlements={entitlements}
      outcome={billing.outcome}
      pending={billing.pending}
      worksForSelf={profile?.employmentType === "self-employed"}
      onCheckout={(plan, people) => billing.start("checkout", plan, people)}
      onMoveToTwo={(plan) => billing.start("change-to-two", plan)}
    />
  );
}

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
