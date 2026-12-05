import {
  estimatesDefaultMonthlyPayment,
  housingRoomShown,
  MORTGAGE_ESTIMATE_STANDALONE_NOTICE,
  mortgageEstimatesHousingRoom,
  mortgageEstimatesSavedScenario,
} from "@flump/finance-engine/mortgage-estimates";
import { useMemo, useState } from "react";
import { ErrorState } from "../../components/ErrorState";
import { HeroFigure } from "../../components/HeroFigure";
import { HousingRoomDetails } from "../../components/HousingRoomDetails";
import { KpiStrip } from "../../components/KpiStrip";
import { MortgageEstimateTools } from "../../components/MortgageEstimateTools";
import type {
  EstimateTool,
  EstimateToolValues,
} from "../../components/MortgageEstimateTools/MortgageEstimateTools";
import { ScenarioZone } from "../../components/ScenarioZone";
import { Screen } from "../../components/Screen";
import { Text } from "../../components/Text";
import { CHECK_IN } from "../../copy/checkIn";
import { ESTIMATES, SAVED, ZONE } from "../../copy/mortgageEstimates";
import { useCheckInQueries } from "../../data/checkIn";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import { useMortgageEstimatesData } from "../../features/mortgage/useMortgageEstimatesData";
import type {
  MortgageEstimatesDataState,
  MortgageEstimatesPage,
} from "../../features/mortgage/useMortgageEstimatesData";
import type { WebLink } from "../../navigation/shell";
import { useTheme } from "../../theme/ThemeProvider";
import { NotSetUp } from "../NotSetUp";
import { TermsRequired } from "../TermsRequired";
import { createStyles } from "./MortgageEstimates.styles";

/** Under the stack header, which pads the top. */
const EDGES = ["right", "bottom", "left"] as const;

export interface MortgageEstimatesProps {
  onSignOut: () => void;
  marketingOrigin: string;
  /** The website's set-up, for a person who has not finished it. */
  links: { setUp: WebLink };
  /** Opens the Pay tab, where salary is saved (web's "Open Settings", ruling 3). */
  onOpenPay: () => void;
  /** Opens the Budget tab. */
  onOpenBudget: () => void;
  /** Injected clock for tests. */
  now?: () => Date;
}

/**
 * Mortgage estimates (E12 S22, plan 9.10h): web's `/app/mortgage-estimates` for the same rows. The
 * saved figure ("Left each month before housing") with its strip of three and "Your details" sit
 * above; the tools sit in one `ScenarioZone` underneath. Every figure comes from the engine. The
 * switches and the tools change only what is on screen: nothing is stored and nothing is sent.
 * Facts only: nothing says what a person can afford or should borrow.
 */
export function MortgageEstimates({
  onSignOut,
  marketingOrigin,
  links,
  onOpenPay,
  onOpenBudget,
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
    return <NotSetUp setUp={links.setUp} edges={EDGES} />;
  }
  return (
    <Screen edges={EDGES} testID="mortgage-estimates" onRefresh={refreshAll}>
      {/* The title is the header's page title; the description shows once, under it. */}
      <Text color="secondary">{ESTIMATES.description}</Text>
      <Body
        data={data}
        skeleton={skeleton}
        onOpenPay={onOpenPay}
        onOpenBudget={onOpenBudget}
        now={now}
      />
    </Screen>
  );
}

interface ReadyProps {
  onOpenPay: () => void;
  onOpenBudget: () => void;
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

/** Every value the two tools hold, for "Reset to saved figures". */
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
] as const satisfies ReadonlyArray<keyof EstimateToolValues>;

/** Whether two zone figures are the same (web's `useScenarioState`: -0 and 0 are one figure). */
const same = (a: unknown, b: unknown) => Object.is(a === 0 ? 0 : a, b === 0 ? 0 : b);

function Ready({
  saved,
  onOpenPay,
  onOpenBudget,
  now,
}: { saved: MortgageEstimatesPage } & ReadyProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  // On screen only, never stored (web's page holds them the same way).
  const [includeSavings, setIncludeSavings] = useState(false);
  const [includeOtherSpending, setIncludeOtherSpending] = useState(false);
  const [tool, setTool] = useState<EstimateTool>("from-payment");
  const [edits, setEdits] = useState<Partial<EstimateToolValues>>({});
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
      }),
    [defaultPayment, saved.mortgageTermYears, saved.salaryGbp],
  );
  // Edited inputs stay; the rest follow where the zone starts, as web's `useScenarioState`.
  const values: EstimateToolValues = { ...start, ...edits };
  const isModified = TOOL_KEYS.some((key) => key in edits && !same(edits[key], start[key]));
  const change = <K extends keyof EstimateToolValues>(key: K, value: EstimateToolValues[K]) =>
    setEdits((was) => {
      if (same(value, start[key])) {
        const { [key]: _dropped, ...rest } = was;
        return rest;
      }
      return { ...was, [key]: value };
    });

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
        isModified={isModified}
        onReset={() => setEdits({})}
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
          referenceDate={referenceDate}
        />
      </ScenarioZone>
    </>
  );
}
