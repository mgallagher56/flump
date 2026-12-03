import {
  calculateBudgetLoanEstimate,
  calculateIncomeMultipleRange,
  DEFAULT_INCOME_MULTIPLE_HIGH,
  DEFAULT_INCOME_MULTIPLE_LOW,
  isFigureKnown,
  MORTGAGE_ESTIMATE_STANDALONE_NOTICE,
  profileFactsFromProfile,
  resolveEstimateTermMonths,
  selectHousingRoom,
} from "@flump/finance-engine";
import type { UkPropertyTaxJurisdiction } from "@flump/finance-engine";
import {
  DELTA_PANEL_COPY,
  HeroFigure,
  KpiCard,
  KpiStrip,
  PageBody,
  PageHeader,
  ProjectionNotice,
  ScenarioZone,
  Tabs,
} from "@repo/ui";
import { useMemo, useState } from "react";
import type { FC } from "react";
import { useLoaderData, useNavigate } from "react-router";
import { HousingRoomSummary } from "~/features/mortgage/components/HousingRoomSummary";
import { IncomeMultipleTool } from "~/features/mortgage/components/IncomeMultipleTool";
import { LoanFromPaymentTool } from "~/features/mortgage/components/LoanFromPaymentTool";
import { RateChangeTool } from "~/features/mortgage/components/RateChangeTool";
import {
  estimateStampDuty,
  StampDutyEstimate,
  stampDutyFromEstimateFigures,
  stampDutyTaxAnswers,
} from "~/features/mortgage/components/StampDutyEstimate";
import type { StampDutyFromEstimate } from "~/features/mortgage/components/StampDutyEstimate";
import { useScenarioState } from "~/hooks/useScenarioState";
import { buildWorkspacePicture } from "~/utils/financialPicture";
import { optionValue } from "~/utils/optionValue";
import {
  pageRoot,
  savedSection,
  standingNotice,
  tabPanel,
} from "./MortgageEstimatesContainer.styles";

type EstimateTool = "from-payment" | "from-income" | "rate-change";

const ESTIMATE_TABS = [
  { value: "from-payment", label: "From a monthly payment" },
  { value: "from-income", label: "From income" },
  { value: "rate-change", label: "If rates change" },
] as const;

interface RawMortgageAccount {
  id?: string;
  type?: string;
  propertyCategory?: string | null;
  balance?: number | string | null;
  interestRate?: number | string | null;
  remainingTermMonths?: number | null;
  remainingTermYears?: number | null;
}

const toNumber = (value: unknown): number | null => {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};

/**
 * Standalone Mortgage Estimates page (`/app/mortgage-estimates`, E39 sections 5, 6, 10a).
 * Prefills every figure from `@flump/finance-engine` picture selectors and runs all estimates in
 * memory via `useScenarioState` without storing scenario inputs.
 */
