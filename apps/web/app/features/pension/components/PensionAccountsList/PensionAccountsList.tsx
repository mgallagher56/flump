import { DETAILS, potMonthly } from "@flump/copy/pension";
import type { FC } from "react";
import type { Account } from "~/containers/accounts/types";
import { AccountRows } from "~/features/accounts/components/AccountRows/AccountRows";

export interface PensionAccountsListProps {
  accounts: Array<Account>;
  /** Contributions also come out of the salary (`selectPensionPage`). */
  paysFromSalary: boolean;
}

/**
 * "Your pots": each pot's balance (left out with a single pot, whose balance is the hero) with what
 * goes into it each month under its name. A row opens the pot's page, which holds its growth rate, extra monthly payment,
 * status, history and deletion. Renders nothing when there are no pots: the page's hero carries the
 * one "Add pension pot" prompt.
 */
export const PensionAccountsList: FC<PensionAccountsListProps> = ({ accounts, paysFromSalary }) => {
  if (accounts.length === 0) {
    return null;
  }
  const showBalances = accounts.length > 1;
  return (
    <div data-testid="pension-pots" id="pension-pots">
      <AccountRows
        from="pension"
        label={DETAILS.pots}
        noun={{ one: "pot", other: "pots" }}
        rows={accounts.map((account) => ({
          id: account.id ?? "",
          name: account.name ?? "",
          type: "Pension",
          detail: potMonthly(
            {
              isCurrent: account.isCurrent !== false,
              monthlyContribution: Number(account.monthlyContribution) || 0,
            },
            paysFromSalary,
          ),
          value: showBalances ? Number(account.balance) || 0 : undefined,
        }))}
      />
    </div>
  );
};
