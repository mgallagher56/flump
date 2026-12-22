import { ESTIMATES, SAVED, ZONE } from "@flump/copy/mortgageEstimates";
import {
  calculateBudgetLoanEstimate,
  estimatesBudgetLoanInput,
  estimatesDefaultMonthlyPayment,
  estimatesIncomeInput,
  estimatesShowsStampDuty,
  estimatesStampDutyFromTool,
  housingRoomShown,
  MORTGAGE_ESTIMATE_STANDALONE_NOTICE,
  mortgageEstimatesHousingRoom,
  mortgageEstimatesSavedScenario,
  stampDutyTaxAnswers,
} from "@flump/finance-engine/mortgage-estimates";
import type { MortgageEstimatesScenario } from "@flump/finance-engine/mortgage-estimates";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { Button } from "../../components/Button/Button";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { HeroFigure } from "../../components/HeroFigure/HeroFigure";
import { HousingRoomDetails } from "../../components/HousingRoomDetails/HousingRoomDetails";
import { KpiStrip } from "../../components/KpiStrip/KpiStrip";
import { MortgageEstimateTools } from "../../components/MortgageEstimateTools/MortgageEstimateTools";
import type {
  EstimateTool,
  EstimateToolValues,
} from "../../components/MortgageEstimateTools/MortgageEstimateTools";
import { ScenarioZone } from "../../components/ScenarioZone/ScenarioZone";
import { Screen } from "../../components/Screen/Screen";
import { StampDutyEstimate } from "../../components/StampDutyEstimate/StampDutyEstimate";
import { Text } from "../../components/Text/Text";
import { CHECK_IN } from "../../copy/checkIn";
import { useCheckInQueries } from "../../data/checkIn";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import { useMortgageEstimatesData } from "../../features/mortgage/useMortgageEstimatesData";
import type {
  MortgageEstimatesDataState,
  MortgageEstimatesPage,
} from "../../features/mortgage/useMortgageEstimatesData";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { NotSetUp } from "../NotSetUp/NotSetUp";
import { TermsRequired } from "../TermsRequired/TermsRequired";
import { createStyles } from "./MortgageEstimates.styles";

/** Under the stack header, which pads the top. */
const EDGES = ["right", "bottom", "left"] as const;

export interface MortgageEstimatesProps {
  onSignOut: () => void;
  marketingOrigin: string;
  /** Opens the Pay tab, where salary is saved (web's "Open Settings", ruling 3). */
  onOpenPay: () => void;
  /** Opens the Budget tab. */
  onOpenBudget: () => void;
  /** Opens Mortgage with its rate change tool open (web's `/app/mortgage?tool=rate-change`). */
  onOpenRateChange: () => void;
  /** Injected clock for tests. */
  now?: () => Date;
}

/**
 * Mortgage estimates (E12 S22, plan 9.10h): web's `/app/mortgage-estimates` for the same rows. The
 * saved figure ("Left each month before housing") with its strip of three and "Your details" sit
 * above; the tools sit in one `ScenarioZone` underneath. Every figure comes from the engine. The
 * switches, the tools and the stamp duty estimate change only what is on screen: nothing is stored
 * and nothing is sent.
 * Facts only: nothing says what a person can afford or should borrow.
 */
export function MortgageEstimates({
  onSignOut,
  marketingOrigin,
  onOpenPay,
  onOpenBudget,
  onOpenRateChange,
  now = () => new Date(),
}: MortgageEstimatesProps) {
  const data = useMortgageEstimatesData(now);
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
    return <NotSetUp edges={EDGES} />;
  }
  return (
    <Screen edges={EDGES} column="wide" testID="mortgage-estimates" onRefresh={refreshAll}>
      {/* The title is the header's page title; the description shows once, under it. */}
      <Text color="secondary">{ESTIMATES.description}</Text>
      <Body
        data={data}
        skeleton={skeleton}
        onOpenPay={onOpenPay}
        onOpenBudget={onOpenBudget}
        onOpenRateChange={onOpenRateChange}
        now={now}
      />
    </Screen>
  );
}

interface ReadyProps {
  onOpenPay: () => void;
  onOpenBudget: () => void;
  onOpenRateChange: () => void;
  now: () => Date;
}

