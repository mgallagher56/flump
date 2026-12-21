import { payoffGoalTitle } from "@flump/finance-engine";
import type { DebtItem, OverdrawnCurrentAccount } from "@flump/finance-engine";
import { CreditCard, Pencil } from "@flump/icons/web";
import { Button, CollapsibleDrawer, Icon, PageSection } from "@repo/ui";
import type { PageAction } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { Link } from "react-router";
import { useFormatCurrency } from "~/hooks/useFormatCurrency";
import { AddDebtDialog } from "../AddDebtDialog/AddDebtDialog";
import {
  balanceFigure,
  drawerWrap,
  editLabel,
  listCard,
  listReset,
  listSubtitle,
  payoffLink,
  rowDetail,
  rowFigures,
  rowItem,
  rowMain,
  rowName,
} from "./DebtAccountsList.styles";

export interface DebtAccountsListProps {
  debts: Array<DebtItem>;
  /** Called from the edit dialog's "Delete debt" action; the page confirms before deleting. */
  onDeleteDebt: (id: string) => void;
  /** A returned promise keeps the edit dialog open until the save settles (see AddDebtDialog). */
  onUpdateDebt: (id: string, updates: Partial<DebtItem>) => Promise<string | null> | undefined;
  /**
   * The debt whose edit form is open. Pass with `onEditingIdChange` to open it from elsewhere on
   * the page (the "Add a rate" prompt); leave both out and the list manages it.
   */
  editingId?: string | null;
  onEditingIdChange?: (id: string | null) => void;
  partnerMode?: boolean;
  /**
   * Current accounts below zero (the engine's `debtPageOverdrawnAccounts`), listed after the debts.
   * Read-only: each links to its account, where the overdraft is changed. Never edited or deleted
   * here, and not in the payoff plan; their amount is in the total above.
   */
  overdrawnAccounts?: ReadonlyArray<OverdrawnCurrentAccount>;
  /**
   * Each debt's paid-off-by month ('YYYY-MM-DD'), keyed by id (owner, 18 Dec 2026). A row says it,
   * or offers to set one, linking to the account page where it is set and worked out.
   */
  payoffMonths?: Readonly<Record<string, string>>;
  /** The page's main action, on this section's heading from md (button placement option B). */
  pageActions?: ReadonlyArray<PageAction>;
  className?: string;
}

/** Law 3: a list over eight rows keeps the rest behind a drawer. */
const VISIBLE_ROWS = 8;

const TYPE_LABELS: Record<string, string> = {
  credit_card: "Credit card",
  loan: "Personal loan",
  overdraft: "Overdraft",
  bnpl: "Buy now, pay later",
  car_finance: "Car finance or HP",
  other: "Other",
};

const typeLabel = (type: DebtItem["type"] | undefined): string =>
  (type && TYPE_LABELS[type]) || "Other";

const formatPromoDate = (iso: string): string => {
  const parsed = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(parsed);
};

/**
 * "Your debts" (E16 PR 6, R2-7): one figure per row, the balance owed (always shown as a positive
 * amount, though liabilities are stored negative). The row detail is the type label, plus "Rate
 * not added" as a prompt when the APR is missing. The rate and minimum payment are seen and
 * changed in the edit dialog, which also holds delete: one edit control per row. Rows are marked
 * `data-list-row`: the user's own list is budgeted per row (P1.4).
 */
