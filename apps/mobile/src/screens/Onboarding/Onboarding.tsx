import {
  hadHomeBeforeSetup,
  isPageEnabled,
  openAlwaysNames,
  openSettingsSwitches,
  openSetupPicks,
  pickedAtSetup,
  picksWithLater,
  setupSwitchesUpdate,
  startingPicks,
  usesUkRules,
} from "@flump/api-contract";
import type { EnabledKey, SettingsSwitchChoices, SettingsSwitchKey } from "@flump/api-contract";
import {
  COST_FIELD,
  EMPLOYMENT_OPTIONS,
  EMPLOYMENT_OPTIONS_OUTSIDE_UK,
  HEADER,
  HOUSING,
  HOUSING_OPTIONS,
  INCOME,
  INCOME_MODE_OPTIONS,
  ONBOARDING_APP,
  REGION_OPTIONS,
  REVIEW,
  REVIEW_HOUSING_COST,
  REVIEW_ROWS,
  SAVE_ERRORS,
  SAVINGS,
  SETUP_REASONS,
  SETUP_REVIEW,
  STEP_ACTIONS,
  STEP_LABELS,
  STEPPER as STEPPER_WORDS,
  STUDENT_LOAN_OPTIONS,
} from "@flump/copy/onboarding";
import {
  AGE_ERROR,
  birthYearFromAge,
  deriveOnboardingSummary,
  draftFromValues,
  getUkTaxYearContext,
  isInvalidAge,
  isOnboardingFieldShown,
  isPickedField,
  onboardingSteps,
  ownsHome,
  PICKED_FIELD_KEYS,
  PICKED_FIELDS,
  setupReason,
  valuesFromProfile,
  withoutClosedAreaAnswers,
  withoutUkAnswers,
} from "@flump/finance-engine/onboarding";
import type {
  OnboardingArea,
  OnboardingSummary,
  OnboardingValues,
  PickedField,
  StepId,
  StepOutcome,
} from "@flump/finance-engine/onboarding";
import { formatCurrency } from "@flump/format";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { AccessibilityInfo, Platform, View } from "react-native";
import { Button } from "../../components/Button/Button";
import { Card } from "../../components/Card/Card";
import { CurrencyInput } from "../../components/CurrencyInput/CurrencyInput";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { FormField } from "../../components/FormField/FormField";
import { HomeEquityLine } from "../../components/HomeEquityLine/HomeEquityLine";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { IntroTour } from "../../components/IntroTour/IntroTour";
import { OnboardingLiveSummary } from "../../components/OnboardingLiveSummary/OnboardingLiveSummary";
import { OnboardingStepper } from "../../components/OnboardingStepper/OnboardingStepper";
import { OptionList } from "../../components/OptionList/OptionList";
import { PercentInput } from "../../components/PercentInput/PercentInput";
import { ProjectionNotice } from "../../components/ProjectionNotice/ProjectionNotice";
import { Screen } from "../../components/Screen/Screen";
import type { ScreenHandle } from "../../components/Screen/Screen";
import { SectionSwitchList } from "../../components/SectionSwitchList/SectionSwitchList";
import { SelectField } from "../../components/SelectField/SelectField";
import { Skeleton } from "../../components/Skeleton/Skeleton";
import { TaxRatesStatusBanner } from "../../components/TaxRatesStatusBanner/TaxRatesStatusBanner";
import { Text } from "../../components/Text/Text";
import { WholeNumberInput } from "../../components/WholeNumberInput/WholeNumberInput";
import { CHECK_IN } from "../../copy/checkIn";
import { SAVED_FIGURES } from "../../copy/offline";
import { isFeatureOn, useFeaturesRead } from "../../data/features";
import type { RolloutFeatures } from "../../data/features";
import { useOnboardingWrites } from "../../data/onboarding";
import { classifyApiError } from "../../data/problems";
import { parseOnboardingProfile, useProfile } from "../../data/profile";
import type { OnboardingProfile } from "../../data/profile";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import { trackAppEvent } from "../../data/visitCounting";
import { tourDue, pagesToSaveOnFinish } from "../../features/intro/introProfile";
import { useFinishTour } from "../../features/intro/useFinishTour";
import { useShownOnline } from "../../features/offline/useShownOnline";
import { useOnboardingForm } from "../../features/onboarding/useOnboardingForm";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { StatusMessage } from "../StatusMessage/StatusMessage";
import { TermsRequired } from "../TermsRequired/TermsRequired";
import { createStyles } from "./Onboarding.styles";

const EDGES = ["right", "bottom", "left"] as const;

/** Web's `SALARY_PRESETS`: example salaries a tap fills in. */
const SALARY_PRESETS = [32_000, 45_000, 65_000] as const;

