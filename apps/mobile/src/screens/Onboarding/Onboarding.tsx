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
  ONBOARDING_APP,
  REGION_OPTIONS,
  REVIEW,
  SAVE_ERRORS,
  SAVINGS,
  SETUP_REASONS,
  SETUP_REVIEW,
  SETUP_SHEET,
  SETUP_TOTAL,
  STEP_ACTIONS,
  STEP_LABELS,
  STEPPER as STEPPER_WORDS,
  STUDENT_LOAN_OPTIONS,
} from "@flump/copy/onboarding";
import {
  AGE_ERROR,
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
  withUkAnswers,
} from "@flump/finance-engine/onboarding";
import type {
  HousingStatus,
  OnboardingArea,
  OnboardingSummary,
  OnboardingValues,
  PickedField,
  StepId,
  StepOutcome,
} from "@flump/finance-engine/onboarding";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { AccessibilityInfo, Platform, useWindowDimensions, View } from "react-native";
import type { Edge } from "react-native-safe-area-context";
import { Button } from "../../components/Button/Button";
import { CurrencyInput } from "../../components/CurrencyInput/CurrencyInput";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { FormField } from "../../components/FormField/FormField";
import { HomeEquityLine } from "../../components/HomeEquityLine/HomeEquityLine";
import { IconTile } from "../../components/IconTile/IconTile";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { IntroTour } from "../../components/IntroTour/IntroTour";
import { Money } from "../../components/Money/Money";
import { OnboardingHeading } from "../../components/OnboardingHeading/OnboardingHeading";
import { OnboardingStepper } from "../../components/OnboardingStepper/OnboardingStepper";
import {
  hasWorkings,
  OnboardingTotal,
  TotalWorkings,
} from "../../components/OnboardingTotal/OnboardingTotal";
import { OptionList } from "../../components/OptionList/OptionList";
import { PageWash } from "../../components/PageWash/PageWash";
import { PercentInput } from "../../components/PercentInput/PercentInput";
import { ProjectionNotice } from "../../components/ProjectionNotice/ProjectionNotice";
import { Screen } from "../../components/Screen/Screen";
import type { ScreenHandle } from "../../components/Screen/Screen";
import { SectionSwitchList } from "../../components/SectionSwitchList/SectionSwitchList";
import { SelectField } from "../../components/SelectField/SelectField";
import { SetupSheet, SheetRows } from "../../components/SetupSheet/SetupSheet";
import { Skeleton } from "../../components/Skeleton/Skeleton";
import { TaxRatesStatusBanner } from "../../components/TaxRatesStatusBanner/TaxRatesStatusBanner";
import { Text } from "../../components/Text/Text";
import { WholeNumberInput } from "../../components/WholeNumberInput/WholeNumberInput";
import { CHECK_IN } from "../../copy/checkIn";
import { SAVED_FIGURES } from "../../copy/offline";
import { isFeatureOn, useFeaturesRead } from "../../data/features";
import type { RolloutFeatures } from "../../data/features";
import { useImportsQuery } from "../../data/imports";
import { useOnboardingWrites } from "../../data/onboarding";
import { classifyApiError } from "../../data/problems";
import { parseOnboardingProfile, useProfile } from "../../data/profile";
import type { OnboardingProfile } from "../../data/profile";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import { trackAppEvent } from "../../data/visitCounting";
import { useKeyboardInset } from "../../device/keyboardInset";
import { useHardwareBack } from "../../device/useHardwareBack";
import { useAiSetUpOffer } from "../../features/ai-set-up/useAiSetUpOffer";
import { useAiSetUpVisit } from "../../features/ai-set-up/useAiSetUpVisit";
import { tourDue, pagesToSaveOnFinish } from "../../features/intro/introProfile";
import { useFinishTour } from "../../features/intro/useFinishTour";
import { useShownOnline } from "../../features/offline/useShownOnline";
import { reviewLine } from "../../features/onboarding/reviewLine";
import { stepTotal } from "../../features/onboarding/stepTotal";
import { useOnboardingForm } from "../../features/onboarding/useOnboardingForm";
import type { IntroTile } from "../../illustrations/introVisuals";
import { useScreenFocused } from "../../navigation/screenFocus";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { AiSetUp } from "../AiSetUp/AiSetUp";
import { SetUpBar } from "../AiSetUp/SetUpBar";
import { StartChoice } from "../AiSetUp/StartChoice";
import { StatusMessage } from "../StatusMessage/StatusMessage";
import { TermsRequired } from "../TermsRequired/TermsRequired";
import { createStyles, detailOver, PINNED_FROM, ROOMY_FROM } from "./Onboarding.styles";

