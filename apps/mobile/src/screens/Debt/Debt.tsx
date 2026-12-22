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
  SUMMARY,
  ZONE,
  zoneNoticeLead,
  zoneSummaryModified,
  zoneSummarySaved,
} from "@flump/copy/debt";
import {
  compareAvalancheAndSnowball,
  debtScenarioOutcome,
  isPayoffGoal,
  payoffGoalTitle,
} from "@flump/finance-engine/debt";
import type { PayoffOrder } from "@flump/finance-engine/debt";
import { useContext, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, findNodeHandle, View } from "react-native";
import type { ScrollViewInstance } from "react-native";
import { Button } from "../../components/Button/Button";
import { DebtHelpLink } from "../../components/DebtHelpLink/DebtHelpLink";
import { DebtList } from "../../components/DebtList/DebtList";
import { DocumentPicture } from "../../components/DocumentPicture/DocumentPicture";
import { EmptyState } from "../../components/EmptyState/EmptyState";
import { ErrorState } from "../../components/ErrorState/ErrorState";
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
  /** "Compare paying off early with saving": the app's own calculator (S14 device check). */
  onOpenCompare: () => void;
  /** "UK debt calculators": the app's own Calculators list. */
  onOpenCalculators: () => void;
  /** Opens S8's account form to add a debt (a credit card to start). */
  onAddDebt: () => void;
  /** Opens S8's account form for this debt; delete sits inside it. */
  onEditDebt: (id: string) => void;
  /** Opens an overdrawn current account's page (its read-only row in "Your debts"). */
  onOpenAccount: (id: string) => void;
  /** Opens the Budget tab, where the budget behind "left over" is set up. */
  onOpenBudget: () => void;
  /** Injected clock for tests. */
  now?: () => Date;
}

/**
 * Cards and loans (E12 S11, plan 9.10c): web's Debt page for the same rows. The title, the hero
 * ("Total you owe"), the strip of two (or the one prompt while a rate is missing), "Your debts",
 * the pay-extra what-if closed under the saved figures, the in-app "Compare paying off early with
 * saving", the app's Calculators list and the debt help
 * line, in the approved prototype's order and web's words. Add, edit and delete go through S8's
 * account form. Every figure comes from the engine (`selectDebtPageFromRows`, `selectPayExtra`);
 * an amount owed is a positive figure in the ordinary colours, never red.
 */
