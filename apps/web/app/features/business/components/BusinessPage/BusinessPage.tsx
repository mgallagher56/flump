import { BUSINESS_RECEIPT_CHECK, BUSINESS_SAVED } from "@flump/copy/business";
import { displayCurrency } from "@flump/format";
import type { FC } from "react";
import { useLoaderData } from "react-router";
import { useIntentSave } from "~/hooks/useIntentSave";
import type { BusinessIntent } from "../../business";
import type { loadBusiness } from "../../business.server";
import type { BusinessPageBody } from "../../pageBody";
import { BusinessView } from "../BusinessView/BusinessView";
import type { BusinessPageName } from "../BusinessView/BusinessView";

type OwnPage = "home" | "costs";

export type BusinessPageProps =
  | { page: OwnPage; body?: undefined }
  | { page: Exclude<BusinessPageName, OwnPage>; body: BusinessPageBody };

/** One page of the business, on the data and saves its routes share. */
export const BusinessPage: FC<BusinessPageProps> = ({ page, body }) => {
  const { today, currency, ...overview } = useLoaderData<typeof loadBusiness>();
  const { save, state } = useIntentSave<BusinessIntent>(BUSINESS_SAVED, BUSINESS_RECEIPT_CHECK);
  return (
    <BusinessView
      {...overview}
      body={body}
      currency={currency ?? displayCurrency()}
      page={page}
      save={save}
      state={state}
      today={today}
    />
  );
};
