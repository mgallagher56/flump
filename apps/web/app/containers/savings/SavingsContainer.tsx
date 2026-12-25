import { isPageEnabled } from "@flump/api-contract";
import type { AccountGoalDto } from "@flump/api-contract";
import { SAVINGS, SAVINGS_EMPTY, ZONE, ZONE_BASIS } from "@flump/copy/savings";
import {
  DEFAULT_FORECAST_YEARS,
  defaultDepositTarget,
  getUkTaxYearContext,
  goalMonthOf,
  selectSavingsGoals,
  selectSavingsPage,
} from "@flump/finance-engine";
import type { FigureWorking, TaxAllowances as TaxAllowancesFigures } from "@flump/finance-engine";
import { Plus } from "@flump/icons/web";
import {
  Button,
  Icon,
  PageBody,
  PageHeader,
  ProjectionNotice,
  ScenarioZone,
  Tabs,
  TaxRatesStatusBanner,
} from "@repo/ui";
import type { PageAction } from "@repo/ui";
import { useEffect, useMemo, useState } from "react";
import type { FC } from "react";
import { Link, useFetcher, useLoaderData, useNavigate } from "react-router";
import { AccountLineChart } from "~/components/charts/AccountLineChart/AccountLineChart";
import type { AccountLineChartRanges } from "~/components/charts/AccountLineChart/AccountLineChart";
import { LateEmptyState } from "~/components/structure/LateEmptyState/LateEmptyState";
import type { Account } from "~/containers/accounts/types";
import { useFetcherOutcome } from "~/features/feedback/hooks/useFetcherOutcome";
import { PageHelp } from "~/features/intro/components/PageHelp/PageHelp";
import { AddSavingsAccountDialog } from "~/features/savings/components/AddSavingsAccountDialog/AddSavingsAccountDialog";
import { BreathingRoomLine } from "~/features/savings/components/BreathingRoomLine/BreathingRoomLine";
import {
  DepositTimeline,
  depositOutcomeText,
} from "~/features/savings/components/DepositTimeline/DepositTimeline";
import type { DepositTimelineValues } from "~/features/savings/components/DepositTimeline/DepositTimeline";
import { SavingsAccountsList } from "~/features/savings/components/SavingsAccountsList/SavingsAccountsList";
import {
  forecastOutcomeText,
  SavingsForecast,
} from "~/features/savings/components/SavingsForecast/SavingsForecast";
import type { SavingsForecastValues } from "~/features/savings/components/SavingsForecast/SavingsForecast";
import { SavingsGoals } from "~/features/savings/components/SavingsGoals/SavingsGoals";
import { SavingsSummaryCards } from "~/features/savings/components/SavingsSummaryCards/SavingsSummaryCards";
import { TaxAllowances } from "~/features/savings/components/TaxAllowances/TaxAllowances";
import {
  definedFields,
  goalChangeFields,
  goalCreateFields,
} from "~/features/savings/goalFormFields";
import { GoalsInOrderLink } from "~/features/year-plan/components/GoalsInOrderLink/GoalsInOrderLink";
import { useAddParam } from "~/hooks/useAddParam";
import { useFormatCurrency } from "~/hooks/useFormatCurrency";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { useScenarioState } from "~/hooks/useScenarioState";
import { useUkRules } from "~/hooks/useUkRules";
import { useUserProfile } from "~/hooks/useUserProfile";
import { isFeatureOn } from "~/utils/rollout";
import { emptyWrap, toolPanel } from "./SavingsContainer.styles";

type Tool = "forecast" | "deposit";

interface SavingsLoaderWorkings {
  savingsBalanceWorking?: FigureWorking | null;
  isaAllowanceWorking?: FigureWorking | null;
  isaClosedThisTaxYear?: boolean;
  /** Breathing room from the loader's picture, as Budget shows it (owner answer 2C). */
  breathingRoomMonths?: number | null;
  goals?: Array<AccountGoalDto>;
  balanceLine?: AccountLineChartRanges | null;
  /** The tax year's allowances and what the saved figures use of them; null outside the UK. */
  taxAllowances?: TaxAllowancesFigures | null;
}

/** One empty list for every render, so memos that read it do not rerun. */
const NO_GOALS: Array<AccountGoalDto> = [];
const NO_ROWS: Array<never> = [];

