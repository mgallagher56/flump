import { HOUSEHOLD_CURRENCY } from "@flump/copy/household";
import { Button, EmptyState } from "@repo/ui";
import type { FC } from "react";
import { Link } from "react-router";

export type HouseholdCurrencyNoticeProps =
  /** Dashboard, Accounts and History, when there is no recent rate to convert with. */
  | { reason: "noRates" }
  /** Retirement, which works from UK rules and is not converted. `otherName`: a first name, or null. */
  | { reason: "ukOnly"; otherName: string | null };

/**
 * Shown in place of household figures that cannot be given because they are in more than one
 * currency. The figures are never shown unconverted or with an account left out.
 */
export const HouseholdCurrencyNotice: FC<HouseholdCurrencyNoticeProps> = (props) => (
  <EmptyState
    action={
      <Button asChild variant="outline">
        <Link to="/app/settings?tab=household">{HOUSEHOLD_CURRENCY.manageHousehold}</Link>
      </Button>
    }
    description={
      props.reason === "noRates"
        ? HOUSEHOLD_CURRENCY.noRatesDescription
        : HOUSEHOLD_CURRENCY.ukOnlyDescription(props.otherName)
    }
    id="household-currency-notice"
    title={
      props.reason === "noRates" ? HOUSEHOLD_CURRENCY.noRatesTitle : HOUSEHOLD_CURRENCY.ukOnlyTitle
    }
  />
);