export interface OnboardingProps {
  offline: boolean;
  onSignOut: () => void;
  marketingOrigin: string;
  /** Setup finished: Home. */
  onFinished: () => void;
  /** The one area picked needs no figures: opens it, with set-up left for later. False if it did not. */
  onGoStraightTo: (area: SettingsSwitchKey) => boolean;
  /** "Save and exit" saved the answers so far. */
  onSavedAndExit: () => void;
  /** Setup is already finished: web's loader sends the person home. */
  onAlreadyFinished: () => void;
  /** Back from the tour's welcome: leaves set-up. */
  onLeave: () => void;
  /** The route's header: hidden while the tour shows, which has its own bar. */
  header?: (shown: boolean) => ReactNode;
}

/**
 * Setting up Flump (E12 S15, plan 9.10i), web's onboarding on a phone: the four steps, a running
 * take-home estimate, the review and Finish, with "Save and exit" from any step. What is asked,
 * worked out and saved is the engine's and web's (`deriveOnboardingSummary`,
 * `onboardingProfileUpdate`, `buildOnboardingSeedJobs`, `draftFromValues`). Opened offline it says
 * setup needs a connection; a connection lost part way keeps the answers and waits.
 */
export function Onboarding({
  offline,
  onSignOut,
  marketingOrigin,
  onFinished,
  onGoStraightTo,
  onSavedAndExit,
  onAlreadyFinished,
  onLeave,
  header,
}: OnboardingProps) {
  const profile = useProfile({ enabled: !offline });
  // Setup waits for the rollout flags too, so its steps never shrink under the person's thumb.
  const flags = useFeaturesRead({ enabled: !offline });
  const tour = useFinishTour(profile.data, flags.features, onGoStraightTo);
  const loading = !offline && ((profile.data === undefined && !profile.isError) || flags.waiting);
  const skeleton = useDelayedLoading(loading);
  const shownOnline = useShownOnline(offline);
  // Set before leaving after Finish, so the saved `onboardingCompleted` is not a second redirect.
  const leaving = useRef(false);
  const finished = profile.data?.onboardingCompleted === true;
  useEffect(() => {
    if (finished && !leaving.current) {
      leaving.current = true;
      onAlreadyFinished();
    }
  }, [finished, onAlreadyFinished]);

  if (offline && !shownOnline) {
    return <StatusMessage heading={HEADER.title} body={ONBOARDING_APP.offline} edges={EDGES} />;
  }
  if (profile.isError && profile.data === undefined) {
    const problem = classifyApiError(profile.error);
    const retry = () => void profile.refetch();
    if (problem === "termsNotAccepted") {
      return (
        <TermsRequired
          marketingOrigin={marketingOrigin}
          onRetry={retry}
          onSignOut={onSignOut}
          edges={EDGES}
        />
      );
    }
    return (
      <Screen edges={EDGES}>
        <ErrorState
          heading={ONBOARDING_APP.loadErrorHeading}
          body={problem === "outOfStep" ? CHECK_IN.loadErrorOutOfStepBody : CHECK_IN.loadErrorBody}
          retryLabel={CHECK_IN.tryAgain}
          testID="onboarding-error"
          retryTestID="onboarding-retry"
          onRetry={retry}
        />
      </Screen>
    );
  }
  if (loading || skeleton || profile.data === undefined || finished) {
    return (
      <Screen edges={EDGES}>
        {skeleton ? <Skeleton label={ONBOARDING_APP.loading} testID="onboarding-loading" /> : null}
      </Screen>
    );
  }
  const saved = parseOnboardingProfile(profile.data);
  // The tour comes first, once (web's `setupRouteFor`): every way into set-up arrives here, so
  // this is the one gate. Its save writes the profile query, and set-up then shows in its place.
  if (tourDue(profile.data) || tour.leaving) {
    const offered = openSetupPicks(flags.features, profile.data?.country);
    return (
      <>
        {header?.(false)}
        <IntroTour
          features={flags.features}
          offered={offered}
          initialPicks={startingPicks(profile.data, offered)}
          onFinish={tour.finish}
          onGoStraightTo={tour.goStraightTo}
          onLeave={onLeave}
          saving={tour.saving}
          error={tour.error}
          edges={header ? undefined : EDGES}
        />
      </>
    );
  }
  // Answers saved with "Save and exit" come back, as web's `valuesFromProfile`.
  const initial = valuesFromProfile(saved);
  return (
    <>
      {header?.(true)}
      <Flow
        initial={initial}
        saved={saved}
        features={flags.features}
        offline={offline}
        onFinished={() => {
          leaving.current = true;
          onFinished();
        }}
        onSavedAndExit={onSavedAndExit}
      />
    </>
  );
}

