import { persistOnboardingSeed } from "@flump/finance-engine";
import type { OnboardingSeedPayload } from "@flump/finance-engine";
import {
  floorAtZero,
  MORTGAGE_ISA_EXAMPLE,
  MORTGAGE_ISA_LIMITS,
  mortgageTermYears,
  mortgageVsIsaTool,
} from "@flump/finance-engine/calculators";
import { formatDuration } from "@flump/format";
import { ArrowRight } from "lucide-react";
import type { FC } from "react";
import { useMemo, useState } from "react";
import { ProjectionNotice } from "../../patterns/ProjectionNotice/ProjectionNotice";
import { SimulatorSplitLayout } from "../../patterns/SimulatorSplitLayout/SimulatorSplitLayout";
import { Button } from "../../primitives/Button/Button";
import { CollapsibleDrawer } from "../../primitives/CollapsibleDrawer/CollapsibleDrawer";
import { Icon } from "../../primitives/Icon/Icon";
import { KpiCard } from "../../primitives/KpiCard/KpiCard";
import { LiveRegion } from "../../primitives/LiveRegion/LiveRegion";
import { formatMoney, Money } from "../../primitives/Money/Money";
import { SliderField } from "../../primitives/SliderField/SliderField";
import { ctaLabel } from "../ctaLabel";
import {
  mortgageIsaContent,
  mortgageIsaControls,
  mortgageIsaCta,
  mortgageIsaDrawerBody,
  mortgageIsaExplainer,
  mortgageIsaGroup,
  mortgageIsaGroupLegend,
  mortgageIsaHeader,
  mortgageIsaIntro,
  mortgageIsaOutcomes,
  mortgageIsaRoot,
  mortgageIsaTitle,
} from "./MortgageVsIsaCalculator.styles";

/** Every user-facing string, in one place (COPY-AUDIT, PR 10, mortgage vs ISA rows). */
export const MORTGAGE_ISA_COPY = {
  title: "Mortgage overpayment or ISA",
  intro: "Compare the interest saved by overpaying with what the same money might earn in an ISA.",
  balance: "Mortgage balance",
  rate: "Mortgage interest rate",
  extra: "Extra money a month",
  moreOptions: "Mortgage term and ISA growth",
  isaGrowth: "Assumed ISA growth a year",
  term: "Years left on the mortgage",
  /** Headline label: one fixed label in every case, so neither option reads as the winner. */
  kpiDifference: "Estimated difference between interest saved and ISA growth",
  kpiDifferenceSubtext:
    "The same amount each month is either overpaid or paid into an ISA over the years left. ISA growth is not fixed and can be negative.",
  kpiInterestSaved: "Overpaying: estimated interest saved",
  kpiInterestSavedSubtext: "Paid off sooner, if the rate stays the same.",
  kpiInterestSavedNoBalance: "No mortgage balance entered.",
  kpiInterestSavedNoExtra: "No overpayment entered.",
  kpiIsaGrowth: "ISA: estimated growth",
  kpiIsaGrowthSubtext: "On top of the money paid in, at the growth rate you entered.",
  explainerTitle: "How this is worked out",
  /** "Overpaying pays the mortgage off 5 years 4 months sooner, if the rate stays the same." */
  explainerSooner: (sooner: string) =>
    `Overpaying pays the mortgage off ${sooner} sooner, if the rate stays the same.`,
  explainer:
    "Both are compared over the years left that you set. This does not count investing the mortgage payment once the mortgage is paid off early, charges, or early repayment limits on your mortgage.",
  controlsLabel: "Mortgage and ISA details",
  contentLabel: "Estimated interest saved and ISA growth",
  /** Short form (owner, 20 December 2026): the two labelled groups under the shared amount. */
  mortgageGroup: "Mortgage details",
  isaGroup: "ISA details",
} as const;

export const MORTGAGE_ISA_DEFAULT_CTA = "Continue to sign up";

const money = (n: number) => formatMoney(n).text;

/** Spoken after inputs settle (COPY-AUDIT row for the live region). */
export const mortgageIsaAnnouncement = (interestSaved: string, isaGrowth: string) =>
  `Illustration: overpaying would save an estimated ${interestSaved} in interest. The ISA would grow by an estimated ${isaGrowth}.`;

/** What the button pre-fills for sign-up (shape unchanged from earlier versions). */
export type MortgageVsIsaSeedPayload = OnboardingSeedPayload & {
  annualIncome: number;
  monthlyContribution: number;
  mortgageBalance: number;
};

