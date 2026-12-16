/**
 * Setup's form state (E12 S15), web's `useOnboardingForm` on the engine's step rules: the answers,
 * the step, each optional step's outcome, and whether the review sent the person back to fill in
 * what Finish needs.
 */
import {
  applyHousingStatusChange,
  OPTIONAL_STEPS,
  STEP_IDS,
  stepHasEntries,
} from "@flump/finance-engine/onboarding";
import type {
  HousingStatus,
  OnboardingValues,
  StepId,
  StepOutcome,
} from "@flump/finance-engine/onboarding";
import { useCallback, useState } from "react";

/**
 * `steps` is the steps shown, in order (all of them unless a rollout area is not open yet); step
 * numbers count from 1 over those steps, and the last is the review.
 */
export function useOnboardingForm(
  initial: OnboardingValues,
  steps: ReadonlyArray<StepId> = STEP_IDS,
) {
  const reviewStep = steps.length;
  const [values, setValues] = useState<OnboardingValues>(initial);
  const [stepState, setStep] = useState(1);
  // The steps can shrink while setup is open (the flags read again): never past the review.
  const step = Math.min(stepState, reviewStep);
  const [outcomes, setOutcomes] = useState<Partial<Record<StepId, StepOutcome>>>({});
  const [showMissing, setShowMissing] = useState(false);
  // How they earn always holds a value, so Save and exit sends it only once it was answered.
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

  /** "Skip this step" keeps what was entered: a step with answers is complete, never "Skipped". */
  const skip = useCallback(
    () => markAndAdvance(step, stepHasEntries(steps[step - 1], values) ? "complete" : "skipped"),
    [markAndAdvance, step, steps, values],
  );

  return {
    values,
    update,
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
