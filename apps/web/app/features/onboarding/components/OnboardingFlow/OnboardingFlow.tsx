import { getUkTaxYearContext } from "@flump/finance-engine";
import { TriangleAlert } from "@flump/icons/web";
import {
  Card,
  DocumentIllustration,
  Icon,
  OrbImage,
  Stepper,
  TaxRatesStatusBanner,
  usePrefersReducedMotion,
} from "@repo/ui";
import type { DocumentScene } from "@repo/ui";
import { useEffect, useMemo, useState } from "react";
import type { FC } from "react";
import type { UserProfile } from "~/hooks/useUserProfile";
import { deriveOnboardingSummary } from "../../deriveOnboardingSummary";
import { valuesFromProfile } from "../../draft";
import { inferModules } from "../../inferModules";
import { REVIEW_STEP, STEP_IDS, STEPPER_LABELS } from "../../types";
import type { StepId } from "../../types";
import { useFinishOnboarding } from "../../useFinishOnboarding";
import { stepperStates, useOnboardingForm } from "../../useOnboardingForm";
import { useSaveAndExit } from "../../useSaveAndExit";
import { useSeedHydration } from "../../useSeedHydration";
import { FinishSummary } from "../FinishSummary/FinishSummary";
import { HousingStep } from "../HousingStep/HousingStep";
import { IncomeStep } from "../IncomeStep/IncomeStep";
import { LiveSummaryBar } from "../LiveSummaryBar/LiveSummaryBar";
import { OnboardingHeader } from "../OnboardingHeader/OnboardingHeader";
import { SavingsDebtStep } from "../SavingsDebtStep/SavingsDebtStep";
import { SeedBanner } from "../SeedBanner/SeedBanner";
import { onboardingFlowRecipe } from "./OnboardingFlow.styles";

export interface OnboardingFlowProps {
  /** An error from the route action, shown in the same alert as a client-side save error. */
  actionError?: string | null;
  /** The saved profile, so setup picks up after "Save and exit". */
  savedProfile?: Partial<UserProfile> | null;
}

// One-word names so no step wraps; phones show only the current step (the Stepper's summary).
const STEPPER_STEPS = STEP_IDS.map((id) => ({ id, label: STEPPER_LABELS[id] }));

const STEP_TITLES: Record<StepId, string> = {
  income: "Start with your income",
  housing: "Where you live and spend",
  savings: "Savings and debt, if you like",
  review: "Your first picture",
};

const STEP_SCENES: Record<StepId, DocumentScene> = {
  income: "feature-pay",
  housing: "feature-budget",
  savings: "feature-savings-pension",
  review: "onboarding",
};

