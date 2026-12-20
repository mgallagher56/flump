import {
  budgetHasSpending,
  budgetLeavesOut,
  budgetRefusalNotice,
  budgetSurplusOrNull,
  getCurrentUKTaxYear,
  isFigureKnown,
  isRecordActiveInTaxYear,
  netWorthChoicesAvailable,
  profileFactsFromProfile,
  recordedTotalsForTaxYear,
  selectCheckInPartDone,
  selectNetWorthTrend,
  selectTakeHome,
} from "@flump/finance-engine";
import type { TaxRecord as EngineTaxRecord, MissingKey } from "@flump/finance-engine";
import type { ReactElement } from "react";
import { redirect, useLoaderData } from "react-router";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { HomeDashboard } from "~/features/dashboard/components/HomeDashboard/HomeDashboard";
import { priorNetWorth } from "~/features/dashboard/netWorthDelta";
import { loadHouseholdPageView } from "~/features/household/household.server";
import { setupRouteFor } from "~/features/intro/introRoutes";
import { pickResidentialMortgage } from "~/features/mortgage/residentialMortgage";
import {
  buildSnapshotHistory,
  latestRecordedMonth,
  londonDate,
  londonMonth,
} from "~/features/snapshot/snapshotModel";
import { loadWorkspacePicture } from "~/services/backend-client.server";
import { knownOrNull } from "~/utils/financialPicture";
import { getMarketingUrl } from "~/utils/marketingUrl";

export const meta: MetaFunction = () => [{ title: "Your money | Flump" }];

type TakeHomeProfile = Parameters<typeof profileFactsFromProfile>[0];

const MISSING_LABELS: Partial<Record<MissingKey, string>> = {
  employmentType: "employment type",
  pensionPercent: "pension percentage",
  isSalarySacrifice: "salary sacrifice status",
};

/**
 * What the user must add for take-home to be computed, all at once. Undefined when the salary
 * itself is unset (the widget then just says "Not set").
 */
export function describeMissingTakeHome(profile: TakeHomeProfile | undefined): string | undefined {
  const figure = selectTakeHome(profileFactsFromProfile(profile));
  if (isFigureKnown(figure) || figure.missing.includes("annualSalary")) {
    return undefined;
  }
  const labels = figure.missing.flatMap((key) => MISSING_LABELS[key] ?? []);
  if (labels.length === 0) {
    return undefined;
  }
  const list =
    labels.length === 1
      ? labels[0]
      : `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}`;
  return `Add ${list}`;
}