const EDGES = ["right", "bottom", "left"] as const;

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
  /** Back from the tour's welcome or the first step: leaves set-up. */
  onLeave: () => void;
  address?: string;
  onRetry?: () => void;
  onOpenImports?: () => void;
  onOpenHistory?: () => void;
  /** The route's header: hidden while the tour or a step shows, as each has its own bar. */
  header?: (shown: boolean) => ReactNode;
}

/**
 * Setting up Flump (E12 S15, plan 9.10i), web's onboarding on a phone: the four steps, each a
 * sheet to write on with its total on the stub at the foot, the review and Finish, with "Save and
 * exit" from any step. What is asked,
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
  address,
  onRetry = () => undefined,
  onOpenImports = () => undefined,
  onOpenHistory = () => undefined,
  header,
}: OnboardingProps) {
  const profile = useProfile({ enabled: !offline });
  // Setup waits for the rollout flags too, so its steps never shrink under the person's thumb.
  const flags = useFeaturesRead({ enabled: !offline });
  const tour = useFinishTour(profile.data, flags.features, onGoStraightTo);
  const loading = !offline && ((profile.data === undefined && !profile.isError) || flags.waiting);
  const { visit, change } = useAiSetUpVisit();
  const inFile = visit.way === "file";
  const pastTour = profile.data !== undefined && !tourDue(profile.data) && !tour.leaving;
  const offer = useAiSetUpOffer(flags.features, {
    offline,
    wanted: pastTour && address !== undefined,
  });
  const canOffer = offer.open;
  const imports = useImportsQuery({ enabled: canOffer && !offline });
  const choosing =
    !offline &&
    visit.way === null &&
    (offer.waiting || (canOffer && imports.data === undefined && !imports.error));
  const skeleton = useDelayedLoading(loading || choosing);
  const importWaits = imports.data?.some((batch) => batch.status === "staged") === true;
  const undecided =
    visit.way !== null || loading || choosing || !pastTour
      ? null
      : canOffer
        ? importWaits
          ? "file"
          : "start"
        : "questions";
  useEffect(() => {
    if (undecided) {
      change({ way: undecided });
    }
  }, [undecided, change]);
  const shownOnline = useShownOnline(offline);
  // Set before leaving after Finish, so the saved `onboardingCompleted` is not a second redirect.
  const leaving = useRef(false);
  const [entered, setEntered] = useState(false);
  const finished = profile.data?.onboardingCompleted === true;
  useEffect(() => {
    if (finished && !inFile && !leaving.current) {
      leaving.current = true;
      onAlreadyFinished();
    }
  }, [finished, inFile, onAlreadyFinished]);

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
  if (
    loading ||
    choosing ||
    skeleton ||
    profile.data === undefined ||
    (finished && !(inFile && canOffer))
  ) {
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
  const stepEdges = header ? undefined : EDGES;
  const way = visit.way ?? undecided;
  const enter = (next: "start" | "questions" | "file") => () => {
    setEntered(true);
    change({ way: next, asked: null });
  };
  const left = (go: () => void) => () => {
    leaving.current = true;
    go();
  };
  if (canOffer && address !== undefined && way === "file") {
    return (
      <>
        {header?.(false)}
        <AiSetUp
          setUpDone={false}
          profile={profile.data}
          features={flags.features}
          address={address}
          offline={offline}
          marketingOrigin={marketingOrigin}
          edges={stepEdges}
          moved={entered}
          onStart={enter("start")}
          onQuestions={enter("questions")}
          onFinished={left(onFinished)}
          onLeave={left(onSavedAndExit)}
          onRetry={onRetry}
          onSignOut={onSignOut}
          onOpenImports={onOpenImports}
          onOpenHistory={onOpenHistory}
        />
      </>
    );
  }
  if (canOffer && way === "start") {
    return (
      <>
        {header?.(false)}
        <StartWay
          offline={offline}
          edges={stepEdges}
          moved={entered}
          onQuestions={enter("questions")}
          onFile={enter("file")}
          onLeave={left(onLeave)}
          onSavedAndExit={left(onSavedAndExit)}
        />
      </>
    );
  }
  // Answers saved with "Save and exit" come back, as web's `valuesFromProfile`.
  const initial = valuesFromProfile(saved);
  return (
    <>
      {header?.(false)}
      <Flow
        edges={stepEdges}
        onLeave={canOffer ? enter("start") : onLeave}
        initial={initial}
        saved={saved}
        features={flags.features}
        offline={offline}
        onFinished={left(onFinished)}
        onSavedAndExit={left(onSavedAndExit)}
      />
    </>
  );
}

function StartWay({
  offline,
  edges,
  moved,
  onQuestions,
  onFile,
  onLeave,
  onSavedAndExit,
}: {
  offline: boolean;
  edges: ReadonlyArray<Edge> | undefined;
  moved: boolean;
  onQuestions: () => void;
  onFile: () => void;
  onLeave: () => void;
  onSavedAndExit: () => void;
}) {
  const writes = useOnboardingWrites();
  const [leaving, setLeaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const saveAndExit = async () => {
    setLeaving(true);
    setFailed(false);
    if ((await writes.saveDraft({})) === "saved") {
      onSavedAndExit();
      return;
    }
    setLeaving(false);
    setFailed(true);
  };
  return (
    <StartChoice
      page={{
        bar: (
          <SetUpBar
            onBack={onLeave}
            leaveLabel={HEADER.saveAndExit}
            leaving={leaving}
            disabled={offline}
            onExit={() => void saveAndExit()}
          />
        ),
        edges,
        offline,
        moved,
        alert: failed ? SAVE_ERRORS.saveAndExit : null,
      }}
      onQuestions={onQuestions}
      onFile={onFile}
    />
  );
}

function Flow({
  edges,
  onLeave,
  initial,
  saved,
  features,
  offline,
  onFinished,
  onSavedAndExit,
}: {
  edges: ReadonlyArray<Edge> | undefined;
  onLeave: () => void;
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
  const { step, back: formBack } = form;
  const answered = PICKED_FIELD_KEYS.filter(
    (field) => form.values[field] !== null && !asked.includes(field),
  );
  if (answered.length > 0) {
    setAsked([...asked, ...answered]);
  }
  const openValues = withoutClosedAreaAnswers(form.values, isAreaOn);
  // In the UK a yearly salary is asked; outside it take-home pay is typed, with no UK tax question.
  const ukRules = usesUkRules(saved?.country);
  const values = ukRules ? withUkAnswers(openValues) : withoutUkAnswers(openValues);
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
  // Each step's buttons take the last one's place, so a fast second tap would press the next step's.
  const movedAt = useRef(0);
  const settled = () => Date.now() - movedAt.current > STEP_SETTLE_MS;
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
      if (!settled()) {
        return;
      }
      movedAt.current = Date.now();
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
  const alertText = exitError ?? finishError;
  const back = step > 1 ? move(form.back) : onLeave;
  const inFront = useScreenFocused();
  const stepBack = useCallback(() => {
    setMoved(true);
    formBack();
  }, [formBack]);
  useHardwareBack(inFront && step > 1 && !submitting && !exiting ? stepBack : null);

  const largeText = useLargeText();
  const window = useWindowDimensions();
  const keyboard = useKeyboardInset();
  const pinned = !largeText && window.height >= PINNED_FROM;
  const look = STEP_LOOK[stepId];
  const cannotFinish = !summary.canFinish || submitting || offline;
  const comesTo = stepTotal(stepId, values, summary);
  const detail = pinned ? detailOver(window.height - keyboard) : "full";
  const total = (
    <OnboardingTotal total={comesTo} detail={detail}>
      {/* Beside the buttons: the top of the page can be scrolled away when a save fails. */}
      {alertText ? (
        <InlineAlert
          message={alertText}
          testID={exitError ? "onboarding-alert" : "onboarding-finish-error"}
        />
      ) : null}
      <View style={styles.actions}>
        {stepId === "housing" || stepId === "savings" ? (
          <Button
            label={STEP_ACTIONS.skip}
            variant="outline"
            onPress={move(form.skip)}
            testID="onboarding-skip"
          />
        ) : null}
        {stepId === "review" ? (
          <Button
            label={submitting ? REVIEW.saving : REVIEW.finish}
            pending={submitting}
            disabled={cannotFinish}
            style={styles.next}
            onPress={() => (settled() ? void finish() : undefined)}
            testID="onboarding-finish"
          />
        ) : (
          <Button
            label={STEP_ACTIONS.next}
            style={styles.next}
            onPress={move(form.next)}
            testID="onboarding-next"
          />
        )}
      </View>
    </OnboardingTotal>
  );
  const description = {
    income: ukRules ? INCOME.description : INCOME.descriptionOutsideUk,
    housing: HOUSING.description,
    savings: SAVINGS.description,
    review: SETUP_REVIEW.line,
  }[stepId];

  return (
    <Screen
      edges={edges}
      keyboardAware
      ref={screenRef}
      backdrop={<PageWash tint={look.wash} />}
      header={
        <OnboardingStepper
          labels={stepper}
          current={step}
          busy={submitting || exiting}
          onBack={back}
          testID="onboarding-stepper"
        >
          <Button
            label={HEADER.saveAndExit}
            variant="link"
            size="sm"
            pending={exiting}
            disabled={offline || exiting || submitting}
            onPress={() => void saveAndExit()}
            testID="onboarding-save-and-exit"
          />
        </OnboardingStepper>
      }
      footer={pinned ? total : undefined}
      testID="onboarding"
    >
      {ukRules ? <TaxRatesStatusBanner rates={ratesContext} /> : null}
      {offline ? (
        <InlineAlert message={SAVED_FIGURES.changes} tone="info" testID="onboarding-offline" />
      ) : null}
      <OnboardingHeading step={stepId} title={STEP_LABELS[stepId]} description={description} />
      <View>
        <SetupSheet title={SETUP_SHEET[stepId]} tile={look.tile}>
          {stepId === "income" ? (
            <IncomeFields
              styles={styles}
              values={values}
              update={form.update}
              showMissing={form.showMissing}
              ukRules={ukRules}
            />
          ) : null}
          {stepId === "housing" ? (
            <HousingFields
              styles={styles}
              values={values}
              update={form.update}
              setHousingStatus={form.setHousingStatus}
              isShown={isShown}
              comesIn={
                window.height >= ROOMY_FROM && summary.hasIncome && !summary.takeHomeRefusal
                  ? summary.monthlyTakeHome
                  : null
              }
            />
          ) : null}
          {stepId === "savings" ? (
            <SavingsFields styles={styles} values={values} update={form.update} isShown={isShown} />
          ) : null}
          {stepId === "review" ? (
            <Review
              styles={styles}
              values={values}
              steps={steps}
              summary={summary}
              switches={openSettingsSwitches(features, saved?.country).filter((key) =>
                isPageEnabled(pages, key),
              )}
              alwaysOn={openAlwaysNames(features)}
              picked={picked}
              isSwitchOn={(key) => switches[key] !== false}
              onSwitch={(key, on) => setSwitches((now) => ({ ...now, [key]: on }))}
              outcomes={form.outcomes}
              submitting={submitting}
              saveState={!attempted ? "idle" : profileSaved ? "partial" : "unconfirmed"}
              onEdit={move(form.goTo)}
              onFixMissing={move(form.goToMissing)}
            />
          ) : null}
          {/* Over a brief total: typing never makes it taller, so it covers nothing it did not. */}
          {detail !== "full" && hasWorkings(comesTo) ? (
            <View style={styles.workings} testID="onboarding-workings">
              <TotalWorkings total={comesTo} />
            </View>
          ) : null}
        </SetupSheet>
        {pinned ? null : total}
      </View>
    </Screen>
  );
}

