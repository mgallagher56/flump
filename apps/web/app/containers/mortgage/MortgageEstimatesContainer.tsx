import {
  calculateBudgetLoanEstimate,
  estimatesBudgetLoanInput,
  estimatesDefaultMonthlyPayment,
  estimatesIncomeInput,
  estimatesRateChangeLoan,
  estimatesRateChangeRate,
  estimatesShowsStampDuty,
  estimatesStampDutyFromTool,
  housingRoomShown,
  MORTGAGE_ESTIMATE_STANDALONE_NOTICE,
  mortgageEstimatesHousingRoom,
  mortgageEstimatesSavedScenario,
  selectMortgageEstimatesSaved,
  stampDutyTaxAnswers,
} from "@flump/finance-engine/mortgage-estimates";
import type {
  MortgageEstimatesAccount,
  MortgageEstimateTool,
} from "@flump/finance-engine/mortgage-estimates";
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
import { HousingRoomSummary } from "~/features/mortgage/components/HousingRoomSummary/HousingRoomSummary";
import { IncomeMultipleTool } from "~/features/mortgage/components/IncomeMultipleTool/IncomeMultipleTool";
import { LoanFromPaymentTool } from "~/features/mortgage/components/LoanFromPaymentTool/LoanFromPaymentTool";
import { RateChangeTool } from "~/features/mortgage/components/RateChangeTool/RateChangeTool";
import { StampDutyEstimate } from "~/features/mortgage/components/StampDutyEstimate/StampDutyEstimate";
import { useScenarioState } from "~/hooks/useScenarioState";
import { buildWorkspacePicture } from "~/utils/financialPicture";
import { optionValue } from "~/utils/optionValue";
import {
  pageRoot,
  savedSection,
  standingNotice,
  tabPanel,
} from "./MortgageEstimatesContainer.styles";

const ESTIMATE_TABS = [
  { value: "from-payment", label: "From a monthly payment" },
  { value: "from-income", label: "From income" },
  { value: "rate-change", label: "If rates change" },
] as const satisfies ReadonlyArray<{ value: MortgageEstimateTool; label: string }>;

interface RawMortgageAccount extends MortgageEstimatesAccount {
  id?: string;
}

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

  const saved = useMemo(
    () => selectMortgageEstimatesSaved({ figures: picture, accounts, profile: userProfile }),
    [picture, accounts, userProfile],
  );

  const [includeSavings, setIncludeSavings] = useState(false);
  const [includeOtherSpending, setIncludeOtherSpending] = useState(false);
  const [activeTool, setActiveTool] = useState<MortgageEstimateTool>("from-payment");

  const activeHousingRoom = useMemo(
    () => mortgageEstimatesHousingRoom(picture, { includeSavings, includeOtherSpending }),
    [picture, includeSavings, includeOtherSpending],
  );

  const savedSalary = saved.salaryGbp;
  const savedMortgageTermYears = saved.mortgageTermYears;
  const defaultMonthlyPayment = estimatesDefaultMonthlyPayment(activeHousingRoom);

  const savedScenario = useMemo(
    () =>
      mortgageEstimatesSavedScenario({
        monthlyPaymentGbp: defaultMonthlyPayment,
        termYears: savedMortgageTermYears,
        salaryGbp: savedSalary,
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
    () =>
      estimatesBudgetLoanInput({
        monthlyPaymentGbp: v.monthlyPaymentGbp,
        termYears: v.termYears,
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
    () =>
      estimatesIncomeInput({
        primaryAnnualIncomeGbp: v.primaryAnnualIncomeGbp,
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

  // The stamp duty section uses the active tool's property price when that tool has one, and asks
  // for a typed price otherwise (the engine's rule).
  const stampDutyFromEstimate = useMemo(
    () =>
      estimatesStampDutyFromTool({
        activeTool,
        budgetInput,
        budgetEstimate,
        incomeInput,
        propertyTax,
      }),
    [activeTool, budgetInput, budgetEstimate, incomeInput, propertyTax],
  );

  const derivedRateChangeLoan = estimatesRateChangeLoan({
    typedLoanGbp: v.rateChangeLoanGbp,
    budgetEstimate,
    savedBalanceGbp: saved.mortgageBalanceGbp,
  });

  const derivedRateChangeRate = estimatesRateChangeRate({
    typedRatePct: v.rateChangeRatePct,
    loanToolRatePct: v.annualRatePct,
    budgetEstimate,
    savedRatePct: saved.mortgageRatePct,
  });

  const shown = housingRoomShown(activeHousingRoom);

  // A tax figure is on screen once the stamp duty estimate shows, so the zone's one notice leads
  // with the fixed "Unverified estimate" wording (R6, copy guide 7.3).
  const showsStampDuty = estimatesShowsStampDuty({
    fromEstimate: stampDutyFromEstimate,
    propertyPriceGbp: v.stampDutyPriceGbp,
    jurisdiction: v.propertyJurisdiction,
    allFirstTimeBuyersMainHome: v.allFirstTimeBuyersMainHome,
  });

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
          value={shown?.monthly ?? null}
          valueFormat={{ fractionDigits: 0 }}
        />

        <KpiStrip columns={3}>
          <KpiCard
            label="Take-home pay"
            value={shown?.takeHomeMonthly ?? null}
            valueFormat={{ fractionDigits: 0 }}
          />
          <KpiCard
            label="Essentials without housing"
            value={shown?.essentialsWithoutHousing ?? null}
            valueFormat={{ fractionDigits: 0 }}
          />
          <KpiCard
            label="Debt payments"
            value={shown?.debtCommitment ?? null}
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