export const loader = async (args: LoaderFunctionArgs) => {
  const {
    accounts,
    userProfile,
    budgetEntries,
    accountDetails,
    taxRecords,
    user,
    accessToken,
    picture,
    latestCheckInMonth,
    latestStartedCheckInMonth,
  } = await loadWorkspacePicture(args, { ensureSignedIn: false, includeCheckIns: true });

  if (!user || !picture) {
    // The signed-out home lives on the marketing site; the app has no public landing page.
    return redirect(getMarketingUrl(args.request.url));
  }

  // Not set up yet: the intro's tour first, until it has been seen, then set-up.
  if (userProfile && userProfile.onboardingCompleted === false) {
    return redirect(setupRouteFor(userProfile));
  }

  const completedSteps = (userProfile?.setupChecklistCompletedSteps as Array<string>) ?? [];

  // Every derived figure comes from the one financial picture, which the shared loader builds
  // from every saved row it needs (E23 section 2; audit slice 3, decision 10).
  const { totalAssets, totalLiabilities, netWorth, liquidCash, homeEstimate, basis, leftOut } =
    picture.netWorth;
  const budget = knownOrNull(picture.budget);
  const monthlyIncome = budget?.income ?? 0;
  const monthlyOutgoings = budget?.outgoings ?? 0;
  const budgetedSavings = budget?.savings ?? 0;
  const safeToSpend = knownOrNull(picture.safeToSpend);
  // A budget left unknown only because its linked take-home line is refused (the year's rates
  // for this person are not published): the card says why, rather than asking for a budget.
  const budgetNotice = budgetRefusalNotice(picture);
  const monthsOfCover = knownOrNull(picture.monthsOfCover);

  // Savings accounts data
  const savingsAccounts = Array.isArray(accounts)
    ? accounts.filter((a: any) => a.type === "Saving" || a.type === "Investment")
    : [];
  // At the user's share, as the Savings page and net worth read them (SD-2). No balance means no
  // weighted rate, never a default one.
  const {
    balance: totalSavingsBalance,
    monthlyContributions: totalMonthlyContributions,
    weightedRate: weightedInterestRate,
  } = picture.savings;

  // Pension accounts data
  const pensionAccounts = Array.isArray(accounts)
    ? accounts.filter((a: any) => a.type === "Pension")
    : [];
  const totalPensionBalance = picture.netWorth.pensions;

  // Mortgage data
  const mortgageAccounts = Array.isArray(accounts)
    ? accounts.filter((a: any) => a.type === "Mortgage")
    : [];
  const mortgageBalance = picture.debt.mortgage;
  // The residential mortgage's rate (the one linked to the home first), never a buy-to-let one's.
  const storedMortgageRate = pickResidentialMortgage<any>(accounts)?.interestRate;
  const toKnownNumber = (value: unknown): number | null => {
    if (value === null || value === undefined || value === "") {
      return null;
    }
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  };
  // The rate lives on the mortgage account. The term is not stored anywhere, so it is unknown.
  const mortgageRate = toKnownNumber(storedMortgageRate);
  const mortgageTermYears: number | null = null;

  // Tax data
  // The engine decides what each record contributes to the current tax year (an annual record
  // counts once, in the year containing its date, decision D-7-A); other years must not leak in.
  const currentTaxYear = getCurrentUKTaxYear();
  const currentYearRecords = (Array.isArray(taxRecords) ? taxRecords : []).filter((r: any) =>
    isRecordActiveInTaxYear(r as EngineTaxRecord, currentTaxYear),
  );
  // Finance costs brought forward are not a cost of the year, so the engine's totals leave them out.
  const { income: totalTaxIncome, expenses: totalTaxExpenses } = recordedTotalsForTaxYear(
    currentYearRecords as Array<EngineTaxRecord>,
    currentTaxYear,
  );
  const netProfit = Math.max(0, totalTaxIncome - totalTaxExpenses);
  // C-11: the engine's self assessment estimate (tax on income outside PAYE) for the current tax
  // year, from the picture. Unknown (no income outside PAYE) stays null, never £0.
  const estimatedTaxDue: number | null = knownOrNull(picture.estimatedTaxDue)?.amount ?? null;
  // Any assumption notes the engine gives go with it.
  const estimatedTaxDueNotes: Array<string> = isFigureKnown(picture.estimatedTaxDue)
    ? [...(picture.estimatedTaxDue.assumptions ?? [])]
    : [];
  // What an unknown estimate is missing, so the card names the fact to add.
  const estimatedTaxDueMissing: Array<string> = isFigureKnown(picture.estimatedTaxDue)
    ? []
    : [...picture.estimatedTaxDue.missing];
  // Refused (the year's rates for this person are not published): the line to show instead.
  const estimatedTaxDueNotice: string | null = isFigureKnown(picture.estimatedTaxDue)
    ? null
    : (picture.estimatedTaxDue.notice ?? null);

  // Estimated take-home comes from the engine's one selector; unknown stays unknown.
  const takeHomeFigure = picture.takeHome;
  const takeHome = isFigureKnown(takeHomeFigure) ? takeHomeFigure.value : null;
  const monthlyContributionEst = picture.pensionContributionMonthly;

  // The hero's one delta compares today's net worth with the latest recorded month before this
  // one (E16 P6). Only that month and its total leave the loader. The series is computed under the
  // same net worth choices as today's figure, so the delta never mixes two bases.
  const currentMonth = londonMonth();
  const details = Array.isArray(accountDetails) ? accountDetails : [];
  const history = buildSnapshotHistory(
    Array.isArray(accounts) ? accounts : [],
    details,
    currentMonth,
    basis,
  );
  // The engine picks the month (E12 S5): the same rule the mobile app's hero reads.
  const netWorthPrior = priorNetWorth(netWorth, history.series, currentMonth);
  // The hero's trend bars: fitted heights across the last recorded months plus today's figure when
  // this month has no check-in yet (G7, G8). Returns null when there are no recorded months.
  const netWorthTrend = selectNetWorthTrend(history.series, {
    now: netWorth !== null ? { month: currentMonth, netWorth } : null,
  });

  const householdView = accessToken
    ? await loadHouseholdPageView(accessToken, args.request.signal)
    : null;

  return {
    user,
    householdView,
    netWorthPrior,
    netWorthTrend,
    // E30: the dashboard's monthly check-in card. Month keys only, no figures.
    checkIn: {
      currentMonth,
      // From completed check-ins only (CH-3): a balance saved on its own, or an account added
      // this month, does not hide the reminder. Unknown (the call failed) shows it.
      lastCheckInMonth: latestCheckInMonth,
      // CH-3: the check-in saved a balance this month and some account still has none.
      partDone: selectCheckInPartDone({
        accounts: Array.isArray(accounts) ? accounts : [],
        details,
        currentMonth,
        latestStartedMonth: latestStartedCheckInMonth,
        latestCompletedMonth: latestCheckInMonth,
      }),
      // UX Batch E: the row shows from the saved check-in day (a day, not a figure).
      checkInDay: userProfile?.checkInDay ?? null,
      today: londonDate(),
    },
    hasAccounts: Array.isArray(accounts) && accounts.length > 0,
    hasBudget:
      completedSteps.includes("budget") ||
      // Marked by the action (slice 8): the finished wizard, or any saved budget row. The stored
      // default flag is not read (system audit leftovers, item 5); the backend writes it false on
      // every row and the seeded template rows were removed by migration.
      (Array.isArray(budgetEntries) && budgetEntries.length > 0),
    hasSavings: savingsAccounts.length > 0,
    hasPension: pensionAccounts.length > 0 || completedSteps.includes("pension"),
    hasMortgageAccount: mortgageAccounts.length > 0,
    hasProfile: !!userProfile?.annualSalary,
    hasRunForecast: completedSteps.includes("forecast"),
    completedSteps,
    accountsData: {
      netWorth,
      totalAssets,
      totalLiabilities,
      liquidCash,
      // The seeded home Property account inside net worth, labelled "Home (your estimate)" (D3).
      homeEstimate,
      // What net worth leaves out under the user's choices, for the line under the hero.
      leftOut,
      accountsCount: Array.isArray(accounts) ? accounts.length : 0,
      netWorthWorking: picture.netWorth.workings.netWorth,
    },
    budgetData: {
      budgetKnown: budget !== null,
      budgetNotice,
      // What income and left over leave out (a refused student loan plan in the linked take-home).
      budgetLeavesOut: budgetLeavesOut(picture.budget),
      // Whether the budget holds income only (set up straight after onboarding): the dashboard then
      // shows the income and asks for spending, never income minus nothing as "left over".
      hasIncome: budget?.hasIncome ?? false,
      // The engine's rule (E12 S5b): spending counts only from a real amount, so the zero-amount
      // suggested rows and null entries are not spending.
      hasSpending: budgetHasSpending(budget, Array.isArray(budgetEntries) ? budgetEntries : []),
      monthlyIncome,
      // Essentials plus discretionary; planned savings is its own line.
      monthlyExpenses: monthlyOutgoings,
      // Without an income row a surplus would only be minus the spending: unknown, as in MCP.
      monthlySurplus: budgetSurplusOrNull(budget),
      // Essential commitments months of cover divides (essentials plus deduplicated debt).
      monthlyEssentials: monthsOfCover?.monthlyEssentials ?? null,
      budgetedSavings,
      livingExpenses: monthlyOutgoings,
      savingsRatePct:
        monthlyIncome > 0
          ? Math.min(
              100,
              Math.max(0, Math.round(((monthlyIncome - monthlyOutgoings) / monthlyIncome) * 100)),
            )
          : 0,
      safeToSpendWeekly: safeToSpend?.weekly ?? null,
      safeToSpendShortfall: safeToSpend?.monthlyShortfall ?? null,
      takeHomeMonthly: knownOrNull(picture.takeHome)?.monthly ?? null,
      monthsOfCover: monthsOfCover?.months ?? null,
      // Home's card shows left over, or the shortfall with no minus (£200 under "Short each
      // month"), each with the working that ends on it, as the mobile strip's (`home-strip.ts`).
      surplusWorking: budget?.workings.surplus ?? null,
      shortfallWorking: budget?.workings.shortfall ?? null,
      incomeWorking: budget?.workings.income ?? null,
      outgoingsWorking: budget?.workings.outgoings ?? null,
    },
    savingsData: {
      totalSavingsBalance,
      totalMonthlyContributions,
      weightedInterestRate:
        weightedInterestRate === null ? null : Number(weightedInterestRate.toFixed(2)),
      accountsCount: savingsAccounts.length,
      working: picture.savings.working,
    },
    pensionData: {
      totalPensionBalance,
      potsCount: pensionAccounts.length,
      // 0% is a real contribution rate; only a missing profile value is null.
      employeePercent:
        userProfile?.pensionPercent == null ? null : Number(userProfile.pensionPercent),
      employerPercent:
        userProfile?.pensionEmployerPercent == null
          ? null
          : Number(userProfile.pensionEmployerPercent),
      isSalarySacrifice: userProfile?.isSalarySacrifice ?? null,
      monthlyContributionEst,
      potsWorking: picture.pensionPotsWorking,
      rateShare: picture.pensionRateShare,
    },
    mortgageData: {
      mortgageBalance,
      interestRate: mortgageRate,
      remainingTermYears: mortgageTermYears,
      hasMortgageAccount: mortgageAccounts.length > 0,
      working: picture.mortgageBalanceWorking,
    },
    forecastData: {
      totalAssets,
      monthlySavingRate: Math.max(0, monthlyIncome - monthlyOutgoings),
      annualSalary: userProfile?.annualSalary ?? null,
      estimatedTakeHome: takeHome?.monthly ?? null,
      takeHomeMissing: takeHome ? undefined : describeMissingTakeHome(userProfile),
      takeHomeAssumptions: isFigureKnown(takeHomeFigure) ? takeHomeFigure.assumptions : undefined,
    },
    taxData: {
      taxYear: getCurrentUKTaxYear(),
      totalIncome: totalTaxIncome,
      totalExpenses: totalTaxExpenses,
      netProfit,
      estimatedTaxDue,
      estimatedTaxDueNotes,
      estimatedTaxDueMissing,
      estimatedTaxDueNotice,
      recordsCount: currentYearRecords.length,
      working: knownOrNull(picture.estimatedTaxDue)?.working ?? null,
    },
    debtData: picture.debtSummary,
    consumerDebtTotal: picture.consumerDebtTotal,
    consumerDebtWorking: picture.consumerDebtWorking,
    // Which net worth choices apply, for the hero's edit button (H6): Settings' rule.
    netWorthChoices: Array.isArray(accounts) ? netWorthChoicesAvailable(accounts) : null,
  };
};

