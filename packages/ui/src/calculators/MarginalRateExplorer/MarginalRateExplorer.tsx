import {
  marginalRateCurve,
  persistOnboardingSeed,
  SUPPORTED_UK_TAX_YEARS,
} from "@flump/finance-engine";
import type { UkIncomeScenario, UkStudentLoanPlanKey, UkTaxRegion } from "@flump/finance-engine";
import {
  floorAtZero,
  joinStudentLoanPlans,
  PAY_RISE_CURVE_MAX,
  PAY_RISE_CURVE_STEP,
  PAY_RISE_EXTRA_PENSION_START,
  PAY_RISE_LIMITS,
  parseStudentLoanPlans,
  payRiseChartThresholds,
  payRiseCurveScenario,
  payRiseExampleValues,
  payRiseScenario,
  payRiseTool,
} from "@flump/finance-engine/calculators";
import type { PayRisePensionMethod, PayRiseValues } from "@flump/finance-engine/calculators";
import { ArrowRight } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FC, ReactNode } from "react";
import { cx } from "../../../styled-system/css";
import { MarginalRateChart } from "../../patterns/MarginalRateChart/MarginalRateChart";
import { SimulatorSplitLayout } from "../../patterns/SimulatorSplitLayout/SimulatorSplitLayout";
import {
  asAtTaxYear,
  chartSummary,
  EXPLORER_COPY,
  liveTakeHomeMessage,
  STEPPED_ZONE_LABEL,
  STUDENT_LOAN_PLAN_LABELS,
  thresholdLabel,
} from "../../patterns/TakeHomeDeltaPanel/copy";
import { TakeHomeDeltaPanel } from "../../patterns/TakeHomeDeltaPanel/TakeHomeDeltaPanel";
import { Button } from "../../primitives/Button/Button";
import { Checkbox } from "../../primitives/Checkbox/Checkbox";
import { CollapsibleDrawer } from "../../primitives/CollapsibleDrawer/CollapsibleDrawer";
import { FormField } from "../../primitives/FormField/FormField";
import { Icon } from "../../primitives/Icon/Icon";
import { KpiCard } from "../../primitives/KpiCard/KpiCard";
import { LiveRegion } from "../../primitives/LiveRegion/LiveRegion";
import { formatMoney } from "../../primitives/Money/Money";
import { Select } from "../../primitives/Select/Select";
import { SliderField } from "../../primitives/SliderField/SliderField";
import { StatusBadge } from "../../primitives/StatusBadge/StatusBadge";
import { Switch } from "../../primitives/Switch/Switch";
import { ctaLabel } from "../ctaLabel";
import {
  explorerAction,
  explorerBadges,
  explorerCard,
  explorerContent,
  explorerControls,
  explorerCta,
  explorerDetails,
  explorerFieldset,
  explorerLegend,
  explorerOutcomeCaption,
  explorerOutcomes,
  explorerRoot,
} from "./MarginalRateExplorer.styles";

export type MarginalRateExplorerRegion = UkTaxRegion;
export type MarginalRateExplorerPensionMethod = PayRisePensionMethod;

/** Flat values, so the signed-in app can hold them in `useScenarioState`. */
export type MarginalRateExplorerValues = PayRiseValues;

/**
 * Example starting values. The tax year is worked out when this is called (not at module load), so
 * a server render and the browser agree on the day they render.
 */
/**
 * The pension amount's label. For relief at source the amount is what the person pays from
 * take-home and relief is added on top (owner decision, 19 November 2026), so the label says so.
 */
export function pensionAmountLabel(method: MarginalRateExplorerPensionMethod): string {
  return method === "relief-at-source"
    ? EXPLORER_COPY.pensionAmountReliefAtSource
    : EXPLORER_COPY.pensionAmount;
}

/** The engine's example starting values (`payRiseExampleValues`). */
export const getMarginalRateExplorerDefaults = (now?: Date): MarginalRateExplorerValues =>
  payRiseExampleValues(now);

export { parseStudentLoanPlans };