const SavingsContainer: FC = () => {
  const loaderData = useLoaderData<any>();
  // The engine's workings for the hero and the ISA card, built with their figures (Law 16).
  const {
    savingsBalanceWorking = null,
    isaAllowanceWorking = null,
    isaClosedThisTaxYear = false,
    breathingRoomMonths = null,
    goals: goalRecords = NO_GOALS,
    taxAllowances = null,
    balanceLine = null,
  } = useLoaderData<SavingsLoaderWorkings>() ?? {};
  const { formatCurrency } = useFormatCurrency();
  const { profile } = useUserProfile();
  const partnerMode = Boolean(profile?.partnerMode);
  // The breathing room line links to Budget's section, so it shows only while Budget is shown:
  // the person has Budget on and its rollout area is open.
  const features = useRolloutFeatures();
  const ukRules = useUkRules();
  const budgetShown =
    isPageEnabled(profile?.enabledPages, "budget") && isFeatureOn(features, "budget");
  // Off unless the area is known to be open: a failed flags read must not show an unreleased panel.
  const shownAllowances = ukRules && features?.includes("allowances") ? taxAllowances : null;
  const accounts: Array<Account> = loaderData?.accounts ?? NO_ROWS;
  const accountDetails: Array<any> = loaderData?.accountDetails ?? NO_ROWS;

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [tool, setTool] = useState<Tool>("forecast");

  const navigate = useNavigate();

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }
    // Take-home pay moved to its own page (T-IA-3): old #takehome links go there.
    if (window.location.hash === "#takehome") {
      void navigate("/app/take-home", { replace: true });
    }
  }, [navigate]);

  // No checklist write here: the Dashboard reads the savings step as done once a savings account
  // exists, so opening this page never writes to the profile (LD-2, CS-6).

  // Saved figures only: these feed the hero and the KPI strip, and seed the scenario inputs. The
  // total and the ISA allowance used come from the shared loader's picture (audit slice 3), the
  // figures the Dashboard and the AI read; the rest are the engine's Savings page sums (E12 S12).
  const savingsBalance: number = loaderData?.savingsBalance ?? 0;
  const isaAllowanceUsed: number | null = loaderData?.isaAllowanceUsed ?? null;
  const saved = useMemo(
    () =>
      selectSavingsPage({
        accounts,
        details: accountDetails,
        savingsBalance,
        savingsBalanceWorking,
        isaAllowanceUsed,
        isaAllowanceWorking,
        isaClosedThisTaxYear,
        ukRules,
      }),
    [
      ukRules,
      accounts,
      accountDetails,
      savingsBalance,
      isaAllowanceUsed,
      savingsBalanceWorking,
      isaAllowanceWorking,
      isaClosedThisTaxYear,
    ],
  );

  // Goals: progress, the time to reach each and savings with it spent, from the engine (Law 16).
  // The estimate starts from this month, read once on the London clock.
  const [goalToday] = useState(() => goalMonthOf(new Date()));
  const goals = useMemo(
    () =>
      selectSavingsGoals({
        accounts,
        details: accountDetails,
        goals: goalRecords,
        today: goalToday,
      }),
    [accounts, accountDetails, goalRecords, goalToday],
  );
  const goalFetcher = useFetcher();
  const goalOutcome = useFetcherOutcome(goalFetcher);
  const submitGoal = (fields: Record<string, string | undefined>) => {
    goalOutcome.begin();
    void goalFetcher.submit(definedFields(fields), { method: "POST", action: "/app/savings" });
  };
  const roundPounds = (value: number) => formatCurrency(Math.round(value));

  // What-if inputs, in memory only (useScenarioState): nothing here reaches saved data.
  const savedForecast = useMemo<SavingsForecastValues>(
    () => ({
      monthly: saved.monthly,
      rate: saved.seedRate,
      years: DEFAULT_FORECAST_YEARS,
      todaysMoney: false,
      goal: null,
    }),
    [saved.monthly, saved.seedRate],
  );
  const forecast = useScenarioState(savedForecast);

  const savedDeposit = useMemo<DepositTimelineValues>(
    () => ({
      // A default target so the tab never opens empty: an illustration, not a suggested goal.
      targetDeposit: defaultDepositTarget(saved.total),
      monthlySaving: saved.monthly,
      startingAmount: saved.total,
    }),
    [saved.monthly, saved.total],
  );
  const deposit = useScenarioState(savedDeposit);

  const isModified = forecast.isModified || deposit.isModified;
  const resetScenario = () => {
    forecast.reset();
    deposit.reset();
  };
  const announcement =
    tool === "forecast"
      ? forecast.isModified
        ? forecastOutcomeText(forecast.values, saved.total)
        : ""
      : deposit.isModified
        ? depositOutcomeText(deposit.values, saved.seedRate)
        : "";

  // The person's own savings have the figures; with only a child's account the page is its list.
  const hasOwnAccounts = saved.accountCount > 0;
  const hasAccounts = hasOwnAccounts || saved.childAccounts.length > 0;
  // "?add=1" (the phone quick action "Add a savings account") opens the add dialog.
  useAddParam(() => setIsAddModalOpen(true));
  // The page's main action, decided once: on "Your accounts" from md, in the phone quick actions
  // menu below md.
  const pageActions: Array<PageAction> = [
    {
      id: "savings-add-account",
      label: SAVINGS.addAccount,
      icon: Plus,
      onSelect: () => setIsAddModalOpen(true),
      quickAction: "addSavingsAccount",
    },
  ];
  const ratesContext = useMemo(() => getUkTaxYearContext(), []);

  return (
    <PageBody>
      <PageHeader
        titleAside={<PageHelp page="savings" />}
        pageActions={hasAccounts ? pageActions : undefined}
        description={SAVINGS.descriptionWithHistory}
        // The page icon, empty or filled in; the empty state below has none, so one is in view.
        illustration="empty-savings"
        title={SAVINGS.title}
      />

      {ukRules ? <TaxRatesStatusBanner {...ratesContext} /> : null}

      {hasAccounts ? (
        <>
          {hasOwnAccounts ? (
            <>
              <SavingsSummaryCards
                accountCount={saved.accountCount}
                interest={saved.interest}
                // The allowances panel has the ISA figure while it shows: one figure, one place.
                hasIsaAccount={saved.hasIsaAccount && !shownAllowances}
                isaUsed={saved.isaUsed}
                isaClosedThisTaxYear={saved.isaClosedThisTaxYear}
                ukRules={ukRules}
                monthlySaving={saved.monthly}
                totalSavingsBalance={saved.total}
                workings={{
                  total: saved.totalWorking,
                  monthly: saved.monthlyWorking,
                  interest: saved.interest?.working ?? null,
                  isa: saved.isaWorking,
                }}
              />

              {/* Breathing room belongs to Budget; Savings says it once and links there (2C). */}
              <BreathingRoomLine months={budgetShown ? breathingRoomMonths : null} />

              {balanceLine ? (
                <AccountLineChart domain="savings" id="savings-over-time" ranges={balanceLine} />
              ) : null}

              <SavingsAccountsList accounts={saved.accounts} pageActions={pageActions} />
            </>
          ) : null}

          {saved.childAccounts.length > 0 ? (
            <SavingsAccountsList
              accounts={saved.childAccounts}
              childrenTotal={saved.childTotal}
              pageActions={hasOwnAccounts ? undefined : pageActions}
            />
          ) : null}

          {shownAllowances ? <TaxAllowances allowances={shownAllowances} /> : null}

          <SavingsGoals
            accounts={[...saved.accounts, ...saved.childAccounts].map((acc) => ({
              id: String(acc.id ?? ""),
              name: acc.name || "Savings account",
            }))}
            error={goalOutcome.error}
            figures={goals}
            onCreate={(values) => submitGoal(goalCreateFields(values))}
            onOpen={goalOutcome.dismiss}
            onRemove={(goal) => submitGoal({ intent: "delete-goal", goalId: goal.id })}
            onUpdate={(goal, values) => submitGoal(goalChangeFields(goal, values))}
            pounds={roundPounds}
            records={goalRecords}
            showAccount
            status={goalOutcome.status}
          />
          {goals.goals.length > 0 ? <GoalsInOrderLink /> : null}

          {/* Open below the saved figures (Marc, 22 December 2026): the chart needs no button. */}
          {hasOwnAccounts ? (
            <ScenarioZone
              announcement={announcement}
              basis={ZONE_BASIS}
              footer={
                // Mortgage estimates work from UK lending and tax rules.
                tool === "deposit" && ukRules ? (
                  <Link to="/app/mortgage-estimates">{ZONE.estimates}</Link>
                ) : undefined
              }
              // The anchor of /app/savings#forecast: the old Forecast page lands here.
              id="forecast"
              isModified={isModified}
              intro={ZONE.intro}
              // The balance line above has the page's one notice when it shows an estimate.
              showNotice={!balanceLine?.year.ahead.length}
              title={ZONE.title}
              tools={
                <Tabs
                  aria-label={ZONE.tools}
                  items={[
                    { value: "forecast", label: ZONE.forecast },
                    { value: "deposit", label: ZONE.deposit },
                  ]}
                  panelClassName={toolPanel()}
                  panels={{
                    forecast: (
                      <SavingsForecast
                        savedRate={saved.seedRate}
                        startingBalance={saved.total}
                        values={forecast.values}
                        onChange={(key, value) => forecast.set(key, value)}
                      />
                    ),
                    deposit: (
                      <DepositTimeline
                        // The accounts' rate weighted by balance, as "Balance over time" opens on.
                        annualRate={saved.seedRate}
                        saved={savedDeposit}
                        values={deposit.values}
                        onChange={(key, value) => deposit.set(key, value)}
                      />
                    ),
                  }}
                  size="sm"
                  value={tool}
                  onValueChange={(value) => setTool(value as Tool)}
                />
              }
              onReset={resetScenario}
            />
          ) : null}
        </>
      ) : (
        <div className={emptyWrap()}>
          <LateEmptyState
            action={
              <Button onClick={() => setIsAddModalOpen(true)}>
                <Icon icon={Plus} size="sm" />
                {SAVINGS_EMPTY.addAccount}
              </Button>
            }
            description={SAVINGS_EMPTY.description}
            headingLevel="h2"
            id="savings-empty"
            scene="empty-savings"
            title={SAVINGS_EMPTY.title}
          />
        </div>
      )}

      <AddSavingsAccountDialog
        partnerMode={partnerMode}
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
      />
    </PageBody>
  );
};

export default SavingsContainer;
