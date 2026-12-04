import {
  DEFAULT_FORECAST_YEARS,
  defaultDepositTarget,
  depositOutcome,
  depositReachedBy,
  savingsRowBalance,
  selectSavingsForecast,
} from "@flump/finance-engine/savings";
import type {
  DepositTimelineValues,
  SavingsForecastValues,
  SavingsStripCard,
} from "@flump/finance-engine/savings";
import { useContext, useMemo, useState } from "react";
import { Linking } from "react-native";
import { Button } from "../../components/Button";
import { DocumentPicture } from "../../components/DocumentPicture";
import { EmptyState } from "../../components/EmptyState";
import { ErrorState } from "../../components/ErrorState";
import { HeroFigure } from "../../components/HeroFigure";
import { KpiStrip } from "../../components/KpiStrip";
import { RecordedReturns } from "../../components/RecordedReturns";
import { SavingsList } from "../../components/SavingsList";
import { SavingsWhatIf } from "../../components/SavingsWhatIf";
import type { SavingsTool } from "../../components/SavingsWhatIf/SavingsWhatIf";
import { ScenarioZone } from "../../components/ScenarioZone";
import { Screen } from "../../components/Screen";
import { TaxRatesStatusBanner } from "../../components/TaxRatesStatusBanner";
import { Text } from "../../components/Text";
import { CHECK_IN } from "../../copy/checkIn";
import { OPEN_FLUMP_WEBSITE, websiteButtonName } from "../../copy/navigation";
import {
  acrossAccounts,
  depositOutcomeText,
  forecastOutcomeText,
  monthlyCaption,
  SAVINGS,
  SAVINGS_EMPTY,
  savingsTypeLabel,
  SUMMARY,
  ZONE,
  zoneSummary,
} from "../../copy/savings";
import { useCheckInQueries } from "../../data/checkIn";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import { useSavingsData } from "../../features/savings/useSavingsData";
import type { SavingsDataState, SavingsPageState } from "../../features/savings/useSavingsData";
import { ShellContext } from "../../navigation/shell";
import type { WebLink } from "../../navigation/shell";
import { useTheme } from "../../theme/ThemeProvider";
import { NotSetUp } from "../NotSetUp";
import { TermsRequired } from "../TermsRequired";
import { createStyles } from "./Savings.styles";

/** Under the stack header, which pads the top. */
const EDGES = ["right", "bottom", "left"] as const;

/** The website pages the Savings screen links to: what the app does not have. */
export interface SavingsWebLinks {
  /** Web's onboarding, for a person who has not finished setting up. */
  setUp: WebLink;
  /** Web's "Mortgage estimates" page (S22), from "Time to a target". */
  mortgageEstimates: WebLink;
}

export interface SavingsProps {
  onSignOut: () => void;
  marketingOrigin: string;
  links: SavingsWebLinks;
  /** Opens S8's account form to add a savings account. */
  onAddAccount: () => void;
  /** Opens S8's account form for this account; delete sits inside it. */
  onEditAccount: (id: string) => void;
  /** Injected clock for tests. */
  now?: () => Date;
}

/**
 * Savings (E12 S12, plan 9.10e): web's Savings page for the same rows. The rates banner, the hero
 * ("Total savings"), the strip of up to three (or the one prompt), "Your accounts", "Recorded
 * returns" and the what-if closed under the saved figures, in web's order and words. Add, edit and
 * delete go through S8's account form. Every figure and its working comes from the engine
 * (`selectSavingsPageFromRows`, `selectSavingsForecast`, `depositOutcome`).
 */
export function Savings({
  onSignOut,
  marketingOrigin,
  links,
  onAddAccount,
  onEditAccount,
  now = () => new Date(),
}: SavingsProps) {
  const data = useSavingsData(now);
  const { refreshAll } = useCheckInQueries();
  const skeleton = useDelayedLoading(data.status === "loading");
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
    return <NotSetUp setUp={links.setUp} edges={EDGES} />;
  }
  const hasAccounts = data.status === "ready" && data.page.accountCount > 0;
  return (
    <Screen edges={EDGES} testID="savings" onRefresh={refreshAll}>
      {/* The title is the header's page title. With no accounts the empty state explains. */}
      {hasAccounts ? <Text color="secondary">{SAVINGS.description}</Text> : null}
      <Body
        data={data}
        skeleton={skeleton}
        links={links}
        onAddAccount={onAddAccount}
        onEditAccount={onEditAccount}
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
  links: SavingsWebLinks;
  onAddAccount(): void;
  onEditAccount(id: string): void;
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
  return <Ready page={data.page} currentMonth={data.currentMonth} {...props} />;
}