function Flow({
  initial,
  saved,
  features,
  offline,
  onFinished,
  onSavedAndExit,
}: {
  initial: OnboardingValues;
  /** The saved profile: the areas picked at the start of set-up stay on at Finish. */
  saved: OnboardingProfile | null;
  /** The areas open to this person; null (unknown) counts every area as open. */
  features: RolloutFeatures;
  offline: boolean;
  onFinished: () => void;
  onSavedAndExit: () => void;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  // Steps and answers for areas not open yet (rollout flags) are left out, as on web: Finish would
  // only save rows that no page could show. Unknown flags (null) count as open.
  const isAreaOn = (area: OnboardingArea) => isFeatureOn(features, area);
  // The picks when set-up opened, and any made elsewhere since, kept from then on: a Finish that
  // saves part of the way changes the saved list, and the review must still say why each area is on.
  const [knownPicks, setKnownPicks] = useState(() => pickedAtSetup(saved));
  const [fromAnswers, setFromAnswers] = useState<ReadonlyArray<EnabledKey>>([]);
  const picked = picksWithLater(knownPicks, pickedAtSetup(saved), fromAnswers);
  if (picked.length > knownPicks.length) {
    setKnownPicks(picked);
  }
  const [sawHome] = useState(() => hadHomeBeforeSetup(saved));
  // A pension pot and card or loan balances are asked for only if that area was picked, or if an
  // answer is there already. Once asked, a question stays, so clearing its box never takes it away.
  const [asked, setAsked] = useState<ReadonlyArray<PickedField>>(() =>
    PICKED_FIELD_KEYS.filter((field) => picked.includes(PICKED_FIELDS[field])),
  );
  const isShown = (field: keyof OnboardingValues) =>
    isOnboardingFieldShown(field, isAreaOn) && (!isPickedField(field) || asked.includes(field));
  const steps = onboardingSteps(isAreaOn, isShown);
  const stepper = steps.map((id) => STEP_LABELS[id]);
  const reviewStep = steps.length;
  const budgetOpen = isAreaOn("budget");
  const form = useOnboardingForm(initial, steps);
  const { step } = form;
  const answered = PICKED_FIELD_KEYS.filter(
    (field) => form.values[field] !== null && !asked.includes(field),
  );
  if (answered.length > 0) {
    setAsked([...asked, ...answered]);
  }
  const openValues = withoutClosedAreaAnswers(form.values, isAreaOn);
  // Outside the UK take-home pay is typed and no UK tax question is asked.
  const ukRules = usesUkRules(saved?.country);
  const values = ukRules ? openValues : withoutUkAnswers(openValues);
  const summary = deriveOnboardingSummary(values, { ukRules });
  // What the last step's switches changed. Finish saves it with the figures.
  const [switches, setSwitches] = useState<SettingsSwitchChoices>({});
  // Every area a pick or an answer switched on, those off again included, for the last step.
  const pages = pagesToSaveOnFinish(values, saved, {}, picked);
  const ratesContext = useMemo(() => getUkTaxYearContext(), []);
  const writes = useOnboardingWrites();
  const screenRef = useRef<ScreenHandle>(null);

  const [submitting, setSubmitting] = useState(false);
  const [finishError, setFinishError] = useState<string | null>(null);
  const [attempted, setAttempted] = useState(false);
  // Once the answers are on the account they stay there: a later failure is still partial.
  const [profileSaved, setProfileSaved] = useState(false);
  const finishing = useRef(false);

  const [exiting, setExiting] = useState(false);
  const [exitError, setExitError] = useState<string | null>(null);
  const exitingRef = useRef(false);

  const [moved, setMoved] = useState(false);
  const stepName = stepper[step - 1] ?? "";
  useEffect(() => {
    if (moved) {
      screenRef.current?.scrollToTop();
      // The new step is said without moving focus, as the check-in's cards (CheckIn.tsx).
      AccessibilityInfo.announceForAccessibility(
        `${STEPPER_WORDS.stepOf(step, reviewStep)}: ${stepName}`,
      );
    }
  }, [step, moved, reviewStep, stepName]);
  // Counting visits: which setup step was reached (the step's fixed key only, never an answer).
  const reachedStep = steps[step - 1];
  useEffect(() => {
    if (reachedStep) {
      trackAppEvent({ name: "setup-step", data: { step: reachedStep } });
    }
  }, [reachedStep]);
  const move =
    <A extends Array<unknown>>(fn: (...args: A) => void) =>
    (...args: A) => {
      setMoved(true);
      fn(...args);
    };

  const finish = async () => {
    if (offline || !summary.canFinish || finishing.current || exitingRef.current) {
      return;
    }
    finishing.current = true;
    setSubmitting(true);
    setFinishError(null);
    // Set before the save, which brings the new list back first, and undone if nothing was saved.
    setFromAnswers([
      ...fromAnswers,
      ...pages.filter((key) => !picked.some((pick) => pick === key)),
    ]);
    // Never throws: a failure comes back as `failed`.
    const modules = pagesToSaveOnFinish(values, saved, switches, picked);
    const result = await writes.finish({ values, summary, modules, budgetOpen, sawHome });
    if (result.status === "saved") {
      // The guard stays set: the screen is leaving, so a late second tap sends nothing.
      AccessibilityInfo.announceForAccessibility(SAVE_ERRORS.saved);
      trackAppEvent({ name: "setup-done" });
      onFinished();
      return;
    }
    if (!result.profileSaved) {
      setFromAnswers(fromAnswers);
    }
    const partly = profileSaved || result.profileSaved;
    setProfileSaved(partly);
    setAttempted(true);
    setFinishError(partly ? SAVE_ERRORS.partial : SAVE_ERRORS.finish);
    finishing.current = false;
    setSubmitting(false);
  };

  const saveAndExit = async () => {
    if (offline || exitingRef.current || finishing.current) {
      return;
    }
    exitingRef.current = true;
    setExiting(true);
    setExitError(null);
    const result = await writes.saveDraft({
      ...draftFromValues(values, { employmentAnswered: form.employmentAnswered }),
      ...setupSwitchesUpdate(saved, switches, picked),
    });
    if (result === "saved") {
      // The guard stays set: the screen is leaving, so a second tap saves nothing again.
      onSavedAndExit();
      return;
    }
    exitingRef.current = false;
    setExiting(false);
    setExitError(SAVE_ERRORS.saveAndExit);
  };

  const stepId = steps[step - 1] ?? "income";
  const alertText = exitError ?? (step === reviewStep ? null : finishError);
  const liveSummary = (
    <OnboardingLiveSummary
      summary={summary}
      assumingRegion={values.taxRegion === null && values.incomeMode === "gross"}
      testID="onboarding-live-summary"
    />
  );

  return (
    <Screen edges={EDGES} keyboardAware ref={screenRef} testID="onboarding">
      <View style={styles.header}>
        <Text color="secondary">{HEADER.lead}</Text>
        <Button
          label={HEADER.saveAndExit}
          variant="secondary"
          size="sm"
          pending={exiting}
          disabled={offline || exiting || submitting}
          onPress={() => void saveAndExit()}
          testID="onboarding-save-and-exit"
        />
      </View>
      <OnboardingStepper labels={stepper} current={step} testID="onboarding-stepper" />
      {ukRules ? <TaxRatesStatusBanner rates={ratesContext} /> : null}
      {offline ? (
        <InlineAlert message={SAVED_FIGURES.changes} tone="info" testID="onboarding-offline" />
      ) : null}
      {alertText ? <InlineAlert message={alertText} testID="onboarding-alert" /> : null}
      <Card>
        {stepId === "income" ? (
          <StepFrame
            styles={styles}
            title={STEP_LABELS.income}
            description={ukRules ? INCOME.description : INCOME.descriptionOutsideUk}
            summary={liveSummary}
            onNext={move(form.next)}
          >
            <IncomeFields
              values={values}
              update={form.update}
              showMissing={form.showMissing}
              ukRules={ukRules}
            />
          </StepFrame>
        ) : null}
        {stepId === "housing" ? (
          <StepFrame
            styles={styles}
            title={STEP_LABELS.housing}
            description={HOUSING.description}
            summary={liveSummary}
            onBack={move(form.back)}
            onNext={move(form.next)}
            onSkip={move(form.skip)}
          >
            <HousingFields
              values={values}
              update={form.update}
              setHousingStatus={form.setHousingStatus}
              isShown={isShown}
            />
          </StepFrame>
        ) : null}
        {stepId === "savings" ? (
          <StepFrame
            styles={styles}
            title={STEP_LABELS.savings}
            description={SAVINGS.description}
            summary={liveSummary}
            onBack={move(form.back)}
            onNext={move(form.next)}
            onSkip={move(form.skip)}
          >
            <SavingsFields
              values={values}
              update={form.update}
              isShown={isShown}
              ukRules={ukRules}
            />
          </StepFrame>
        ) : null}
        {stepId === "review" ? (
          <Review
            styles={styles}
            values={values}
            steps={steps}
            ukRules={ukRules}
            summary={summary}
            switches={openSettingsSwitches(features, saved?.country).filter((key) =>
              isPageEnabled(pages, key),
            )}
            alwaysOn={openAlwaysNames(features)}
            picked={picked}
            isSwitchOn={(key) => switches[key] !== false}
            onSwitch={(key, on) => setSwitches((now) => ({ ...now, [key]: on }))}
            outcomes={form.outcomes}
            liveSummary={liveSummary}
            submitting={submitting}
            offline={offline}
            error={finishError}
            saveState={!attempted ? "idle" : profileSaved ? "partial" : "unconfirmed"}
            onBack={move(form.back)}
            onEdit={move(form.goTo)}
            onFixMissing={move(form.goToMissing)}
            onFinish={() => void finish()}
          />
        ) : null}
      </Card>
    </Screen>
  );
}

type Styles = ReturnType<typeof createStyles>;
type Update = (patch: Partial<OnboardingValues>) => void;

/** Web's `StepFrame`: the step's title and line, its fields, the estimate, then its actions. */
function StepFrame({
  styles,
  title,
  description,
  summary,
  children,
  onBack,
  onNext,
  onSkip,
}: {
  styles: Styles;
  title: string;
  description: string;
  summary: ReactNode;
  children: ReactNode;
  onBack?: () => void;
  onNext: () => void;
  onSkip?: () => void;
}) {
  return (
    <View style={styles.step}>
      <View style={styles.heading}>
        <Text textStyle="heading.md" accessibilityRole="header">
          {title}
        </Text>
        <Text color="secondary">{description}</Text>
      </View>
      {children}
      {summary}
      <View style={styles.nav}>
        {onBack ? (
          <Button
            label={STEP_ACTIONS.back}
            variant="ghost"
            onPress={onBack}
            testID="onboarding-back"
          />
        ) : null}
        <Button label={STEP_ACTIONS.next} onPress={onNext} testID="onboarding-next" />
      </View>
      {onSkip ? (
        <Button
          label={STEP_ACTIONS.skip}
          variant="link"
          size="sm"
          onPress={onSkip}
          testID="onboarding-skip"
        />
      ) : null}
    </View>
  );
}

const descriptionOf = <T extends string>(
  options: ReadonlyArray<{ value: T; description: string }>,
  value: T,
) => options.find((option) => option.value === value)?.description;

function IncomeFields({
  values,
  update,
  showMissing,
  ukRules,
}: {
  values: OnboardingValues;
  update: Update;
  showMissing: boolean;
  /** False outside the UK: take-home pay is typed, and no tax region or student loan is asked. */
  ukRules: boolean;
}) {
  const employment: ReadonlyArray<{
    value: OnboardingValues["employmentType"];
    label: string;
    description: string;
  }> = ukRules ? EMPLOYMENT_OPTIONS : EMPLOYMENT_OPTIONS_OUTSIDE_UK;
  const gross = values.incomeMode === "gross";
  const income = gross ? values.grossSalary : values.monthlyTakeHome;
  const incomeError =
    showMissing && (income ?? 0) <= 0
      ? gross
        ? INCOME.missingGross
        : INCOME.missingTakeHome
      : null;
  const regionError = showMissing && values.taxRegion === null ? INCOME.missingRegion : null;
  return (
    <>
      <FormField label={INCOME.ageLabel} error={isInvalidAge(values.age) ? AGE_ERROR : null}>
        <WholeNumberInput
          value={values.age}
          onValueChange={(age) => update({ age })}
          accessibilityLabel={INCOME.ageLabel}
          testID="onboarding-age"
        />
      </FormField>
      <OptionList
        label={INCOME.employmentLegend}
        hint={descriptionOf(employment, values.employmentType)}
        options={employment}
        value={values.employmentType}
        onChange={(employmentType) => update({ employmentType })}
        testID="onboarding-employment"
      />
      {ukRules ? (
        <OptionList
          label={INCOME.incomeModeLegend}
          hint={descriptionOf(INCOME_MODE_OPTIONS, values.incomeMode)}
          options={INCOME_MODE_OPTIONS}
          value={values.incomeMode}
          onChange={(incomeMode) => update({ incomeMode })}
          testID="onboarding-income-mode"
        />
      ) : null}
      {gross ? (
        <>
          <FormField label={INCOME.grossLabel} error={incomeError}>
            <CurrencyInput
              value={values.grossSalary}
              onValueChange={(grossSalary) => update({ grossSalary })}
              accessibilityLabel={INCOME.grossLabel}
              testID="onboarding-gross"
            />
          </FormField>
          <OptionList
            label={INCOME.examplesLabel}
            variant="segmented"
            options={SALARY_PRESETS.map((preset) => ({
              value: String(preset),
              label: formatCurrency(preset),
            }))}
            value={
              SALARY_PRESETS.some((preset) => preset === values.grossSalary)
                ? String(values.grossSalary)
                : null
            }
            onChange={(preset) => update({ grossSalary: Number(preset) })}
            testID="onboarding-salary-examples"
          />
        </>
      ) : (
        <FormField label={INCOME.takeHomeLabel} error={incomeError}>
          <CurrencyInput
            value={values.monthlyTakeHome}
            onValueChange={(monthlyTakeHome) => update({ monthlyTakeHome })}
            accessibilityLabel={INCOME.takeHomeLabel}
            testID="onboarding-take-home"
          />
        </FormField>
      )}
      {ukRules ? (
        <>
          <FormField label={INCOME.regionLabel} hint={INCOME.regionHint} error={regionError}>
            <OptionList
              label={INCOME.regionLabel}
              labelHidden
              options={REGION_OPTIONS}
              value={values.taxRegion}
              onChange={(taxRegion) => update({ taxRegion })}
              testID="onboarding-region"
            />
          </FormField>
          <SelectField
            label={INCOME.studentLoanLabel}
            options={STUDENT_LOAN_OPTIONS}
            value={loanPlan(values.studentLoanPlan)}
            onChange={(studentLoanPlan) => update({ studentLoanPlan })}
            testID="onboarding-student-loan"
          />
        </>
      ) : null}
    </>
  );
}

type IsShown = (field: keyof OnboardingValues) => boolean;

function HousingFields({
  values,
  update,
  setHousingStatus,
  isShown,
}: {
  values: OnboardingValues;
  update: Update;
  setHousingStatus: (status: NonNullable<OnboardingValues["housingStatus"]>) => void;
  /** Whether to ask for an answer (its rollout area is open). */
  isShown: IsShown;
}) {
  const status = values.housingStatus;
  const costField = status && isShown("monthlyHousingCost") ? COST_FIELD[status] : undefined;
  // The home's value and mortgage feed Mortgage; they wait while that area is not open.
  const asksHome = ownsHome(status) && isShown("propertyValue");
  return (
    <>
      {isShown("housingStatus") ? (
        <OptionList
          label={HOUSING.legend}
          options={HOUSING_OPTIONS}
          value={status}
          onChange={setHousingStatus}
          testID="onboarding-housing"
        />
      ) : null}
      {costField ? (
        <FormField label={costField.label} hint={costField.hint}>
          <CurrencyInput
            value={values.monthlyHousingCost}
            onValueChange={(monthlyHousingCost) => update({ monthlyHousingCost })}
            accessibilityLabel={costField.label}
            testID="onboarding-housing-cost"
          />
        </FormField>
      ) : null}
      {asksHome ? (
        <FormField label={HOUSING.homeValueLabel}>
          <CurrencyInput
            value={values.propertyValue}
            onValueChange={(propertyValue) => update({ propertyValue })}
            accessibilityLabel={HOUSING.homeValueLabel}
            testID="onboarding-home-value"
          />
        </FormField>
      ) : null}
      {asksHome && status === "mortgage" ? (
        <FormField label={HOUSING.mortgageLabel}>
          <CurrencyInput
            value={values.mortgageBalance}
            onValueChange={(mortgageBalance) => update({ mortgageBalance })}
            accessibilityLabel={HOUSING.mortgageLabel}
            testID="onboarding-mortgage-balance"
          />
        </FormField>
      ) : null}
      {/* Setup asks no share, so the equity is the whole home's. */}
      {asksHome ? (
        <HomeEquityLine
          homeValue={values.propertyValue}
          mortgageBalance={status === "mortgage" ? values.mortgageBalance : null}
          testID="onboarding-home-equity"
        />
      ) : null}
      {isShown("monthlyOtherOutgoings") ? (
        <FormField label={HOUSING.otherLabel} hint={HOUSING.otherHint}>
          <CurrencyInput
            value={values.monthlyOtherOutgoings}
            onValueChange={(monthlyOtherOutgoings) => update({ monthlyOtherOutgoings })}
            accessibilityLabel={HOUSING.otherLabel}
            testID="onboarding-other"
          />
        </FormField>
      ) : null}
    </>
  );
}

/** Web's pension contribution limit on this step. */
const PENSION_PERCENT_MAX = 50;

function SavingsFields({
  values,
  update,
  isShown,
  ukRules,
}: {
  values: OnboardingValues;
  update: Update;
  isShown: IsShown;
  /** False outside the UK, where the savings question names no ISA. */
  ukRules: boolean;
}) {
  const cashLabel = ukRules ? SAVINGS.cashLabel : SAVINGS.cashLabelOutsideUk;
  return (
    <>
      {isShown("cashSavings") ? (
        <FormField label={cashLabel}>
          <CurrencyInput
            value={values.cashSavings}
            onValueChange={(cashSavings) => update({ cashSavings })}
            accessibilityLabel={cashLabel}
            testID="onboarding-cash"
          />
        </FormField>
      ) : null}
      {isShown("pensionPot") ? (
        <FormField label={SAVINGS.potLabel}>
          <CurrencyInput
            value={values.pensionPot}
            onValueChange={(pensionPot) => update({ pensionPot })}
            accessibilityLabel={SAVINGS.potLabel}
            testID="onboarding-pot"
          />
        </FormField>
      ) : null}
      {isShown("pensionPercent") ? (
        <FormField label={SAVINGS.percentLabel} hint={SAVINGS.percentHint}>
          <PercentInput
            value={values.pensionPercent}
            decimals={1}
            holdOnBlur={(v) => Math.min(v, PENSION_PERCENT_MAX)}
            onValueChange={(pensionPercent) => update({ pensionPercent })}
            accessibilityLabel={SAVINGS.percentLabel}
            testID="onboarding-percent"
          />
        </FormField>
      ) : null}
      {isShown("unsecuredDebt") ? (
        <FormField label={SAVINGS.debtLabel} hint={SAVINGS.debtHint}>
          <CurrencyInput
            value={values.unsecuredDebt}
            onValueChange={(unsecuredDebt) => update({ unsecuredDebt })}
            accessibilityLabel={SAVINGS.debtLabel}
            testID="onboarding-debt"
          />
        </FormField>
      ) : null}
    </>
  );
}

type Row = readonly [label: string, value: string];
type LoanPlan = (typeof STUDENT_LOAN_OPTIONS)[number]["value"];
/** A saved plan the list does not have reads as none, as the engine drops it on save. */
const loanPlan = (value: string): LoanPlan =>
  STUDENT_LOAN_OPTIONS.find((option) => option.value === value)?.value ?? "NONE";
const labelOf = <T extends string>(options: ReadonlyArray<{ value: T; label: string }>, value: T) =>
  options.find((option) => option.value === value)?.label ?? value;
const percent = new Intl.NumberFormat("en-GB", { style: "percent", maximumFractionDigits: 1 });

const money = (label: string, v: number | null): Row | null =>
  v === null ? null : [label, formatCurrency(v)];
const monthly = (label: string, v: number | null): Row | null =>
  v === null ? null : [label, REVIEW.aMonth(formatCurrency(v))];

/**
 * Web's review rows, each only when answered. A step not shown (its rollout areas not open) has no
 * group, and each Edit goes to its step's number among `steps`.
 */
function reviewGroups(values: OnboardingValues, steps: ReadonlyArray<StepId>, ukRules: boolean) {
  const status = values.housingStatus;
  const costLabel = status ? REVIEW_HOUSING_COST[status] : undefined;
  const entered = (rows: Array<Row | null>) => rows.filter((row): row is Row => row !== null);
  const groups: Array<{ id: StepId; rows: Array<Row> }> = [
    {
      id: "income",
      rows: entered([
        values.incomeMode === "gross"
          ? money(REVIEW_ROWS.gross, values.grossSalary)
          : monthly(REVIEW_ROWS.takeHome, values.monthlyTakeHome),
        [REVIEW_ROWS.employment, labelOf(EMPLOYMENT_OPTIONS, values.employmentType)],
        values.taxRegion ? [REVIEW_ROWS.region, labelOf(REGION_OPTIONS, values.taxRegion)] : null,
        birthYearFromAge(values.age) === undefined ? null : [REVIEW_ROWS.age, String(values.age)],
        ukRules
          ? [
              REVIEW_ROWS.studentLoan,
              labelOf(STUDENT_LOAN_OPTIONS, loanPlan(values.studentLoanPlan)),
            ]
          : null,
      ]),
    },
    {
      id: "housing",
      rows: entered([
        status ? [REVIEW_ROWS.housing, labelOf(HOUSING_OPTIONS, status)] : null,
        costLabel ? monthly(costLabel, values.monthlyHousingCost) : null,
        ownsHome(status) ? money(REVIEW_ROWS.homeValue, values.propertyValue) : null,
        status === "mortgage" ? money(REVIEW_ROWS.mortgage, values.mortgageBalance) : null,
        monthly(REVIEW_ROWS.other, values.monthlyOtherOutgoings),
      ]),
    },
    {
      id: "savings",
      rows: entered([
        money(ukRules ? REVIEW_ROWS.cash : REVIEW_ROWS.cashOutsideUk, values.cashSavings),
        money(REVIEW_ROWS.pot, values.pensionPot),
        values.pensionPercent === null
          ? null
          : [REVIEW_ROWS.percent, percent.format(values.pensionPercent / 100)],
        money(REVIEW_ROWS.debt, values.unsecuredDebt),
      ]),
    },
  ];
  return groups.flatMap((group) => {
    const step = steps.indexOf(group.id) + 1;
    return step > 0 ? [{ ...group, step }] : [];
  });
}

/** Web's `FinishSummary`: what will be saved, what shows in the menu, and Finish. */
function Review({
  styles,
  values,
  steps,
  ukRules,
  summary,
  switches,
  alwaysOn,
  picked,
  isSwitchOn,
  onSwitch,
  outcomes,
  liveSummary,
  submitting,
  offline,
  error,
  saveState,
  onBack,
  onEdit,
  onFixMissing,
  onFinish,
}: {
  styles: Styles;
  values: OnboardingValues;
  steps: ReadonlyArray<StepId>;
  /** False outside the UK: no student loan row, and the savings row names no ISA. */
  ukRules: boolean;
  summary: OnboardingSummary;
  /** The areas a pick or an answer switched on, each with its switch; those off again included. */
  switches: ReadonlyArray<SettingsSwitchKey>;
  /** The names of the pages everyone has (`openAlwaysNames`). */
  alwaysOn: ReadonlyArray<string>;
  /** The areas picked at the start of set-up, so each switch can say why it is on. */
  picked: ReadonlyArray<SettingsSwitchKey>;
  isSwitchOn: (key: SettingsSwitchKey) => boolean;
  onSwitch: (key: SettingsSwitchKey, on: boolean) => void;
  outcomes: Partial<Record<StepId, StepOutcome>>;
  liveSummary: ReactNode;
  submitting: boolean;
  offline: boolean;
  error: string | null;
  saveState: "idle" | "partial" | "unconfirmed";
  onBack: () => void;
  onEdit: (step: number) => void;
  onFixMissing: () => void;
  onFinish: () => void;
}) {
  const cannotFinish = !summary.canFinish || offline;
  // As web's role="status": the live region reads it on Android; iOS needs an announcement.
  const missingLine = summary.missingForFinish
    ? REVIEW.missingLine(summary.missingForFinish)
    : null;
  useEffect(() => {
    if (missingLine && Platform.OS === "ios") {
      AccessibilityInfo.announceForAccessibility(missingLine);
    }
  }, [missingLine]);
  return (
    <View style={styles.step} testID="onboarding-review">
      <Text textStyle="heading.md" accessibilityRole="header">
        {STEP_LABELS.review}
      </Text>
      <Text color="secondary">{SETUP_REVIEW.line}</Text>
      {liveSummary}
      {reviewGroups(values, steps, ukRules).map((group) => (
        <View key={group.id} style={styles.group} testID={`onboarding-review-${group.id}`}>
          <View style={styles.groupHeader}>
            <Text textStyle="heading.sm" accessibilityRole="header" style={styles.grow}>
              {STEP_LABELS[group.id]}
            </Text>
            <Button
              label={REVIEW.edit}
              accessibilityLabel={REVIEW.editGroup(STEP_LABELS[group.id])}
              variant="ghost"
              size="sm"
              onPress={() => onEdit(group.step)}
            />
          </View>
          {group.rows.length > 0 ? (
            group.rows.map(([label, value]) => (
              <View
                key={label}
                style={styles.row}
                accessible
                accessibilityLabel={`${label}: ${value}`}
              >
                <Text color="secondary" style={styles.grow}>
                  {label}
                </Text>
                <Text tabular style={styles.figure}>
                  {value}
                </Text>
              </View>
            ))
          ) : (
            <Text color="secondary">
              {outcomes[group.id] === "skipped" ? REVIEW.skipped : REVIEW.nothingAdded}
            </Text>
          )}
        </View>
      ))}
      <View style={styles.group}>
        <Text textStyle="heading.sm" accessibilityRole="header">
          {SETUP_REVIEW.switchesTitle}
        </Text>
        {switches.length > 0 ? (
          <SectionSwitchList
            switches={switches}
            isOn={isSwitchOn}
            onChange={onSwitch}
            hintFor={(key) => SETUP_REASONS[setupReason(key, values, picked)]}
            disabled={submitting}
            testID="review-switch"
          />
        ) : null}
        <Text color="secondary">
          {[SETUP_REVIEW.always(alwaysOn), SETUP_REVIEW.more].join(" ").trim()}
        </Text>
      </View>
      {summary.missingForFinish ? (
        <View style={styles.group} testID="onboarding-missing">
          <Text accessibilityLiveRegion="polite">{missingLine}</Text>
          <Button label={REVIEW.editIncome} variant="outline" size="sm" onPress={onFixMissing} />
        </View>
      ) : null}
      {saveState !== "idle" ? (
        <Text color="secondary" testID="onboarding-saved-note">
          {REVIEW.savedNotes[saveState]}
        </Text>
      ) : null}
      <ProjectionNotice />
      {error ? <InlineAlert message={error} testID="onboarding-finish-error" /> : null}
      <View style={styles.finish}>
        <Button
          label={submitting ? REVIEW.saving : REVIEW.finish}
          pending={submitting}
          disabled={cannotFinish}
          onPress={onFinish}
          testID="onboarding-finish"
        />
        <Button
          label={STEP_ACTIONS.back}
          variant="ghost"
          onPress={onBack}
          testID="onboarding-back"
        />
      </View>
    </View>
  );
}
