import { isPageEnabled } from "@flump/api-contract";
import {
  acrossAccounts,
  CHILD_LIST,
  depositOutcomeText,
  editAccount,
  forecastOutcomeText,
  SAVINGS,
  SAVINGS_EMPTY,
  savingsTypeLabel,
  SUMMARY,
  ZONE,
  ZONE_BASIS,
} from "@flump/copy/savings";
import type { AccountLines } from "@flump/finance-engine/accounts";
import { isFigureKnown } from "@flump/finance-engine/budget";
import {
  DEFAULT_FORECAST_YEARS,
  defaultDepositTarget,
  depositOutcome,
  depositReachedBy,
  goalsSpentTodayText,
  savingsRowBalance,
  selectSavingsForecast,
} from "@flump/finance-engine/savings";
import type {
  DepositTimelineValues,
  SavingsForecastValues,
  SavingsStripCard,
} from "@flump/finance-engine/savings";
import { useQueryClient } from "@tanstack/react-query";
import * as Crypto from "expo-crypto";
import { useContext, useMemo, useState } from "react";
import { AccountGroup } from "../../components/AccountGroup/AccountGroup";
import { AccountLineChart } from "../../components/AccountLineChart/AccountLineChart";
import { AccountRow } from "../../components/AccountRow/AccountRow";
import { BreathingRoomLine } from "../../components/BreathingRoomLine/BreathingRoomLine";
import { Button } from "../../components/Button/Button";
import { DocumentPicture } from "../../components/DocumentPicture/DocumentPicture";
import { EmptyState } from "../../components/EmptyState/EmptyState";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { GoalsInOrderLink } from "../../components/GoalsInOrderLink/GoalsInOrderLink";
import { HeroFigure } from "../../components/HeroFigure/HeroFigure";
import { KpiStrip } from "../../components/KpiStrip/KpiStrip";
import { SavingsGoals } from "../../components/SavingsGoals/SavingsGoals";
import { SavingsList } from "../../components/SavingsList/SavingsList";
import { SavingsWhatIf } from "../../components/SavingsWhatIf/SavingsWhatIf";
import type { SavingsTool } from "../../components/SavingsWhatIf/SavingsWhatIf";
import { ScenarioZone } from "../../components/ScenarioZone/ScenarioZone";
import { Screen } from "../../components/Screen/Screen";
import { TaxAllowances } from "../../components/TaxAllowances/TaxAllowances";
import { TaxRatesStatusBanner } from "../../components/TaxRatesStatusBanner/TaxRatesStatusBanner";
import { Text } from "../../components/Text/Text";
import { Toast } from "../../components/Toast/Toast";
import { CHECK_IN } from "../../copy/checkIn";
import { useUkRules } from "../../country/ukRules";
import { useAccountGoalWrites, useRefreshAccountGoals } from "../../data/accountGoals";
import { useCheckInQueries } from "../../data/checkIn";
import { isFeatureOn, useFeatures } from "../../data/features";
import { useProfile } from "../../data/profile";
import { queryKeys } from "../../data/queryKeys";
import { useRefreshTaxRecords } from "../../data/taxRecords";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import { amountProblem, amountProblemMessage } from "../../features/accounts/accountFormModel";
import { GROUP_TILE } from "../../features/accounts/accountTiles";
import { useBudgetData } from "../../features/budget/useBudgetData";
import { useGoalsInOrderOpen } from "../../features/budget/useGoalsInOrderOpen";
import { useKeptAccountNotice } from "../../features/offline/useKeptAccountNotice";
import { useSavingsData } from "../../features/savings/useSavingsData";
import type { SavingsDataState, SavingsPageState } from "../../features/savings/useSavingsData";
import { goalItem, goalPounds, useSavingsGoals } from "../../features/savings/useSavingsGoals";
import { useTaxAllowances } from "../../features/savings/useTaxAllowances";
import { usePageActions } from "../../navigation/pageActions";
import { ShellContext } from "../../navigation/shell";
import { NotSetUp } from "../NotSetUp/NotSetUp";
import { TermsRequired } from "../TermsRequired/TermsRequired";

/** Under the stack header, which pads the top. */
const EDGES = ["right", "bottom", "left"] as const;