export function Debt({
  onSignOut,
  marketingOrigin,
  onOpenCompare,
  onOpenCalculators,
  onAddDebt,
  onEditDebt,
  onOpenAccount,
  onOpenBudget,
  now = () => new Date(),
}: DebtProps) {
  const data = useDebtData(now);
  const { refreshAll } = useCheckInQueries();
  const budget = useBudgetEntriesQuery();
  const onRefresh = () => Promise.all([refreshAll(), budget.refetch()]).then(() => undefined);
  const skeleton = useDelayedLoading(data.status === "loading");
  // An edit made from here and kept on this phone is said once back here.
  const kept = useKeptAccountNotice();
  const jump: DebtJump = {
    scroll: useRef<ScrollViewInstance>(null),
    listY: useRef<number | null>(null),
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
        onOpenCompare={onOpenCompare}
        onOpenCalculators={onOpenCalculators}
        onAddDebt={onAddDebt}
        onEditDebt={onEditDebt}
        onOpenAccount={onOpenAccount}
        onOpenBudget={onOpenBudget}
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
  scroll: { current: ScrollViewInstance | null };
  listY: { current: number | null };
  heading: { current: TextRef | null };
}

function showDebts({ scroll, listY, heading }: DebtJump) {
  if (listY.current !== null) {
    scroll.current?.scrollTo({ y: listY.current, animated: false });
  }
  const title = heading.current;
  if (!title) {
    return;
  }
  // As SelectField: where the new architecture gives no node handle, the focus event goes to the view.
  const node = findNodeHandle(title);
  if (node != null) {
    AccessibilityInfo.setAccessibilityFocus(node);
  } else {
    AccessibilityInfo.sendAccessibilityEvent(title, "focus");
  }
}

function Body({
  data,
  skeleton,
  ...props
}: {
  data: Exclude<DebtDataState, { status: "notSetUp" }>;
  skeleton: boolean;
  onOpenCompare(): void;
  onOpenCalculators(): void;
  onAddDebt(): void;
  onEditDebt(id: string): void;
  onOpenAccount(id: string): void;
  onOpenBudget(): void;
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
  return <Ready page={data.page} {...props} />;
}

function Ready({
  page,
  onOpenCompare,
  onOpenCalculators,
  onAddDebt,
  onEditDebt,
  onOpenAccount,
  onOpenBudget,
  today,
  jump,
}: {
  page: DebtPageState;
  onOpenCompare: () => void;
  onOpenCalculators: () => void;
  onAddDebt: () => void;
  onEditDebt: (id: string) => void;
  onOpenAccount: (id: string) => void;
  onOpenBudget: () => void;
  today: () => Date;
  jump: DebtJump;
}) {
  // Restored offline (E12 S7): no add and no edit, since each writes; the notice above already says
  // changes need a connection. The what-if stays, as it sends nothing.
  const offline = useContext(ShellContext)?.offline ?? false;
  const payoffMonths = usePayoffMonths(offline);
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
      {/* Its y is the jump's scroll offset, so it stays a direct child of the page's content on a
          wide page too (never in a grid or split, whose y would be the cell's). */}
      <View
        testID="debt-list-section"
        onLayout={(e) => {
          jump.listY.current = e.nativeEvent.layout.y;
        }}
      >
        <DebtList
          headingRef={jump.heading}
          debts={page.debts.map((debt) => ({
            id: debt.id,
            name: debt.name,
            // Web's row says the paid-off-by month too (owner, 18 Dec 2026); set on the account page.
            detail: [debtRowDetail(debt), payoffMonths.get(debt.id) ?? null]
              .filter(Boolean)
              .join(" · "),
            // The engine's amount owed, already positive.
            balance: debt.balance ?? 0,
          }))}
          onEdit={offline ? undefined : onEditDebt}
          overdrawn={page.overdrawnAccounts.map((account) => ({
            id: account.id,
            name: account.name,
            detail: overdrawnRowDetail(account.limit),
            balance: account.overdrawn,
          }))}
          onOpenAccount={onOpenAccount}
          testID="debt-list"
        />
      </View>
      <PayExtra
        page={page}
        onOpenBudget={onOpenBudget}
        today={today}
        onUpdateDetails={() => showDebts(jump)}
      />
      {/* The calculators and MoneyHelper are for the UK. */}
      {ukRules ? (
        <>
          <Button
            label={DEBT_LINKS.compare}
            variant="link"
            size="sm"
            accessibilityRole="link"
            testID="debt-compare-saving"
            onPress={onOpenCompare}
          />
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
  onUpdateDetails,
}: {
  page: DebtPageState;
  onOpenBudget: () => void;
  today: () => Date;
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
      footer={
        <Button
          label={ZONE.updateDetails}
          variant="ghost"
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
 * Each debt's paid-off-by month in words ("Paid off by June 2027"), by account id, as web's Cards
 * and loans rows show it. A failed or offline read shows none: the rows read the same without it.
 */
function usePayoffMonths(offline: boolean): ReadonlyMap<string, string> {
  const goals = useAccountGoalsQuery({ enabled: !offline });
  const { accounts } = useCheckInQueries();
  const rows = goals.data;
  const list = accounts.data;
  return useMemo(() => {
    const types = new Map((list ?? []).map((account) => [account.id, account.type]));
    const months = new Map<string, string>();
    for (const goal of rows ?? []) {
      if (isPayoffGoal(goal, types.get(goal.accountId))) {
        months.set(goal.accountId, payoffGoalTitle(goal.targetDate));
      }
    }
    return months;
  }, [rows, list]);
}
