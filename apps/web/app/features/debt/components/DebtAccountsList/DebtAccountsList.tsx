import { debtRowDetail, LIST, overdrawnRowDetail } from "@flump/copy/debt";
import { payoffGoalTitle } from "@flump/finance-engine";
import type { DebtItem, OverdrawnCurrentAccount } from "@flump/finance-engine";
import { CreditCard } from "@flump/icons/web";
import { PageSection } from "@repo/ui";
import type { PageAction } from "@repo/ui";
import type { FC } from "react";
import { Link } from "react-router";
import { accountLinkState } from "~/features/accounts/accountWayBack";
import { AccountRows } from "~/features/accounts/components/AccountRows/AccountRows";
import type { AccountRowsItem } from "~/features/accounts/components/AccountRows/AccountRows";
import { accountExtraLink } from "~/features/accounts/components/AccountRows/AccountRows.styles";
import { debtTypeToAccountType } from "../../utils/debtAccountMapping";
import { emptyList } from "./DebtAccountsList.styles";

export interface DebtAccountsListProps {
  debts: ReadonlyArray<DebtItem>;
  /**
   * Current accounts below zero (the engine's `debtPageOverdrawnAccounts`), listed after the debts.
   * They are not in the payoff plan; their amount is in the total above.
   */
  overdrawnAccounts?: ReadonlyArray<OverdrawnCurrentAccount>;
  /**
   * Each debt's paid-off-by month ('YYYY-MM-DD'), keyed by id (owner, 18 Dec 2026). A row says it,
   * or offers to set one, linking to the account page where it is set and worked out.
   */
  payoffMonths?: Readonly<Record<string, string>>;
  /** The page's main action, on this section's heading from md (button placement option B). */
  pageActions?: ReadonlyArray<PageAction>;
}

const debtRow = (debt: DebtItem, payoffMonth: string | undefined): AccountRowsItem => ({
  id: debt.id,
  name: debt.name,
  type: debtTypeToAccountType(debt.type),
  detail: debtRowDetail(debt),
  extra: (
    <Link
      aria-label={
        payoffMonth
          ? `${debt.name}: ${payoffGoalTitle(payoffMonth)}`
          : `Set a paid-off-by month for ${debt.name}`
      }
      className={accountExtraLink()}
      data-payoff-link={debt.id}
      state={accountLinkState("debt")}
      to={`/app/accounts/${encodeURIComponent(debt.id)}#payoff-goal`}
    >
      {payoffMonth ? payoffGoalTitle(payoffMonth) : "Set a paid-off-by month"}
    </Link>
  ),
  value: Math.abs(debt.balance ?? 0),
});

const overdrawnRow = (account: OverdrawnCurrentAccount): AccountRowsItem => ({
  id: account.id,
  name: account.name,
  type: "Current",
  detail: overdrawnRowDetail(account.limit),
  value: account.overdrawn,
});

/**
 * "Your debts" (E16 PR 6, R2-7): one figure per row, the balance owed (always shown as a positive
 * amount, though liabilities are stored negative). The row's detail is the type label, plus "Rate
 * not added" as a prompt when the APR is missing. A row opens the debt's page, which holds the
 * rate, the minimum payment and its deletion.
 */
export const DebtAccountsList: FC<DebtAccountsListProps> = ({
  debts,
  overdrawnAccounts = [],
  payoffMonths = {},
  pageActions,
}) => {
  const rows = [
    ...debts.map((debt) => debtRow(debt, payoffMonths[debt.id])),
    ...overdrawnAccounts.map(overdrawnRow),
  ];
  return (
    <PageSection
      description={LIST.description}
      domain="debt"
      headingId="debt-accounts-heading"
      pageActions={pageActions}
      icon={CreditCard}
      id="debt-accounts"
      title={LIST.title}
    >
      {rows.length === 0 ? (
        <p className={emptyList}>{LIST.empty}</p>
      ) : (
        <AccountRows
          from="debt"
          label={LIST.title}
          noun={{ one: "debt", other: "debts" }}
          rows={rows}
        />
      )}
    </PageSection>
  );
};
