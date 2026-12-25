import {
  accountCategory,
  budgetRefusalNotice,
  getCurrentUKTaxYear,
  isFigureKnown,
  isRecordActiveInTaxYear,
  netWorthChoicesAvailable,
  profileFactsFromProfile,
  recordedTotalsForTaxYear,
  selectCheckInPartDone,
  selectHomeCardLinesFromRows,
  selectNetWorthTrend,
  selectTakeHome,
  withClosedAccounts,
} from "@flump/finance-engine";
import type {
  TaxRecord as EngineTaxRecord,
  MissingKey,
  UserProfileData,
} from "@flump/finance-engine";
import type { ReactElement } from "react";
import { redirect, useLoaderData } from "react-router";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { loadHomeApps } from "~/features/ai-connections/waitingApps.server";
import { HomeDashboard } from "~/features/dashboard/components/HomeDashboard/HomeDashboard";
import { homeCardLineViews } from "~/features/dashboard/homeCardLines";
import { loadCardsOnHome } from "~/features/dashboard/homeExtraCards.server";
import { priorNetWorth } from "~/features/dashboard/netWorthDelta";
import { planHomeCharts } from "~/features/home-charts/homeCharts.server";
import { loadHouseholdPageView } from "~/features/household/household.server";
import {
  canOfferFigures,
  homeRedirectFor,
  isSetupUnfinished,
  setupStartRoute,
} from "~/features/intro/introRoutes";
import { pickResidentialMortgage } from "~/features/mortgage/residentialMortgage";
import {
  clearSignInAgainCookie,
  readSignInAgainCookie,
} from "~/features/settings/sign-in-again-cookie.server";
import { buildSnapshotHistory, londonDate, londonMonth } from "~/features/snapshot/snapshotModel";
import { loadWorkspacePicture } from "~/services/backend-client.server";
import { loadRootFeatures } from "~/services/root-features.server";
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
  const workspace = await loadWorkspacePicture(args, {
    ensureSignedIn: false,
    includeCheckIns: true,
  });
  const {
    accounts,
    closedAccounts,
    userProfile,
    budgetEntries,
    accountDetails,
    taxRecords,
    user,
    accessToken,
    picture,
    latestCheckInMonth,
    latestStartedCheckInMonth,
  } = workspace;

  if (!user || !picture) {
    // Back from WorkOS half way through "Sign in again": on to signing in, then to where they were.
    const signInAgain = user ? null : readSignInAgainCookie(args.request);
    if (signInAgain) {
      return redirect(`/login?returnTo=${encodeURIComponent(signInAgain)}`, {
        headers: { "Set-Cookie": clearSignInAgainCookie(args.request) },
      });
    }
    // The signed-out home lives on the marketing site; the app has no public landing page.
    return redirect(getMarketingUrl(args.request.url));
  }

  // Set-up is due (not finished, nor left with "Save and exit"): the tour until it is seen, then
  // set-up. Once it is done, Clear view when the person chose it.
  const insteadOfHome = await homeRedirectFor(userProfile, () =>
    accessToken ? loadRootFeatures(accessToken, args.request.signal) : Promise.resolve(null),
  );
  if (insteadOfHome) {
    return redirect(insteadOfHome);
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
    ? accounts.filter((a: { type: string; childMoney?: boolean }) =>
        // The person's own: a child's money is not in the savings total beside this count.
        ["savings", "investments"].includes(accountCategory(a)),
      )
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
    // Closed accounts count in the months before they closed.
    withClosedAccounts({ accounts, closedAccounts }),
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

  const profile: Partial<UserProfileData> | null | undefined = userProfile;
  const cardLines = homeCardLineViews(
    selectHomeCardLinesFromRows({
      accounts,
      closedAccounts,
      details,
      profile,
      currentMonth,
      latestCheckInMonth,
      debts: picture.debtSummary?.debtFreeDate ? picture.debtSummary.debts : [],
      asOf: new Date(),
    }),
  );

  const [householdView, apps] = accessToken
    ? await Promise.all([
        loadHouseholdPageView(accessToken, args.request.signal),
        loadHomeApps(accessToken, args.request.signal),
      ])
    : [null, { waiting: [], hasApproved: null, features: null }];
  const [homeCharts, extraCards] = accessToken
    ? await Promise.all([
        planHomeCharts(workspace, apps.features, accessToken, args.request.signal),
        loadCardsOnHome(workspace, apps.features, accessToken, args.request.signal),
      ])
    : [null, []];

  const hasAccounts = Array.isArray(accounts) && accounts.length > 0;
  const hasBudget =
    completedSteps.includes("budget") ||
    // Marked by the action (slice 8): the finished wizard, or any saved budget row. The stored
    // default flag is not read (system audit leftovers, item 5); the backend writes it false on
    // every row and the seeded template rows were removed by migration.
    (Array.isArray(budgetEntries) && budgetEntries.length > 0);

  return {
    user,
    // The way back to set-up goes once anything is added: from then on the checklist asks for the rest.
    finishSetupAt:
      isSetupUnfinished(userProfile) && !hasAccounts && !hasBudget
        ? setupStartRoute(apps.features)
        : null,
    householdView,
    appsWaiting: apps.waiting,
    canOfferFigures: canOfferFigures(userProfile, apps.features, apps.hasApproved),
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
    hasAccounts,
    hasBudget,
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
      monthlyIncome,
      // Essentials plus discretionary; planned savings is its own line.
      monthlyExpenses: monthlyOutgoings,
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
      isSalarySacrifice: profile?.isSalarySacrifice ?? null,
      monthlyContributionEst,
      potsWorking: picture.pensionPotsWorking,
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
    cardLines,
    homeCharts,
    extraCards,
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
    checkIn,
    netWorthPrior,
    netWorthTrend,
  } = data as any;
  const householdView = "householdView" in data ? data.householdView : null;
  const appsWaiting = "appsWaiting" in data ? data.appsWaiting : undefined;
  const canOffer = "canOfferFigures" in data && data.canOfferFigures;
  const cardLines = "cardLines" in data ? data.cardLines : null;
  const homeCharts = "homeCharts" in data ? data.homeCharts : null;
  const extraCards = "extraCards" in data ? data.extraCards : undefined;
  const finishSetupAt = "finishSetupAt" in data ? data.finishSetupAt : null;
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
      monthlyIncome: 0,
      monthlyExpenses: 0,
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
        appsWaiting={appsWaiting}
        canOfferFigures={canOffer}
        finishSetupAt={finishSetupAt}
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
        cardLines={cardLines}
        charts={homeCharts ?? null}
        extraCards={extraCards}
        debtData={debtData ?? null}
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
