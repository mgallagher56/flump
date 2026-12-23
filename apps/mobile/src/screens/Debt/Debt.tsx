import { overdrawnNote } from "@flump/copy/accountLines";
import {
  acrossDebts,
  addRatePrompt,
  DEBT,
  DEBT_EMPTY,
  DEBT_LINKS,
  debtHeadline,
  debtRowDetail,
  overdrawnCurrentSentence,
  overdrawnRowDetail,
  PROMO_REVERT_ASSUMED_LINE,
  payingCaption,
  payoffMonthLink,
  SUMMARY,
  ZONE,
  zoneNoticeLead,
  zoneSummaryModified,
  zoneSummarySaved,
} from "@flump/copy/debt";
import type { AccountLines } from "@flump/finance-engine/accounts";
import {
  compareAvalancheAndSnowball,
  debtScenarioOutcome,
  debtTypeToAccountType,
  payoffMonthsByAccount,
} from "@flump/finance-engine/debt";
import type { PayoffOrder } from "@flump/finance-engine/debt";
import { useContext, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import type { ScrollViewInstance } from "react-native";
import { AccountLineChart } from "../../components/AccountLineChart/AccountLineChart";
import { Button } from "../../components/Button/Button";
import { DebtHelpLink } from "../../components/DebtHelpLink/DebtHelpLink";
import { DebtList } from "../../components/DebtList/DebtList";
import { DocumentPicture } from "../../components/DocumentPicture/DocumentPicture";
import { EmptyState } from "../../components/EmptyState/EmptyState";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { GoalsInOrderLink } from "../../components/GoalsInOrderLink/GoalsInOrderLink";
import { HeroFigure } from "../../components/HeroFigure/HeroFigure";
import { KpiStrip } from "../../components/KpiStrip/KpiStrip";
import { PayExtraTool } from "../../components/PayExtraTool/PayExtraTool";
import { ScenarioZone } from "../../components/ScenarioZone/ScenarioZone";
import { Screen } from "../../components/Screen/Screen";
import { Text } from "../../components/Text/Text";
import type { TextRef } from "../../components/Text/Text";
import { Toast } from "../../components/Toast/Toast";
import { CHECK_IN } from "../../copy/checkIn";
import { useUkRules } from "../../country/ukRules";
import { useAccountGoalsQuery } from "../../data/accountGoals";
import { useBudgetEntriesQuery } from "../../data/budget";
import { useCheckInQueries } from "../../data/checkIn";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import { focusScreenReader } from "../../device/focusScreenReader";
import { useGoalsInOrderOpen } from "../../features/budget/useGoalsInOrderOpen";
import { useDebtData } from "../../features/debt/useDebtData";
import type { DebtDataState, DebtPageState } from "../../features/debt/useDebtData";
import { useKeptAccountNotice } from "../../features/offline/useKeptAccountNotice";
import { usePageActions } from "../../navigation/pageActions";
import { ShellContext } from "../../navigation/shell";
import { NotSetUp } from "../NotSetUp/NotSetUp";
import { TermsRequired } from "../TermsRequired/TermsRequired";

/** Under the stack header, which pads the top. */
const EDGES = ["right", "bottom", "left"] as const;

/** Where the what-if starts: no extra payment, highest rate first (web's `SAVED_SCENARIO`). */
const SAVED_ORDER: PayoffOrder = "avalanche";

export interface DebtProps {
  onSignOut: () => void;
  marketingOrigin: string;
  /** "UK debt calculators": the app's own Calculators list. */
  onOpenCalculators: () => void;
  /** Opens S8's account form to add a debt (a credit card to start). */
  onAddDebt: () => void;
  /** Opens S8's account form for this debt; delete sits inside it. */
  onEditDebt: (id: string) => void;
  /** Opens an overdrawn current account's page (its read-only row in "Your debts"). */
  onOpenAccount: (id: string) => void;
  onOpenPayoffMonth: (id: string) => void;
  /** Opens the Budget tab, where the budget behind "left over" is set up. */
  onOpenBudget: () => void;
  onOpenGoalsInOrder: () => void;
  /** Injected clock for tests. */
  now?: () => Date;
}

/**
 * Cards and loans (E12 S11, plan 9.10c): web's Debt page for the same rows. The title, the hero
 * ("Cards and loans"), the strip of two (or the one prompt while a rate is missing), "Your debts",
 * the pay-extra what-if closed under the saved figures, the app's Calculators list and the debt help
 * line, in the approved prototype's order and web's words. Add, edit and delete go through S8's
 * account form. Every figure comes from the engine (`selectDebtPageFromRows`, `selectPayExtra`);
 * an amount owed is a positive figure in the ordinary colours, never red.
 */
export function Debt({
  onSignOut,
  marketingOrigin,
  onOpenCalculators,
  onAddDebt,
  onEditDebt,
  onOpenAccount,
  onOpenPayoffMonth,
  onOpenBudget,
  onOpenGoalsInOrder,
  now = () => new Date(),
}: DebtProps) {
  const data = useDebtData(now);
  const { refreshAll } = useCheckInQueries();
  const budget = useBudgetEntriesQuery();
  const onRefresh = () => Promise.all([refreshAll(), budget.refetch()]).then(() => undefined);
  const skeleton = useDelayedLoading(data.status === "loading");
  // An edit made from here and kept on this phone is said once back here.
  const kept = useKeptAccountNotice();
  const listY = useRef<number | null>(null);
  const jump: DebtJump = {
    scroll: useRef<ScrollViewInstance>(null),
    listY,
    noteListY: (y) => {
      listY.current = y;
    },
    heading: useRef<TextRef>(null),
  };
  if (data.status === "error" && data.problem === "termsNotAccepted") {
    return (
      <TermsRequired
        marketingOrigin={marketingOrigin}
        onRetry={data.retry}
        onSignOut={onSignOut}
        edges={EDGES}
      />
    );
  }
  if (data.status === "notSetUp") {
    return <NotSetUp edges={EDGES} />;
  }
  const hasDebts = data.status === "ready" && data.page.hasDebts;
  return (
    <Screen edges={EDGES} column="wide" testID="debt" onRefresh={onRefresh} scrollRef={jump.scroll}>
      {/* The title is the header's page title. With no debts the empty state explains, as web's. */}
      {hasDebts ? <Text color="secondary">{DEBT.description}</Text> : null}
      {kept ? <Toast key={kept.count} message={kept.message} testID="debt-kept" /> : null}
      <Body
        data={data}
        skeleton={skeleton}
        onOpenCalculators={onOpenCalculators}
        onAddDebt={onAddDebt}
        onEditDebt={onEditDebt}
        onOpenAccount={onOpenAccount}
        onOpenPayoffMonth={onOpenPayoffMonth}
        onOpenBudget={onOpenBudget}
        onOpenGoalsInOrder={onOpenGoalsInOrder}
        today={now}
        jump={jump}
      />
    </Screen>
  );
}

/**
 * Web's zone footer "Update your details" scrolls to "Your debts" and moves focus to its heading;
 * here the same, through the screen's scroll view and the heading's node.
 */
interface DebtJump {
  noteListY: (y: number) => void;
  scroll: { current: ScrollViewInstance | null };
  listY: { current: number | null };
  heading: { current: TextRef | null };
}

function showDebts({ scroll, listY, heading }: DebtJump) {
  if (listY.current !== null) {
    scroll.current?.scrollTo({ y: listY.current, animated: false });
  }
  focusScreenReader(heading.current);
}

function Body({
  data,
  skeleton,
  ...props
}: {
  data: Exclude<DebtDataState, { status: "notSetUp" }>;
  skeleton: boolean;
  onOpenCalculators(): void;
  onAddDebt(): void;
  onEditDebt(id: string): void;
  onOpenAccount(id: string): void;
  onOpenPayoffMonth(id: string): void;
  onOpenBudget(): void;
  onOpenGoalsInOrder(): void;
  today: () => Date;
  jump: DebtJump;
}) {
  if (data.status === "error") {
    // Never "No debts added" or £0 for a failed read; out of step never blames the connection.
    return (
      <ErrorState
        heading={DEBT.loadErrorHeading}
        body={
          data.problem === "outOfStep" ? CHECK_IN.loadErrorOutOfStepBody : CHECK_IN.loadErrorBody
        }
        retryLabel={CHECK_IN.tryAgain}
        testID="debt-error"
        retryTestID="debt-retry"
        onRetry={data.retry}
      />
    );
  }
  if (data.status === "loading") {
    return skeleton ? (
      <HeroFigure
        label={SUMMARY.total}
        value={null}
        loading
        loadingLabel={DEBT.loading}
        testID="debt-hero-loading"
      />
    ) : null;
  }
  return <Ready page={data.page} lines={data.lines} {...props} />;
}

function Ready({
  page,
  lines,
  onOpenCalculators,
  onAddDebt,
  onEditDebt,
  onOpenAccount,
  onOpenPayoffMonth,
  onOpenBudget,
  onOpenGoalsInOrder,
  today,
  jump,
}: {
  page: DebtPageState;
  lines: AccountLines | null;
  onOpenCalculators: () => void;
  onAddDebt: () => void;
  onEditDebt: (id: string) => void;
  onOpenAccount: (id: string) => void;
  onOpenPayoffMonth: (id: string) => void;
  onOpenBudget: () => void;
  onOpenGoalsInOrder: () => void;
  today: () => Date;
  jump: DebtJump;
}) {
  // Restored offline (E12 S7): no add and no edit, since each writes; the notice above already says
  // changes need a connection. The what-if stays, as it sends nothing.
  const offline = useContext(ShellContext)?.offline ?? false;
  const payoffMonths = usePayoffMonths(offline);
  const goalsInOrderOpen = useGoalsInOrderOpen();
  const ukRules = useUkRules();
  // The page's main action lives in the quick actions plus menu ("On this page"), never offline.
  // With no debts the empty state's own button is the way in, so there is none, as on web.
  usePageActions(
    offline || !page.hasDebts
      ? []
      : [{ id: "add-debt", label: DEBT.addDebt, onPress: onAddDebt, sameAs: "addDebt" }],
  );
  if (!page.hasDebts) {
    return (
      <>
        <EmptyState
          title={DEBT_EMPTY.title}
          description={DEBT_EMPTY.description}
          actions={
            offline ? [] : [{ label: DEBT.addDebt, onPress: onAddDebt, testID: "debt-empty-add" }]
          }
          // The page's own picture, as web's empty Debt (A11).
          illustration={<DocumentPicture scene="empty-debt" testID="debt-empty-picture" />}
          testID="debt-empty"
        />
        {page.overdrawnCurrentCount > 0 &&
        page.consumerDebtTotal !== null &&
        page.consumerDebtTotal > 0 ? (
          <Text color="secondary" tabular testID="debt-overdrawn-current">
            {overdrawnCurrentSentence(page.overdrawnCurrentCount, page.consumerDebtTotal)}
          </Text>
        ) : null}
        {/* Shown to everyone in the same place, never triggered by their figures (R3, R4).
            MoneyHelper is the UK's service, so it is left out elsewhere. */}
        {ukRules ? <DebtHelpLink /> : null}
      </>
    );
  }
  const firstMissing = page.missingAprIds[0];
  return (
    <>
      <HeroFigure
        label={SUMMARY.total}
        value={page.totalDebt}
        caption={acrossDebts(page.debtCount)}
        working={page.workings.totalDebt}
        testID="debt-hero"
      />
      <KpiStrip
        items={
          page.aprUnknown
            ? []
            : [
                {
                  key: "debt-free",
                  label: SUMMARY.debtFree,
                  value: null,
                  text: page.payoffAchievable ? page.debtFreeDate : SUMMARY.notPaidOff,
                  caption: SUMMARY.estimate,
                  explain: SUMMARY.estimateExplain,
                  working: page.workings.debtFreeDate,
                },
                {
                  key: "monthly",
                  label: SUMMARY.paying,
                  value: page.monthlyMinimumTotal,
                  caption: payingCaption(page.minimumEstimated),
                  explain: page.minimumEstimated
                    ? SUMMARY.payingExplainEstimated
                    : SUMMARY.payingExplain,
                  working: page.workings.monthlyMinimumTotal,
                },
              ]
        }
        emptyPrompt={addRatePrompt(page.missingAprIds.length, page.debtCount)}
        emptyAction={
          !offline && firstMissing
            ? {
                label: SUMMARY.addRate,
                onPress: () => onEditDebt(firstMissing),
                testID: "debt-add-rate",
              }
            : undefined
        }
        testID="debt-figures"
      />
      {page.promoRevertAssumed.length > 0 && !page.aprUnknown ? (
        <Text textStyle="body.sm" color="secondary" testID="debt-promo-assumed">
          {PROMO_REVERT_ASSUMED_LINE}
        </Text>
      ) : null}
      {lines ? (
        <AccountLineChart
          domain="debt"
          lines={lines}
          note={overdrawnNote(page.overdrawnAccounts.length)}
        />
      ) : null}
      {/* Its y is the jump's scroll offset, so it stays a direct child of the page's content on a
          wide page too (never in a grid or split, whose y would be the cell's). */}
      <View
        testID="debt-list-section"
        onLayout={(e) => {
          jump.noteListY(e.nativeEvent.layout.y);
        }}
      >
        <DebtList
          headingRef={jump.heading}
          debts={page.debts.map((debt) => ({
            id: debt.id,
            name: debt.name,
            type: debtTypeToAccountType(debt.type),
            detail: debtRowDetail(debt),
            // The engine's amount owed, already positive.
            balance: debt.balance ?? 0,
            payoffLink:
              payoffMonths && (payoffMonths[debt.id] || !offline)
                ? payoffMonthLink(debt.name, payoffMonths[debt.id])
                : undefined,
          }))}
          onEdit={offline ? undefined : onEditDebt}
          overdrawn={page.overdrawnAccounts.map((account) => ({
            id: account.id,
            name: account.name,
            type: "Current",
            detail: overdrawnRowDetail(account.limit),
            balance: account.overdrawn,
          }))}
          onOpenAccount={onOpenAccount}
          onOpenPayoffMonth={onOpenPayoffMonth}
          testID="debt-list"
        />
      </View>
      {goalsInOrderOpen ? <GoalsInOrderLink onPress={onOpenGoalsInOrder} /> : null}
      <PayExtra
        page={page}
        onOpenBudget={onOpenBudget}
        today={today}
        noticeAbove={Boolean(lines?.year.estimate)}
        onUpdateDetails={() => showDebts(jump)}
      />
      {/* The calculators and MoneyHelper are for the UK. */}
      {ukRules ? (
        <>
          <Button
            label={DEBT_LINKS.calculators}
            variant="link"
            size="sm"
            accessibilityRole="link"
            testID="debt-calculators"
            onPress={onOpenCalculators}
          />
          <DebtHelpLink />
        </>
      ) : null}
    </>
  );
}

/**
 * Web's pay-extra what-if under the saved figures, closed. Its inputs live here only: they never
 * reach the hero, the strip, the list, storage or the network.
 */
function PayExtra({
  page,
  onOpenBudget,
  today,
  noticeAbove,
  onUpdateDetails,
}: {
  page: DebtPageState;
  onOpenBudget: () => void;
  today: () => Date;
  noticeAbove: boolean;
  onUpdateDetails: () => void;
}) {
  const [extra, setExtra] = useState<number | null>(null);
  const [order, setOrder] = useState<PayoffOrder>(SAVED_ORDER);
  const [month] = useState(today);
  const extraPayment = extra ?? 0;
  const comparison = useMemo(
    () => compareAvalancheAndSnowball(page.debts, extraPayment),
    [page.debts, extraPayment],
  );
  const isModified = extraPayment > 0 || order !== SAVED_ORDER;
  const outcome = debtScenarioOutcome({
    hasDebts: page.hasDebts,
    isModified,
    extraPayment,
    aprUnknown: page.aprUnknown,
    minimumEstimated: page.minimumEstimated,
    active: order === "avalanche" ? comparison.avalanche : comparison.snowball,
  });
  const headline = outcome ? debtHeadline(outcome.debtFreeDate, outcome.totalInterest) : "";
  const saved = zoneSummarySaved(page.totalDebt, page.monthlyMinimumTotal);
  return (
    <ScenarioZone
      title={ZONE.title}
      intro={ZONE.intro}
      collapsible
      showLabel={ZONE.show}
      basis={saved}
      summary={headline ? zoneSummaryModified(extraPayment, headline) : saved}
      isModified={isModified}
      onReset={() => {
        setExtra(null);
        setOrder(SAVED_ORDER);
      }}
      announcement={headline}
      noticeLead={zoneNoticeLead(page.monthlySurplus === null, page.aprUnknown)}
      noticeAbove={noticeAbove}
      footer={
        <Button
          label={ZONE.updateDetails}
          variant="ghost"
          flush="wide"
          size="sm"
          testID="debt-what-if-update-details"
          onPress={onUpdateDetails}
        />
      }
      testID="debt-what-if"
    >
      <PayExtraTool
        comparison={comparison}
        startBalance={page.payoffBalance}
        extra={extra}
        onExtraChange={setExtra}
        order={order}
        onOrderChange={setOrder}
        monthlySurplus={page.monthlySurplus}
        monthlySurplusLeavesOut={page.monthlySurplusLeavesOut}
        interestKnown={!page.aprUnknown && !page.minimumEstimated}
        onSetUpBudget={onOpenBudget}
        today={month}
        testID="pay-extra"
      />
    </ScenarioZone>
  );
}

/**
 * Each debt's paid-off-by month by account id. Null until the goals are read: a row then says
 * nothing, as "Set a month" would be wrong beside a month already set.
 */
function usePayoffMonths(offline: boolean): Readonly<Record<string, string>> | null {
  const goals = useAccountGoalsQuery({ enabled: !offline }).data;
  const accounts = useCheckInQueries().accounts.data;
  return useMemo(
    () => (goals && accounts ? payoffMonthsByAccount(goals, accounts) : null),
    [goals, accounts],
  );
}
