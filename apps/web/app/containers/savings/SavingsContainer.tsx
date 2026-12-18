import type { AccountGoalDto } from "@flump/api-contract";
import {
  DEFAULT_FORECAST_YEARS,
  defaultDepositTarget,
  getUkTaxYearContext,
  goalMonthOf,
  savingsZoneSummary,
  selectSavingsGoals,
  selectSavingsPage,
} from "@flump/finance-engine";
import type { FigureWorking } from "@flump/finance-engine";
import { Plus } from "@flump/icons/web";
import {
  Button,
  EmptyState,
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
import { Link, useFetcher, useLoaderData, useLocation, useNavigate } from "react-router";
import type { Account } from "~/containers/accounts/types";
import { useFetcherOutcome } from "~/features/feedback/hooks/useFetcherOutcome";
import { PageHelp } from "~/features/intro/components/PageHelp/PageHelp";
import { AddSavingsAccountDialog } from "~/features/savings/components/AddSavingsAccountDialog/AddSavingsAccountDialog";
import {
  DepositTimeline,
  depositOutcomeText,
} from "~/features/savings/components/DepositTimeline/DepositTimeline";
import type { DepositTimelineValues } from "~/features/savings/components/DepositTimeline/DepositTimeline";
import { InvestmentReturns } from "~/features/savings/components/InvestmentReturns/InvestmentReturns";
import { PayChangeScenario } from "~/features/savings/components/PayChangeScenario/PayChangeScenario";
import { SavingsAccountsList } from "~/features/savings/components/SavingsAccountsList/SavingsAccountsList";
import {
  forecastOutcomeText,
  SavingsForecast,
} from "~/features/savings/components/SavingsForecast/SavingsForecast";
import type { SavingsForecastValues } from "~/features/savings/components/SavingsForecast/SavingsForecast";
import { SavingsGoals } from "~/features/savings/components/SavingsGoals/SavingsGoals";
import { SavingsSummaryCards } from "~/features/savings/components/SavingsSummaryCards/SavingsSummaryCards";
import {
  definedFields,
  goalChangeFields,
  goalCreateFields,
} from "~/features/savings/goalFormFields";
import { useAddParam } from "~/hooks/useAddParam";
import { useFormatCurrency } from "~/hooks/useFormatCurrency";
import { useScenarioState } from "~/hooks/useScenarioState";
import { useUserProfile } from "~/hooks/useUserProfile";
import { emptyWrap, toolPanel, zoneSummary } from "./SavingsContainer.styles";

/**
 * The change in monthly take-home pay handed over from Take-home pay in router state (never the
 * URL), in whole pounds: above 0 for a rise, below 0 for less pay; 0 when absent or invalid.
 */
export const parsePayChange = (state: unknown): number => {
  const value = Number((state as { payChange?: unknown } | null)?.payChange);
  // `|| 0` turns a -0 (a fall of under 50p) into a plain 0.
  return Number.isFinite(value) ? Math.round(value) || 0 : 0;
};

type Tool = "forecast" | "deposit";

/** The drawer and the zone share one name, so the drawer's button is named for what it opens. */
const SCENARIO_TITLE = "Estimate a change";

interface SavingsLoaderWorkings {
  savingsBalanceWorking?: FigureWorking | null;
  isaAllowanceWorking?: FigureWorking | null;
  goals?: Array<AccountGoalDto>;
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
    goals: goalRecords = NO_GOALS,
  } = useLoaderData<SavingsLoaderWorkings>() ?? {};
  const { formatCurrency } = useFormatCurrency();
  const { profile } = useUserProfile();
  const partnerMode = Boolean(profile?.partnerMode);
  const accounts: Array<Account> = loaderData?.accounts ?? NO_ROWS;
  const accountDetails: Array<any> = loaderData?.accountDetails ?? NO_ROWS;

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [tool, setTool] = useState<Tool>("forecast");

  // Scenario input only: the change in monthly take-home from a pay change modelled on Take-home
  // pay (arrives in router state). It feeds the forecast, never the saved figures above it.
  const location = useLocation();
  const [payChangeMonthly, setPayChangeMonthly] = useState(() => parsePayChange(location?.state));
  const navigate = useNavigate();
  const removePayChange = () => {
    setPayChangeMonthly(0);
    // Clear the handed-over state so a reload does not bring the pay change back.
    void navigate(`${location?.pathname ?? "/app/savings"}${location?.hash ?? ""}`, {
      replace: true,
      state: null,
      // Same page: the reader stays where the button was, not at the top.
      preventScrollReset: true,
    });
  };

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }
    // Take-home pay moved to its own page (T-IA-3): old #takehome links go there.
    if (window.location.hash === "#takehome") {
      void navigate("/app/take-home", { replace: true });
    }
  }, [navigate]);

  useEffect(() => {
    const payChange = parsePayChange(location?.state);
    if (payChange !== 0) {
      setPayChangeMonthly(payChange);
    }
  }, [location?.state]);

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
      }),
    [
      accounts,
      accountDetails,
      savingsBalance,
      isaAllowanceUsed,
      savingsBalanceWorking,
      isaAllowanceWorking,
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

  // A handed-over pay change is a scenario input too: it marks the zone modified and Reset clears it.
  const hasPayChange = payChangeMonthly !== 0;
  const isModified = forecast.isModified || deposit.isModified || hasPayChange;
  const resetScenario = () => {
    forecast.reset();
    deposit.reset();
    if (hasPayChange) {
      removePayChange();
    }
  };
  const announcement =
    tool === "forecast"
      ? forecast.isModified
        ? forecastOutcomeText(forecast.values, saved.total, payChangeMonthly)
        : ""
      : deposit.isModified
        ? depositOutcomeText(deposit.values)
        : "";

  const hasAccounts = saved.accountCount > 0;
  // "?add=1" (the phone quick action "Add a savings account") opens the add dialog.
  useAddParam(() => setIsAddModalOpen(true));
  // The page's main action, decided once: on "Your accounts" from md, in the phone quick actions
  // menu below md.
  const pageActions: Array<PageAction> = [
    {
      id: "savings-add-account",
      label: "Add account",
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
        description="Your balances, what you save each month and where it could get to."
        // The page icon, empty or filled in; the empty state below has none, so one is in view.
        illustration="empty-savings"
        title="Your savings"
      />

      <TaxRatesStatusBanner {...ratesContext} />

      {hasAccounts ? (
        <>
          <SavingsSummaryCards
            accountCount={saved.accountCount}
            interest={saved.interest}
            hasIsaAccount={saved.hasIsaAccount}
            isaUsed={saved.isaUsed}
            monthlySaving={saved.monthly}
            totalSavingsBalance={saved.total}
            workings={{
              total: saved.totalWorking,
              monthly: saved.monthlyWorking,
              interest: saved.interest?.working ?? null,
              isa: saved.isaWorking,
            }}
          />

          <SavingsAccountsList
            accounts={saved.accounts}
            pageActions={pageActions}
            partnerMode={partnerMode}
            savedAccounts={saved.savedAccounts}
          />

          <SavingsGoals
            accounts={saved.accounts.map((acc) => ({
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

          <InvestmentReturns accounts={accounts} accountDetails={accountDetails} />

          {/* Below saved figures, the model starts closed and keeps a one-line summary (UX S11).
              A pay change handed over from Take-home pay opens it. */}
          <ScenarioZone
            announcement={announcement}
            collapsible
            defaultOpen={hasPayChange}
            footer={
              tool === "deposit" ? (
                <Link to="/app/mortgage-estimates">See mortgage estimates</Link>
              ) : undefined
            }
            // The anchor of /app/savings#forecast: Take-home pay's pay change and the old Forecast
            // page land here.
            id="forecast"
            isModified={isModified}
            intro="See how your savings could grow and how long a goal could take."
            showLabel="Show estimate: grow your savings"
            summary={
              <span className={zoneSummary()}>
                {savingsZoneSummary(announcement, saved.total, saved.monthly, formatCurrency)}
              </span>
            }
            notice={<ProjectionNotice />}
            title={SCENARIO_TITLE}
            tools={
              <Tabs
                aria-label="Ways to model your savings"
                items={[
                  { value: "forecast", label: "How it could grow" },
                  { value: "deposit", label: "Time to a target" },
                ]}
                panelClassName={toolPanel()}
                panels={{
                  forecast: (
                    <SavingsForecast
                      payChange={
                        hasPayChange ? (
                          <PayChangeScenario
                            monthlyAmount={forecast.values.monthly}
                            monthlyChange={payChangeMonthly}
                            onRemove={removePayChange}
                          />
                        ) : undefined
                      }
                      payChangeMonthly={payChangeMonthly}
                      startingBalance={saved.total}
                      values={forecast.values}
                      onChange={(key, value) => forecast.set(key, value)}
                    />
                  ),
                  deposit: (
                    <DepositTimeline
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
        </>
      ) : (
        <div className={emptyWrap()}>
          <EmptyState
            action={
              <Button onClick={() => setIsAddModalOpen(true)}>
                <Icon icon={Plus} size="sm" />
                Add an account
              </Button>
            }
            description="Add a savings account or investment to see your total, what you save each month and where it could get to."
            headingLevel="h2"
            id="savings-empty"
            title="No savings accounts yet"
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
