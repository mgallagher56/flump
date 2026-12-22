import {
  ACCOUNTS,
  STUDENT_LOAN_FACTS,
  studentLoanFootnote,
  TYPE_LABEL,
  typeLine,
} from "@flump/copy/accounts";
import {
  categorizeAccountType,
  netWorthChoicesAvailable,
  offersAnyNetWorthChoice,
  selectAccountGroups,
} from "@flump/finance-engine";
import type {
  FigureWorking as FigureWorkingModel,
  NetWorthLeftOut,
  NetWorthTrend,
  NetWorthWorkings,
} from "@flump/finance-engine";
import {
  CreditCard,
  EyeOff,
  HandCoins,
  Home,
  LineChart,
  PiggyBank,
  ShieldCheck,
  Sprout,
  Users,
  Wallet,
} from "@flump/icons/web";
import type { IconComponent } from "@flump/icons/web";
import {
  Card,
  DataList,
  dataListRowLink,
  FigureWorking,
  HeroFigure,
  IconTile,
  Money,
  PageActions,
  PageSection,
} from "@repo/ui";
import type { DataListItem, IconTileDomain, PageAction } from "@repo/ui";
import { cx } from "@repo/ui/styled-system/css";
import type { FC, ReactNode } from "react";
import { Link } from "react-router";
import { SharedFigure } from "~/components/motion/SharedFigure/SharedFigure";
import { AccountTypeEnum } from "~/containers/accounts/utils";
import { NetWorthTrendBars } from "~/features/dashboard/components/NetWorthTrendBars/NetWorthTrendBars";
import { useUkRules } from "~/hooks/useUkRules";
import type { AccountRow } from "../../accountRows";
import { NetWorthBasisLine } from "../NetWorthBasisLine/NetWorthBasisLine";
import { basisLink } from "../NetWorthBasisLine/NetWorthBasisLine.styles";
import {
  accountCell,
  accountLink,
  accountName,
  accountType,
  groupsGrid,
  historyLink,
  isaLink,
  listInCard,
  listRoot,
  netWorthActions,
  netWorthAfter,
  netWorthBlock,
  netWorthLinks,
  note,
  totalLabel,
  totalRow,
} from "./AccountsGroupList.styles";

/** The list's words. */
const ACCOUNTS_LIST_COPY = ACCOUNTS;

/** The net worth history page, linked from the net worth figure. */
export const HISTORY_HREF = "/app/accounts/history";

export interface AccountsGroupListProps {
  rows: Array<AccountRow>;
  /** Everything owned that counts in net worth, from the financial picture. */
  totalOwn: number;
  /** Everything owed that counts in net worth under the user's choices. */
  totalOwe: number;
  netWorth: number;
  /**
   * Net worth at the recorded months, from `selectNetWorthTrend` (the same bars as Home's hero).
   * Null or left out: the figure alone, as before the first check-in.
   */
  netWorthTrend?: NetWorthTrend | null;
  /** What net worth leaves out under the user's choices (`NetWorthTotals.leftOut`). */
  leftOut: ReadonlyArray<NetWorthLeftOut>;
  /** Rendered under the net worth figure, for example the phone's check-in button. */
  afterNetWorth?: ReactNode;
  /**
   * The page's main action and its companion, drawn from md at the right end of the links row
   * under net worth, above the two groups (button placement option B).
   */
  pageActions?: ReadonlyArray<PageAction>;
  /** The home value saved on the profile, if any; with one, the home value notice is not shown. */
  profileHomeValue?: number | null;
  /** Engine-built workings for net worth, total own and total owe (W5 / G15). */
  workings?: NetWorthWorkings;
}

/**
 * The home value notice shows only when no Property account is listed and no home value is
 * saved on the profile (P41): a listed home must never sit beside "not counted".
 */
const basisLeftOut = (
  rows: ReadonlyArray<AccountRow>,
  leftOut: ReadonlyArray<NetWorthLeftOut>,
  profileHomeValue: number | null | undefined,
): ReadonlyArray<NetWorthLeftOut> => {
  const hasHome =
    rows.some((row) => categorizeAccountType(row.type) === "property") ||
    (profileHomeValue ?? 0) > 0;
  return hasHome ? leftOut.filter((item) => item !== "homeValueMissing") : leftOut;
};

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

