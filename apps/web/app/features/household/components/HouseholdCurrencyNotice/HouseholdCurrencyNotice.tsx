import { HOUSEHOLD_CURRENCY } from "@flump/copy/household";
import { Button, EmptyState } from "@repo/ui";
import type { FC } from "react";
import { Link } from "react-router";

export interface HouseholdCurrencyNoticeProps {
  /** The other person's first name, or null. */
  otherName: string | null;
}

/**
 * Shown in place of the household figures on Dashboard, Accounts, History and Retirement when the
 * two people use different currencies: nothing is added together or converted. Joining and a change
 * of country refuse that, so this is a safeguard. The way on is Settings, where either can leave.
 */
export const HouseholdCurrencyNotice: FC<HouseholdCurrencyNoticeProps> = ({ otherName }) => (
  <EmptyState
    action={
      <Button asChild variant="outline">
        <Link to="/app/settings?tab=household">{HOUSEHOLD_CURRENCY.manageHousehold}</Link>
      </Button>
    }
    description={HOUSEHOLD_CURRENCY.mixedDescription(otherName)}
    id="household-currency-notice"
    title={HOUSEHOLD_CURRENCY.mixedTitle}
  />
);