type Styles = ReturnType<typeof createStyles>;
type Update = (patch: Partial<OnboardingValues>) => void;

/** How long a new step ignores presses: past a fast double tap, well under a considered one. */
const STEP_SETTLE_MS = 350;

/** Each step's stamp on its sheet, and the faint wash behind the page. */
const STEP_LOOK: Readonly<
  Record<
    StepId,
    { readonly tile: IntroTile; readonly wash: "surface.tint.teal" | "surface.tint.sky" }
  >
> = {
  income: { tile: { name: "briefcase", tone: "rose" }, wash: "surface.tint.teal" },
  housing: { tile: { name: "house", tone: "teal" }, wash: "surface.tint.teal" },
  savings: { tile: { name: "landmark", tone: "sky" }, wash: "surface.tint.sky" },
  review: { tile: { name: "trending-up", tone: "teal" }, wash: "surface.tint.teal" },
};

function IncomeFields({
  styles,
  values,
  update,
  showMissing,
  ukRules,
}: {
  styles: Styles;
  values: OnboardingValues;
  update: Update;
  showMissing: boolean;
  /** False outside the UK: take-home pay is typed, and no tax region or student loan is asked. */
  ukRules: boolean;
}) {
  const largeText = useLargeText();
  const employment: ReadonlyArray<{
    value: OnboardingValues["employmentType"];
    label: string;
    description: string;
  }> = ukRules ? EMPLOYMENT_OPTIONS : EMPLOYMENT_OPTIONS_OUTSIDE_UK;
  const income = ukRules ? values.grossSalary : values.monthlyTakeHome;
  const label = ukRules ? INCOME.grossLabel : INCOME.takeHomeLabel;
  const missing = ukRules ? INCOME.missingGross : INCOME.missingTakeHome;
  const regionError = showMissing && values.taxRegion === null ? INCOME.missingRegion : null;
  const age = (
    <FormField label={INCOME.ageLabel} error={isInvalidAge(values.age) ? AGE_ERROR : null}>
      <WholeNumberInput
        value={values.age}
        onValueChange={(next) => update({ age: next })}
        accessibilityLabel={INCOME.ageLabel}
        testID="onboarding-age"
      />
    </FormField>
  );
  return (
    <>
      <View style={styles.row}>
        <OptionList
          label={INCOME.employmentLegend}
          variant="segmented"
          options={employment}
          value={values.employmentType}
          onChange={(employmentType) => update({ employmentType })}
          testID="onboarding-employment"
        />
      </View>
      <View style={styles.hero}>
        <FormField label={label} error={showMissing && (income ?? 0) <= 0 ? missing : null}>
          <CurrencyInput
            look="hero"
            suffix={ukRules ? SETUP_SHEET.aYear : SETUP_SHEET.aMonth}
            value={income}
            onValueChange={(next) =>
              update(ukRules ? { grossSalary: next } : { monthlyTakeHome: next })
            }
            accessibilityLabel={label}
            testID={ukRules ? "onboarding-gross" : "onboarding-take-home"}
          />
        </FormField>
      </View>
      {ukRules ? (
        <View style={styles.row}>
          <OptionList
            label={INCOME.regionLabel}
            hint={INCOME.regionHint}
            variant="pills"
            options={REGION_OPTIONS}
            value={values.taxRegion}
            onChange={(taxRegion) => update({ taxRegion })}
            testID="onboarding-region"
          />
          {regionError ? (
            <Text textStyle="body.sm" color="danger" accessibilityLiveRegion="polite">
              {regionError}
            </Text>
          ) : null}
        </View>
      ) : null}
      <SheetRows>
        <View style={largeText ? styles.pairStacked : styles.pair}>
          {/* Kept as views of their own, or TalkBack reads both labels before either box. */}
          <View collapsable={false} style={largeText ? null : styles.age}>
            {age}
          </View>
          <View collapsable={false} style={largeText ? null : styles.loan}>
            {ukRules ? (
              <FormField label={INCOME.studentLoanLabel}>
                <SelectField
                  label={INCOME.studentLoanLabel}
                  options={STUDENT_LOAN_OPTIONS}
                  value={loanPlan(values.studentLoanPlan)}
                  onChange={(studentLoanPlan) => update({ studentLoanPlan })}
                  testID="onboarding-student-loan"
                />
              </FormField>
            ) : null}
          </View>
        </View>
      </SheetRows>
    </>
  );
}

