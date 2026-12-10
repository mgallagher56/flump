import {
  accountBalanceShown,
  accountBalanceStored,
  describeJointWholeValue,
} from "@flump/finance-engine/account-form";
import {
  describeJointShareOfWhole,
  describeJointWholeHistory,
} from "@flump/finance-engine/accounts";
import { useContext, useMemo } from "react";
import type { ReactNode } from "react";
import { Button } from "../../components/Button/Button";
import { Card } from "../../components/Card/Card";
import { ChartFigure, SAID_BY_CHART } from "../../components/ChartFigure/ChartFigure";
import { CollapsibleDrawer } from "../../components/CollapsibleDrawer/CollapsibleDrawer";
import { CollapsibleSection } from "../../components/CollapsibleSection/CollapsibleSection";
import { DataList } from "../../components/DataList/DataList";
import { EmptyState } from "../../components/EmptyState/EmptyState";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { HeroFigure } from "../../components/HeroFigure/HeroFigure";
import { QuickBalanceUpdate } from "../../components/QuickBalanceUpdate/QuickBalanceUpdate";
import { Screen } from "../../components/Screen/Screen";
import { SectionHeader } from "../../components/SectionHeader/SectionHeader";
import { Text } from "../../components/Text/Text";
import { ACCOUNT_FORM, saveFailedMessage } from "../../copy/accountForms";
import {
  ACCOUNT,
  accountChartSummary,
  accountChartTitle,
  accountMonthNote,
  accountTypeSubtitle,
  balanceDateLine,
  heroSentences,
  historySummary,
  ownerPageFor,
  pointMonth,
  pounds,
  SHOW_DATA,
} from "../../copy/accounts";
import { CHECK_IN } from "../../copy/checkIn";
import { useAccountWrites } from "../../data/accountWrites";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import { amountProblem, amountProblemMessage } from "../../features/accounts/accountFormModel";
import type { AccountDetail as Detail } from "../../features/accounts/accountsModel";
import { HISTORY_TILE } from "../../features/accounts/accountTiles";
import { useAccountDetail } from "../../features/accounts/useAccountsData";
import type { AccountDetailState } from "../../features/accounts/useAccountsData";
import { ShellContext } from "../../navigation/shell";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { NotSetUp } from "../NotSetUp/NotSetUp";
import { TermsRequired } from "../TermsRequired/TermsRequired";
import { createStyles } from "./AccountDetail.styles";

/** Under the stack header, which pads the top. */
const EDGES = ["right", "bottom", "left"] as const;

/** Fewest months worth a line on the account page (web's `MIN_ACCOUNT_POINTS`). */
const MIN_ACCOUNT_POINTS = 2;

export interface AccountDetailProps {
  id: string;
  onSignOut: () => void;
  marketingOrigin: string;
  /**
   * Opens the app's page that owns this account's detail (web's `ownerPageFor`): the Mortgage
   * screen for a mortgage, Cards and loans for a debt or student loan (E12 S11).
   */
  onOpenOwnerPage: (page: "mortgage" | "debts") => void;
  /** Back to the accounts list, from "We cannot find that account." */
  onBackToAccounts: () => void;
  /** Opens the edit form, where delete sits too (E12 S8). */
  onEdit: () => void;
  /** The header for the account's name (the route's `Stack.Screen`). */
  header?: (title: string) => ReactNode;
  /** Injected clock for tests. */
  now?: () => Date;
}

/**
 * One account's page (E12 S6, plan 9.9), as web's: the balance or amount owed with the line that
 * dates it, a joint account's whole beside the share, then its balance history with the chart, its
 * summary and every month. "Edit" opens the edit form; the quick update saves a new balance here.
 */