export { TYPE_LABEL };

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

/** An ISA is named as one by the user; its allowance lives on the savings page. */
const isIsa = (row: AccountRow) => /\bisas?\b/i.test(row.name);

const toItem = (row: AccountRow & { belowZeroToCheck?: true }, ukRules: boolean): DataListItem => {
  const type = typeLine(row);
  return {
    id: row.id,
    label: (
      <span className={accountCell()}>
        <IconTile
          domain={TYPE_DOMAIN[row.type] ?? "net-worth"}
          icon={TYPE_ICON[row.type] ?? Wallet}
        />
        <span className={accountName()}>
          <Link
            aria-describedby={row.belowZeroToCheck ? `below-zero-${row.id}` : undefined}
            className={cx(dataListRowLink(), accountLink())}
            // The ring is drawn round the row by dataListRowLink, not round the name.
            data-focus-managed=""
            to={`/app/accounts/${row.id}`}
          >
            {row.name}
          </Link>
          {type ? <span className={accountType()}>{type}</span> : null}
          {row.belowZeroToCheck ? (
            <span
              className={accountType()}
              data-testid={`below-zero-${row.id}`}
              id={`below-zero-${row.id}`}
            >
              {ACCOUNTS_LIST_COPY.belowZeroToCheck}
            </span>
          ) : null}
          {ukRules && isIsa(row) && !row.childMoney ? (
            <Link className={isaLink()} to="/app/savings">
              See your ISA allowance
            </Link>
          ) : null}
        </span>
      </span>
    ),
    value: row.balance ?? null,
    valueProps: { size: "sm" },
  };
};

interface GroupProps {
  id: string;
  title: string;
  /** One line saying what the group is (E17 5A section header). */
  description: string;
  icon: IconComponent;
  domain?: IconTileDomain;
  rows: Array<AccountRow>;
  total?: { id: string; text: string; value: number; working?: FigureWorkingModel };
  footnote?: string;
}

const Group: FC<GroupProps> = ({ id, title, description, icon, domain, rows, total, footnote }) => {
  const ukRules = useUkRules();
  return (
    <PageSection
      description={description}
      domain={domain}
      headingId={id}
      icon={icon}
      id={id.replace(/-heading$/, "")}
      title={title}
      tone={domain ? undefined : "neutral"}
    >
      <Card grain="standard" material="glass" padding="none">
        <DataList
          className={listInCard()}
          interactive
          items={rows.map((row) => toItem(row, ukRules))}
          label={title}
          limit={VISIBLE_ROWS}
          noun={{ one: "account", other: "accounts" }}
        />
        {total ? (
          <dl className={totalRow()}>
            <dt className={totalLabel()}>
              {total.text}
              {total.working ? (
                <FigureWorking id={`${total.id}-working`} working={total.working} />
              ) : null}
            </dt>
            <dd data-testid={total.id} id={total.id}>
              <Money size="sm" value={total.value} />
            </dd>
          </dl>
        ) : null}
      </Card>
      {footnote ? <p className={note()}>{footnote}</p> : null}
    </PageSection>
  );
};

/**
 * The accounts list (E16 PR 5, R2-5): what you own and what you owe, each a list with its total,
 * then net worth once. Accounts the user's net worth choices leave out sit in their own group
 * below, so the rows in each total add up to it. Change on last month lives on each account's page.
 */
