import { DETAILS } from "@flump/copy/pension";
import { VisuallyHidden } from "@repo/ui";
import type { FC } from "react";
import type { Account } from "~/containers/accounts/types";
import { AccountRows } from "~/features/accounts/components/AccountRows/AccountRows";

export interface PensionAccountsListProps {
  accounts: Array<Account>;
}

/**
 * "Your pots": one figure per row (the balance, E16 P1.4; left out with a single pot, whose balance
 * is the hero). A row opens the pot's page, which holds its growth rate, extra monthly payment,
 * status, history and deletion. Renders nothing when there are no pots: the page's hero carries the
 * one "Add pension pot" prompt.
 */
export const PensionAccountsList: FC<PensionAccountsListProps> = ({ accounts }) => {
  if (accounts.length === 0) {
    return null;
  }
  const showBalances = accounts.length > 1;
  return (
    <section aria-labelledby="pension-pots-heading" data-testid="pension-pots" id="pension-pots">
      {/* Named for assistive tech; the card heading already says what this is. */}
      <VisuallyHidden>
        <h2 id="pension-pots-heading">{DETAILS.pots}</h2>
      </VisuallyHidden>
      <AccountRows
        from="pension"
        label={DETAILS.pots}
        noun={{ one: "pot", other: "pots" }}
        rows={accounts.map((account) => ({
          id: account.id ?? "",
          name: account.name ?? "",
          type: "Pension",
          detail: account.isCurrent === false ? DETAILS.pastPot : DETAILS.currentPot,
          value: showBalances ? Number(account.balance) || 0 : undefined,
        }))}
      />
    </section>
  );
};