export function AccountDetail({
  id,
  onSignOut,
  marketingOrigin,
  onBackToAccounts,
  onEdit,
  onOpenOwnerPage,
  header = () => null,
  now = () => new Date(),
}: AccountDetailProps) {
  const { state, refresh } = useAccountDetail(id, now);
  const title =
    state.status === "ready" && state.detail ? state.detail.name : ACCOUNT.titleFallback;
  if (state.status === "error" && state.problem === "termsNotAccepted") {
    return (
      <>
        {header(ACCOUNT.titleFallback)}
        <TermsRequired
          marketingOrigin={marketingOrigin}
          onRetry={state.retry}
          onSignOut={onSignOut}
          edges={EDGES}
        />
      </>
    );
  }
  if (state.status === "notSetUp") {
    return (
      <>
        {header(ACCOUNT.titleFallback)}
        <NotSetUp edges={EDGES} />
      </>
    );
  }
  return (
    <>
      {header(title)}
      <Screen edges={EDGES} testID="account-detail" onRefresh={refresh} keyboardAware>
        <Body
          state={state}
          onBackToAccounts={onBackToAccounts}
          onEdit={onEdit}
          onOpenOwnerPage={onOpenOwnerPage}
        />
      </Screen>
    </>
  );
}

function Body({
  state,
  onBackToAccounts,
  onEdit,
  onOpenOwnerPage,
}: {
  state: Exclude<AccountDetailState, { status: "notSetUp" }>;
} & Pick<AccountDetailProps, "onBackToAccounts" | "onEdit" | "onOpenOwnerPage">) {
  const skeleton = useDelayedLoading(state.status === "loading");
  if (state.status === "error") {
    return (
      <ErrorState
        heading={CHECK_IN.loadErrorHeading}
        body={
          state.problem === "outOfStep" ? CHECK_IN.loadErrorOutOfStepBody : CHECK_IN.loadErrorBody
        }
        retryLabel={CHECK_IN.tryAgain}
        testID="account-detail-error"
        retryTestID="account-detail-retry"
        onRetry={state.retry}
      />
    );
  }
  if (state.status === "loading" || skeleton) {
    return skeleton ? (
      <HeroFigure
        label={ACCOUNT.balanceLabel}
        value={null}
        loading
        loadingLabel={ACCOUNT.loading}
        testID="account-detail-loading"
      />
    ) : null;
  }
  const { detail } = state;
  if (!detail) {
    return (
      // The prototype's not-found card: the sentence and the one way back.
      <Card variant="glass" testID="account-not-found-card">
        <Text textStyle="heading.sm" testID="account-not-found">
          {ACCOUNT.notFound}
        </Text>
        <Button
          label={ACCOUNT.backToAccounts}
          variant="outline"
          testID="account-back-to-accounts"
          onPress={onBackToAccounts}
        />
      </Card>
    );
  }
  return <Loaded detail={detail} onEdit={onEdit} onOpenOwnerPage={onOpenOwnerPage} />;
}