const Index = (): ReactElement => {
  const data = useLoaderData<typeof loader>();
  const {
    user,
    hasAccounts,
    hasBudget,
    hasSavings,
    hasPension,
    hasMortgageAccount,
    hasProfile,
    hasRunForecast,
    completedSteps,
    accountsData,
    budgetData,
    savingsData,
    pensionData,
    mortgageData,
    forecastData,
    taxData,
    debtData,
    consumerDebtTotal,
    checkIn,
    netWorthPrior,
    netWorthTrend,
  } = data as any;
  // Typed from the loader, so the engine's working reaches Home as it was built (Law 16).
  const consumerDebtWorking = "consumerDebtWorking" in data ? data.consumerDebtWorking : null;
  const householdView = "householdView" in data ? data.householdView : null;
  const netWorthChoices = "netWorthChoices" in data ? data.netWorthChoices : null;

  if (user) {
    const safeAccountsData = accountsData || {
      netWorth: 0,
      totalAssets: 0,
      totalLiabilities: 0,
      liquidCash: 0,
      accountsCount: 0,
    };

    const safeBudgetData = budgetData || {
      budgetKnown: false,
      hasIncome: false,
      hasSpending: false,
      monthlyIncome: 0,
      monthlyExpenses: 0,
      monthlySurplus: null,
      monthlyEssentials: null,
      budgetedSavings: 0,
      livingExpenses: 0,
      savingsRatePct: 0,
      safeToSpendWeekly: null,
      safeToSpendShortfall: null,
      monthsOfCover: null,
    };

    return (
      <HomeDashboard
        accountsData={safeAccountsData}
        budgetData={safeBudgetData}
        checkIn={checkIn}
        householdView={householdView ?? null}
        netWorthPrior={netWorthPrior ?? null}
        netWorthTrend={netWorthTrend ?? null}
        checklistProps={{
          hasAccounts,
          hasBudget,
          hasMortgageAccount,
          hasPension,
          hasProfile,
          hasRunForecast,
          hasSavings,
          hasTax: (taxData?.recordsCount ?? 0) > 0,
          completedSteps,
        }}
        debtData={debtData ?? null}
        consumerDebtTotal={consumerDebtTotal ?? null}
        consumerDebtWorking={consumerDebtWorking ?? null}
        netWorthChoices={netWorthChoices ?? null}
        forecastData={forecastData}
        mortgageData={mortgageData}
        pensionData={pensionData}
        savingsData={savingsData}
        taxData={taxData}
        user={user}
      />
    );
  }

  return null;
};

export default Index;

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
