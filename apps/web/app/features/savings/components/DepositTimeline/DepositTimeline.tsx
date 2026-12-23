import { DEPOSIT, depositOutcomeText as outcomeSentence, stillToSave } from "@flump/copy/savings";
import {
  defaultDepositTarget,
  depositOutcome,
  depositReachedBy,
  formatSavingsDuration as formatDuration,
  formatSavingsRate,
} from "@flump/finance-engine";
import {
  formatMonthYear,
  niceStep,
  ResultBlock,
  SimulatorSplitLayout,
  SliderField,
} from "@repo/ui";
import type { SliderBand } from "@repo/ui";
import type { FC } from "react";
import { timelineControls } from "./DepositTimeline.styles";

/** Scenario inputs only. Unknown values stay null (an empty field), never 0. */
// A type alias (not an interface) so it satisfies useScenarioState's record constraint.
export type DepositTimelineValues = {
  targetDeposit: number | null;
  monthlySaving: number | null;
  startingAmount: number | null;
};

export interface DepositTimelineProps {
  values: DepositTimelineValues;
  onChange: <K extends keyof DepositTimelineValues>(
    key: K,
    value: DepositTimelineValues[K],
  ) => void;
  /**
   * The saved figures the tool opened with. They set the slider ranges, so a range never moves
   * while an input is dragged. Defaults to the current values.
   */
  saved?: DepositTimelineValues;
  /** "Today", for the "Reached by" month. Defaults to now. */
  today?: Date;
  /**
   * The accounts' saved rate weighted by balance, as an AER in percent (the page's `seedRate`,
   * which also opens "Balance over time"); investment accounts count at the growth saved on them.
   * Null when no account has a rate: no interest is counted.
   */
  annualRate?: number | null;
}

/** The result card's info button: what the figure is and how it is worked out. */
const DEPOSIT_OUTCOME_EXPLAIN =
  "How long your savings could take to reach the target, starting from today's total and adding the monthly saving. Interest is added each month at your accounts' average rate.";

/** The note's assumption, beside the result (copy guide 4.4): the rate the estimate uses. */
const depositRateNote = (rate: number | null): string =>
  rate !== null && rate > 0
    ? `Includes interest at ${formatSavingsRate(rate)} a year.`
    : "No interest is included, as no account has a rate.";

/** A round slider top at least `value`, never below `floor`. */
const roundUp = (value: number, floor: number): number => {
  if (value <= floor) {
    return floor;
  }
  const step = niceStep(value / 4);
  return Math.ceil(value / step) * step;
};

/**
 * The savings sliders reach goals such as a house deposit while small amounts stay precise:
 * fine steps low down, bigger steps higher up. The typed box takes any pound up to the top.
 */
export const SAVINGS_TARGET_MAX = 500_000;
export const SAVINGS_TARGET_BANDS: ReadonlyArray<SliderBand> = [
  { upTo: 5000, step: 100 },
  { upTo: 20_000, step: 250 },
  { upTo: 100_000, step: 1000 },
  { upTo: SAVINGS_TARGET_MAX, step: 5000 },
];
/** Monthly saving: £25 steps to £2,000 (the old range, unchanged), then £100 steps. */
export const SAVINGS_MONTHLY_MAX = 10_000;
export const SAVINGS_MONTHLY_BANDS: ReadonlyArray<SliderBand> = [
  { upTo: 2000, step: 25 },
  { upTo: SAVINGS_MONTHLY_MAX, step: 100 },
];

/**
 * Slider ranges, so dragging never moves them: the fixed tops above, or twice a saved figure
 * when that is higher.
 */
export const depositRanges = (saved: DepositTimelineValues) => {
  const start = Math.max(0, saved.startingAmount ?? 0);
  const target = Math.max(0, saved.targetDeposit ?? defaultDepositTarget(start));
  const monthly = Math.max(0, saved.monthlySaving ?? 0);
  return {
    target: { max: roundUp(Math.max(target * 2, start * 2), SAVINGS_TARGET_MAX) },
    monthly: { max: roundUp(monthly * 2, SAVINGS_MONTHLY_MAX) },
  };
};

/** The time to the target, from the engine (E12 S12). */
const outcomeOf = depositOutcome;

/** The one outcome line for the current inputs (also the zone's announcement). */
export function depositOutcomeText(
  values: DepositTimelineValues,
  annualRate: number | null = null,
): string {
  return outcomeSentence(outcomeOf(values, annualRate));
}

/**
 * The month a target is met, `months` whole months after `today`, as a short date: "Sep 2027"
 * (three-letter months from `formatMonthYear`, copy guide 4.3).
 */
export const reachedByMonth = (today: Date, months: number): string => {
  const reached = depositReachedBy(
    { year: today.getFullYear(), month: today.getMonth() + 1 },
    months,
  );
  return formatMonthYear(new Date(reached.year, reached.month - 1, 1));
};

/**
 * How long a target takes at a monthly saving (E32, R2-8): two sliders like "How it could
 * grow", starting from the saved total (the zone says so), one result card with the time, one
 * supporting row and one sentence. The engine adds interest each month at the accounts' rate
 * (owner, 20 December 2026). Lives inside a ScenarioZone, so nothing here is saved.
 */
export const DepositTimeline: FC<DepositTimelineProps> = ({
  values,
  onChange,
  saved = values,
  today = new Date(),
  annualRate = null,
}) => {
  const ranges = depositRanges(saved);
  const outcome = outcomeOf(values, annualRate);

  return (
    <SimulatorSplitLayout
      controls={
        <div className={timelineControls()}>
          <SliderField
            format="currency"
            label={DEPOSIT.target}
            bands={SAVINGS_TARGET_BANDS}
            max={ranges.target.max}
            min={0}
            value={values.targetDeposit}
            onChange={(value) => onChange("targetDeposit", value)}
            onClear={() => onChange("targetDeposit", null)}
          />
          <SliderField
            format="currency"
            label={DEPOSIT.monthly}
            bands={SAVINGS_MONTHLY_BANDS}
            max={ranges.monthly.max}
            min={0}
            value={values.monthlySaving}
            onChange={(value) => onChange("monthlySaving", value)}
            onClear={() => onChange("monthlySaving", null)}
          />
        </div>
      }
      controlsSpan={4}
      content={
        // The zone's one result card (E17 5A): the time, the month it is reached as its one row
        // and what is still to save as its sentence. The target is the input beside it, so the
        // label does not repeat it.
        <ResultBlock
          emptyPrompt={
            <span data-testid="deposit-timeline-outcome" id="deposit-timeline-outcome">
              {depositOutcomeText(values, annualRate)}
            </span>
          }
          figure={
            outcome.kind === "months" ? (
              <span data-testid="deposit-timeline-outcome" id="deposit-timeline-outcome">
                {formatDuration(outcome.months)}
              </span>
            ) : null
          }
          explain={DEPOSIT_OUTCOME_EXPLAIN}
          hideLabel={outcome.kind !== "months"}
          id="deposit-timeline-result"
          label={DEPOSIT.outcomeLabelWithInterest}
          note={
            outcome.kind === "months"
              ? `${stillToSave(outcome.stillToSave)} ${depositRateNote(annualRate)}`
              : undefined
          }
          row={
            outcome.kind === "months"
              ? { label: DEPOSIT.reachedBy, value: reachedByMonth(today, outcome.months) }
              : undefined
          }
        />
      }
    />
  );
};