function Body({
  data,
  skeleton,
  ...props
}: {
  data: Exclude<MortgageEstimatesDataState, { status: "notSetUp" }>;
  skeleton: boolean;
} & ReadyProps) {
  if (data.status === "error") {
    // Never an empty page for a failed read; out of step never blames the connection.
    return (
      <ErrorState
        heading={ESTIMATES.loadErrorHeading}
        body={
          data.problem === "outOfStep" ? CHECK_IN.loadErrorOutOfStepBody : CHECK_IN.loadErrorBody
        }
        retryLabel={CHECK_IN.tryAgain}
        testID="mortgage-estimates-error"
        retryTestID="mortgage-estimates-retry"
        onRetry={data.retry}
      />
    );
  }
  if (data.status === "loading") {
    return skeleton ? (
      <HeroFigure
        label={SAVED.hero}
        value={null}
        loading
        loadingLabel={ESTIMATES.loading}
        testID="mortgage-estimates-hero-loading"
      />
    ) : null;
  }
  return <Ready saved={data.saved} {...props} />;
}

/** Every value the zone holds: the two tools and the stamp duty section. */
type ZoneValues = EstimateToolValues &
  Pick<
    MortgageEstimatesScenario,
    "stampDutyPriceGbp" | "propertyJurisdiction" | "allFirstTimeBuyersMainHome"
  >;

/** Every value the zone holds, for "Reset to saved figures". */
const TOOL_KEYS = [
  "monthlyPaymentGbp",
  "annualRatePct",
  "termYears",
  "depositGbp",
  "buyingCostsGbp",
  "primaryAnnualIncomeGbp",
  "secondAnnualIncomeGbp",
  "lowMultiple",
  "highMultiple",
  "stampDutyPriceGbp",
  "propertyJurisdiction",
  "allFirstTimeBuyersMainHome",
] as const satisfies ReadonlyArray<keyof ZoneValues>;

/** Whether two zone figures are the same (web's `useScenarioState`: -0 and 0 are one figure). */
const same = (a: unknown, b: unknown) => Object.is(a === 0 ? 0 : a, b === 0 ? 0 : b);

function Ready({
  saved,
  onOpenPay,
  onOpenBudget,
  onOpenRateChange,
  now,
}: { saved: MortgageEstimatesPage } & ReadyProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  // On screen only, never stored (web's page holds them the same way).
  const [includeSavings, setIncludeSavings] = useState(false);
  const [includeOtherSpending, setIncludeOtherSpending] = useState(false);
  const [tool, setTool] = useState<EstimateTool>("from-payment");
  const [edits, setEdits] = useState<Partial<ZoneValues>>({});
  const [referenceDate] = useState(now);

  const room = useMemo(
    () => mortgageEstimatesHousingRoom(saved.figures, { includeSavings, includeOtherSpending }),
    [saved.figures, includeSavings, includeOtherSpending],
  );
  const shown = housingRoomShown(room);
  const defaultPayment = estimatesDefaultMonthlyPayment(room);
  // Where the zone starts: the figure above, the saved term and the saved salary (the engine's).
  const start = useMemo(
    () =>
      mortgageEstimatesSavedScenario({
        monthlyPaymentGbp: defaultPayment,
        termYears: saved.mortgageTermYears,
        salaryGbp: saved.salaryGbp,
        ratePct: saved.mortgageRatePct,
      }),
    [defaultPayment, saved.mortgageTermYears, saved.salaryGbp, saved.mortgageRatePct],
  );
  // Edited inputs stay; the rest follow where the zone starts, as web's `useScenarioState`.
  const values: ZoneValues = { ...start, ...edits };
  const isModified = TOOL_KEYS.some((key) => key in edits && !same(edits[key], start[key]));
  const change = <K extends keyof ZoneValues>(key: K, value: MortgageEstimatesScenario[K]) =>
    setEdits((was) => {
      if (same(value, start[key])) {
        const { [key]: _dropped, ...rest } = was;
        return rest;
      }
      return { ...was, [key]: value };
    });

  const est = useEstimates(values, tool);
  // Rate change lives on Mortgage, with the real loan (choice F): offered with a saved balance and
  // rate. The engine gives the balance as the amount owed, so a saved mortgage is above £0.
  const hasMortgage = (saved.mortgageBalanceGbp ?? 0) > 0 && (saved.mortgageRatePct ?? 0) > 0;

  return (
    <>
      <HeroFigure
        label={SAVED.hero}
        value={shown?.monthly ?? null}
        explain={SAVED.heroExplain}
        emptyPrompt={SAVED.heroEmptyPrompt}
        testID="mortgage-estimates-hero"
      />
      <KpiStrip
        items={[
          { key: "takeHome", label: SAVED.takeHome, value: shown?.takeHomeMonthly ?? null },
          {
            key: "essentials",
            label: SAVED.essentials,
            value: shown?.essentialsWithoutHousing ?? null,
          },
          { key: "debts", label: SAVED.debts, value: shown?.debtCommitment ?? null },
        ]}
        stackAll
        testID="mortgage-estimates-figures"
      />
      <HousingRoomDetails
        housingRoom={room}
        includeSavings={includeSavings}
        includeOtherSpending={includeOtherSpending}
        onIncludeSavingsChange={setIncludeSavings}
        onIncludeOtherSpendingChange={setIncludeOtherSpending}
        onOpenPay={onOpenPay}
        onOpenBudget={onOpenBudget}
      />
      <ScenarioZone
        title={ZONE.title}
        intro={ZONE.intro}
        isModified={isModified}
        onReset={() => setEdits({})}
        noticeLead={est.showsStampDuty ? ZONE.unverifiedLead : undefined}
        footer={
          <Text
            textStyle="body.sm"
            color="secondary"
            style={styles.standingNotice}
            testID="mortgage-estimates-standing-notice"
          >
            {MORTGAGE_ESTIMATE_STANDALONE_NOTICE}
          </Text>
        }
        testID="mortgage-estimates-zone"
      >
        <MortgageEstimateTools
          values={values}
          onChange={change}
          tool={tool}
          onToolChange={setTool}
          propertyTax={est.propertyTax}
          referenceDate={referenceDate}
        />
        {hasMortgage ? (
          <View testID="estimates-rate-change-link">
            <Button
              label={ESTIMATES.rateChangeLink}
              variant="link"
              size="sm"
              accessibilityRole="link"
              style={styles.rateChangeLink}
              testID="estimates-rate-change-link-button"
              onPress={onOpenRateChange}
            />
          </View>
        ) : null}
        <StampDutyEstimate
          propertyPriceGbp={values.stampDutyPriceGbp}
          jurisdiction={values.propertyJurisdiction}
          allFirstTimeBuyersMainHome={values.allFirstTimeBuyersMainHome}
          fromEstimate={est.stampDutyFromEstimate}
          onPropertyPriceChange={(value) => change("stampDutyPriceGbp", value)}
          onJurisdictionChange={(value) => change("propertyJurisdiction", value)}
          onAllFirstTimeBuyersMainHomeChange={(value) =>
            change("allFirstTimeBuyersMainHome", value)
          }
          testID="mortgage-estimates-stamp-duty"
        />
      </ScenarioZone>
    </>
  );
}