export interface SavingsProps {
  onSignOut: () => void;
  marketingOrigin: string;
  /** Opens the app's own Mortgage estimates screen (S22), from "Time to a target". */
  onOpenEstimates: () => void;
  /** Opens S8's account form to add a savings account. */
  onAddAccount: () => void;
  /** Opens S8's account form for this account; delete sits inside it. */
  onEditAccount: (id: string) => void;
  /** Opens an account's page, from a goal's card. */
  onOpenAccount: (id: string) => void;
  onOpenGoalsInOrder: () => void;
  /** Opens "How long your money lasts" on Budget, from the breathing room line. */
  onOpenBreathingRoom: () => void;
  /** Injected clock for tests. */
  now?: () => Date;
}

/**
 * Savings (E12 S12, plan 9.10e): web's Savings page for the same rows. The rates banner, the hero
 * ("Total savings"), the strip of up to three (or the one prompt), the breathing room line, "Your
 * accounts" and the what-if under the saved figures, in web's order and words, with "Your goals" after the accounts (owner, 10 Dec 2026) and "Your tax allowances" before them. Add, edit and
 * delete go through S8's account form. Every figure and its working comes from the engine
 * (`selectSavingsPageFromRows`, `selectSavingsForecast`, `depositOutcome`).
 */
export function Savings({
  onSignOut,
  marketingOrigin,
  onOpenEstimates,
  onAddAccount,
  onEditAccount,
  onOpenAccount,
  onOpenGoalsInOrder,
  onOpenBreathingRoom,
  now = () => new Date(),
}: SavingsProps) {
  const data = useSavingsData(now);
  const { refreshAll } = useCheckInQueries();
  const refreshGoals = useRefreshAccountGoals();
  const refreshTaxRecords = useRefreshTaxRecords();
  const queryClient = useQueryClient();
  const skeleton = useDelayedLoading(data.status === "loading");
  // An edit made from here and kept on this phone is said once back here.
  const kept = useKeptAccountNotice();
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
  const hasAccounts = data.status === "ready" && data.page.savedAccounts.length > 0;
  return (
    <Screen
      edges={EDGES}
      column="wide"
      testID="savings"
      onRefresh={() =>
        Promise.all([
          refreshAll(),
          refreshGoals(),
          refreshTaxRecords(),
          queryClient.invalidateQueries({ queryKey: queryKeys.budgetEntries() }),
        ]).then(() => undefined)
      }
    >
      {/* The title is the header's page title. With no accounts the empty state explains. */}
      {hasAccounts ? <Text color="secondary">{SAVINGS.description}</Text> : null}
      {kept ? <Toast key={kept.count} message={kept.message} testID="savings-kept" /> : null}
      <Body
        data={data}
        skeleton={skeleton}
        onOpenEstimates={onOpenEstimates}
        onAddAccount={onAddAccount}
        onEditAccount={onEditAccount}
        onOpenAccount={onOpenAccount}
        onOpenGoalsInOrder={onOpenGoalsInOrder}
        onOpenBreathingRoom={onOpenBreathingRoom}
        now={now}
      />
    </Screen>
  );
}

function Body({
  data,
  skeleton,
  ...props
}: {
  data: Exclude<SavingsDataState, { status: "notSetUp" }>;
  skeleton: boolean;
  onOpenEstimates(): void;
  onAddAccount(): void;
  onEditAccount(id: string): void;
  onOpenAccount(id: string): void;
  onOpenGoalsInOrder(): void;
  onOpenBreathingRoom(): void;
  now: () => Date;
}) {
  if (data.status === "error") {
    // Never "No savings accounts yet" or £0 for a failed read; out of step never blames the connection.
    return (
      <ErrorState
        heading={SAVINGS.loadErrorHeading}
        body={
          data.problem === "outOfStep" ? CHECK_IN.loadErrorOutOfStepBody : CHECK_IN.loadErrorBody
        }
        retryLabel={CHECK_IN.tryAgain}
        testID="savings-error"
        retryTestID="savings-retry"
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
        loadingLabel={SAVINGS.loading}
        testID="savings-hero-loading"
      />
    ) : null;
  }
  return <Ready page={data.page} lines={data.lines} currentMonth={data.currentMonth} {...props} />;
}

