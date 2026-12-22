import { typeLine } from "@flump/copy/accounts";
import { CHILD_LIST, LIST } from "@flump/copy/savings";
import { savingsRowBalance } from "@flump/finance-engine";
import { PiggyBank, Sprout } from "@flump/icons/web";
import { Money, PageSection } from "@repo/ui";
import type { PageAction } from "@repo/ui";
import type { FC } from "react";
import type { Account } from "~/containers/accounts/types";
import { AccountRows } from "~/features/accounts/components/AccountRows/AccountRows";
import {
  totalLabel,
  totalRow,
} from "~/features/accounts/components/AccountsGroupList/AccountsGroupList.styles";

export interface SavingsAccountsListProps {
  /** Rows to show, with each balance at the user's share. */
  accounts: Array<Account>;
  /** The page's main action, on this section's heading from md (button placement option B). */
  pageActions?: ReadonlyArray<PageAction>;
  /**
   * Given, the list is the children's savings: its own heading, and this total under more than one
   * row. The person's own accounts have their total in the page's hero.
   */
  childrenTotal?: number;
}

/**
 * "Your accounts": one figure per row, the balance (plan P1.4; a single account's row shows it
 * too, phone audit P65). A row opens the account's page, which holds the rate, the amount saved
 * each month and its deletion.
 */
export const SavingsAccountsList: FC<SavingsAccountsListProps> = ({
  accounts,
  pageActions,
  childrenTotal,
}) => {
  const forChildren = childrenTotal !== undefined;
  return (
    <PageSection
      description={forChildren ? CHILD_LIST.description : undefined}
      domain="savings"
      headingId={forChildren ? "savings-children-heading" : "savings-accounts-heading"}
      pageActions={pageActions}
      icon={forChildren ? Sprout : PiggyBank}
      id={forChildren ? "savings-children" : "savings-accounts"}
      title={forChildren ? CHILD_LIST.title : LIST.title}
    >
      <AccountRows
        from="savings"
        label={forChildren ? CHILD_LIST.title : "Savings and investment accounts"}
        rows={accounts.map((account) => {
          const name = account.name ?? "";
          const type = String(account.type ?? "");
          return {
            id: account.id ?? "",
            name,
            type,
            detail: typeLine({ ...account, name, type }),
            value: savingsRowBalance(account.balance),
          };
        })}
      >
        {forChildren && accounts.length > 1 ? (
          <dl className={totalRow()}>
            <dt className={totalLabel()}>{CHILD_LIST.total}</dt>
            <dd data-testid="savings-children-total" id="savings-children-total">
              <Money size="sm" value={savingsRowBalance(childrenTotal)} />
            </dd>
          </dl>
        ) : null}
      </AccountRows>
    </PageSection>
  );
};