export const AccountsGroupList: FC<AccountsGroupListProps> = ({
  rows,
  totalOwn,
  totalOwe,
  netWorth,
  netWorthTrend = null,
  leftOut,
  afterNetWorth,
  pageActions,
  profileHomeValue,
  workings,
}) => {
  const ukRules = useUkRules();
  // Own, owe and not counted, each by type (E12 S6). The engine counts an overdrawn account (a
  // current account below zero) as money owed, not as a negative asset, so it sits under "What you
  // owe" as the amount owed and each total adds up.
  const { own, owe, children, childrenTotal, notCounted } = selectAccountGroups(rows, leftOut);
  const countedStudentLoan = owe.some((row) => row.type === STUDENT_LOAN);
  const leftOutStudentLoan = notCounted.some((row) => row.type === STUDENT_LOAN);
  // "Change what counts" follows Settings: offered only when a choice applies to these accounts.
  const choices = netWorthChoicesAvailable(rows);

  return (
    <div className={listRoot()}>
      {/* Net worth is the page's one headline figure (P2), at the top, with what it leaves out. */}
      <div className={netWorthBlock()}>
        <HeroFigure
          id="accounts-net-worth"
          frameValue={(value) => <SharedFigure name="net-worth">{value}</SharedFigure>}
          label={ACCOUNTS_LIST_COPY.heroLabel}
          saved
          value={netWorth}
          working={workings?.netWorth}
          // The same trend bars as Home's hero (Trello backlog, 18 Dec 2026): the recorded months
          // and today, each value on hover, tap or focus. None before the first recorded month.
          aside={
            netWorthTrend ? (
              <NetWorthTrendBars id="accounts-net-worth-trend" trend={netWorthTrend} />
            ) : undefined
          }
        />
        <div className={netWorthAfter()}>
          <div className={netWorthLinks()}>
            {/* The one place the choice is always reachable from the figure, even with nothing left out. */}
            <NetWorthBasisLine
              alwaysShowLink
              choicesAvailable={offersAnyNetWorthChoice(choices)}
              id="accounts-net-worth-basis"
              leftOut={basisLeftOut(rows, leftOut, profileHomeValue)}
            />
            {/* The same inline link style as "Change what counts", on the text edge (P34). */}
            <Link
              className={cx(basisLink(), historyLink())}
              data-testid="accounts-view-history"
              id="accounts-view-history"
              to={HISTORY_HREF}
            >
              {ACCOUNTS_LIST_COPY.seeHowItHasChanged}
            </Link>
            {pageActions ? (
              <PageActions actions={pageActions} className={netWorthActions()} />
            ) : null}
          </div>
          {afterNetWorth}
        </div>
      </div>
      <div className={groupsGrid()}>
        {own.length > 0 ? (
          <Group
            description={ACCOUNTS_LIST_COPY.ownDescription}
            domain="accounts"
            icon={Wallet}
            id="accounts-own-heading"
            rows={own}
            title={ACCOUNTS_LIST_COPY.ownTitle}
            // A total that repeats its one row is noise.
            total={
              own.length > 1
                ? {
                    id: "accounts-total-own",
                    text: ACCOUNTS_LIST_COPY.ownTotal,
                    value: totalOwn,
                    working: workings?.totalAssets,
                  }
                : undefined
            }
          />
        ) : null}
        {owe.length > 0 ? (
          <Group
            description={ACCOUNTS_LIST_COPY.oweDescription}
            domain="debt"
            footnote={countedStudentLoan ? studentLoanFootnote(true, ukRules) : undefined}
            icon={CreditCard}
            id="accounts-owe-heading"
            rows={owe}
            title={ACCOUNTS_LIST_COPY.oweTitle}
            total={
              owe.length > 1
                ? {
                    id: "accounts-total-owe",
                    text: ACCOUNTS_LIST_COPY.oweTotal,
                    value: totalOwe,
                    working: workings?.totalLiabilities,
                  }
                : undefined
            }
          />
        ) : null}
        {children.length > 0 ? (
          <Group
            description={ACCOUNTS_LIST_COPY.childrenDescription}
            icon={Sprout}
            id="accounts-children-heading"
            rows={children}
            title={ACCOUNTS_LIST_COPY.childrenTitle}
            total={
              children.length > 1
                ? {
                    id: "accounts-total-children",
                    text: ACCOUNTS_LIST_COPY.childrenTotal,
                    value: childrenTotal,
                  }
                : undefined
            }
          />
        ) : null}
        {notCounted.length > 0 ? (
          <Group
            // The heading and the line under net worth already say it is left out; keep the facts.
            description={ACCOUNTS_LIST_COPY.notCountedDescription}
            footnote={leftOutStudentLoan && ukRules ? STUDENT_LOAN_FACTS : undefined}
            icon={EyeOff}
            id="accounts-not-counted-heading"
            rows={notCounted}
            title={ACCOUNTS_LIST_COPY.notCountedTitle}
          />
        ) : null}
      </div>
    </div>
  );
};
