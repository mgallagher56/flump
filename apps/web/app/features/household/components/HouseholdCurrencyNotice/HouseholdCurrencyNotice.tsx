import { HOUSEHOLD_CURRENCY } from "@flump/copy/household";
import { Button, EmptyState } from "@repo/ui";
import type { FC } from "react";
import { Link } from "react-router";

export type HouseholdCurrencyNoticeProps =
  /** Dashboard, Accounts and History, when there is no recent rate to convert with. */
  | { reason: "noRates" }
  /** Retirement, which works from UK rules and is not converted. `otherName`: a first name, or null. */
  | { reason: "ukOnly"; otherName: string | null }
  /** Budget, whose shared costs are not converted. */
  | { reason: "budget"; otherName: string | null };

const words = (props: HouseholdCurrencyNoticeProps): { title: string; description: string } => {
  switch (props.reason) {
    case "noRates":
      return {
        title: HOUSEHOLD_CURRENCY.noRatesTitle,
        description: HOUSEHOLD_CURRENCY.noRatesDescription,
      };
    case "ukOnly":
      return {
        title: HOUSEHOLD_CURRENCY.ukOnlyTitle,
        description: HOUSEHOLD_CURRENCY.ukOnlyDescription(props.otherName),
      };
    case "budget":
      return {
        title: HOUSEHOLD_CURRENCY.budgetTitle,
        description: HOUSEHOLD_CURRENCY.budgetDescription(props.otherName),
      };
  }
};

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
    id="household-currency-notice"
    {...words(props)}
  />
);