/** One amount written at the end of its row. */
function AmountRow({
  label,
  hint,
  value,
  onChange,
  testID,
}: {
  label: string;
  hint?: string;
  value: number | null;
  onChange: (value: number | null) => void;
  testID: string;
}) {
  return (
    <FormField layout="row" label={label} hint={hint}>
      <CurrencyInput
        look="line"
        value={value}
        onValueChange={onChange}
        accessibilityLabel={label}
        testID={testID}
      />
    </FormField>
  );
}

type IsShown = (field: keyof OnboardingValues) => boolean;

/** Each housing answer's stamp. */
const HOUSING_TILE: Readonly<Record<HousingStatus, IntroTile>> = {
  renting: { name: "building-2", tone: "sky" },
  mortgage: { name: "house", tone: "teal" },
  own_outright: { name: "key-round", tone: "teal" },
  living_with_family: { name: "user-plus", tone: "rose" },
};
const HOUSING_ANSWERS = HOUSING_OPTIONS.map((option) => ({
  value: option.value,
  label: option.label,
  tile: HOUSING_TILE[option.value],
}));

function HousingFields({
  styles,
  values,
  update,
  setHousingStatus,
  isShown,
  comesIn,
}: {
  styles: Styles;
  values: OnboardingValues;
  update: Update;
  setHousingStatus: (status: HousingStatus) => void;
  /** Whether to ask for an answer (its rollout area is open). */
  isShown: IsShown;
  /** The month's take-home, first among its rows; null where there is no room or no figure. */
  comesIn: number | null;
}) {
  const status = values.housingStatus;
  const costField = status && isShown("monthlyHousingCost") ? COST_FIELD[status] : undefined;
  // The home's value and mortgage feed Mortgage; they wait while that area is not open.
  const asksHome = ownsHome(status) && isShown("propertyValue");
  const mortgageBalance = status === "mortgage" ? values.mortgageBalance : null;
  return (
    <>
      {isShown("housingStatus") ? (
        <View style={styles.row}>
          <OptionList
            label={HOUSING.legend}
            variant="stamps"
            options={HOUSING_ANSWERS}
            value={status}
            onChange={setHousingStatus}
            testID="onboarding-housing"
          />
        </View>
      ) : null}
      <SheetRows>
        {comesIn === null ? null : (
          <View style={styles.readOnly} testID="onboarding-comes-in">
            <Text textStyle="label.md">{SETUP_SHEET.comesIn}</Text>
            <Money value={comesIn} size="lg" />
          </View>
        )}
        {costField ? (
          <AmountRow
            label={costField.label}
            hint={costField.hint}
            value={values.monthlyHousingCost}
            onChange={(monthlyHousingCost) => update({ monthlyHousingCost })}
            testID="onboarding-housing-cost"
          />
        ) : null}
        {asksHome ? (
          <AmountRow
            label={HOUSING.homeValueLabel}
            value={values.propertyValue}
            onChange={(propertyValue) => update({ propertyValue })}
            testID="onboarding-home-value"
          />
        ) : null}
        {asksHome && status === "mortgage" ? (
          <AmountRow
            label={HOUSING.mortgageLabel}
            value={values.mortgageBalance}
            onChange={(next) => update({ mortgageBalance: next })}
            testID="onboarding-mortgage-balance"
          />
        ) : null}
        {/* Setup asks no share, so the equity is the whole home's. */}
        {asksHome && (values.propertyValue ?? 0) > 0 ? (
          <HomeEquityLine
            homeValue={values.propertyValue}
            mortgageBalance={mortgageBalance}
            plain
            testID="onboarding-home-equity"
          />
        ) : null}
        {isShown("monthlyOtherOutgoings") ? (
          <AmountRow
            label={HOUSING.otherLabel}
            hint={HOUSING.otherHint}
            value={values.monthlyOtherOutgoings}
            onChange={(monthlyOtherOutgoings) => update({ monthlyOtherOutgoings })}
            testID="onboarding-other"
          />
        ) : null}
      </SheetRows>
    </>
  );
}

