import { accountFacts } from "@flump/copy/accountFacts";
import { ACCOUNT_FORM, CLOSE_ACCOUNT, saveFailedMessage } from "@flump/copy/accountForms";
import {
  ACCOUNT,
  accountChartSummary,
  accountChartTitle,
  accountMonthNote,
  balanceDateLine,
  heroSentences,
  historySummary,
  ownerPageFor,
  pointMonth,
  pounds,
  SHOW_DATA,
} from "@flump/copy/accounts";
import { RETURNS } from "@flump/copy/savings";
import { legacyGoalLine, legacyProgressLine, legacyReachedLine } from "@flump/copy/savingsGoals";
import {
  accountBalanceShown,
  accountBalanceStored,
  describeJointWholeValue,
} from "@flump/finance-engine/account-form";
import {
  describeJointShareOfWhole,
  describeJointWholeHistory,
} from "@flump/finance-engine/accounts";
import {
  canAccountTakePayoffGoal,
  isPayoffGoal,
  PAYOFF_GOAL_MORTGAGE_NOTE,
  payoffGoalDebtFromAccount,
  payoffGoalLines,
  payoffGoalMonthOf,
  payoffGoalMonthLabel,
  selectPayoffGoal,
} from "@flump/finance-engine/debt";
import { canAccountTakeNewGoal, goalTitle } from "@flump/finance-engine/savings";
import * as Crypto from "expo-crypto";
import { useContext, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import type { ScrollViewInstance } from "react-native";
import { Button } from "../../components/Button/Button";
import { Card } from "../../components/Card/Card";
import { ChartFigure, SAID_BY_CHART } from "../../components/ChartFigure/ChartFigure";
import { CloseAccount } from "../../components/CloseAccount/CloseAccount";
import { CollapsibleDrawer } from "../../components/CollapsibleDrawer/CollapsibleDrawer";
import { CollapsibleSection } from "../../components/CollapsibleSection/CollapsibleSection";
import { DataList } from "../../components/DataList/DataList";
import { EmptyState } from "../../components/EmptyState/EmptyState";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { HeroFigure } from "../../components/HeroFigure/HeroFigure";
import { PayoffGoal } from "../../components/PayoffGoal/PayoffGoal";
import { QuickBalanceUpdate } from "../../components/QuickBalanceUpdate/QuickBalanceUpdate";
import { RecordedReturn } from "../../components/RecordedReturn/RecordedReturn";
import { SavingsGoals } from "../../components/SavingsGoals/SavingsGoals";
import { Screen } from "../../components/Screen/Screen";
import { SectionHeader } from "../../components/SectionHeader/SectionHeader";
import { Text } from "../../components/Text/Text";
import type { TextRef } from "../../components/Text/Text";
import { Toast } from "../../components/Toast/Toast";
import { CHECK_IN } from "../../copy/checkIn";
import { OFFLINE_EDITS } from "../../copy/offline";
import { payoffPounds } from "../../copy/payoffGoal";
import { useAccountGoalWrites, useRefreshAccountGoals } from "../../data/accountGoals";
import { useAccountWrites } from "../../data/accountWrites";
import { useFeaturesRead } from "../../data/features";
import { useHouseholdMembership } from "../../data/household";
import { useOutboxContext, useWaitingRows } from "../../data/OutboxProvider";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import { focusScreenReader } from "../../device/focusScreenReader";
import { amountProblem, amountProblemMessage } from "../../features/accounts/accountFormModel";
import { monthEndsOf } from "../../features/accounts/accountsModel";
import type { AccountDetail as Detail } from "../../features/accounts/accountsModel";
import { HISTORY_TILE } from "../../features/accounts/accountTiles";
import { useAccountDetail } from "../../features/accounts/useAccountsData";
import type { AccountDetailState } from "../../features/accounts/useAccountsData";
import { useKeptAccountNotice } from "../../features/offline/useKeptAccountNotice";
import { goalItem, useSavingsGoals } from "../../features/savings/useSavingsGoals";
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
  /** Came to update the balance (a swipe on the Accounts list): the quick update starts open. */
  updating?: boolean;
  /** Came to set the month to finish by (a row on Cards and loans): opens at "Paid off by". */
  atPayoffGoal?: boolean;
  /** The header for the account's name (the route's `Stack.Screen`). */
  header?: (title: string) => ReactNode;
  /** Injected clock for tests. */
  now?: () => Date;
}

type PayoffGoalLaidOut = (y: number, heading: TextRef | null) => void;