export interface MortgageVsIsaCalculatorProps {
  onSaveAndContinue?: (payload: MortgageVsIsaSeedPayload) => void;
  ctaText?: string | null;
  /** When false, entered figures are not written to the onboarding seed in local storage. Default true. */
  persistSeed?: boolean;
  /** Starting values (examples, not anyone's saved figures). */
  initialBalance?: number;
  initialRate?: number;
  initialExtra?: number;
  initialIsaGrowth?: number;
  initialTermYears?: number;
  /** Inside a tool page that already shows the title and description: hide this calculator's own title and intro. */
  embedded?: boolean;
  /**
   * The short form for a marketing page (E42 section 4.4): no title, intro or button, and the seed
   * is never written. "Extra money a month" comes first as the shared amount, then every slider
   * shows in two labelled groups, "Mortgage details" (balance, rate, years left) and "ISA details"
   * (assumed growth), with no drawer (owner, 20 December 2026). The figures read interest saved,
   * ISA growth, then the difference. Default false.
   */
  shortForm?: boolean;
}

/**
 * Signed-out tool: the interest a monthly overpayment would save next to what the same money
 * might grow to in an ISA. Neither is presented as the better choice. Every figure comes from the
 * engine's `mortgageVsIsaTool`, which also holds the limits, examples, clamps and caption choice;
 * this component formats the results.
 */