/** Web's pension contribution limit on this step. */
const PENSION_PERCENT_MAX = 50;

function GroupTitle({ styles, children }: { styles: Styles; children: string }) {
  return (
    <View style={styles.group}>
      <Text textStyle="heading.sm" accessibilityRole="header" style={styles.groupTitle}>
        {children}
      </Text>
    </View>
  );
}

function SavingsFields({
  styles,
  values,
  update,
  isShown,
}: {
  styles: Styles;
  values: OnboardingValues;
  update: Update;
  isShown: IsShown;
}) {
  const has = isShown("cashSavings") || isShown("pensionPot") || isShown("pensionPercent");
  return (
    <>
      {has ? <GroupTitle styles={styles}>{SETUP_TOTAL.have}</GroupTitle> : null}
      <SheetRows>
        {isShown("cashSavings") ? (
          <AmountRow
            label={SAVINGS.cashLabel}
            value={values.cashSavings}
            onChange={(cashSavings) => update({ cashSavings })}
            testID="onboarding-cash"
          />
        ) : null}
        {isShown("pensionPot") ? (
          <AmountRow
            label={SAVINGS.potLabel}
            value={values.pensionPot}
            onChange={(pensionPot) => update({ pensionPot })}
            testID="onboarding-pot"
          />
        ) : null}
        {isShown("pensionPercent") ? (
          <FormField layout="row" label={SAVINGS.percentLabel} hint={SAVINGS.percentHint}>
            <PercentInput
              look="line"
              value={values.pensionPercent}
              decimals={1}
              holdOnBlur={(v) => Math.min(v, PENSION_PERCENT_MAX)}
              onValueChange={(pensionPercent) => update({ pensionPercent })}
              accessibilityLabel={SAVINGS.percentSpoken}
              testID="onboarding-percent"
            />
          </FormField>
        ) : null}
      </SheetRows>
      {isShown("unsecuredDebt") ? (
        <>
          <GroupTitle styles={styles}>{SETUP_TOTAL.owe}</GroupTitle>
          <SheetRows>
            <AmountRow
              label={SAVINGS.debtLabel}
              hint={SAVINGS.debtHint}
              value={values.unsecuredDebt}
              onChange={(unsecuredDebt) => update({ unsecuredDebt })}
              testID="onboarding-debt"
            />
          </SheetRows>
        </>
      ) : null}
    </>
  );
}

