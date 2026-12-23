import { STEPPER } from "@flump/copy/onboarding";
import { getUkTaxYearContext } from "@flump/finance-engine";
import { Briefcase, ClipboardList, House, PiggyBank, TriangleAlert } from "@flump/icons/web";
import type { IconComponent } from "@flump/icons/web";
import {
  Card,
  DocumentIllustration,
  Icon,
  IconTile,
  OrbImage,
  Stepper,
  TaxRatesStatusBanner,
  usePrefersReducedMotion,
} from "@repo/ui";
import type { DocumentScene, IconTileDomain } from "@repo/ui";
import { useEffect, useMemo, useState } from "react";
import type { FC } from "react";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { useUkRules } from "~/hooks/useUkRules";
import type { UserProfile } from "~/hooks/useUserProfile";
import { trackAppEvent } from "~/services/analytics";
import { isFeatureOn } from "~/utils/rollout";
import { deriveOnboardingSummary } from "../../deriveOnboardingSummary";
import { valuesFromProfile } from "../../draft";
import {
  isOnboardingFieldShown,
  onboardingSteps,
  STEP_LABELS,
  withoutClosedAreaAnswers,
  withoutUkAnswers,
} from "../../types";
import type { OnboardingArea, OnboardingValues } from "../../types";
import type { StepId } from "../../types";
import { pagesToSaveOnFinish, useFinishOnboarding } from "../../useFinishOnboarding";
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

const STEP_SCENES: Record<StepId, DocumentScene> = {
  income: "feature-pay",
  housing: "feature-budget",
  savings: "feature-savings-pension",
  review: "onboarding",
};

/** The step's stamp: what a phone shows in place of the picture, which is as tall as a step. */
const STEP_TILES: Record<StepId, { icon: IconComponent; domain: IconTileDomain }> = {
  income: { icon: Briefcase, domain: "pay" },
  housing: { icon: House, domain: "mortgage" },
  savings: { icon: PiggyBank, domain: "savings" },
  review: { icon: ClipboardList, domain: "net-worth" },
};

export const OnboardingFlow: FC<OnboardingFlowProps> = ({
  actionError = null,
  savedProfile = null,
}) => {
  const classes = onboardingFlowRecipe();
  const reducedMotion = usePrefersReducedMotion();
  const stepEnterAttr = reducedMotion ? undefined : "";
  const ratesContext = useMemo(() => getUkTaxYearContext(), []);
  // Steps and answers for areas not open yet (rollout flags) are left out: Finish would only save
  // rows that no page could show. Unknown flags (null) count as open.
  const features = useRolloutFeatures();
  const { steps, isAreaOn } = useMemo(() => {
    const areaOn = (area: OnboardingArea) => isFeatureOn(features, area);
    return { steps: onboardingSteps(areaOn), isAreaOn: areaOn };
  }, [features]);
  const isShown = (field: keyof OnboardingValues) => isOnboardingFieldShown(field, isAreaOn);
  const reviewStep = steps.length;
  // Phones show only the current step (the Stepper's summary).
  const stepperSteps = steps.map((id) => ({ id, label: STEP_LABELS[id] }));
  const form = useOnboardingForm(valuesFromProfile(savedProfile), steps);
  const { step } = form;
  const openValues = withoutClosedAreaAnswers(form.values, isAreaOn);
  // Outside the UK take-home pay is typed and no UK tax question is asked.
  const ukRules = useUkRules();
  const values = ukRules ? openValues : withoutUkAnswers(openValues);
  const summary = deriveOnboardingSummary(values, { ukRules });
  // What Finish saves: the inferred sections plus the section switches already chosen.
  const modules = pagesToSaveOnFinish(values, savedProfile ?? null);
  const { finish, isSubmitting, error, saveState } = useFinishOnboarding(
    values,
    summary,
    isAreaOn("budget"),
  );
  const seed = useSeedHydration(form.update);
  const exit = useSaveAndExit(
    values,
    form.employmentAnswered,
    isFeatureOn(features, "accountsList"),
  );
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
    const id = steps[step - 1];
    const headingId = id === "review" ? "onboarding-review-title" : `onboarding-step-${id}-title`;
    document.getElementById(headingId)?.focus();
  };

  useEffect(() => {
    if (!hasMoved) {
      return;
    }
    if (step === reviewStep) {
      document.getElementById("onboarding-review-title")?.focus({ preventScroll: true });
    }
    // Each step opens at the top, with "Step n of 4" and the step's heading in view; the window
    // otherwise kept the last step's scroll position (P57). The step focuses its own heading.
    window.scrollTo(0, 0);
  }, [step]);

  const stepId = steps[step - 1];
  // Counting visits: which setup step was reached (the step's fixed key only, never an answer).
  useEffect(() => {
    if (stepId) {
      trackAppEvent({ name: "setup-step", data: { step: stepId } });
    }
  }, [stepId]);
  if (!stepId) {
    throw new RangeError(`Unexpected onboarding step: ${step}`);
  }

  // On the review the finish error sits beside the Finish button instead, so it is announced once.
  const alertText = exit.error ?? (step === reviewStep ? actionError : (error ?? actionError));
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
            Step {step} of {steps.length}
          </span>
          <span className={classes.artStepTitle}>{STEP_LABELS[stepId]}</span>
        </span>
        <span className={classes.artTile}>
          <IconTile domain={STEP_TILES[stepId].domain} icon={STEP_TILES[stepId].icon} />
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
            label={STEPPER.label}
            onStepSelect={goTo}
            states={stepperStates(form.outcomes, step, steps)}
            steps={stepperSteps}
          />
        </Card>
        {ukRules ? <TaxRatesStatusBanner {...ratesContext} /> : null}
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
            salary={ukRules ? (seed.seed.annualIncome ?? seed.seed.annualGrossSalary) : undefined}
          />
        ) : null}

        <Card grain="standard" as="section" className={classes.card} padding="lg" radius="tray">
          <div className={classes.stepStage} data-step-enter={stepEnterAttr} key={step}>
            {stepId === "income" ? (
              <IncomeStep
                {...common}
                onNext={next}
                showMissing={form.showMissing}
                ukRules={ukRules}
                update={form.update}
                values={values}
              />
            ) : null}
            {stepId === "housing" ? (
              <HousingStep
                {...common}
                isShown={isShown}
                onBack={back}
                onNext={next}
                onSkip={() => skip(step)}
                setHousingStatus={form.setHousingStatus}
                update={form.update}
                values={values}
              />
            ) : null}
            {stepId === "savings" ? (
              <SavingsDebtStep
                {...common}
                isShown={isShown}
                onBack={back}
                onNext={next}
                onSkip={() => skip(step)}
                ukRules={ukRules}
                update={form.update}
                values={values}
              />
            ) : null}
            {stepId === "review" ? (
              <FinishSummary
                budgetOpen={isAreaOn("budget")}
                error={error}
                isSubmitting={isSubmitting}
                modules={modules}
                onBack={back}
                onEdit={goTo}
                onFinish={(destination) => void finish(destination)}
                onFixMissing={goToMissing}
                saveState={saveState}
                stepStates={stepperStates(form.outcomes, reviewStep, steps)}
                steps={steps}
                summary={summary}
                ukRules={ukRules}
                values={values}
              />
            ) : null}
          </div>
        </Card>
      </div>
    </div>
  );
};
