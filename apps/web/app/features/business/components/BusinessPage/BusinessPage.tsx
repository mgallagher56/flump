import { BUSINESS_RECEIPT_CHECK, BUSINESS_SAVED } from "@flump/copy/business";
import { displayCurrency } from "@flump/format";
import type { FC } from "react";
import { useLoaderData } from "react-router";
import { useIntentSave } from "~/hooks/useIntentSave";
import type { BusinessIntent } from "../../business";
import type { loadBusiness } from "../../business.server";
import { BusinessView } from "../BusinessView/BusinessView";
import type { BusinessPageName } from "../BusinessView/BusinessView";

/** One page of the business, on the data and saves its three routes share. */
export const BusinessPage: FC<{ page: BusinessPageName }> = ({ page }) => {
  const { business, costs, payments, today } = useLoaderData<typeof loadBusiness>();
  const { save, state } = useIntentSave<BusinessIntent>(BUSINESS_SAVED, BUSINESS_RECEIPT_CHECK);
  return (
    <BusinessView
      business={business}
      costs={costs}
      currency={displayCurrency()}
      page={page}
      payments={payments}
      save={save}
      state={state}
      today={today}
    />
  );
};