/** The strip's cards in web's words, from the engine's `selectSavingsStrip` cards. */
function stripItem(card: SavingsStripCard) {
  if (card.key === "monthly") {
    return {
      key: "monthly",
      label: SUMMARY.monthly,
      value: card.value,
      working: card.working,
    };
  }
  if (card.key === "interest") {
    return {
      key: "interest",
      label: SUMMARY.interestEarned,
      value: card.value,
      working: card.working,
    };
  }
  return {
    key: "isa",
    label: SUMMARY.isa,
    value: card.value,
    // Nothing paid in reads "None", never £0; an ISA closed this tax year, "Not known".
    text: card.value === null ? (card.notKnown ? SUMMARY.isaNotKnown : SUMMARY.isaNone) : undefined,
    caption: card.notKnown ? SUMMARY.isaNotKnownCaption : undefined,
    working: card.working,
  };
}

function Ready({
  page,
  lines,
  currentMonth,
  onOpenEstimates,
  onAddAccount,
  onEditAccount,
  onOpenAccount,
  onOpenGoalsInOrder,
  onOpenBreathingRoom,
  now,
}: {
  page: SavingsPageState;
  lines: AccountLines | null;
  currentMonth: string;
  onOpenEstimates: () => void;
  onAddAccount: () => void;
  onEditAccount: (id: string) => void;
  onOpenAccount: (id: string) => void;
  onOpenGoalsInOrder: () => void;
  onOpenBreathingRoom: () => void;
  now: () => Date;
}) {
  // Restored offline (E12 S7): no add and no edit, since each writes; the notice above already says
  // changes need a connection. The what-if stays, as it sends nothing.
  const offline = useContext(ShellContext)?.offline ?? false;
  // The page's main action lives in the quick actions plus menu ("On this page"), never offline.
  // With no accounts the empty state's own button is the way in, so there is none, as on web.
  usePageActions(
    offline || page.savedAccounts.length === 0
      ? []
      : [
          {
            id: "add-account",
            label: SAVINGS.addAccount,
            onPress: onAddAccount,
            sameAs: "addSavingsAccount",
          },
        ],
  );
  const ukRules = useUkRules();
  const profile = useProfile({ enabled: !offline });
  const features = useFeatures({ enabled: !offline });
  const budgetShown =
    isPageEnabled(profile.data?.enabledPages, "budget") && isFeatureOn(features, "budget");
  const allowances = useTaxAllowances({ offline, now });
  const banner = ukRules ? <TaxRatesStatusBanner rates={page.ratesContext} /> : null;
  if (page.savedAccounts.length === 0) {
    return (
      <>
        {banner}
        <EmptyState
          title={SAVINGS_EMPTY.title}
          description={SAVINGS_EMPTY.description}
          actions={
            offline
              ? []
              : [
                  {
                    label: SAVINGS_EMPTY.addAccount,
                    onPress: onAddAccount,
                    testID: "savings-empty-add",
                  },
                ]
          }
          // The page's own picture, as web's Savings header (A11).
          illustration={<DocumentPicture scene="empty-savings" testID="savings-empty-picture" />}
          testID="savings-empty"
        />
      </>
    );
  }
  // The allowances panel has the ISA figure while it shows: one figure, one place.
  const strip = page.strip.filter((card) => card.key !== "isa" || allowances.status !== "ready");
  const items = strip.map(stripItem);
  return (
    <>
      {banner}
      {/* The person's own savings have the figures; with only a child's account, its list shows. */}
      {page.accountCount > 0 ? (
        <>
          <HeroFigure
            label={SUMMARY.total}
            value={page.total}
            caption={acrossAccounts(page.accountCount)}
            working={page.totalWorking}
            testID="savings-hero"
          />
          <KpiStrip items={items} emptyPrompt={SUMMARY.promptTitle} testID="savings-figures" />
          {items.length === 0 ? (
            <Text textStyle="body.sm" color="secondary" testID="savings-figures-prompt-description">
              {SUMMARY.promptDescription}
            </Text>
          ) : null}
          {budgetShown ? <BreathingRoom now={now} onOpen={onOpenBreathingRoom} /> : null}
          {lines ? <AccountLineChart domain="savings" lines={lines} /> : null}
          <SavingsList
            accounts={page.accounts.map((account) => ({
              id: String(account.id ?? ""),
              name: typeof account.name === "string" ? account.name : "",
              kind: savingsTypeLabel(account),
              balance: savingsRowBalance(account.balance),
            }))}
            onEdit={offline ? undefined : onEditAccount}
            testID="savings-list"
          />
        </>
      ) : null}
      <ChildSavings page={page} onEdit={offline ? undefined : onEditAccount} />
      {allowances.status === "ready" ? <TaxAllowances allowances={allowances.allowances} /> : null}
      <Goals
        page={page}
        offline={offline}
        onOpenAccount={onOpenAccount}
        onOpenGoalsInOrder={onOpenGoalsInOrder}
        now={now}
      />
      {page.accountCount > 0 ? (
        <WhatIf
          page={page}
          currentMonth={currentMonth}
          noticeAbove={Boolean(lines?.year.estimate)}
          onOpenEstimates={onOpenEstimates}
        />
      ) : null}
    </>
  );
}

