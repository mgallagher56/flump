import { useCallback, useState } from "react";
import { INITIAL_VALUES, OPTIONAL_STEPS, ownsHome, REVIEW_STEP, STEP_IDS } from "./types";
import type { HousingStatus, OnboardingValues, StepId } from "./types";

/** How the user last left a step: with Next ("complete") or with "Skip this step" ("skipped"). */
export type StepOutcome = "complete" | "skipped";

export function useOnboardingForm(initial: OnboardingValues = INITIAL_VALUES) {
  const [values, setValues] = useState<OnboardingValues>(initial);
  const [step, setStep] = useState<number>(1);
  const [outcomes, setOutcomes] = useState<Partial<Record<StepId, StepOutcome>>>({});
  /**
   * Set when the review sends the user back to fill in what Finish needs, so the income step can
   * mark the missing fields. Any other move clears it.
   */
  const [showMissing, setShowMissing] = useState(false);
  /**
   * True once the person (or seeded data) set how they earn. The field always holds a value, so
   * "Save and exit" uses this to avoid overwriting a saved answer with the default.
   */
  const [employmentAnswered, setEmploymentAnswered] = useState(false);

  const update = useCallback((patch: Partial<OnboardingValues>) => {
    if ("employmentType" in patch) {
      setEmploymentAnswered(true);
    }
    setValues((current) => ({ ...current, ...patch }));
  }, []);

  const setHousingStatus = useCallback((housingStatus: HousingStatus) => {
    setValues((current) => ({
      ...current,
      housingStatus,
      // A new answer starts with no amount, so rent never carries over into a mortgage payment.
      monthlyHousingCost:
        current.housingStatus === housingStatus ? current.monthlyHousingCost : null,
      // Only a mortgage has a balance; only a home the person owns has a value to give.
      mortgageBalance: housingStatus === "mortgage" ? current.mortgageBalance : null,
      propertyValue: ownsHome(housingStatus) ? current.propertyValue : null,
    }));
  }, []);

  const markAndAdvance = useCallback((stepNumber: number, outcome: StepOutcome) => {
    const id = STEP_IDS[stepNumber - 1];
    if (id && id !== "review") {
      setOutcomes((current) => ({ ...current, [id]: outcome }));
    }
    setShowMissing(false);
    setStep(Math.min(stepNumber + 1, REVIEW_STEP));
  }, []);

  const goTo = useCallback((next: number) => {
    setShowMissing(false);
    setStep(Math.min(Math.max(next, 1), REVIEW_STEP));
  }, []);

  /** From the review: back to the first step with the fields Finish needs marked as missing. */
  const goToMissing = useCallback(() => {
    setShowMissing(true);
    setStep(1);
  }, []);

  /** Next on an optional step with nothing entered counts as skipped, as the review then says. */
  const next = useCallback(() => {
    const id = STEP_IDS[step - 1];
    const empty = id !== undefined && OPTIONAL_STEPS.has(id) && !stepHasEntries(id, values);
    markAndAdvance(step, empty ? "skipped" : "complete");
  }, [markAndAdvance, step, values]);
  const back = useCallback(() => {
    setShowMissing(false);
    setStep((s) => Math.max(s - 1, 1));
  }, []);

  /**
   * "Skip this step": moves on and keeps whatever was entered; nothing is cleared. A step with
   * something entered is marked complete, so the stepper never says "Skipped" beside answers the
   * review then lists.
   */
  const skip = useCallback(
    (stepNumber: number) =>
      markAndAdvance(
        stepNumber,
        stepHasEntries(STEP_IDS[stepNumber - 1], values) ? "complete" : "skipped",
      ),
    [markAndAdvance, values],
  );

  return {
    values,
    update,
    setValues,
    setHousingStatus,
    employmentAnswered,
    step,
    outcomes,
    showMissing,
    goTo,
    goToMissing,
    next,
    back,
    skip,
  };
}

/**
 * Stepper overrides from what the user actually did, so a skipped or never-visited step is never
 * shown as complete. Steps after the current one with no outcome keep the Stepper default.
 */
export function stepperStates(
  outcomes: Partial<Record<StepId, StepOutcome>>,
  current: number,
): Partial<Record<StepId, StepOutcome>> {
  const states: Partial<Record<StepId, StepOutcome>> = {};
  for (const [index, id] of STEP_IDS.entries()) {
    if (index + 1 === current) {
      continue;
    }
    const outcome = outcomes[id];
    if (outcome) {
      states[id] = outcome;
    } else if (index + 1 < current) {
      states[id] = "skipped";
    }
  }
  return states;
}

const STEP_FIELDS: Partial<Record<StepId, Array<keyof OnboardingValues>>> = {
  housing: [
    "housingStatus",
    "monthlyHousingCost",
    "propertyValue",
    "mortgageBalance",
    "monthlyOtherOutgoings",
  ],
  savings: ["cashSavings", "pensionPot", "pensionPercent", "isSalarySacrifice", "unsecuredDebt"],
};

/** True when an optional step holds any answer (a field that is not null). */
function stepHasEntries(id: StepId | undefined, values: OnboardingValues): boolean {
  if (!id) {
    return false;
  }
  return (STEP_FIELDS[id] ?? []).some((field) => values[field] !== null);
}
