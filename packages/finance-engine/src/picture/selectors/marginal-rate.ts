import type { UkTaxYear } from "../../types.js";
import { scenarioWithPublishedRates } from "../../uk-take-home.js";
import { getUkIncomeThresholds } from "../../uk-tax-thresholds.js";
import type { UkIncomeThreshold, UkThresholdKind } from "../../uk-tax-thresholds.js";
import { getUkTaxYearRules } from "../../uk-tax-year.js";
import type { UkStudentLoanPlanKey } from "../../uk-tax-year.js";
import { whatIfGrossChange } from "../../uk-what-if.js";
import { figureKnown, figureRefused, figureUnknown } from "../figure.js";
import type { Figure } from "../figure.js";
import type { ProfileFacts } from "../input.js";
import { incomeScenarioFromFacts } from "./income-scenario.js";
import { ASSUMED_REGION_NOTE } from "./take-home.js";

export { incomeScenarioFromFacts };

/** The next pay threshold above someone's gross pay. */
export interface NextIncomeThreshold {
  kind: UkThresholdKind;
  /** Set for student loan thresholds. */
  plan?: UkStudentLoanPlanKey;
  /** Set for band thresholds: the band that starts here. */
  band?: { name: string; rate: number };
  /** Gross pay at which it is crossed. */
  grossAt: number;
  /** grossAt minus current gross pay. */
  distance: number;
}

export interface MarginalRate {
  /** Share of the next £1,000 of gross pay that is deducted (tax, NI, student loan, charge, pension). */
  nextThousandDeductedPct: number;
  /** Take-home from the next £1,000 of gross pay. */
  takeHomeFromNextThousand: number;
  grossPay: number;
  /** Tax year whose rates were used. */
  ratesYear: UkTaxYear;
  isFallback: boolean;
  isUnverifiedEstimate: boolean;
  /** null when no threshold lies above current pay below the engine's search cap. */
  nextThreshold: NextIncomeThreshold | null;
}

export interface SelectMarginalRateOptions {
  taxYear?: UkTaxYear;
  now?: Date;
  overrides?: Partial<ProfileFacts>;
}

const NEXT = 1000;

/**
 * E31: the Personal Allowance taper is only surfaced when adjusted net income is within this much
 * below the taper start, up to the taper end (£90,000 to £125,140 in 2026/27).
 */
export const TAPER_SURFACE_WINDOW = 10_000;
const TAPER_KINDS: ReadonlySet<UkThresholdKind> = new Set<UkThresholdKind>([
  "taperStart",
  "taperEnd",
]);
/** The first threshold above `grossPay`, from the engine's thresholds map. */
export function nextThresholdAbove(
  thresholds: ReadonlyArray<UkIncomeThreshold>,
  grossPay: number,
): NextIncomeThreshold | null {
  let best: UkIncomeThreshold | null = null;
  // best.grossAt, kept as a number: set together with best, so null exactly when best is.
  let bestAt: number | null = null;
  for (const t of thresholds) {
    // Under 50p away rounds to "£0 above your pay", so the next one is shown instead.
    if (t.grossAt === null || t.grossAt < grossPay + 0.5) {
      continue;
    }
    if (bestAt === null || bestAt > t.grossAt) {
      best = t;
      bestAt = t.grossAt;
    }
  }
  if (!best || best.grossAt === null) {
    return null;
  }
  return {
    kind: best.kind,
    ...(best.plan ? { plan: best.plan } : {}),
    ...(best.band ? { band: best.band } : {}),
    grossAt: best.grossAt,
    distance: Math.round((best.grossAt - grossPay) * 100) / 100,
  };
}

/**
 * The share of the next £1,000 of pay that is deducted, and the next threshold above current pay,
 * for saved profile facts. Unknown (naming the missing facts) rather than guessed.
 */
export function selectMarginalRate(
  facts: ProfileFacts,
  opts: SelectMarginalRateOptions = {},
): Figure<MarginalRate> {
  const f: ProfileFacts = { ...facts, ...opts.overrides };
  const built = incomeScenarioFromFacts(f, { taxYear: opts.taxYear });
  if (built.missing.length > 0) {
    return figureUnknown(built.missing, "not-set");
  }

  // Refused, never carried forward: no Scottish rates for the year means no figure; a loan plan
  // with no published threshold is left out, and the figure says so (scenarioWithPublishedRates).
  const checked = scenarioWithPublishedRates(built.scenario, { now: opts.now });
  if (checked.status === "refused") {
    return figureRefused(checked.refusal);
  }
  const scenario = checked.scenario;
  const refusalNotes = checked.notes;

  const next = whatIfGrossChange(scenario, NEXT, { now: opts.now });
  const { before } = next;
  const rules = getUkTaxYearRules(before.ratesYear);
  const thresholds = getUkIncomeThresholds(rules, { ...scenario, taxYear: before.ratesYear });
  const ani = before.adjustedNetIncome;
  const taperInView =
    ani >= rules.ewni.personalAllowanceTaperStart - TAPER_SURFACE_WINDOW && ani <= rules.taperEnd;
  const notes = [
    ...(before.assumptions.some((a) => a.code === "regionAssumed") ? [ASSUMED_REGION_NOTE] : []),
    ...refusalNotes,
  ];
  const assumptions = notes.length > 0 ? notes : undefined;

  return figureKnown<MarginalRate>(
    {
      nextThousandDeductedPct: next.effectiveMarginalRatePct,
      takeHomeFromNextThousand: next.deltaTakeHome,
      grossPay: before.grossPay,
      ratesYear: before.ratesYear,
      isFallback: before.isFallback,
      isUnverifiedEstimate: before.isUnverifiedEstimate || next.after.isUnverifiedEstimate,
      nextThreshold: nextThresholdAbove(
        taperInView ? thresholds : thresholds.filter((t) => !TAPER_KINDS.has(t.kind)),
        before.grossPay,
      ),
    },
    assumptions ? "assumption" : "derived",
    assumptions,
  );
}
