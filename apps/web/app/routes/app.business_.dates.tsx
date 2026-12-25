import { BUSINESS_DATES } from "@flump/copy/businessMoney";
import type { ReactElement } from "react";
import type { MetaFunction } from "react-router";
import { datesBody } from "~/features/business/bodies/dates";
import { businessAction, loadBusiness } from "~/features/business/business.server";
import { BusinessPage } from "~/features/business/components/BusinessPage/BusinessPage";
import { revalidateOnRefusal } from "~/services/conflict";

// The company's own name stays out of the browser's history and tab titles.
export const meta: MetaFunction = () => [{ title: `${BUSINESS_DATES.tab} | Flump` }];

export const loader = loadBusiness;
export const action = businessAction;
export const shouldRevalidate = revalidateOnRefusal;

export default function BusinessDatesRoute(): ReactElement {
  return <BusinessPage body={datesBody} page="dates" />;
}

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