export const OnboardingFlow: FC<OnboardingFlowProps> = ({
  actionError = null,
  savedProfile = null,
}) => {
  const classes = onboardingFlowRecipe();
  const reducedMotion = usePrefersReducedMotion();
  const stepEnterAttr = reducedMotion ? undefined : "";
  const ratesContext = useMemo(() => getUkTaxYearContext(), []);
  const form = useOnboardingForm(valuesFromProfile(savedProfile));
  const { values, step } = form;
  const summary = deriveOnboardingSummary(values);
  const modules = inferModules(values);
  const { finish, isSubmitting, error, saveState } = useFinishOnboarding(values, summary);
  const seed = useSeedHydration(form.update);
  const exit = useSaveAndExit(values, form.employmentAnswered);
  const [hasMoved, setHasMoved] = useState(false);
  const moved =
    <A extends Array<unknown>>(fn: (...args: A) => void) =>
    (...args: A) => {
      setHasMoved(true);
      fn(...args);
    };
  const goTo = moved(form.goTo);
  const next = moved(form.next);
  const back = moved(form.back);
  const skip = moved(form.skip);
  const goToMissing = moved(form.goToMissing);

  /** The banner is going away, so focus moves to the step it sat above rather than to the body. */
  const reviewNumbers = () => {
    seed.dismissBanner();
    const id = STEP_IDS[step - 1];
    const headingId = id === "review" ? "onboarding-review-title" : `onboarding-step-${id}-title`;
    document.getElementById(headingId)?.focus();
  };

  useEffect(() => {
    if (!hasMoved) {
      return;
    }
    if (step === REVIEW_STEP) {
      document.getElementById("onboarding-review-title")?.focus({ preventScroll: true });
    }
    // Each step opens at the top, with "Step n of 4" and the step's heading in view; the window
    // otherwise kept the last step's scroll position (P57). The step focuses its own heading.
    window.scrollTo(0, 0);
  }, [step]);

  const stepId = STEP_IDS[step - 1];
  if (!stepId) {
    throw new RangeError(`Unexpected onboarding step: ${step}`);
  }

  // On the review the finish error sits beside the Finish button instead, so it is announced once.
  const alertText = exit.error ?? (step === REVIEW_STEP ? actionError : (error ?? actionError));
  // The one live figure sits under each step's fields, above its actions.
  const common = {
    focusOnMount: hasMoved,
    summary: (
      <LiveSummaryBar
        assumingRegion={values.taxRegion === null && values.incomeMode === "gross"}
        summary={summary}
      />
    ),
  };

  return (
    <div className={classes.page}>
      <div
        aria-hidden="true"
        className={classes.artPanel}
        data-testid="onboarding-art-panel"
        id="onboarding-art-panel"
      >
        <span className={classes.artOrbs}>
          <OrbImage className={classes.orb1} emphasis="quiet" tone="sky" />
          <OrbImage className={classes.orb2} emphasis="quiet" tone="violet" />
          <OrbImage className={classes.orb3} emphasis="quiet" tone="teal" />
        </span>
        <span
          className={classes.artCaption}
          data-step-enter={stepEnterAttr}
          key={`caption-${step}`}
        >
          <span className={classes.artStepCount}>
            Step {step} of {STEP_IDS.length}
          </span>
          <span className={classes.artStepTitle}>{STEP_TITLES[stepId]}</span>
        </span>
        <span className={classes.artPicture} data-step-enter={stepEnterAttr} key={step}>
          <DocumentIllustration scene={STEP_SCENES[stepId]} size="lg" />
        </span>
      </div>
      <div className={classes.inner}>
        <OnboardingHeader
          isSaving={exit.isSaving}
          onSaveAndExit={() => void exit.saveAndExit()}
          size="page"
        />
        <Card
          className={classes.progressCard}
          data-testid="onboarding-progress-card"
          grain="standard"
          id="onboarding-progress-card"
          padding="none"
          radius="panel"
        >
          <Stepper
            current={step}
            label="Setup progress"
            onStepSelect={goTo}
            states={stepperStates(form.outcomes, step)}
            steps={STEPPER_STEPS}
          />
        </Card>
        <TaxRatesStatusBanner {...ratesContext} />
        {alertText ? (
          <div className={classes.alert} role="alert">
            <Icon icon={TriangleAlert} size="sm" stamp="small" />
            <span>{alertText}</span>
          </div>
        ) : null}

        {seed.showBanner && seed.seed ? (
          <SeedBanner
            canFinish={summary.canFinish}
            hasNumbers={seed.seedHasNumbers}
            isSubmitting={isSubmitting}
            missingForFinish={summary.missingForFinish}
            onLaunch={() => void finish()}
            onReview={reviewNumbers}
            salary={seed.seed.annualIncome ?? seed.seed.annualGrossSalary}
          />
        ) : null}

        <Card grain="standard" as="section" className={classes.card} padding="lg" radius="tray">
          <div className={classes.stepStage} data-step-enter={stepEnterAttr} key={step}>
            {step === 1 ? (
              <IncomeStep
                {...common}
                onNext={next}
                showMissing={form.showMissing}
                update={form.update}
                values={values}
              />
            ) : null}
            {step === 2 ? (
              <HousingStep
                {...common}
                onBack={back}
                onNext={next}
                onSkip={() => skip(2)}
                setHousingStatus={form.setHousingStatus}
                update={form.update}
                values={values}
              />
            ) : null}
            {step === 3 ? (
              <SavingsDebtStep
                {...common}
                onBack={back}
                onNext={next}
                onSkip={() => skip(3)}
                update={form.update}
                values={values}
              />
            ) : null}
            {step === REVIEW_STEP ? (
              <FinishSummary
                error={error}
                isSubmitting={isSubmitting}
                modules={modules}
                onBack={back}
                onEdit={goTo}
                onFinish={(destination) => void finish(destination)}
                onFixMissing={goToMissing}
                saveState={saveState}
                stepStates={stepperStates(form.outcomes, REVIEW_STEP)}
                summary={summary}
                values={values}
              />
            ) : null}
          </div>
        </Card>
      </div>
    </div>
  );
};