type LoanPlan = (typeof STUDENT_LOAN_OPTIONS)[number]["value"];
/** A saved plan the list does not have reads as none, as the engine drops it on save. */
const loanPlan = (value: string): LoanPlan =>
  STUDENT_LOAN_OPTIONS.find((option) => option.value === value)?.value ?? "NONE";

/** Web's `FinishSummary`: what will be saved and what shows in the menu. Finish is on the stub. */
function Review({
  styles,
  values,
  steps,
  summary,
  switches,
  alwaysOn,
  picked,
  isSwitchOn,
  onSwitch,
  outcomes,
  submitting,
  saveState,
  onEdit,
  onFixMissing,
}: {
  styles: Styles;
  values: OnboardingValues;
  steps: ReadonlyArray<StepId>;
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
  submitting: boolean;
  saveState: "idle" | "partial" | "unconfirmed";
  onEdit: (step: number) => void;
  onFixMissing: () => void;
}) {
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
    <View style={styles.review} testID="onboarding-review">
      {summary.missingForFinish ? (
        <View style={styles.notice} testID="onboarding-missing">
          <Text accessibilityLiveRegion="polite">{missingLine}</Text>
          <Button label={REVIEW.editIncome} variant="outline" size="sm" onPress={onFixMissing} />
        </View>
      ) : null}
      {saveState !== "idle" ? (
        <View style={styles.notice}>
          <Text color="secondary" testID="onboarding-saved-note">
            {REVIEW.savedNotes[saveState]}
          </Text>
        </View>
      ) : null}
      <SheetRows>
        {steps
          .filter((id) => id !== "review")
          .map((id) => (
            <View key={id} style={styles.reviewRow} testID={`onboarding-review-${id}`}>
              <IconTile {...STEP_LOOK[id].tile} growWithText={false} />
              <View style={styles.reviewWords}>
                <Text textStyle="heading.sm" accessibilityRole="header">
                  {STEP_LABELS[id]}
                </Text>
                <Text textStyle="body.sm" color="secondary" tabular>
                  {reviewLine(id, values) ??
                    (outcomes[id] === "skipped" ? REVIEW.skipped : REVIEW.nothingAdded)}
                </Text>
              </View>
              <Button
                label={REVIEW.edit}
                accessibilityLabel={REVIEW.editGroup(STEP_LABELS[id])}
                variant="link"
                size="sm"
                disabled={submitting}
                style={styles.edit}
                onPress={() => onEdit(steps.indexOf(id) + 1)}
              />
            </View>
          ))}
      </SheetRows>
      <GroupTitle styles={styles}>{SETUP_REVIEW.switchesTitle}</GroupTitle>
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
      <View style={styles.notes}>
        <Text textStyle="body.sm" color="secondary">
          {[SETUP_REVIEW.always(alwaysOn), SETUP_REVIEW.more].join(" ").trim()}
        </Text>
        <ProjectionNotice />
      </View>
    </View>
  );
}