const MortgageEstimatesContainer: FC = () => {
  const navigate = useNavigate();
  const loaderData = useLoaderData<{
    accounts?: Array<RawMortgageAccount>;
    accountDetails?: Array<unknown>;
    budgetEntries?: Array<unknown>;
    userProfile?: Record<string, unknown> | null;
  }>();

  const accounts = loaderData?.accounts ?? [];
  const accountDetails = loaderData?.accountDetails ?? [];
  const budgetEntries = loaderData?.budgetEntries ?? [];
  const userProfile = loaderData?.userProfile ?? null;

  const picture = useMemo(
    () =>
      buildWorkspacePicture({
        accounts,
        accountDetails,
        budgetEntries,
        userProfile,
      }),
    [accounts, accountDetails, budgetEntries, userProfile],
  );

  const [includeSavings, setIncludeSavings] = useState(false);
  const [includeOtherSpending, setIncludeOtherSpending] = useState(false);
  const [activeTool, setActiveTool] = useState<EstimateTool>("from-payment");

  const activeHousingRoom = useMemo(() => {
    if (!includeSavings && !includeOtherSpending) {
      return picture.housingRoom;
    }
    return selectHousingRoom(
      {
        takeHome: picture.takeHome,
        budgetRows: picture.budgetRows,
        safeToSpend: picture.safeToSpend,
        housingPayment: picture.housingPayment,
      },
      { includeSavings, includeOtherSpending },
    );
  }, [picture, includeSavings, includeOtherSpending]);

  const profileFacts = useMemo(() => profileFactsFromProfile(userProfile), [userProfile]);

  const residentialMortgage = useMemo(
    () =>
      accounts.find((acc) => acc.type === "Mortgage" && acc.propertyCategory !== "buy_to_let") ??
      null,
    [accounts],
  );

  const savedSalary =
    profileFacts.annualSalary !== null &&
    profileFacts.annualSalary !== undefined &&
    profileFacts.annualSalary > 0
      ? profileFacts.annualSalary
      : null;

  const savedMortgageBalance = toNumber(residentialMortgage?.balance);
  const savedMortgageRate = toNumber(residentialMortgage?.interestRate);
  // Saved term as saved (E39 section 4c): 235 months stays 235, never rounded to whole years.
  const savedMortgageTermYears = resolveEstimateTermMonths(residentialMortgage) / 12;

  const defaultMonthlyPayment =
    isFigureKnown(activeHousingRoom) && activeHousingRoom.value.monthly > 0
      ? Math.round(activeHousingRoom.value.monthly)
      : null;

  const savedScenario = useMemo(
    () => ({
      monthlyPaymentGbp: defaultMonthlyPayment,
      annualRatePct: null as number | null,
      termYears: savedMortgageTermYears,
      depositGbp: null as number | null,
      buyingCostsGbp: null as number | null,
      primaryAnnualIncomeGbp: savedSalary,
      secondAnnualIncomeGbp: null as number | null,
      lowMultiple: DEFAULT_INCOME_MULTIPLE_LOW,
      highMultiple: DEFAULT_INCOME_MULTIPLE_HIGH,
      rateChangeLoanGbp: null as number | null,
      rateChangeRatePct: null as number | null,
      rateChangeDeltaPct: 1,
      // Stamp duty (E39 MA7): no prefill. The saved tax region cannot tell England from Wales,
      // so the user always chooses where the property is.
      stampDutyPriceGbp: null as number | null,
      propertyJurisdiction: null as UkPropertyTaxJurisdiction | null,
      allFirstTimeBuyersMainHome: null as boolean | null,
    }),
    [defaultMonthlyPayment, savedMortgageTermYears, savedSalary],
  );

  const scenario = useScenarioState(savedScenario);
  const v = scenario.values;

  // Once the place (and, where asked, the first-time buyer answer) is in, the loan tools take the
  // estimated stamp duty off the deposit with other buying costs (E39 S1c). Memoised so the tools'
  // own memos see a stable value.
  const propertyTax = useMemo(
    () =>
      stampDutyTaxAnswers({
        jurisdiction: v.propertyJurisdiction,
        allFirstTimeBuyersMainHome: v.allFirstTimeBuyersMainHome,
      }),
    [v.propertyJurisdiction, v.allFirstTimeBuyersMainHome],
  );

  const budgetInput = useMemo(
    () => ({
      monthlyPaymentGbp: v.monthlyPaymentGbp ?? 0,
      termMonths: Math.max(0, Math.round(v.termYears * 12)),
      annualRatePct: v.annualRatePct,
      depositGbp: v.depositGbp,
      buyingCostsGbp: v.buyingCostsGbp,
    }),
    [v.monthlyPaymentGbp, v.termYears, v.annualRatePct, v.depositGbp, v.buyingCostsGbp],
  );
  const budgetEstimate = useMemo(
    () => calculateBudgetLoanEstimate({ ...budgetInput, propertyTax }),
    [budgetInput, propertyTax],
  );

  const incomeInput = useMemo(
    () => ({
      primaryAnnualIncomeGbp: v.primaryAnnualIncomeGbp ?? 0,
      secondAnnualIncomeGbp: v.secondAnnualIncomeGbp,
      lowMultiple: v.lowMultiple,
      highMultiple: v.highMultiple,
      depositGbp: v.depositGbp,
      buyingCostsGbp: v.buyingCostsGbp,
    }),
    [
      v.primaryAnnualIncomeGbp,
      v.secondAnnualIncomeGbp,
      v.lowMultiple,
      v.highMultiple,
      v.depositGbp,
      v.buyingCostsGbp,
    ],
  );

  // The stamp duty section uses the active tool's property price when that tool has one (a loan
  // and a deposit left after other buying costs), and asks for a typed price otherwise. Whether
  // the tool has a price is read without the tax, so answering the tax questions never swaps
  // the section back to a typed price.
  const stampDutyFromEstimate = useMemo((): StampDutyFromEstimate | null => {
    if (activeTool === "from-payment") {
      if (calculateBudgetLoanEstimate(budgetInput).lowPropertyPriceGbp === null) {
        return null;
      }
      return { low: budgetEstimate.lowPriceSolution, high: budgetEstimate.highPriceSolution };
    }
    if (activeTool === "from-income") {
      const plain = calculateIncomeMultipleRange(incomeInput);
      // The tool shows a price only with some income, so the section follows it.
      if (plain.lowPropertyPriceGbp === null || !(plain.combinedAnnualIncomeGbp > 0)) {
        return null;
      }
      const taxed = calculateIncomeMultipleRange({ ...incomeInput, propertyTax });
      return { low: taxed.lowPriceSolution, high: taxed.highPriceSolution };
    }
    return null;
  }, [activeTool, budgetInput, budgetEstimate, incomeInput, propertyTax]);

  const derivedRateChangeLoan =
    v.rateChangeLoanGbp ??
    budgetEstimate.loanGbp ??
    budgetEstimate.lowLoanGbp ??
    (savedMortgageBalance && savedMortgageBalance > 0 ? savedMortgageBalance : null);

  const derivedRateChangeRate =
    v.rateChangeRatePct ??
    v.annualRatePct ??
    budgetEstimate.lowAnnualRatePct ??
    (savedMortgageRate && savedMortgageRate > 0 ? savedMortgageRate : null);

  const roomKnown = isFigureKnown(activeHousingRoom);

  // A tax figure is on screen once the stamp duty estimate shows, so the zone's one notice leads
  // with the fixed "Unverified estimate" wording (R6, copy guide 7.3).
  const showsStampDuty =
    stampDutyFromEstimate !== null
      ? stampDutyFromEstimateFigures(stampDutyFromEstimate) !== null
      : estimateStampDuty({
          propertyPriceGbp: v.stampDutyPriceGbp,
          jurisdiction: v.propertyJurisdiction,
          allFirstTimeBuyersMainHome: v.allFirstTimeBuyersMainHome,
        }) !== null;

  return (
    <PageBody className={pageRoot()}>
      <PageHeader
        description="Estimates of a loan size and monthly payment, from your figures and the assumptions you set."
        illustration="empty-accounts"
        title="Mortgage estimates"
      />

      <section aria-label="Left each month before housing" className={savedSection()}>
        <HeroFigure
          emptyPrompt="Add your salary in Settings and your essentials in Budget to see what your figures leave."
          explain="Your take-home pay, less your essentials and debt payments. Housing is not counted."
          id="mortgage-estimates-hero"
          label="Left each month before housing"
          value={roomKnown ? Math.round(activeHousingRoom.value.monthly) : null}
          valueFormat={{ fractionDigits: 0 }}
        />

        <KpiStrip columns={3}>
          <KpiCard
            label="Take-home pay"
            value={roomKnown ? Math.round(activeHousingRoom.value.takeHomeMonthly) : null}
            valueFormat={{ fractionDigits: 0 }}
          />
          <KpiCard
            label="Essentials without housing"
            value={roomKnown ? Math.round(activeHousingRoom.value.essentialsWithoutHousing) : null}
            valueFormat={{ fractionDigits: 0 }}
          />
          <KpiCard
            label="Debt payments"
            value={roomKnown ? Math.round(activeHousingRoom.value.debtCommitment) : null}
            valueFormat={{ fractionDigits: 0 }}
          />
        </KpiStrip>
      </section>

      <HousingRoomSummary
        housingRoom={activeHousingRoom}
        includeOtherSpending={includeOtherSpending}
        includeSavings={includeSavings}
        onIncludeOtherSpendingChange={setIncludeOtherSpending}
        onIncludeSavingsChange={setIncludeSavings}
        onNavigate={(to) => void navigate(to)}
      />

      <ScenarioZone
        id="mortgage-estimates-scenario"
        isModified={scenario.isModified}
        notice={
          <div>
            <p className={standingNotice}>{MORTGAGE_ESTIMATE_STANDALONE_NOTICE}</p>
            <ProjectionNotice
              lead={showsStampDuty ? `${DELTA_PANEL_COPY.unverifiedBadge}.` : undefined}
            />
          </div>
        }
        title="Model a mortgage"
        onReset={scenario.reset}
      >
        <Tabs
          aria-label="Mortgage estimate tools"
          items={[...ESTIMATE_TABS]}
          panelClassName={tabPanel()}
          panels={{
            "from-payment": (
              <LoanFromPaymentTool
                annualRatePct={v.annualRatePct}
                buyingCostsGbp={v.buyingCostsGbp}
                depositGbp={v.depositGbp}
                monthlyPaymentGbp={v.monthlyPaymentGbp}
                termYears={v.termYears}
                onAnnualRateChange={(val) => scenario.set("annualRatePct", val)}
                onBuyingCostsChange={(val) => scenario.set("buyingCostsGbp", val)}
                onDepositChange={(val) => scenario.set("depositGbp", val)}
                onMonthlyPaymentChange={(val) => scenario.set("monthlyPaymentGbp", val)}
                onTermYearsChange={(val) => scenario.set("termYears", val)}
                propertyTax={propertyTax}
              />
            ),
            "from-income": (
              <IncomeMultipleTool
                buyingCostsGbp={v.buyingCostsGbp}
                depositGbp={v.depositGbp}
                highMultiple={v.highMultiple}
                lowMultiple={v.lowMultiple}
                primaryAnnualIncomeGbp={v.primaryAnnualIncomeGbp}
                secondAnnualIncomeGbp={v.secondAnnualIncomeGbp}
                onBuyingCostsChange={(val) => scenario.set("buyingCostsGbp", val)}
                onDepositChange={(val) => scenario.set("depositGbp", val)}
                onHighMultipleChange={(val) => scenario.set("highMultiple", val)}
                onLowMultipleChange={(val) => scenario.set("lowMultiple", val)}
                onPrimaryIncomeChange={(val) => scenario.set("primaryAnnualIncomeGbp", val)}
                onSecondIncomeChange={(val) => scenario.set("secondAnnualIncomeGbp", val)}
                propertyTax={propertyTax}
              />
            ),
            "rate-change": (
              <RateChangeTool
                annualRatePct={derivedRateChangeRate}
                deltaPct={v.rateChangeDeltaPct}
                loanGbp={derivedRateChangeLoan}
                mode="new-loan"
                termYears={v.termYears}
                onDeltaChange={(val) => scenario.set("rateChangeDeltaPct", val)}
                onLoanChange={(val) => scenario.set("rateChangeLoanGbp", val)}
                onRateChange={(val) => scenario.set("rateChangeRatePct", val)}
              />
            ),
          }}
          size="sm"
          value={activeTool}
          onValueChange={(value) => {
            const tool = optionValue(ESTIMATE_TABS, value);
            if (tool) {
              setActiveTool(tool);
            }
          }}
        />

        <StampDutyEstimate
          allFirstTimeBuyersMainHome={v.allFirstTimeBuyersMainHome}
          fromEstimate={stampDutyFromEstimate}
          jurisdiction={v.propertyJurisdiction}
          propertyPriceGbp={v.stampDutyPriceGbp}
          onAllFirstTimeBuyersMainHomeChange={(val) =>
            scenario.set("allFirstTimeBuyersMainHome", val)
          }
          onJurisdictionChange={(val) => scenario.set("propertyJurisdiction", val)}
          onPropertyPriceChange={(val) => scenario.set("stampDutyPriceGbp", val)}
        />
      </ScenarioZone>
    </PageBody>
  );
};

export default MortgageEstimatesContainer;