function Loaded({
  detail,
  onEdit,
  onOpenOwnerPage,
}: {
  detail: Detail;
  onEdit: () => void;
  onOpenOwnerPage: AccountDetailProps["onOpenOwnerPage"];
}) {
  const { account, hero, owed } = detail;
  const writes = useAccountWrites();
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  // Saved figures shown offline (E12 S7): no quick update and no Edit, since both write; the
  // notice above already says changes need a connection. Read softly: tests render no shell.
  const offline = useContext(ShellContext)?.offline ?? false;
  // The saved figure as the edit form's field shows it: a debt as the positive amount owed.
  const savedShown = accountBalanceShown(account.type, account.balance);
  const wholeOf = owed ? "amount owed" : "balance";
  const share = {
    name: account.name,
    type: account.type,
    accountSubtype: account.accountSubtype,
    ownership: account.ownership,
    sharePercent: account.sharePercent,
  };
  const subline = heroSentences(
    describeJointShareOfWhole(share, wholeOf, pounds(hero.whole)),
    balanceDateLine(detail.current, hero.month),
    detail.notCounted ? ACCOUNT.notCounted : null,
  );
  const typeSubtitle = accountTypeSubtitle({ ...account, name: detail.name });
  const jointHistory = describeJointWholeHistory(share, wholeOf);
  const chartSummary = accountChartSummary(detail.firstMonth, detail.change, detail.endCarried);
  const lastPoint = detail.series.at(-1);
  const owner = ownerLink(account.type);
  return (
    <>
      {typeSubtitle ? (
        <Text color="secondary" testID="account-type">
          {typeSubtitle}
        </Text>
      ) : null}
      {/* Edit under the title, as the prototype's account page. */}
      {offline ? null : (
        <Button
          label={ACCOUNT_FORM.edit}
          variant="outline"
          style={styles.action}
          testID="account-edit"
          onPress={onEdit}
        />
      )}
      <HeroFigure
        label={owed ? ACCOUNT.owedLabel : ACCOUNT.balanceLabel}
        value={hero.balance}
        caption={subline}
        testID="account-detail-hero"
      />
      {/* Offline it offers no way in; left open when the connection drops, it keeps what was typed. */}
      <QuickBalanceUpdate
        offline={offline}
        accountName={detail.name}
        owed={owed}
        current={savedShown === "" ? null : Number(savedShown)}
        hint={describeJointWholeValue(share, wholeOf)}
        // The edit form's own check of a typed amount, so both say the same.
        check={(value, text) => {
          const problem = amountProblem(value, text);
          return problem ? amountProblemMessage(problem, owed) : null;
        }}
        onSave={async (shown) => {
          // Stored as minus the amount owed for a debt, as the edit form sends it.
          const balance = Number(accountBalanceStored(account.type, String(shown)));
          const result = await writes.update(account.id, { balance }, account.updatedAt);
          if (result.status === "saved") {
            return null;
          }
          if (result.status === "conflict") {
            return ACCOUNT_FORM.conflict;
          }
          return saveFailedMessage(result.status === "failed" ? result.kind : "client");
        }}
      />
      {detail.hasMonths ? (
        // With history recorded the section is supplementary (collapsible sections spec): closed to
        // how many months are recorded, remembered on this phone, as web's.
        <CollapsibleSection
          title={ACCOUNT.historyTitle}
          description={jointHistory ?? ACCOUNT.historyDescription}
          summary={historySummary(detail.recordedMonths)}
          tile={HISTORY_TILE}
          // A joint account's sentence is in the chart's spoken name when the chart is drawn.
          descriptionSaidElsewhere={!!jointHistory && detail.series.length >= MIN_ACCOUNT_POINTS}
          persistKey="account.balance-history"
          testID="account-history"
        >
          {detail.series.length >= MIN_ACCOUNT_POINTS ? (
            <>
              <ChartFigure
                points={detail.chart}
                title={accountChartTitle(detail.name)}
                // Web's figure description, with a joint account's "the whole" sentence first.
                summary={[jointHistory, chartSummary].filter(Boolean).join(" ")}
                endLabel={lastPoint ? pounds(lastPoint.value) : undefined}
                testID="account-chart"
              />
              {/* The chart's spoken name carries this summary: read it once. */}
              <Text testID="account-chart-summary" {...SAID_BY_CHART}>
                {chartSummary}
              </Text>
            </>
          ) : (
            <Text color="secondary">{ACCOUNT.chartNotEnough}</Text>
          )}
          <CollapsibleDrawer
            label={SHOW_DATA.show}
            openLabel={SHOW_DATA.hide}
            testID="account-data"
          >
            <DataList
              rows={detail.series.map((p) => ({
                id: `${p.year}-${p.month}`,
                label: pointMonth(p),
                figure: pounds(p.value),
                note: accountMonthNote(p),
              }))}
              testID="account-months"
            />
          </CollapsibleDrawer>
        </CollapsibleSection>
      ) : (
        <>
          {/* Web's HistorySection: the empty state never collapses. */}
          <SectionHeader
            title={ACCOUNT.historyTitle}
            description={ACCOUNT.historyDescription}
            tile={HISTORY_TILE}
            testID="account-history"
          />
          <EmptyState
            title={ACCOUNT.noHistoryTitle}
            description={ACCOUNT.noHistoryDescription}
            testID="account-no-history"
          />
        </>
      )}
      {owner ? (
        <Button
          label={owner.label}
          variant="link"
          accessibilityRole="link"
          testID="account-owner-page"
          onPress={() => onOpenOwnerPage(owner.page)}
        />
      ) : null}
      <Text textStyle="body.sm" color="secondary" testID="account-on-website">
        {ACCOUNT.onWebsite}
      </Text>
    </>
  );
}

/** Web's owner page link for this type, with its words: the page is in the app (E12 S11). */
function ownerLink(type: string) {
  const page = ownerPageFor(type);
  if (page === "mortgage") {
    return { label: ACCOUNT.seeMortgage, page };
  }
  if (page === "debts") {
    return { label: ACCOUNT.seeDebts, page };
  }
  return null;
}
