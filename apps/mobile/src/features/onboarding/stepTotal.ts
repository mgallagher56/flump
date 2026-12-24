/**
 * What a set-up step's answers come to, for the stub at the foot of its sheet: take-home pay on
 * Income, what is left over on Housing and the last step, net worth on Savings. Every figure is the
 * engine's (`deriveOnboardingSummary`); this only says which to show and how it is made up.
 */
import { LIVE_SUMMARY, SETUP_TOTAL } from "@flump/copy/onboarding";
import type { OnboardingSummary, OnboardingValues, StepId } from "@flump/finance-engine/onboarding";
import { formatWholePounds } from "../../components/Money/Money";

export interface TotalPart {
  readonly kind: "kept" | "tax" | "studentLoan" | "pension" | "home" | "other" | "owed";
  readonly label: string;
  readonly value: number;
  /** Whether the key says the amount: not where it repeats the total above it. */
  readonly shown: boolean;
}

export interface StepTotal {
  readonly label: string;
  /** Null while it is not known. */
  readonly value: number | null;
  /** Worked out by Flump rather than typed. */
  readonly estimated: boolean;
  /** The figure is the one typed, so there is nothing to break down. */
  readonly typed?: boolean;
  readonly parts: ReadonlyArray<TotalPart>;
  /** The parts are set side by side to compare, not added up. */
  readonly compared?: boolean;
  readonly notes: ReadonlyArray<string>;
  /** In the figure's place: the year's rates are not published. */
  readonly refusal: string | null;
}

const part = (
  kind: TotalPart["kind"],
  label: string,
  value: number,
  shown = true,
): Array<TotalPart> => (value > 0 ? [{ kind, label, value, shown }] : []);

/** Said on each step whose figure stands on the take-home while no tax region is chosen. */
const assumed = (values: OnboardingValues, summary: OnboardingSummary): Array<string> =>
  values.taxRegion === null && summary.hasIncome && !summary.takeHomeTyped
    ? [LIVE_SUMMARY.regionAssumption]
    : [];

function takeHomeTotal(values: OnboardingValues, summary: OnboardingSummary): StepTotal {
  const off = summary.monthlyDeductions;
  const refusal = summary.hasIncome ? summary.takeHomeRefusal : null;
  const known = summary.hasIncome && !refusal;
  return {
    label: SETUP_TOTAL.takeHome,
    value: known ? summary.monthlyTakeHome : null,
    estimated: !summary.takeHomeTyped,
    typed: summary.takeHomeTyped,
    refusal,
    parts:
      known && off
        ? [
            ...part("kept", SETUP_TOTAL.keep, summary.monthlyTakeHome, false),
            ...part("tax", SETUP_TOTAL.tax, off.tax),
            ...part("studentLoan", SETUP_TOTAL.studentLoan, off.studentLoan),
            ...part("pension", SETUP_TOTAL.pension, off.pension),
          ]
        : [],
    notes: known
      ? [...assumed(values, summary), ...(summary.takeHomeNote ? [summary.takeHomeNote] : [])]
      : [],
  };
}

/**
 * Whether any spending is known, a typed 0 included. Until it is, what is left over would be the
 * whole pay, as if nothing went out, so the pay itself is shown.
 */
const spendingGiven = (values: OnboardingValues): boolean =>
  values.monthlyHousingCost !== null || values.monthlyOtherOutgoings !== null;

function leftOverTotal(values: OnboardingValues, summary: OnboardingSummary): StepTotal {
  if (!spendingGiven(values)) {
    return takeHomeTotal(values, summary);
  }
  const { monthlyHousing, otherOutgoings, monthlyTakeHome } = summary;
  const left = summary.hasIncome ? summary.monthlySurplus : null;
  const short = left !== null && left < 0;
  const housing =
    values.housingStatus === "living_with_family"
      ? SETUP_TOTAL.household
      : values.housingStatus === "mortgage"
        ? SETUP_TOTAL.mortgage
        : SETUP_TOTAL.rent;
  return {
    label: short ? SETUP_TOTAL.short : SETUP_TOTAL.leftOver,
    value: left === null ? null : Math.abs(left),
    estimated: !summary.takeHomeTyped,
    refusal: summary.hasIncome ? summary.takeHomeRefusal : null,
    parts:
      left === null
        ? []
        : [
            ...part("home", housing, monthlyHousing),
            ...part("other", SETUP_TOTAL.other, otherOutgoings),
            ...part("kept", SETUP_TOTAL.left, left, false),
          ],
    notes:
      left === null
        ? []
        : [
            ...(short
              ? [
                  SETUP_TOTAL.shortLine(
                    formatWholePounds(monthlyTakeHome),
                    formatWholePounds(monthlyHousing + otherOutgoings),
                  ),
                ]
              : []),
            ...assumed(values, summary),
            ...(summary.takeHomeNote ? [summary.takeHomeNote] : []),
          ],
  };
}

function netWorthTotal(values: OnboardingValues, summary: OnboardingSummary): StepTotal {
  const owed = values.unsecuredDebt ?? 0;
  return {
    label: SETUP_TOTAL.netWorth,
    value: summary.hasNetWorthInputs ? summary.startingNetWorth : null,
    estimated: false,
    refusal: null,
    parts: [
      ...part("kept", SETUP_TOTAL.have, summary.startingNetWorth + owed),
      ...part("owed", SETUP_TOTAL.owe, owed),
    ],
    compared: true,
    notes: [
      ...(summary.homeEquity > 0
        ? [
            SETUP_TOTAL.homeCounted(
              formatWholePounds(summary.homeEquity),
              (values.mortgageBalance ?? 0) > 0 && values.housingStatus === "mortgage",
            ),
          ]
        : []),
      ...(values.housingStatus === "mortgage" &&
      (values.propertyValue ?? 0) > 0 &&
      values.mortgageBalance === null
        ? [SETUP_TOTAL.mortgageMissing]
        : []),
    ],
  };
}

export function stepTotal(
  step: StepId,
  values: OnboardingValues,
  summary: OnboardingSummary,
): StepTotal {
  if (step === "savings") {
    return netWorthTotal(values, summary);
  }
  return step === "income" ? takeHomeTotal(values, summary) : leftOverTotal(values, summary);
}
