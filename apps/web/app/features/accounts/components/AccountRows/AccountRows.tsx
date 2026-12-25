import {
  CreditCard,
  HandCoins,
  Home,
  LineChart,
  PiggyBank,
  ShieldCheck,
  Users,
  Wallet,
} from "@flump/icons/web";
import type { IconComponent } from "@flump/icons/web";
import { Card, DataList, dataListRowLink, IconTile } from "@repo/ui";
import type { DataListItem, IconTileDomain, MoneyProps } from "@repo/ui";
import { cx } from "@repo/ui/styled-system/css";
import type { FC, ReactNode } from "react";
import { Link } from "react-router";
import { AccountTypeEnum } from "~/containers/accounts/utils";
import type { AccountListPage } from "~/features/accounts/accountWayBack";
import { accountLinkState } from "~/features/accounts/accountWayBack";
import {
  accountCell,
  accountDetail,
  accountLink,
  accountName,
  accountRowAction,
  listInCard,
} from "./AccountRows.styles";

const {
  CURRENT,
  SAVING,
  INVESTMENT,
  PENSION,
  PROPERTY,
  OWED,
  CREDIT_CARD,
  MORTGAGE,
  LOAN,
  STUDENT_LOAN,
} = AccountTypeEnum;

const TYPE_ICON: Record<string, IconComponent> = {
  [CURRENT]: Wallet,
  [SAVING]: PiggyBank,
  [INVESTMENT]: LineChart,
  [PENSION]: ShieldCheck,
  [PROPERTY]: Home,
  [OWED]: Users,
  [MORTGAGE]: Home,
  [CREDIT_CARD]: CreditCard,
  [LOAN]: HandCoins,
  [STUDENT_LOAN]: HandCoins,
};

const TYPE_DOMAIN: Record<string, IconTileDomain> = {
  [CURRENT]: "savings",
  [SAVING]: "savings",
  [INVESTMENT]: "savings",
  [PENSION]: "pension",
  [PROPERTY]: "mortgage",
  [OWED]: "savings",
  // Under "What you owe" every debt shares one tint; the home itself keeps the mortgage tint.
  [MORTGAGE]: "debt",
  [CREDIT_CARD]: "debt",
  [LOAN]: "debt",
  [STUDENT_LOAN]: "debt",
};

/** Law 3: a list over eight rows keeps the rest behind "Show all". */
const VISIBLE_ROWS = 8;

export interface AccountRowsItem {
  /** The account's id: the row opens its page (`opens` false lists it only). */
  id: string;
  name: string;
  /** The stored account type, which picks the row's icon and its colour. */
  type: string;
  /** The line under the name: the type, unless the name already says it. */
  detail?: ReactNode;
  /** Something to check about the account, read out with its link. */
  note?: { id: string; text: string };
  /** A link of the row's own under the lines above, such as "See your ISA allowance". */
  extra?: ReactNode;
  /** The row's one figure. `null` reads "Not set"; leave it out for none. */
  value?: number | null;
  /** Pence, for a list that shows them. Whole pounds when left out. */
  fractionDigits?: MoneyProps["fractionDigits"];
  /** A line under the figure. */
  valueDetail?: ReactNode;
  /** The row's one button, in the figure's place: only for a row with no figure. */
  action?: ReactNode;
}

export interface AccountRowsProps {
  rows: ReadonlyArray<AccountRowsItem>;
  /** The list's accessible name. */
  label: string;
  /** What "Show all 12 …" counts. */
  noun?: { one: string; other: string };
  /** False for someone else's accounts, which have no page to open: no link and no arrow. */
  opens?: boolean;
  /** The page the list is on, so the account's page leads back to it. Left out on Accounts. */
  from?: AccountListPage;
  /** Shows every row, on the page whose job is the whole list (owner, 22 December 2026). */
  showAll?: boolean;
  /** Closes the card under the rows, such as the list's total. */
  children?: ReactNode;
}

/**
 * Every list of accounts in the app (owner, 22 December 2026): the account's icon, its name with
 * the type under it, one figure and an arrow. The whole row opens the account's page, where its
 * details are changed and it is deleted, so a row carries no buttons. A closed account is the
 * exception: it has no figure, and its row can reopen it (owner, 25 December 2026).
 */
export const AccountRows: FC<AccountRowsProps> = ({
  rows,
  label,
  noun = { one: "account", other: "accounts" },
  opens = true,
  from,
  showAll = false,
  children,
}) => {
  const items = rows.map((row): DataListItem => ({
    id: row.id,
    label: (
      <span className={accountCell()}>
        <IconTile
          domain={TYPE_DOMAIN[row.type] ?? "net-worth"}
          icon={TYPE_ICON[row.type] ?? Wallet}
        />
        <span className={accountName()}>
          {opens ? (
            <Link
              aria-describedby={row.note?.id}
              className={cx(dataListRowLink(), accountLink())}
              data-account-row={row.id}
              // The ring is drawn round the row by dataListRowLink, not round the name.
              data-focus-managed=""
              state={accountLinkState(from)}
              to={`/app/accounts/${encodeURIComponent(row.id)}`}
            >
              {row.name}
            </Link>
          ) : (
            <span className={accountLink({ opens: false })}>{row.name}</span>
          )}
          {row.detail ? <span className={accountDetail()}>{row.detail}</span> : null}
          {row.note ? (
            <span className={accountDetail()} data-testid={row.note.id} id={row.note.id}>
              {row.note.text}
            </span>
          ) : null}
          {row.extra}
        </span>
      </span>
    ),
    value: row.value,
    valueProps: { size: "sm", fractionDigits: row.fractionDigits },
    valueSecondary: row.valueDetail,
    valueDisplay: row.action ? <span className={accountRowAction()}>{row.action}</span> : undefined,
  }));
  return (
    <Card grain="standard" material="glass" padding="none">
      <DataList
        className={listInCard()}
        inset
        interactive={opens}
        items={items}
        label={label}
        limit={showAll ? rows.length : VISIBLE_ROWS}
        noun={noun}
      />
      {children}
    </Card>
  );
};