/** Breathing room as Budget works it out, from the budget rows, read only while Budget is on. */
function BreathingRoom({ now, onOpen }: { now: () => Date; onOpen: () => void }) {
  const budget = useBudgetData(now);
  const cover = budget.status === "ready" ? budget.page.monthsOfCover : null;
  return (
    <BreathingRoomLine
      months={cover && isFigureKnown(cover) ? cover.value.months : null}
      onOpen={onOpen}
      testID="savings-breathing-room"
    />
  );
}

/** The accounts marked as a child's money, apart from the person's own and in none of their totals. */
function ChildSavings({
  page,
  onEdit,
}: {
  page: SavingsPageState;
  /** Opens the account's edit form. Left out offline. */
  onEdit?: (id: string) => void;
}) {
  if (page.childAccounts.length === 0) {
    return null;
  }
  return (
    <AccountGroup
      title={CHILD_LIST.title}
      description={CHILD_LIST.description}
      tile={GROUP_TILE.children}
      total={
        page.childAccounts.length > 1 ? { label: CHILD_LIST.total, value: page.childTotal } : null
      }
      testID="savings-children"
    >
      {page.childAccounts.map((account) => {
        const id = String(account.id ?? "");
        const name = typeof account.name === "string" ? account.name : "";
        return (
          <AccountRow
            key={id}
            name={name}
            typeLine={savingsTypeLabel(account)}
            balance={savingsRowBalance(account.balance)}
            onPress={onEdit ? () => onEdit(id) : undefined}
            accessibilityHint={onEdit ? editAccount(name) : undefined}
            testID={`savings-children-row-${id}`}
          />
        );
      })}
    </AccountGroup>
  );
}

/** The account forms' check of a typed amount, in their words, for the goal form. */
const checkGoalAmount = (value: number | null, text: string) => {
  const problem = amountProblem(value, text);
  return problem ? amountProblemMessage(problem, false) : null;
};

/**
 * Web's "Your goals" under the accounts: every goal on a savings or investment account, each naming
 * its account, with savings after every goal spent. A new goal can go on any of these accounts.
 */
function Goals({
  page,
  offline,
  onOpenAccount,
  onOpenGoalsInOrder,
  now,
}: {
  page: SavingsPageState;
  offline: boolean;
  onOpenAccount: (id: string) => void;
  onOpenGoalsInOrder: () => void;
  now: () => Date;
}) {
  const goals = useSavingsGoals({ offline, now });
  const goalsInOrderOpen = useGoalsInOrderOpen();
  const writes = useAccountGoalWrites();
  // Every account a goal can go on, a child's included.
  const accounts = [...page.accounts, ...page.childAccounts].map((account) => ({
    id: String(account.id ?? ""),
    name: typeof account.name === "string" ? account.name : "",
  }));
  return (
    <>
      <SavingsGoals
        status={goals.status}
        items={goals.status === "ready" ? goals.figures.goals.map((v) => goalItem(v, true)) : []}
        records={goals.status === "ready" ? goals.records : []}
        accounts={accounts}
        summary={goals.status === "ready" ? goalsSpentTodayText(goals.figures, goalPounds) : null}
        offline={offline}
        writes={writes}
        makeKey={Crypto.randomUUID}
        checkAmount={checkGoalAmount}
        onOpenAccount={onOpenAccount}
        onRetry={goals.status === "error" ? goals.retry : undefined}
        testID="savings-goals"
      />
      {goalsInOrderOpen && goals.status === "ready" && goals.figures.goals.length > 0 ? (
        <GoalsInOrderLink onPress={onOpenGoalsInOrder} />
      ) : null}
    </>
  );
}