/**
 * What the zone's parts read from each other, as web's container: the tax answers the loan tools
 * take off the deposit, the price the stamp duty section uses, and whether a tax figure shows.
 * Every rule is the engine's.
 */
function useEstimates(values: ZoneValues, tool: EstimateTool) {
  const { propertyJurisdiction, allFirstTimeBuyersMainHome } = values;
  const { monthlyPaymentGbp, termYears, annualRatePct, depositGbp, buyingCostsGbp } = values;
  const { primaryAnnualIncomeGbp, secondAnnualIncomeGbp, lowMultiple, highMultiple } = values;
  // Memoised so the tools' own memos see a stable value.
  const propertyTax = useMemo(
    () =>
      stampDutyTaxAnswers({
        jurisdiction: propertyJurisdiction,
        allFirstTimeBuyersMainHome,
      }),
    [propertyJurisdiction, allFirstTimeBuyersMainHome],
  );
  const budgetInput = useMemo(
    () =>
      estimatesBudgetLoanInput({
        monthlyPaymentGbp,
        termYears,
        annualRatePct,
        depositGbp,
        buyingCostsGbp,
      }),
    [monthlyPaymentGbp, termYears, annualRatePct, depositGbp, buyingCostsGbp],
  );
  const budgetEstimate = useMemo(
    () => calculateBudgetLoanEstimate({ ...budgetInput, propertyTax }),
    [budgetInput, propertyTax],
  );
  const incomeInput = useMemo(
    () =>
      estimatesIncomeInput({
        primaryAnnualIncomeGbp,
        secondAnnualIncomeGbp,
        lowMultiple,
        highMultiple,
        depositGbp,
        buyingCostsGbp,
      }),
    [
      primaryAnnualIncomeGbp,
      secondAnnualIncomeGbp,
      lowMultiple,
      highMultiple,
      depositGbp,
      buyingCostsGbp,
    ],
  );
  const stampDutyFromEstimate = useMemo(
    () =>
      estimatesStampDutyFromTool({
        activeTool: tool,
        budgetInput,
        budgetEstimate,
        incomeInput,
        propertyTax,
      }),
    [tool, budgetInput, budgetEstimate, incomeInput, propertyTax],
  );
  const showsStampDuty = estimatesShowsStampDuty({
    fromEstimate: stampDutyFromEstimate,
    propertyPriceGbp: values.stampDutyPriceGbp,
    jurisdiction: propertyJurisdiction,
    allFirstTimeBuyersMainHome,
  });
  return { propertyTax, stampDutyFromEstimate, showsStampDuty };
}
