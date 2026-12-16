import {
  applyHousingStatusChange,
  INITIAL_VALUES,
  OPTIONAL_STEPS,
  STEP_IDS,
  stepHasEntries,
  stepperStates,
} from "@flump/finance-engine/onboarding";
import type {
  HousingStatus,
  OnboardingValues,
  StepId,
  StepOutcome,
} from "@flump/finance-engine/onboarding";
import { useCallback, useState } from "react";

export { stepperStates, type StepOutcome };

/**
 * The onboarding form. `steps` is the steps shown, in order (all of them unless a rollout area is
 * not open yet); step numbers count from 1 over those steps, and the last is the review.
 */
export function useOnboardingForm(
  initial: OnboardingValues = INITIAL_VALUES,
  steps: ReadonlyArray<StepId> = STEP_IDS,
) {
  const reviewStep = steps.length;
  const [values, setValues] = useState<OnboardingValues>(initial);
  const [stepState, setStep] = useState<number>(1);
  // The steps can shrink while the flow is open (a flag read again): never past the review.
  const step = Math.min(stepState, reviewStep);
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
    setValues((current) => applyHousingStatusChange(current, housingStatus));
  }, []);

  const markAndAdvance = useCallback(
    (stepNumber: number, outcome: StepOutcome) => {
      const id = steps[stepNumber - 1];
      if (id && id !== "review") {
        setOutcomes((current) => ({ ...current, [id]: outcome }));
      }
      setShowMissing(false);
      setStep(Math.min(stepNumber + 1, reviewStep));
    },
    [steps, reviewStep],
  );

  const goTo = useCallback(
    (next: number) => {
      setShowMissing(false);
      setStep(Math.min(Math.max(next, 1), reviewStep));
    },
    [reviewStep],
  );

  /** From the review: back to the first step with the fields Finish needs marked as missing. */
  const goToMissing = useCallback(() => {
    setShowMissing(true);
    setStep(1);
  }, []);

  /** Next on an optional step with nothing entered counts as skipped, as the review then says. */
  const next = useCallback(() => {
    const id = steps[step - 1];
    const empty = id !== undefined && OPTIONAL_STEPS.has(id) && !stepHasEntries(id, values);
    markAndAdvance(step, empty ? "skipped" : "complete");
  }, [markAndAdvance, step, steps, values]);
  const back = useCallback(() => {
    setShowMissing(false);
    setStep((s) => Math.max(Math.min(s, reviewStep) - 1, 1));
  }, [reviewStep]);

  /**
   * "Skip this step": moves on and keeps whatever was entered; nothing is cleared. A step with
   * something entered is marked complete, so the stepper never says "Skipped" beside answers the
   * review then lists.
   */
  const skip = useCallback(
    (stepNumber: number) =>
      markAndAdvance(
        stepNumber,
        stepHasEntries(steps[stepNumber - 1], values) ? "complete" : "skipped",
      ),
    [markAndAdvance, steps, values],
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
