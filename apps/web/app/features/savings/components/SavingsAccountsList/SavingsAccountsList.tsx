import { CHILD_LIST, editAccount, LIST, savingsTypeLabel } from "@flump/copy/savings";
import { savingsRowBalance } from "@flump/finance-engine";
import { Pencil, PiggyBank, Sprout } from "@flump/icons/web";
import {
  Button,
  Card,
  CollapsibleDrawer,
  ConfirmDialog,
  Icon,
  Money,
  PageSection,
  VisuallyHidden,
  RowList,
} from "@repo/ui";
import type { PageAction } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { useFetcher } from "react-router";
import { RowNameLink } from "~/components/navigation/RowNameLink/RowNameLink";
import type { Account } from "~/containers/accounts/types";
import { useFetcherOutcome } from "~/features/feedback/hooks/useFetcherOutcome";
import { AddSavingsAccountDialog } from "../AddSavingsAccountDialog/AddSavingsAccountDialog";
import {
  accountMeta,
  accountType,
  actionsCell,
  balance,
  drawerWrap,
  editLabel,
  row,
  rowEnd,
  rowList,
  totalLabel,
  totalRow,
} from "./SavingsAccountsList.styles";

export interface SavingsAccountsListProps {
  /** Rows to show, with each balance at the user's share. */
  accounts: Array<Account>;
  /**
   * The same accounts as saved, with the whole balance. The edit form starts from these, so a
   * joint account's share is never saved back as its whole balance (SD-1, JO-1).
   */
  savedAccounts?: Array<Account>;
  partnerMode?: boolean;
  /** The page's main action, on this section's heading from md (button placement option B). */
  pageActions?: ReadonlyArray<PageAction>;
  /**
   * Given, the list is the children's savings: its own heading, and this total under more than one
   * row. The person's own accounts have their total in the page's hero.
   */
  childrenTotal?: number;
}

/** Law 3: a table over eight rows keeps the rest behind a drawer. */
const VISIBLE_ROWS = 8;

/**
 * "Your accounts": one figure per row, the balance (plan P1.4; a single account's row shows it
 * too, phone audit P65), and one "Edit" button, the same as pension pots. The type line
 * shows only when the list mixes savings and investments. The rate, the amount saved each month and "Delete account" live in the edit
 * dialog; deleting always asks for confirmation.
 */
export const SavingsAccountsList: FC<SavingsAccountsListProps> = ({
  accounts,
  savedAccounts,
  partnerMode = false,
  pageActions,
  childrenTotal,
}) => {
  const forChildren = childrenTotal !== undefined;
  const fetcher = useFetcher();
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const deleteOutcome = useFetcherOutcome(fetcher, { onSuccess: () => setConfirmDeleteId(null) });

  const accountToDelete = confirmDeleteId
    ? accounts.find((acc) => acc.id === confirmDeleteId)
    : undefined;

  // The type line only tells rows apart when the list mixes savings and investments.
  const showTypes = new Set(accounts.map(savingsTypeLabel)).size > 1;

  // A list, not a table: at 320 to 375 the name wraps onto more lines while the balance and Edit
  // stay right-aligned on the row, so nothing clips or scrolls sideways.
  const renderRows = (rows: Array<Account>) => (
    <RowList
      aria-label={forChildren ? CHILD_LIST.title : "Savings and investment accounts"}
      className={rowList()}
      ids={rows.map((acc) => acc.id)}
    >
      {rows.map((acc) => (
        <li className={row()} data-list-row="" key={acc.id}>
          <span className={accountMeta()}>
            <RowNameLink to={`/app/accounts/${acc.id}`}>{acc.name}</RowNameLink>
            {showTypes && <span className={accountType()}>{savingsTypeLabel(acc)}</span>}
          </span>
          <span className={rowEnd()}>
            {/* Every row shows its one figure, a single account too, so no row is a bare name (P65). */}
            <span className={balance()}>
              <VisuallyHidden>Balance </VisuallyHidden>
              <Money size="sm" value={savingsRowBalance(acc.balance)} />
            </span>
            <span className={actionsCell()}>
              <Button
                aria-label={editAccount(acc.name)}
                size="sm"
                variant="ghost"
                onClick={() => setEditingAccount(acc)}
              >
                <Icon icon={Pencil} size="sm" stamp="small" />
                {/* Icon only below sm, so names keep one line; the aria-label names it. */}
                <span className={editLabel()}>Edit</span>
              </Button>
            </span>
          </span>
        </li>
      ))}
    </RowList>
  );

  const visible = accounts.slice(0, VISIBLE_ROWS);
  const rest = accounts.slice(VISIBLE_ROWS);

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
      <Card grain="standard" material="glass" padding="none">
        {renderRows(visible)}
        {rest.length > 0 && (
          <div className={drawerWrap()}>
            <CollapsibleDrawer
              closedLabel={LIST.showAll}
              openLabel={LIST.showFewer}
              title={`${rest.length} more ${rest.length === 1 ? "account" : "accounts"}`}
              variant="quiet"
            >
              {renderRows(rest)}
            </CollapsibleDrawer>
          </div>
        )}
        {forChildren && accounts.length > 1 ? (
          <dl className={totalRow()}>
            <dt className={totalLabel()}>{CHILD_LIST.total}</dt>
            <dd data-testid="savings-children-total" id="savings-children-total">
              <Money size="sm" value={savingsRowBalance(childrenTotal)} />
            </dd>
          </dl>
        ) : null}
      </Card>

      <ConfirmDialog
        scope="single"
        open={accountToDelete !== undefined}
        onOpenChange={(open) => {
          if (!open) {
            setConfirmDeleteId(null);
            deleteOutcome.dismiss();
          }
        }}
        pending={deleteOutcome.pending}
        error={deleteOutcome.error}
        title={`Delete ${accountToDelete?.name ?? "account"}?`}
        description="Its balance history will be deleted too. This cannot be undone."
        confirmLabel="Delete account"
        tone="danger"
        onConfirm={() => {
          if (!confirmDeleteId) {
            return;
          }
          deleteOutcome.begin();
          void fetcher.submit(
            { intent: "deleteAccount", accountId: confirmDeleteId },
            { method: "POST", action: "/app/savings" },
          );
        }}
      />

      {editingAccount && (
        <AddSavingsAccountDialog
          // The saved account as loaded now, so a save after a reload sends its latest version.
          accountToEdit={
            savedAccounts?.find((a) => a.id === editingAccount.id) ??
            accounts.find((a) => a.id === editingAccount.id) ??
            editingAccount
          }
          partnerMode={partnerMode}
          isOpen={true}
          onClose={() => setEditingAccount(null)}
          onDeleteRequest={() => {
            setConfirmDeleteId(editingAccount.id || null);
            setEditingAccount(null);
          }}
        />
      )}
    </PageSection>
  );
};