/** The strip's cards in web's words, from the engine's `selectSavingsStrip` cards. */
function stripItem(card: SavingsStripCard, accountCount: number) {
  if (card.key === "monthly") {
    return {
      key: "monthly",
      label: SUMMARY.monthly,
      value: card.value,
      caption: monthlyCaption(accountCount),
      working: card.working,
    };
  }
  if (card.key === "interest") {
    return {
      key: "interest",
      label: SUMMARY.interest,
      value: card.value,
      caption: card.subtext,
      working: card.working,
    };
  }
  return {
    key: "isa",
    label: SUMMARY.isa,
    value: card.value,
    // Nothing paid in reads "None", never £0.
    text: card.value === null ? SUMMARY.isaNone : undefined,
    caption: SUMMARY.isaCaption,
    working: card.working,
  };
}

function Ready({
  page,
  currentMonth,
  links,
  onAddAccount,
  onEditAccount,
}: {
  page: SavingsPageState;
  currentMonth: string;
  links: SavingsWebLinks;
  onAddAccount: () => void;
  onEditAccount: (id: string) => void;
}) {
  // Restored offline (E12 S7): no add and no edit, since each writes; the notice above already says
  // changes need a connection. The what-if stays, as it sends nothing.
  const offline = useContext(ShellContext)?.offline ?? false;
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const banner = <TaxRatesStatusBanner rates={page.ratesContext} />;
  if (page.accountCount === 0) {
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
  const items = page.strip.map((card) => stripItem(card, page.accountCount));
  return (
    <>
      {/* Web's header action on a phone: the page's one primary button, at its own width. */}
      {offline ? null : (
        <Button
          label={SAVINGS.addAccount}
          style={styles.action}
          testID="savings-add"
          onPress={onAddAccount}
        />
      )}
      {banner}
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
      <RecordedReturns rows={page.recordedReturns} testID="savings-returns" />
      <WhatIf page={page} currentMonth={currentMonth} links={links} />
    </>
  );
}

/** True when any value differs from where the zone started (web's `useScenarioState`). */
function differs<T extends object>(values: T, saved: T): boolean {
  const current = new Map(Object.entries(values));
  return Object.entries(saved).some(([key, value]) => current.get(key) !== value);
}

/**
 * Web's "Model a change to your savings" under the saved figures, closed. Its inputs live here
 * only: they never reach the hero, the strip, the list, storage or the network.
 */
function WhatIf({
  page,
  currentMonth,
  links,
}: {
  page: SavingsPageState;
  currentMonth: string;
  links: SavingsWebLinks;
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
  const [tool, setTool] = useState<SavingsTool>("forecast");
  const [forecastValues, setForecastValues] = useState(savedForecast);
  const [depositValues, setDepositValues] = useState(savedDeposit);
  const forecast = useMemo(
    () => selectSavingsForecast(forecastValues, page.total),
    [forecastValues, page.total],
  );
  const deposit = useMemo(() => depositOutcome(depositValues), [depositValues]);
  const [year = 0, month = 0] = currentMonth.split("-").map(Number);
  const reachedBy =
    deposit.kind === "months" ? depositReachedBy({ year, month }, deposit.months) : null;
  const forecastModified = differs(forecastValues, savedForecast);
  const depositModified = differs(depositValues, savedDeposit);
  const announcement =
    tool === "forecast"
      ? forecastModified
        ? forecastOutcomeText(forecast.projection, forecastValues.years)
        : ""
      : depositModified
        ? depositOutcomeText(deposit)
        : "";
  const estimates = links.mortgageEstimates;
  return (
    <ScenarioZone
      title={ZONE.title}
      collapsible
      showLabel={ZONE.show}
      basis={ZONE.basis}
      summary={zoneSummary(announcement, page.total, page.monthly)}
      isModified={forecastModified || depositModified}
      onReset={() => {
        setForecastValues(savedForecast);
        setDepositValues(savedDeposit);
      }}
      announcement={announcement}
      footer={
        tool === "deposit" ? (
          <Button
            label={estimates.exact ? ZONE.estimatesOnWebsite : OPEN_FLUMP_WEBSITE}
            accessibilityLabel={websiteButtonName(estimates, ZONE.estimatesOnWebsite)}
            variant="link"
            size="sm"
            accessibilityRole="link"
            testID="savings-what-if-estimates"
            onPress={() => void Linking.openURL(estimates.url)}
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
        startYear={year}
        depositValues={depositValues}
        onDepositChange={(key, value) => setDepositValues((v) => ({ ...v, [key]: value }))}
        deposit={deposit}
        reachedBy={reachedBy}
        testID="savings-tools"
      />
    </ScenarioZone>
  );
}