/** The engine scenario for a set of explorer values (extra pension excluded): `payRiseScenario`. */
export const explorerScenario = (v: MarginalRateExplorerValues): UkIncomeScenario =>
  payRiseScenario(v);

export interface MarginalRateExplorerProps {
  values: MarginalRateExplorerValues;
  onChange: <K extends keyof MarginalRateExplorerValues>(
    key: K,
    value: MarginalRateExplorerValues[K],
  ) => void;
  /**
   * Heading level for the chart and the panel titles. Defaults to h2 when `embedded` and h3
   * otherwise; pass it to override.
   */
  headingLevel?: "h2" | "h3" | "h4";
  /**
   * Inside a tool page that already shows the title and description. The explorer has no title
   * or intro of its own, so this only sets the section headings to h2 (page outline h1 > h2).
   */
  embedded?: boolean;
  /** Rendered directly under the headline result (the standalone tool's sign-up button). */
  cta?: ReactNode;
  /**
   * The date the current tax year is worked out from. Defaults to today; tests and stories pass a
   * date to show the fallback-rates banner.
   */
  now?: Date;
  /** Shows the panel's "Guidance, not advice" notice. Pass false inside a ScenarioZone, which has its own. */
  showNotice?: boolean;
  className?: string;
}

/** Controlled "next £1,000" explorer: what a pay rise leaves after tax, NI, student loan and the HICBC. */
export const MarginalRateExplorer: FC<MarginalRateExplorerProps> = ({
  values,
  onChange,
  headingLevel,
  embedded = false,
  cta,
  now,
  showNotice = true,
  className,
}) => {
  const sectionHeading = headingLevel ?? (embedded ? "h2" : "h3");
  const {
    grossPay,
    bonus,
    region,
    pensionMethod,
    pensionAmount,
    studentLoans,
    childBenefit,
    children,
    taxYear,
    extraPension,
  } = values;

  const nowTime = now?.getTime();
  // Refused, never carried forward: Scotland in a year with no Scottish rates has no estimate.
  // The figures are then worked out on the other UK bands; none of them is shown, the refusal
  // line is.
  const tool = useMemo(
    () => payRiseTool(values, nowTime === undefined ? undefined : new Date(nowTime)),
    [values, nowTime],
  );
  const { refusal, workedRegion, delta, pension, plansForYear, loanLeftOut } = tool;

  // The curve's shape does not depend on your own pay, so it is worked out (about 600 take-home
  // runs) only when another input changes, never while the gross pay or bonus sliders move.
  const curveScenario = useMemo(
    () =>
      payRiseCurveScenario(
        {
          grossPay: 0,
          bonus: 0,
          region: workedRegion,
          pensionMethod,
          pensionAmount,
          studentLoans,
          childBenefit,
          children,
          taxYear,
          extraPension: 0,
        },
        workedRegion,
      ),
    [workedRegion, pensionMethod, pensionAmount, studentLoans, childBenefit, children, taxYear],
  );
  const curve = useMemo(
    () =>
      marginalRateCurve(curveScenario, {
        from: 0,
        to: PAY_RISE_CURVE_MAX,
        step: PAY_RISE_CURVE_STEP,
      }),
    [curveScenario],
  );

  // Once opened, the extra pension slider stays mounted when dragged to £0 (so focus is kept). It
  // closes again when the value returns to 0 from outside, such as a scenario reset.
  const [pensionOpen, setPensionOpen] = useState(extraPension > 0);
  const zeroFromSlider = useRef(false);
  useEffect(() => {
    if (extraPension > 0) {
      setPensionOpen(true);
    } else if (!zeroFromSlider.current) {
      setPensionOpen(false);
    }
  }, [extraPension]);

  const selectedPlans = parseStudentLoanPlans(studentLoans);
  // A chosen plan with no published threshold for the year is left out, and the result says so
  // (`loanLeftOut`).
  const togglePlan = (plan: UkStudentLoanPlanKey, on: boolean) => {
    const next = new Set(selectedPlans);
    if (on) {
      next.add(plan);
    } else {
      next.delete(plan);
    }
    onChange("studentLoans", joinStudentLoanPlans(next));
  };

  const thresholds = useMemo(
    () =>
      payRiseChartThresholds(curve.thresholds).map((t) => ({
        gross: t.grossAt,
        label: thresholdLabel(t),
      })),
    [curve],
  );
  const points = useMemo(
    () => curve.points.map((p) => ({ gross: p.gross, ratePct: p.smoothedRatePct })),
    [curve],
  );
  const zones = useMemo(
    () => curve.steppedZones.map((z) => ({ from: z.from, to: z.to, label: STEPPED_ZONE_LABEL })),
    [curve],
  );

  const { yourGross, inRange, takeHomeDigits } = tool;
  // No figure is in the summary when your pay is on the chart: the cards show it.
  const summary = chartSummary(inRange, formatMoney(PAY_RISE_CURVE_MAX).text);
  const announcement = liveTakeHomeMessage(
    formatMoney(delta.deltaTakeHome, { fractionDigits: takeHomeDigits }).text,
  );
  const { unverified } = tool;

  const set = onChange;

  const controls = (
    <div className={explorerControls()}>
      <SliderField
        format="currency"
        label={EXPLORER_COPY.grossPay}
        max={PAY_RISE_LIMITS.grossPay.max}
        min={PAY_RISE_LIMITS.grossPay.min}
        step={PAY_RISE_LIMITS.grossPay.step}
        value={grossPay}
        onChange={(v) => set("grossPay", v)}
      />
      <SliderField
        format="currency"
        label={EXPLORER_COPY.bonus}
        max={PAY_RISE_LIMITS.bonus.max}
        min={PAY_RISE_LIMITS.bonus.min}
        step={PAY_RISE_LIMITS.bonus.step}
        value={bonus}
        onChange={(v) => set("bonus", v)}
      />
      {/* Named by its title, "Salary and deduction options"; the visible action text is left out. Holds every
          input past the first two (gross pay and bonus), including the extra pension, with the
          state in the parent. */}
      <CollapsibleDrawer
        closedLabel=""
        defaultOpen={extraPension > 0}
        openLabel=""
        title={EXPLORER_COPY.moreDetails}
      >
        <div className={explorerDetails()}>
          <FormField label={EXPLORER_COPY.region}>
            {(field) => (
              <Select
                aria-describedby={field.describedBy}
                id={field.id}
                options={[
                  {
                    value: "ENGLAND_NI_WALES",
                    label: EXPLORER_COPY.regionOptions.ENGLAND_NI_WALES,
                  },
                  { value: "SCOTLAND", label: EXPLORER_COPY.regionOptions.SCOTLAND },
                ]}
                value={region}
                onChange={(e) => set("region", e.target.value as MarginalRateExplorerRegion)}
              />
            )}
          </FormField>
          <FormField label={EXPLORER_COPY.pensionMethod}>
            {(field) => (
              <Select
                aria-describedby={field.describedBy}
                id={field.id}
                options={(
                  Object.keys(
                    EXPLORER_COPY.pensionMethodOptions,
                  ) as Array<MarginalRateExplorerPensionMethod>
                ).map((value) => ({ value, label: EXPLORER_COPY.pensionMethodOptions[value] }))}
                value={pensionMethod}
                onChange={(e) =>
                  set("pensionMethod", e.target.value as MarginalRateExplorerPensionMethod)
                }
              />
            )}
          </FormField>
          {pensionMethod !== "none" ? (
            <SliderField
              format="currency"
              label={pensionAmountLabel(pensionMethod)}
              max={PAY_RISE_LIMITS.pensionAmount.max}
              min={PAY_RISE_LIMITS.pensionAmount.min}
              step={PAY_RISE_LIMITS.pensionAmount.step}
              value={pensionAmount}
              onChange={(v) => set("pensionAmount", v)}
            />
          ) : null}

          <fieldset className={explorerFieldset()}>
            <legend className={explorerLegend()}>{EXPLORER_COPY.studentLoans}</legend>
            {plansForYear.map((plan) => (
              <Checkbox
                checked={selectedPlans.includes(plan)}
                key={plan}
                label={STUDENT_LOAN_PLAN_LABELS[plan]}
                onChange={(e) => togglePlan(plan, e.target.checked)}
              />
            ))}
          </fieldset>
          <Switch
            checked={childBenefit}
            label={EXPLORER_COPY.childBenefit}
            onChange={(e) => set("childBenefit", e.target.checked)}
          />
          {childBenefit ? (
            <SliderField
              label={EXPLORER_COPY.children}
              max={PAY_RISE_LIMITS.children.max}
              min={PAY_RISE_LIMITS.children.min}
              step={PAY_RISE_LIMITS.children.step}
              value={children}
              onChange={(v) => set("children", v)}
            />
          ) : null}
          <FormField label={EXPLORER_COPY.taxYear}>
            {(field) => (
              <Select
                aria-describedby={field.describedBy}
                id={field.id}
                options={[...SUPPORTED_UK_TAX_YEARS].reverse().map((y) => ({ value: y, label: y }))}
                value={tool.year}
                onChange={(e) => set("taxYear", e.target.value)}
              />
            )}
          </FormField>
          {pensionOpen || extraPension > 0 ? (
            <SliderField
              format="currency"
              label={EXPLORER_COPY.extraPension}
              max={PAY_RISE_LIMITS.extraPension.max}
              min={PAY_RISE_LIMITS.extraPension.min}
              step={PAY_RISE_LIMITS.extraPension.step}
              value={extraPension}
              onChange={(v) => {
                zeroFromSlider.current = v === 0;
                set("extraPension", v);
              }}
            />
          ) : (
            <Button
              className={explorerAction()}
              type="button"
              variant="secondary"
              onClick={() => {
                zeroFromSlider.current = false;
                setPensionOpen(true);
                if (extraPension === 0) {
                  set("extraPension", PAY_RISE_EXTRA_PENSION_START);
                }
              }}
            >
              {EXPLORER_COPY.modelPension}
            </Button>
          )}
        </div>
      </CollapsibleDrawer>
    </div>
  );

  const content = (
    <div className={explorerContent()}>
      {/* The tax year sits at the top of the results, in the same place as the tax trap tool. */}
      <div className={explorerBadges()}>
        <StatusBadge variant="neutral">{asAtTaxYear(delta.before.ratesYear)}</StatusBadge>
      </div>
      {/* Scenario outcome, not a saved figure, so a plain outcome card rather than a KpiStrip. The
          share deducted is the rest of the £1,000, so it is a caption, not a second card. */}
      <div className={explorerOutcomes()} data-density="compact" data-testid="explorer-outcomes">
        <KpiCard
          label={EXPLORER_COPY.kpiNextThousand}
          subtext={EXPLORER_COPY.kpiNextThousandSubtext}
          value={delta.deltaTakeHome}
          valueFormat={{ fractionDigits: takeHomeDigits }}
        />
      </div>
      {loanLeftOut ? (
        <p className={explorerOutcomeCaption()} data-testid="explorer-loan-left-out">
          {loanLeftOut}
        </p>
      ) : null}
      {cta}
      <MarginalRateChart
        headingLevel={sectionHeading}
        points={points}
        showSummary={!inRange}
        steppedZones={zones}
        summary={summary}
        thresholds={thresholds}
        title={EXPLORER_COPY.chartTitle}
        yourPay={inRange ? yourGross : undefined}
      />
      <TakeHomeDeltaPanel
        assumptions={pension ? pension.after.assumptions : delta.before.assumptions}
        calendarYear={tool.banner.calendarYear}
        collapseTable
        components={delta.components}
        deltaGross={delta.deltaGross}
        headingLevel={sectionHeading}
        isFallback={tool.banner.isFallback}
        kind={tool.banner.kind}
        isUnverifiedEstimate={unverified}
        pensionPreview={
          pension
            ? {
                contribution: extraPension,
                takeHomeChange: -pension.deltaTakeHome,
                reachesPension: pension.deltaPensionGross,
              }
            : undefined
        }
        ratesYear={delta.before.ratesYear}
        showNotice={showNotice}
        showTaxYearBadge={false}
        takeHome={delta.deltaTakeHome}
      />
      <LiveRegion debounceMs={1000} message={announcement} visuallyHidden />
    </div>
  );

  return (
    <div
      className={cx(explorerRoot(), className)}
      data-testid="marginal-rate-explorer"
      id="marginal-rate-explorer"
    >
      <SimulatorSplitLayout
        content={
          refusal ? (
            <div className={explorerContent()}>
              <div className={explorerBadges()}>
                <StatusBadge variant="neutral">{asAtTaxYear(tool.year)}</StatusBadge>
              </div>
              <p className={explorerOutcomeCaption()} data-testid="explorer-refusal">
                {refusal.notice}
              </p>
              {cta}
            </div>
          ) : (
            content
          )
        }
        contentLabel={EXPLORER_COPY.contentLabel}
        controls={controls}
        controlsLabel={EXPLORER_COPY.controlsLabel}
      />
    </div>
  );
};

