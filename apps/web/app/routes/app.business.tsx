import { BUSINESS_PAGE, BUSINESS_RECEIPT_CHECK, BUSINESS_SAVED } from "@flump/copy/business";
import { displayCurrency } from "@flump/format";
import type { ReactElement } from "react";
import type { MetaFunction } from "react-router";
import { useLoaderData } from "react-router";
import type { BusinessIntent } from "~/features/business/business";
import { businessAction, loadBusiness } from "~/features/business/business.server";
import { BusinessView } from "~/features/business/components/BusinessView/BusinessView";
import { useIntentSave } from "~/hooks/useIntentSave";
import { revalidateOnRefusal } from "~/services/conflict";

// The company's own name stays out of the browser's history and tab titles.
export const meta: MetaFunction = () => [{ title: `${BUSINESS_PAGE.title} | Flump` }];

export const loader = loadBusiness;
export const action = businessAction;
export const shouldRevalidate = revalidateOnRefusal;

export default function BusinessRoute(): ReactElement {
  const { business, costs, payments, today } = useLoaderData<typeof loader>();
  const { save, state } = useIntentSave<BusinessIntent>(BUSINESS_SAVED, BUSINESS_RECEIPT_CHECK);
  return (
    <BusinessView
      business={business}
      costs={costs}
      currency={displayCurrency()}
      payments={payments}
      save={save}
      state={state}
      today={today}
    />
  );
}

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