export const MortgageVsIsaCalculator: FC<MortgageVsIsaCalculatorProps> = ({
  onSaveAndContinue,
  ctaText = MORTGAGE_ISA_DEFAULT_CTA,
  persistSeed = true,
  initialBalance = MORTGAGE_ISA_EXAMPLE.balance,
  initialRate = MORTGAGE_ISA_EXAMPLE.rate,
  initialExtra = MORTGAGE_ISA_EXAMPLE.extra,
  initialIsaGrowth = MORTGAGE_ISA_EXAMPLE.isaGrowth,
  initialTermYears = MORTGAGE_ISA_EXAMPLE.termYears,
  embedded = false,
  shortForm = false,
}) => {
  // Held at 0 so a negative entry never reaches the engine.
  const [balance, setBalance] = useState(floorAtZero(initialBalance));
  const [rate, setRate] = useState(floorAtZero(initialRate));
  const [extra, setExtra] = useState(floorAtZero(initialExtra));
  const [isaGrowth, setIsaGrowth] = useState(floorAtZero(initialIsaGrowth));
  const [termYears, setTermYears] = useState(mortgageTermYears(initialTermYears));

  const tool = useMemo(
    () => mortgageVsIsaTool({ balance, rate, termYears, extra, isaGrowth }),
    [balance, rate, termYears, extra, isaGrowth],
  );
  const { result } = tool;

  const announcement = mortgageIsaAnnouncement(
    money(result.interestSaved),
    money(result.isaGrowth),
  );

  const handleSave = () => {
    const payload: MortgageVsIsaSeedPayload = {
      annualIncome: 75_000,
      monthlyContribution: extra,
      mortgageBalance: balance,
      inferredModules: ["mortgage", "accounts", "forecast"],
      timestamp: Date.now(),
    };
    if (persistSeed && !shortForm) {
      persistOnboardingSeed(payload);
    }
    if (onSaveAndContinue) {
      onSaveAndContinue(payload);
    } else if (typeof window !== "undefined") {
      window.location.href = "/signup";
    }
  };

  const balanceSlider = (
    <SliderField
      format="currency"
      label={MORTGAGE_ISA_COPY.balance}
      max={MORTGAGE_ISA_LIMITS.balance.max}
      min={MORTGAGE_ISA_LIMITS.balance.min}
      step={MORTGAGE_ISA_LIMITS.balance.step}
      value={balance}
      onChange={(v) => setBalance(floorAtZero(v))}
    />
  );
  const rateSlider = (
    <SliderField
      format="percent"
      fractionDigits={2}
      label={MORTGAGE_ISA_COPY.rate}
      max={MORTGAGE_ISA_LIMITS.rate.max}
      min={MORTGAGE_ISA_LIMITS.rate.min}
      step={MORTGAGE_ISA_LIMITS.rate.step}
      value={rate}
      onChange={(v) => setRate(floorAtZero(v))}
    />
  );
  const extraSlider = (
    <SliderField
      format="currency"
      label={MORTGAGE_ISA_COPY.extra}
      max={MORTGAGE_ISA_LIMITS.extra.max}
      min={MORTGAGE_ISA_LIMITS.extra.min}
      step={MORTGAGE_ISA_LIMITS.extra.step}
      value={extra}
      onChange={(v) => setExtra(floorAtZero(v))}
    />
  );
  const isaGrowthSlider = (
    <SliderField
      format="percent"
      fractionDigits={2}
      label={MORTGAGE_ISA_COPY.isaGrowth}
      max={MORTGAGE_ISA_LIMITS.isaGrowth.max}
      min={MORTGAGE_ISA_LIMITS.isaGrowth.min}
      step={MORTGAGE_ISA_LIMITS.isaGrowth.step}
      value={isaGrowth}
      onChange={(v) => setIsaGrowth(floorAtZero(v))}
    />
  );
  const termSlider = (
    <SliderField
      label={MORTGAGE_ISA_COPY.term}
      max={MORTGAGE_ISA_LIMITS.termYears.max}
      min={MORTGAGE_ISA_LIMITS.termYears.min}
      step={MORTGAGE_ISA_LIMITS.termYears.step}
      value={termYears}
      onChange={(v) => setTermYears(mortgageTermYears(v))}
    />
  );

  // Short form: the shared amount, then the two labelled groups, every slider in view.
  const controls = shortForm ? (
    <div className={mortgageIsaControls()}>
      {extraSlider}
      <fieldset className={mortgageIsaGroup()}>
        <legend className={mortgageIsaGroupLegend()}>{MORTGAGE_ISA_COPY.mortgageGroup}</legend>
        {balanceSlider}
        {rateSlider}
        {termSlider}
      </fieldset>
      <fieldset className={mortgageIsaGroup()}>
        <legend className={mortgageIsaGroupLegend()}>{MORTGAGE_ISA_COPY.isaGroup}</legend>
        {isaGrowthSlider}
      </fieldset>
    </div>
  ) : (
    <div className={mortgageIsaControls()}>
      {balanceSlider}
      {rateSlider}
      {extraSlider}
      <CollapsibleDrawer closedLabel="" openLabel="" title={MORTGAGE_ISA_COPY.moreOptions}>
        <div className={mortgageIsaDrawerBody()}>
          {isaGrowthSlider}
          {termSlider}
        </div>
      </CollapsibleDrawer>
    </div>
  );

  const differenceCard = (
    <KpiCard
      label={MORTGAGE_ISA_COPY.kpiDifference}
      subtext={MORTGAGE_ISA_COPY.kpiDifferenceSubtext}
      value={tool.difference}
    />
  );

  const content = (
    <div className={mortgageIsaContent()}>
      {/* Illustration outcomes, not saved figures. The headline is the difference between the
          two; the two options then sit side by side in the same neutral style. */}
      <div
        className={mortgageIsaOutcomes({ shortForm })}
        data-density="compact"
        data-testid="mortgage-isa-outcomes"
      >
        {shortForm ? null : differenceCard}
        <KpiCard
          label={MORTGAGE_ISA_COPY.kpiInterestSaved}
          subtext={
            tool.interestCaption === "noBalance"
              ? MORTGAGE_ISA_COPY.kpiInterestSavedNoBalance
              : tool.interestCaption === "noExtra"
                ? MORTGAGE_ISA_COPY.kpiInterestSavedNoExtra
                : MORTGAGE_ISA_COPY.kpiInterestSavedSubtext
          }
          value={<Money size="lg" value={result.interestSaved} />}
        />
        <KpiCard
          label={MORTGAGE_ISA_COPY.kpiIsaGrowth}
          subtext={MORTGAGE_ISA_COPY.kpiIsaGrowthSubtext}
          value={<Money size="lg" value={result.isaGrowth} />}
        />
        {/* Short form: the two estimates first, then the difference between them (E42 4.4). */}
        {shortForm ? differenceCard : null}
      </div>

      {shortForm || ctaText === null ? null : (
        <Button className={mortgageIsaCta()} size="md" variant="primary" onClick={handleSave}>
          {ctaLabel(ctaText)} <Icon icon={ArrowRight} size="sm" />
        </Button>
      )}

      {/* Closed by default so the first view keeps to the headline and two figures (P1). */}
      <CollapsibleDrawer title={MORTGAGE_ISA_COPY.explainerTitle} variant="quiet">
        <div className={mortgageIsaExplainer()}>
          <p>
            {tool.showSooner
              ? `${MORTGAGE_ISA_COPY.explainerSooner(formatDuration(result.monthsShaved))} `
              : null}
            {MORTGAGE_ISA_COPY.explainer}
          </p>
        </div>
      </CollapsibleDrawer>

      <ProjectionNotice />
      <LiveRegion debounceMs={1000} message={announcement} visuallyHidden />
    </div>
  );

  return (
    <div className={mortgageIsaRoot()} data-testid="mortgage-vs-isa-tool">
      {embedded || shortForm ? null : (
        <div className={mortgageIsaHeader()}>
          <h2 className={mortgageIsaTitle()}>{MORTGAGE_ISA_COPY.title}</h2>
          <p className={mortgageIsaIntro()}>{MORTGAGE_ISA_COPY.intro}</p>
        </div>
      )}

      <SimulatorSplitLayout
        content={content}
        contentLabel={MORTGAGE_ISA_COPY.contentLabel}
        controls={controls}
        controlsLabel={MORTGAGE_ISA_COPY.controlsLabel}
      />
    </div>
  );
};

export default MortgageVsIsaCalculator;