/** What the sign-up button pre-fills: only the pay the visitor entered; nothing invented. */
export interface PayRiseSeedPayload {
  annualIncome: number;
  inferredModules: Array<string>;
  timestamp: number;
}

export const PAY_RISE_DEFAULT_CTA = "Continue to sign up";

export interface MarginalRateExplorerStandaloneProps {
  initialValues?: Partial<MarginalRateExplorerValues>;
  headingLevel?: "h2" | "h3" | "h4";
  /** Inside a tool page that already shows the title and description: section headings are h2. */
  embedded?: boolean;
  /**
   * Label of the sign-up button under the headline result. The button shows only when this or
   * `onSaveAndContinue` is passed, so a use without either (a dashboard) shows none.
   */
  ctaText?: string;
  onSaveAndContinue?: (payload: PayRiseSeedPayload) => void;
  /** When false, entered figures are not written to the onboarding seed in local storage. Default true. */
  persistSeed?: boolean;
  /** The date the current tax year is worked out from. Defaults to today. */
  now?: Date;
  className?: string;
}

/** Holds its own state, for signed-out pages. Nothing is saved anywhere unless the visitor signs up. */
export const MarginalRateExplorerStandalone: FC<MarginalRateExplorerStandaloneProps> = ({
  initialValues,
  headingLevel,
  embedded = false,
  ctaText,
  onSaveAndContinue,
  persistSeed = true,
  now,
  className,
}) => {
  const [values, setValues] = useState<MarginalRateExplorerValues>(() => ({
    ...getMarginalRateExplorerDefaults(now),
    ...initialValues,
  }));
  const onChange = useCallback<MarginalRateExplorerProps["onChange"]>((key, value) => {
    setValues((prev) => ({ ...prev, [key]: value }));
  }, []);

  const showCta = onSaveAndContinue !== undefined || ctaText !== undefined;
  const handleSave = () => {
    const payload: PayRiseSeedPayload = {
      annualIncome: floorAtZero(values.grossPay),
      inferredModules: ["tax", "pension"],
      timestamp: Date.now(),
    };
    if (persistSeed) {
      persistOnboardingSeed(payload);
    }
    if (onSaveAndContinue) {
      onSaveAndContinue(payload);
    } else if (typeof window !== "undefined") {
      window.location.href = "/signup";
    }
  };

  // The same outer card as the other calculators (only here: the signed-in take-home page renders
  // MarginalRateExplorer inside its own layout).
  return (
    <div className={cx(explorerCard(), className)} data-testid="pay-rise-tool">
      <MarginalRateExplorer
        cta={
          showCta ? (
            <Button className={explorerCta()} size="md" variant="primary" onClick={handleSave}>
              {ctaLabel(ctaText ?? PAY_RISE_DEFAULT_CTA)} <Icon icon={ArrowRight} size="sm" />
            </Button>
          ) : undefined
        }
        embedded={embedded}
        headingLevel={headingLevel}
        now={now}
        values={values}
        onChange={onChange}
      />
    </div>
  );
};

export default MarginalRateExplorer;
