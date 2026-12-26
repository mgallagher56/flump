import { BUSINESS_PEOPLE } from "@flump/copy/businessPeople";
import type { ReactElement } from "react";
import type { MetaFunction } from "react-router";
import { peopleBody } from "~/features/business/bodies/people";
import { businessAction, loadBusiness } from "~/features/business/business.server";
import { BusinessPage } from "~/features/business/components/BusinessPage/BusinessPage";
import { revalidateOnRefusal } from "~/services/conflict";

export const meta: MetaFunction = () => [{ title: `${BUSINESS_PEOPLE.tab} | Flump` }];

export const loader = loadBusiness;
export const action = businessAction;
export const shouldRevalidate = revalidateOnRefusal;

export default function BusinessPeopleRoute(): ReactElement {
  return <BusinessPage body={peopleBody} page="people" />;
}

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
