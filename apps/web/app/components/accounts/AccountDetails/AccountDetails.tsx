import { ACCOUNT, accountChartTitle, historySummary } from "@flump/copy/accounts";
import {
  closedMonthOf,
  describeJointWholeHistory,
  isOwedAccountType,
  selectAccountBalanceSeries,
  recordedReturnBalances,
} from "@flump/finance-engine";
import { History } from "@flump/icons/web";
import { Card, CollapsibleSection, EmptyState, PageSection } from "@repo/ui";
import type { FC, ReactNode } from "react";
import { useMemo } from "react";
import { useLoaderData } from "react-router";
import RecordedReturn from "~/components/accounts/RecordedReturn/RecordedReturn";
import AccountDetailChart from "~/components/charts/AccountDetailChart/AccountDetailChart";
import { londonMonth } from "~/features/snapshot/snapshotModel";
import type { loader } from "~/routes/app.accounts.$account";
import { detailsRoot } from "./AccountDetails.styles";

/** How a month's figure was given, when it was not typed: shown wherever the figure appears. */
export const sourceLabel = (source: unknown): string | null =>
  source === "calculated" ? ACCOUNT.calculated : source === "confirmed" ? ACCOUNT.confirmed : null;

/** The section's other words. */
const BALANCE_HISTORY_COPY = {
  title: ACCOUNT.historyTitle,
  emptyTitle: ACCOUNT.noHistoryTitle,
  emptyDescription: ACCOUNT.noHistoryDescription,
} as const;

/** The section's line for an account held alone. */
const HISTORY_DESCRIPTION = ACCOUNT.historyDescription;

/**
 * The section around the history (E17 5A): a header with an icon tile, a title and one line. A
 * joint account's chart is the whole account (owner decision 9 A), so its line says so with the
 * share, and the chart cannot be read against the hero, which is the share.
 */
const HistorySection: FC<{ children: ReactNode; description?: string | null }> = ({
  children,
  description,
}) => (
  <PageSection
    description={description ?? HISTORY_DESCRIPTION}
    domain="accounts"
    icon={History}
    id="account-balance-history"
    title={BALANCE_HISTORY_COPY.title}
  >
    {children}
  </PageSection>
);

/**
 * With history recorded the section opens from the start (owner, 22 December 2026) and can be closed
 * to how many months are recorded, remembered per device. The empty state never collapses.
 */
const CollapsibleHistorySection: FC<{
  children: ReactNode;
  description?: string | null;
  months: number;
}> = ({ children, description, months }) => (
  <CollapsibleSection
    description={description ?? HISTORY_DESCRIPTION}
    domain="accounts"
    icon={History}
    id="account-balance-history"
    defaultOpen
    persistKey="account.balance-history"
    summary={historySummary(months)}
    title={BALANCE_HISTORY_COPY.title}
  >
    {children}
  </CollapsibleSection>
);

/**
 * Balance history: one chart drawn like net worth history, with every month and how it was given
 * ("Calculated", "Confirmed") in its "Show data" table. No tabs and no year table.
 */
const AccountDetails: FC = () => {
  const { accountDetails = [], account } = useLoaderData<typeof loader>();

  // The chart's months: every month from the first recorded one, oldest first (a missed one holds
  // the last balance, marked filled so it has no dot), ending on the figure the hero
  // shows. With this month not recorded yet, the saved balance (D22) is this month's point, marked
  // carried so the end dot is open. The engine works them out (E12 S6).
  const rows = useMemo(
    () =>
      selectAccountBalanceSeries(
        { type: account?.type, balance: account?.balance, closedOn: account?.closedOn },
        accountDetails as Array<never>,
        londonMonth(),
      ),
    [accountDetails, account?.type, account?.balance, account?.closedOn],
  );
  const closedMonth = closedMonthOf(account ?? {});
  const isInvestment = account?.type === "Investment";
  const returnBalances = useMemo(
    () =>
      isInvestment
        ? recordedReturnBalances(
            // The £0 of the month it closed is money moved out, not a fall in value.
            accountDetails.filter(
              (d) =>
                closedMonth === null ||
                `${d.year}-${String(d.month).padStart(2, "0")}` < closedMonth,
            ) as Array<never>,
            londonMonth(),
          )
        : [],
    [accountDetails, closedMonth, isInvestment],
  );

  const jointLine = describeJointWholeHistory(
    {
      name: account?.name,
      type: account?.type,
      accountSubtype: account?.accountSubtype,
      ownership: account?.ownership,
      sharePercent: account?.sharePercent,
    },
    isOwedAccountType(account?.type) ? "amount owed" : "balance",
  );

  if (!accountDetails || accountDetails.length === 0) {
    return (
      <HistorySection>
        <Card grain="standard" padding="none">
          <EmptyState
            description={BALANCE_HISTORY_COPY.emptyDescription}
            headingLevel="h3"
            orbs={false}
            scene="onboarding"
            title={BALANCE_HISTORY_COPY.emptyTitle}
          />
        </Card>
      </HistorySection>
    );
  }

  return (
    <CollapsibleHistorySection description={jointLine} months={accountDetails.length}>
      <div className={detailsRoot()}>
        <AccountDetailChart
          accountDetails={rows}
          title={accountChartTitle(account?.name ?? ACCOUNT.titleFallback)}
        />
        {isInvestment ? (
          <RecordedReturn
            assumedAnnualReturn={account?.interestRate ?? null}
            balances={returnBalances}
            id="account-recorded-return"
            monthlyContribution={account?.monthlyContribution ?? null}
          />
        ) : null}
      </div>
    </CollapsibleHistorySection>
  );
};

export default AccountDetails;