export const DebtAccountsList: FC<DebtAccountsListProps> = ({
  debts,
  onDeleteDebt,
  onUpdateDebt,
  editingId: controlledEditingId,
  onEditingIdChange,
  partnerMode = false,
  overdrawnAccounts = [],
  payoffMonths = {},
  pageActions,
  className,
}) => {
  const { formatCurrency } = useFormatCurrency();
  const [ownEditingId, setOwnEditingId] = useState<string | null>(null);
  const editingId = controlledEditingId !== undefined ? controlledEditingId : ownEditingId;
  const setEditingId = (id: string | null) => {
    setOwnEditingId(id);
    onEditingIdChange?.(id);
  };
  const editingDebt = debts.find((d) => d.id === editingId);

  const renderRows = (rows: Array<DebtItem>, label: string) => (
    <ul aria-label={label} className={listReset}>
      {rows.map((debt) => (
        <li className={rowItem} data-list-row="" key={debt.id}>
          <div className={rowMain}>
            <span className={rowName}>{debt.name}</span>
            <span className={rowDetail}>
              {typeLabel(debt.type)}
              {debt.aprKnown === false ? (
                <>
                  {" · "}
                  <span>Rate not added</span>
                </>
              ) : null}
              {debt.creditLimitGbp !== undefined && debt.creditLimitGbp > 0 ? (
                <>
                  {" · "}
                  <span>{`Limit ${formatCurrency(debt.creditLimitGbp, { maximumFractionDigits: 0 })}`}</span>
                </>
              ) : null}
              {debt.promoAprExpiryDate ? (
                <>
                  {" · "}
                  <span>{`0% until ${formatPromoDate(debt.promoAprExpiryDate)}`}</span>
                </>
              ) : null}
            </span>
            <Link
              aria-label={
                payoffMonths[debt.id]
                  ? `${debt.name}: ${payoffGoalTitle(payoffMonths[debt.id])}`
                  : `Set a paid-off-by month for ${debt.name}`
              }
              className={payoffLink}
              data-payoff-link={debt.id}
              to={`/app/accounts/${encodeURIComponent(debt.id)}#payoff-goal`}
            >
              {payoffMonths[debt.id]
                ? payoffGoalTitle(payoffMonths[debt.id])
                : "Set a paid-off-by month"}
            </Link>
          </div>
          <div className={rowFigures}>
            <span className={balanceFigure}>{formatCurrency(Math.abs(debt.balance ?? 0))}</span>
            <Button
              aria-label={`Edit ${debt.name}`}
              data-debt-edit={debt.id}
              size="sm"
              type="button"
              variant="ghost"
              onClick={() => setEditingId(debt.id)}
            >
              <Icon icon={Pencil} size="sm" stamp="small" />
              <span className={editLabel()}>Edit</span>
            </Button>
          </div>
        </li>
      ))}
    </ul>
  );

  const renderOverdrawn = (rows: ReadonlyArray<OverdrawnCurrentAccount>, label: string) => (
    <ul aria-label={label} className={listReset}>
      {rows.map((account) => (
        <li
          className={rowItem}
          data-list-row=""
          data-overdrawn-account={account.id}
          key={account.id}
        >
          <div className={rowMain}>
            <span className={rowName}>{account.name}</span>
            <span className={rowDetail}>
              Current account below zero
              {account.limit !== null ? (
                <>
                  {" · "}
                  <span>{`Overdraft limit ${formatCurrency(account.limit, { maximumFractionDigits: 0 })}`}</span>
                </>
              ) : null}
            </span>
          </div>
          <div className={rowFigures}>
            <span className={balanceFigure}>{formatCurrency(account.overdrawn)}</span>
            <Button asChild size="sm" variant="ghost">
              <Link aria-label={`View ${account.name}`} to={`/app/accounts/${account.id}`}>
                View
              </Link>
            </Button>
          </div>
        </li>
      ))}
    </ul>
  );

  // The overdrawn rows follow the debts inside the same cap of eight: past it, both go in the drawer.
  const visible = debts.slice(0, VISIBLE_ROWS);
  const rest = debts.slice(VISIBLE_ROWS);
  const overdrawnSlots = Math.max(0, VISIBLE_ROWS - debts.length);
  const visibleOverdrawn = overdrawnAccounts.slice(0, overdrawnSlots);
  const restOverdrawn = overdrawnAccounts.slice(overdrawnSlots);
  const hiddenCount = rest.length + restOverdrawn.length;

  return (
    <PageSection
      className={className}
      description="Select edit on a debt to see or change its rate and minimum payment."
      domain="debt"
      headingId="debt-accounts-heading"
      pageActions={pageActions}
      icon={CreditCard}
      id="debt-accounts"
      title="Your debts"
    >
      <div className={listCard()}>
        {debts.length === 0 && overdrawnAccounts.length === 0 ? (
          <p className={listSubtitle}>No debts added</p>
        ) : (
          <>
            {visible.length > 0 ? renderRows(visible, "Your debts") : null}
            {visibleOverdrawn.length > 0
              ? renderOverdrawn(visibleOverdrawn, "Overdrawn current accounts")
              : null}
            {hiddenCount > 0 ? (
              <div className={drawerWrap}>
                <CollapsibleDrawer
                  closedLabel="Show all debts"
                  itemCount={hiddenCount}
                  itemNoun={{ one: "more debt", other: "more debts" }}
                  openLabel="Hide the rest"
                  title="More debts"
                >
                  {rest.length > 0 ? renderRows(rest, "More debts") : null}
                  {restOverdrawn.length > 0
                    ? renderOverdrawn(restOverdrawn, "More overdrawn current accounts")
                    : null}
                </CollapsibleDrawer>
              </div>
            ) : null}
          </>
        )}
      </div>

      {editingDebt ? (
        <AddDebtDialog
          key={editingDebt.id}
          partnerMode={partnerMode}
          debt={editingDebt}
          isOpen
          onAddDebt={() => undefined}
          onClose={() => setEditingId(null)}
          onDeleteDebt={onDeleteDebt}
          onEditDebt={onUpdateDebt}
        />
      ) : null}
    </PageSection>
  );
};