/**
 * One account's page (E12 S6, plan 9.9), as web's: the balance or amount owed with the line that
 * dates it, a joint account's whole beside the share, then its balance history with the chart, its
 * summary and every month. "Edit" opens the edit form; the quick update saves a new balance here.
 * An account the person closed shows £0, when it closed and its months, and can be opened again:
 * it takes no new figure or goal.
 */
export function AccountDetail({
  id,
  onSignOut,
  marketingOrigin,
  onBackToAccounts,
  onEdit,
  onOpenOwnerPage,
  updating = false,
  atPayoffGoal = false,
  header = () => null,
  now = () => new Date(),
}: AccountDetailProps) {
  const { state, refresh } = useAccountDetail(id, now);
  const refreshGoals = useRefreshAccountGoals();
  const scroll = useRef<ScrollViewInstance>(null);
  const shownPayoffGoal = useRef(false);
  const showPayoffGoal: PayoffGoalLaidOut = (y, heading) => {
    if (!atPayoffGoal || shownPayoffGoal.current) {
      return;
    }
    shownPayoffGoal.current = true;
    scroll.current?.scrollTo({ y, animated: false });
    focusScreenReader(heading);
  };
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
      <Screen
        edges={EDGES}
        testID="account-detail"
        onRefresh={() => Promise.all([refresh(), refreshGoals()]).then(() => undefined)}
        keyboardAware
        scrollRef={scroll}
      >
        <Body
          state={state}
          onBackToAccounts={onBackToAccounts}
          onEdit={onEdit}
          onOpenOwnerPage={onOpenOwnerPage}
          updating={updating}
          onPayoffGoalLaidOut={showPayoffGoal}
          now={now}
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
  updating,
  onPayoffGoalLaidOut,
  now,
}: {
  state: Exclude<AccountDetailState, { status: "notSetUp" }>;
  now: () => Date;
  updating: boolean;
  onPayoffGoalLaidOut: PayoffGoalLaidOut;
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
  return (
    <Loaded
      detail={detail}
      updating={updating}
      onPayoffGoalLaidOut={onPayoffGoalLaidOut}
      onEdit={onEdit}
      onOpenOwnerPage={onOpenOwnerPage}
      now={now}
    />
  );
}