/** True when any value differs from where the zone started (web's `useScenarioState`). */
function differs<T extends object>(values: T, saved: T): boolean {
  const current = new Map(Object.entries(values));
  return Object.entries(saved).some(([key, value]) => current.get(key) !== value);
}

/**
 * Web's "How your savings could grow" under the saved figures. Its inputs live here
 * only: they never reach the hero, the strip, the list, storage or the network.
 */
function WhatIf({
  page,
  currentMonth,
  noticeAbove,
  onOpenEstimates,
}: {
  page: SavingsPageState;
  currentMonth: string;
  noticeAbove: boolean;
  onOpenEstimates: () => void;
}) {
  const savedForecast = useMemo<SavingsForecastValues>(
    () => ({
      monthly: page.monthly,
      rate: page.seedRate,
      years: DEFAULT_FORECAST_YEARS,
      todaysMoney: false,
      goal: null,
    }),
    [page.monthly, page.seedRate],
  );
  const savedDeposit = useMemo<DepositTimelineValues>(
    () => ({
      // A default target so the tab never opens empty: an illustration, not a suggested goal.
      targetDeposit: defaultDepositTarget(page.total),
      monthlySaving: page.monthly,
      startingAmount: page.total,
    }),
    [page.monthly, page.total],
  );
  const ukRules = useUkRules();
  const [tool, setTool] = useState<SavingsTool>("forecast");
  const [forecastValues, setForecastValues] = useState(savedForecast);
  const [depositValues, setDepositValues] = useState(savedDeposit);
  const forecast = useMemo(
    () => selectSavingsForecast(forecastValues, page.total),
    [forecastValues, page.total],
  );
  const deposit = useMemo(
    () => depositOutcome(depositValues, page.seedRate),
    [depositValues, page.seedRate],
  );
  const [year = 0, month = 0] = currentMonth.split("-").map(Number);
  const reachedBy =
    deposit.kind === "months" ? depositReachedBy({ year, month }, deposit.months) : null;
  const forecastModified = differs(forecastValues, savedForecast);
  const depositModified = differs(depositValues, savedDeposit);
  const announcement =
    tool === "forecast"
      ? forecastModified
        ? forecastOutcomeText(forecast, forecastValues.years)
        : ""
      : depositModified
        ? depositOutcomeText(deposit)
        : "";
  return (
    <ScenarioZone
      title={ZONE.title}
      intro={ZONE.intro}
      noticeAbove={noticeAbove}
      basis={ZONE_BASIS}
      isModified={forecastModified || depositModified}
      onReset={() => {
        setForecastValues(savedForecast);
        setDepositValues(savedDeposit);
      }}
      announcement={announcement}
      footer={
        // Mortgage estimates work from UK lending and tax rules.
        tool === "deposit" && ukRules ? (
          <Button
            label={ZONE.estimates}
            variant="link"
            size="sm"
            accessibilityRole="link"
            testID="savings-what-if-estimates"
            onPress={onOpenEstimates}
          />
        ) : undefined
      }
      testID="savings-what-if"
    >
      <SavingsWhatIf
        tool={tool}
        onToolChange={setTool}
        forecastValues={forecastValues}
        onForecastChange={(key, value) => setForecastValues((v) => ({ ...v, [key]: value }))}
        forecast={forecast}
        savedRate={page.seedRate}
        startYear={year}
        depositValues={depositValues}
        onDepositChange={(key, value) => setDepositValues((v) => ({ ...v, [key]: value }))}
        deposit={deposit}
        depositRate={page.seedRate}
        reachedBy={reachedBy}
        testID="savings-tools"
      />
    </ScenarioZone>
  );
}
