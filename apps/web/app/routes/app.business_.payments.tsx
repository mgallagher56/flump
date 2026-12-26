import { BUSINESS_PAGE } from "@flump/copy/business";
import type { ReactElement } from "react";
import type { MetaFunction } from "react-router";
import { paymentsBody } from "~/features/business/bodies/payments";
import { businessAction, loadBusiness } from "~/features/business/business.server";
import { BusinessPage } from "~/features/business/components/BusinessPage/BusinessPage";
import { revalidateOnRefusal } from "~/services/conflict";

// The company's own name stays out of the browser's history and tab titles.
export const meta: MetaFunction = () => [{ title: `${BUSINESS_PAGE.paymentsTab} | Flump` }];

export const loader = loadBusiness;
export const action = businessAction;
export const shouldRevalidate = revalidateOnRefusal;

export default function BusinessPaymentsRoute(): ReactElement {
  return <BusinessPage body={paymentsBody} page="payments" />;
}

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