function Loaded({
  detail,
  onEdit,
  onOpenOwnerPage,
  updating,
  onPayoffGoalLaidOut,
  now,
}: {
  detail: Detail;
  updating: boolean;
  onPayoffGoalLaidOut: PayoffGoalLaidOut;
  now: () => Date;
  onEdit: () => void;
  onOpenOwnerPage: AccountDetailProps["onOpenOwnerPage"];
}) {
  const { account, closedOn, hero, owed } = detail;
  const writes = useAccountWrites();
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  // Closed or opened again on this visit: said here, as the button moves on the page.
  const [closing, setClosing] = useState<{ message: string; count: number } | null>(null);
  // Saved figures shown offline (E12 S7): no quick update and no Edit, since both write; the
  // notice above already says changes need a connection. Read softly: tests render no shell.
  // Since 11 December 2026 both stay offline when edits are kept on the phone to send later.
  const keepsEdits = useOutboxContext() !== null;
  const shellOffline = useContext(ShellContext)?.offline ?? false;
  const offline = shellOffline && !keepsEdits;
  // The question before closing says so when the account is shared with the household. A failed read
  // says nothing about a household, as when there is none.
  const flags = useFeaturesRead({ enabled: !shellOffline });
  const { membership } = useHouseholdMembership({
    enabled: !shellOffline && !flags.waiting,
    features: flags.features,
  });
  const notSent = useWaitingRows().has(account.id);
  // A change from this phone (quick update or edit form) was kept here, not sent: said once, on
  // this visit, whatever the network, while it still waits ("Not sent yet" stays after).
  const kept = useKeptAccountNotice(account.id);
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
    detail.childMoney ? ACCOUNT.childMoney : detail.notCounted ? ACCOUNT.notCounted : null,
  );
  const jointHistory = describeJointWholeHistory(share, wholeOf);
  const chartSummary = accountChartSummary(
    detail.firstMonth,
    detail.change,
    detail.endCarried,
    detail.missedMonths,
  );
  const lastPoint = detail.series.at(-1);
  const owner = closedOn ? null : ownerLink(account.type);
  // One control in two places: under the figure of a closed account, at the foot of an open one.
  const closeControl = (
    <CloseAccount
      accountName={detail.name}
      closedOn={closedOn}
      sharedWithHousehold={membership?.sharedAccountIds?.includes(account.id) ?? false}
      // A change still waiting on this phone is sent first: closing would make it out of date.
      offered={!shellOffline && !notSent}
      onSetClosed={async (closed) => {
        const result = await writes.setClosed(account.id, closed, account.updatedAt);
        if (result.status === "saved") {
          setClosing((last) => ({
            message: closed ? CLOSE_ACCOUNT.closedDone : CLOSE_ACCOUNT.reopenedDone,
            count: (last?.count ?? 0) + 1,
          }));
        }
        return result;
      }}
    />
  );
  return (
    <>
      <HeroFigure
        label={owed ? ACCOUNT.owedLabel : ACCOUNT.balanceLabel}
        value={hero.balance}
        caption={closedOn ? undefined : subline}
        testID="account-detail-hero"
      />
      {notSent ? (
        <Text color="secondary" testID="account-not-sent">
          {OFFLINE_EDITS.notSent}
        </Text>
      ) : null}
      {closing ? (
        <Toast key={closing.count} message={closing.message} testID="account-closing-done" />
      ) : null}
      {kept && notSent ? (
        <Toast key={kept.count} message={kept.message} testID="account-kept" />
      ) : null}
      {/* Offline it offers no way in; left open when the connection drops, it keeps what was typed. */}
      {closedOn ? (
        closeControl
      ) : (
        // The two ways to change the account, together under its figure, as web's.
        <View style={styles.actions}>
          <QuickBalanceUpdate
            offline={offline}
            startsOpen={updating}
            accountName={detail.name}
            owed={owed}
            current={savedShown === "" ? null : Number(savedShown)}
            hint={describeJointWholeValue(share, wholeOf)}
            // The edit form's own check of a typed amount, so both say the same.
            check={(value, text) => {
              const problem = amountProblem(value, text);
              return problem ? amountProblemMessage(problem, owed) : null;
            }}
            version={account.updatedAt}
            onSave={async (shown, version) => {
              // Stored as minus the amount owed for a debt, as the edit form sends it.
              const balance = Number(accountBalanceStored(account.type, String(shown)));
              const result = await writes.update(account.id, { balance }, version);
              // Kept on this phone closes it too; the page says it is kept (`keptHere`).
              if (result.status === "saved" || result.status === "kept") {
                return null;
              }
              if (result.status === "conflict") {
                return ACCOUNT_FORM.conflict;
              }
              return saveFailedMessage(result.status === "failed" ? result.kind : "client");
            }}
          />
          {offline ? null : (
            <Button
              label={ACCOUNT_FORM.edit}
              variant="outline"
              size="sm"
              style={styles.action}
              testID="account-edit"
              onPress={onEdit}
            />
          )}
        </View>
      )}
      <DataList
        rows={accountFacts(account).map(({ id, label, value }) => ({ id, label, figure: value }))}
        testID="account-facts"
      />
      {detail.hasMonths ? (
        // Open from the start (owner, 22 December 2026) and can be closed to how many months are
        // recorded, remembered on this phone, as web's.
        <CollapsibleSection
          title={ACCOUNT.historyTitle}
          description={jointHistory ?? ACCOUNT.historyDescription}
          summary={historySummary(detail.recordedMonths)}
          tile={HISTORY_TILE}
          // A joint account's sentence is in the chart's spoken name when the chart is drawn.
          descriptionSaidElsewhere={!!jointHistory && detail.series.length >= MIN_ACCOUNT_POINTS}
          defaultOpen
          persistKey="account.balance-history"
          testID="account-history"
        >
          {detail.series.length >= MIN_ACCOUNT_POINTS ? (
            <>
              <ChartFigure
                points={detail.chart}
                ticks={detail.chartTicks}
                title={accountChartTitle(detail.name)}
                // Web's figure description, with a joint account's "the whole" sentence first.
                summary={[jointHistory, chartSummary].filter(Boolean).join(" ")}
                endLabel={lastPoint ? pounds(lastPoint.value) : undefined}
                ends={monthEndsOf(detail.series)}
                drawOnce={`account-${account.id}`}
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
          {detail.recordedReturn ? (
            <RecordedReturn
              heading={RETURNS.heading}
              row={detail.recordedReturn}
              testID="account-recorded-return"
            />
          ) : null}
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
      {closedOn ? null : (
        <AccountGoals
          detail={detail}
          now={now}
          accountId={account.id}
          accountName={detail.name}
          type={account.type}
          owed={owed}
          onPayoffGoalLaidOut={onPayoffGoalLaidOut}
          // Goals are not kept offline (their names stay off the phone): they still need a connection.
          offline={shellOffline}
          check={(value, text) => {
            const problem = amountProblem(value, text);
            return problem ? amountProblemMessage(problem, false) : null;
          }}
        />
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
      {closedOn || account.connectionId ? null : closeControl}
    </>
  );
}

/**
 * The account's goals (owner, 10 Dec 2026), as web's account page: "Your goals" on a savings or
 * investment account, where a new goal goes on this account; on any other type only goals saved
 * there earlier, which stay visible and can be changed or removed, and nothing when there are none.
 */
function AccountGoals({
  detail,
  now,
  accountId,
  accountName,
  type,
  owed,
  offline,
  check,
  onPayoffGoalLaidOut,
}: {
  detail: Detail;
  now: () => Date;
  accountId: string;
  accountName: string;
  type: string;
  owed: boolean;
  offline: boolean;
  onPayoffGoalLaidOut: PayoffGoalLaidOut;
  check: (value: number | null, text: string) => string | null;
}) {
  const payoffHeading = useRef<TextRef>(null);
  const goals = useSavingsGoals({ offline, now });
  const writes = useAccountGoalWrites();
  const savings = canAccountTakeNewGoal(type);
  const takesPayoff = canAccountTakePayoffGoal(type);
  // The London month the paid-off-by month counts from, read once per screen.
  const [payoffNow] = useState(now);
  const onAccount =
    goals.status === "ready" ? goals.records.filter((goal) => goal.accountId === accountId) : [];
  const payoff = takesPayoff ? (onAccount.find((goal) => isPayoffGoal(goal, type)) ?? null) : null;
  const records = payoff ? onAccount.filter((goal) => goal.id !== payoff.id) : onAccount;
  // A few hundred months' schedule at most, worked out once per render of this section.
  const outcome = payoff
    ? selectPayoffGoal({
        debt: payoffGoalDebtFromAccount(detail.account),
        targetDate: payoff.targetDate,
        now: payoffNow,
      })
    : null;
  if (savings) {
    return (
      <SavingsGoals
        status={goals.status}
        items={
          goals.status === "ready"
            ? goals.figures.goals
                .filter((v) => v.accountId === accountId)
                .map((v) => goalItem(v, false))
            : []
        }
        records={records}
        accounts={[{ id: accountId, name: accountName }]}
        offline={offline}
        writes={writes}
        makeKey={Crypto.randomUUID}
        checkAmount={check}
        onRetry={goals.status === "error" ? goals.retry : undefined}
        testID="account-goals"
      />
    );
  }
  // Another type: only goals saved there earlier, in web's `AccountGoalSection` words, with the
  // balance's move since the first month recorded under the last. No add. A failed or offline read
  // shows nothing here: most such accounts never had a goal, so an error would be noise.
  const balance = detail.hero.balance ?? 0;
  const first = detail.series[0];
  const progressLine = legacyProgressLine(
    balance,
    first ? { value: first.value, month: first.month } : null,
    owed,
  );
  const legacyGoals = (
    <SavingsGoals
      status="ready"
      legacy
      items={records.map((goal, index) => ({
        id: goal.id,
        title: goalTitle(goal),
        progress: null,
        percent: null,
        lines: [
          legacyGoalLine(goal, owed),
          legacyReachedLine(goal, balance, owed),
          index === records.length - 1 ? progressLine : null,
        ].filter((line): line is string => line !== null),
        accountId,
      }))}
      records={records}
      accounts={[]}
      offline={offline}
      writes={writes}
      makeKey={Crypto.randomUUID}
      checkAmount={check}
      testID="account-goals"
    />
  );
  if (!takesPayoff) {
    return legacyGoals;
  }
  // A card, loan or mortgage (owner, 18 Dec 2026): its paid-off-by month, as web's `PayoffGoal`,
  // then any older goal saved there.
  return (
    <>
      <View
        testID="account-payoff-goal-section"
        onLayout={(e) => onPayoffGoalLaidOut(e.nativeEvent.layout.y, payoffHeading.current)}
      >
        <PayoffGoal
          status={goals.status}
          goal={payoff}
          title={payoff ? payoffGoalMonthLabel(payoff.targetDate) : null}
          lines={payoff && outcome ? payoffGoalLines(outcome, payoff.targetDate, payoffPounds) : []}
          note={
            type === "Mortgage" && outcome?.status === "plan" ? PAYOFF_GOAL_MORTGAGE_NOTE : null
          }
          today={payoffGoalMonthOf(payoffNow)}
          accountId={accountId}
          offline={offline}
          writes={writes}
          makeKey={Crypto.randomUUID}
          onRetry={goals.status === "error" ? goals.retry : undefined}
          headingRef={payoffHeading}
          testID="account-payoff-goal"
        />
      </View>
      {legacyGoals}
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
