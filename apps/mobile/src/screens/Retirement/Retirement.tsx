import { HOUSEHOLD_RETIREMENT } from "@flump/copy/household";
import { HOUSEHOLD_SWITCH } from "@flump/copy/householdSwitch";
import { NOT_SET, contributionInputError } from "@flump/copy/pension";
import {
  ageInputError,
  extraMonthlyInputError,
  PERIOD,
  PLAN_DETAILS,
  planDetailsSummary,
  RETIREMENT_PAGE,
  ZONE,
} from "@flump/copy/retirement";
import { getUkCalendarDate } from "@flump/finance-engine/check-in";
import {
  RETIREMENT_EXTRA_MONTHLY_MAX,
  RETIREMENT_PLAN_SAVED,
  retirementPlanFormSeed,
  retirementWholePounds,
  selectRetirementScenario,
  untilAgeText,
} from "@flump/finance-engine/retirement";
import type {
  RetirementInputBounds,
  RetirementPage,
  RetirementPeriod,
  RetirementPlanSaveBody,
  RetirementScenario,
  RetirementScenarioValues,
  RetirementStatePensionField,
} from "@flump/finance-engine/retirement";
import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { Linking, View } from "react-native";
import type { ScrollViewInstance } from "react-native";
import { Button } from "../../components/Button/Button";
import { CollapsibleSection } from "../../components/CollapsibleSection/CollapsibleSection";
import { DataList } from "../../components/DataList/DataList";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { HeroFigure } from "../../components/HeroFigure/HeroFigure";
import { HouseholdRetirement } from "../../components/HouseholdRetirement/HouseholdRetirement";
import { KpiStrip } from "../../components/KpiStrip/KpiStrip";
import { MoneyHelperGuidance } from "../../components/MoneyHelperGuidance/MoneyHelperGuidance";
import { OptionList } from "../../components/OptionList/OptionList";
import type { PressableRef } from "../../components/Pressable/Pressable";
import { RetirementPlanForm } from "../../components/RetirementPlanForm/RetirementPlanForm";
import type { RetirementPlanFormProps } from "../../components/RetirementPlanForm/RetirementPlanForm";
import { retirementWhatIfParts } from "../../components/RetirementWhatIf/RetirementWhatIf";
import type { RetirementInputKey } from "../../components/RetirementWhatIf/RetirementWhatIf";
import { RulesDrawer } from "../../components/RulesDrawer/RulesDrawer";
import { ScenarioZone } from "../../components/ScenarioZone/ScenarioZone";
import { Screen } from "../../components/Screen/Screen";
import { useSaidNotSaved } from "../../components/SheetModal/savingOff";
import { Text } from "../../components/Text/Text";
import { unreadableError } from "../../components/ToolInputs/ToolInputs";
import { CHECK_IN } from "../../copy/checkIn";
import { OFFLINE_EDITS } from "../../copy/offline";
import { useBudgetEntriesQuery } from "../../data/budget";
import { useCheckInQueries } from "../../data/checkIn";
import { useFeaturesRead } from "../../data/features";
import {
  useHouseholdMembership,
  useHouseholdRetirement,
  useHouseholdRetirementSharing,
  useHouseholdRetirementTarget,
} from "../../data/household";
import { PROFILE_ROW, RETIREMENT_PLAN_ROW } from "../../data/outbox";
import { useNotSentNote, useOutboxContext, useRowWaitsToSend } from "../../data/OutboxProvider";
import { RETIREMENT_PROFILE_FIELDS } from "../../data/profile";
import { useRetirementPlan, useSaveRetirementPlan } from "../../data/retirementPlan";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import { focusScreenReader } from "../../device/focusScreenReader";
import {
  selfEmployedPensionsDrawer,
  unusedPensionSavingsDrawer,
} from "../../features/retirement/rulesDrawers";
import { retirementPounds, useRetirementData } from "../../features/retirement/useRetirementData";
import type {
  RetirementDataState,
  RetirementReady,
} from "../../features/retirement/useRetirementData";
import { useExample } from "../../navigation/exampleMode";
import { ShellContext } from "../../navigation/shell";
import { usePageLayout } from "../../theme/pageColumn";
import { useRememberedOpen } from "../../theme/SectionOpenProvider/SectionOpenProvider";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { NotSetUp } from "../NotSetUp/NotSetUp";
import { Offline } from "../Offline/Offline";
import { TermsRequired } from "../TermsRequired/TermsRequired";
import { createStyles } from "./Retirement.styles";

/** Under the stack header, which pads the top. */
const EDGES = ["right", "bottom", "left"] as const;
/**
 * What the page is worked out from that a change waiting on this phone can be to: the plan and the
 * profile fields the estimate reads.
 */
const RETIREMENT_ROWS = [
  RETIREMENT_PLAN_ROW,
  { row: PROFILE_ROW, fields: RETIREMENT_PROFILE_FIELDS },
];

export interface RetirementProps {
  onSignOut: () => void;
  marketingOrigin: string;
  onAddBirthYear: () => void;
  /** The app's Pension page ("Change them on the Pension page", ruling 8). */
  onOpenPension: () => void;
  /** Injected clock for tests. */
  now?: () => Date;
}

/**
 * Retirement plan (E12 S21, plan 9.10f): web's Retirement plan page for the same rows, in its
 * order: the line under the header's title, the hero with its prompts and `explain`, the refusal
 * line, the strip of four, "Your plan details" (`RetirementPlanForm` online, or the read-only list
 * offline) in a collapsible section (choice E, 9 Dec 2026), the what-if closed under them, the two
 * rule drawers and the MoneyHelper line.
 * The hero and strip are built on saved data only; the what-if's inputs send nothing and move no
 * saved figure. Every figure and sentence comes from the engine (`@flump/finance-engine/retirement`).
 */
export function Retirement({
  onSignOut,
  marketingOrigin,
  onAddBirthYear,
  onOpenPension,
  now = () => new Date(),
}: RetirementProps) {
  const shell = useContext(ShellContext);
  const offline = shell?.offline ?? false;
  const flags = useFeaturesRead({ enabled: !offline });
  // Figures for a year or a month (`retirementMonthly`, a dark area, so unknown flags count as
  // off). A view only: nothing saves it, and each visit starts with the yearly figures.
  const offersMonths = flags.features?.includes("retirementMonthly") === true;
  const [chosenPeriod, setChosenPeriod] = useState<RetirementPeriod>("year");
  const period = offersMonths ? chosenPeriod : "year";
  const offersSpendingSteps = flags.features?.includes("retirementSpendingByAge") === true;
  const offersFinalSalary = flags.features?.includes("retirementFinalSalary") === true;
  const data = useRetirementData({
    offline,
    now,
    period,
    countSpendingSteps: offersSpendingSteps,
    countFinalSalary: offersFinalSalary,
    countLifetimeIsaBonus: flags.features?.includes("retirementLifetimeIsa") === true,
  });
  const { refreshAll } = useCheckInQueries();
  const budget = useBudgetEntriesQuery();
  const plan = useRetirementPlan();
  // Retirement for two (E34 C7): the switch shows only online, to a household member. The probe
  // fails closed, so with the backend's household switch off (a 404) nothing changes here.
  // The probe waits for the rollout flags' first read, so a closed area is never asked.
  const household = useHouseholdMembership({
    enabled: !offline && !flags.waiting,
    features: flags.features,
  });
  const [viewMode, setViewMode] = useState<ViewMode>("me");
  const showSwitch = !offline && household.membership !== null;
  const mode: ViewMode = showSwitch ? viewMode : "me";
  const offersPeriod =
    offersMonths && mode === "me" && data.status === "ready" && data.page.saved.plan !== null;
  const skeleton = useDelayedLoading(data.status === "loading");
  const scroll = useRef<ScrollViewInstance>(null);
  const detailsY = useRef<number | null>(null);
  if (data.status === "error" && data.problem === "termsNotAccepted") {
    return (
      <TermsRequired
        marketingOrigin={marketingOrigin}
        onRetry={data.retry}
        onSignOut={onSignOut}
        edges={EDGES}
      />
    );
  }
  if (data.status === "notSetUp") {
    return <NotSetUp edges={EDGES} />;
  }
  if (data.status === "offline") {
    // Restored offline with no sealed plan: this page alone shows Offline (ruling 1).
    return <Offline onRetry={shell?.retry ?? (() => {})} onSignOut={onSignOut} />;
  }
  const onRefresh = () =>
    Promise.all([refreshAll(), budget.refetch(), plan.refetch(), household.refetch()]).then(
      () => undefined,
    );
  const showDetails = () => {
    if (detailsY.current !== null) {
      scroll.current?.scrollTo({ y: detailsY.current, animated: false });
    }
  };
  return (
    <Screen
      edges={EDGES}
      column="wide"
      testID="retirement"
      onRefresh={onRefresh}
      scrollRef={scroll}
      keyboardAware
    >
      {/* The title is the header's page title ("Retirement plan"). */}
      {data.status === "ready" ? (
        <Text color="secondary" testID="retirement-subtitle">
          {data.page.subtitle}
        </Text>
      ) : null}
      {showSwitch ? (
        <OptionList
          label={HOUSEHOLD_SWITCH.label}
          labelHidden
          variant="segmented"
          options={VIEW_OPTIONS}
          value={mode}
          onChange={setViewMode}
          testID="retirement-view-switch"
        />
      ) : null}
      {offersPeriod ? (
        <OptionList
          label={PERIOD.label}
          variant="segmented"
          options={PERIOD.options}
          value={period}
          onChange={setChosenPeriod}
          testID="retirement-period"
        />
      ) : null}
      {mode === "household" && household.membership ? (
        <HouseholdView
          countsFinalSalary={offersFinalSalary}
          withName={household.membership.withName}
          currenciesDiffer={household.membership.currenciesDiffer}
          sharesRetirementEstimate={household.membership.sharesRetirementEstimate}
        />
      ) : (
        <Body
          data={data}
          skeleton={skeleton}
          offline={offline}
          offersSpendingSteps={offersSpendingSteps}
          offersFinalSalary={offersFinalSalary}
          offersLowerPay={flags.features?.includes("retirementLowerPay") === true}
          onAddBirthYear={onAddBirthYear}
          onOpenPension={onOpenPension}
          onShowDetails={showDetails}
          onDetailsLayout={(y) => {
            detailsY.current = y;
          }}
        />
      )}
    </Screen>
  );
}

/** Whose figures the page shows: the person's own (today's page) or the household's. */
type ViewMode = "me" | "household";

const VIEW_OPTIONS = [
  { value: "me", label: HOUSEHOLD_SWITCH.me },
  { value: "household", label: HOUSEHOLD_SWITCH.household },
] as const satisfies ReadonlyArray<{ value: ViewMode; label: string }>;

/**
 * The Household view's reads and writes (E34 C7): `GET /household/retirement` only while it is
 * shown, the target and the person's own sharing switch, each read again after a write.
 */
function HouseholdView({
  withName,
  currenciesDiffer,
  sharesRetirementEstimate,
  countsFinalSalary,
}: {
  withName: string | null;
  /** The two people use different currencies: no household figure is asked for or shown. */
  currenciesDiffer: boolean;
  sharesRetirementEstimate: boolean;
  countsFinalSalary: boolean;
}) {
  const retirement = useHouseholdRetirement({ enabled: !currenciesDiffer });
  const sharing = useHouseholdRetirementSharing(sharesRetirementEstimate);
  const target = useHouseholdRetirementTarget();
  const [targetSuccess, setTargetSuccess] = useState<string | null>(null);
  const [targetError, setTargetError] = useState<string | null>(null);
  return (
    <HouseholdRetirement
      withName={withName}
      currenciesDiffer={currenciesDiffer}
      countsFinalSalary={countsFinalSalary}
      // Fail closed: a read that fails after an earlier one (the household ended, or the switch went
      // off) drops the figures held from before, the other person's included.
      retirement={retirement.isError ? null : (retirement.data ?? null)}
      failed={retirement.isError}
      onRetry={() => void retirement.refetch()}
      sharesRetirementEstimate={sharesRetirementEstimate}
      onShareChange={sharing.change}
      sharePending={sharing.pending}
      shareFailed={sharing.failure}
      onSaveTarget={(yearlyGbp) => {
        setTargetSuccess(null);
        setTargetError(null);
        target.mutate(yearlyGbp, {
          onSuccess: (answer) =>
            setTargetSuccess(
              answer.yearlyGbp === null
                ? HOUSEHOLD_RETIREMENT.targetCleared
                : HOUSEHOLD_RETIREMENT.targetSaved,
            ),
          onError: () => setTargetError(HOUSEHOLD_RETIREMENT.targetSaveFailed),
        });
      }}
      targetSaving={target.isPending}
      targetError={targetError}
      targetSuccess={targetSuccess}
      testID="retirement-household"
    />
  );
}

interface ReadyProps {
  offline: boolean;
  /** The what-if's "Lower pay before retirement" (a dark area, so unknown flags count as off). */
  offersLowerPay: boolean;
  /** "Spending that changes with age" in the plan details, and its lines (a dark area). */
  offersSpendingSteps: boolean;
  offersFinalSalary: boolean;
  onAddBirthYear: () => void;
  onOpenPension: () => void;
  /** Scrolls to "Your plan details" ("Add your plan details", "Update your details"). */
  onShowDetails: () => void;
  onDetailsLayout: (y: number) => void;
}

function Body({
  data,
  skeleton,
  ...props
}: {
  data: Exclude<RetirementDataState, { status: "notSetUp" } | { status: "offline" }>;
  skeleton: boolean;
} & ReadyProps) {
  if (data.status === "error") {
    // Never the hero's prompt for a failed read; out of step never blames the connection.
    return (
      <ErrorState
        heading={RETIREMENT_PAGE.loadErrorHeading}
        body={
          data.problem === "outOfStep" ? CHECK_IN.loadErrorOutOfStepBody : CHECK_IN.loadErrorBody
        }
        retryLabel={CHECK_IN.tryAgain}
        testID="retirement-error"
        retryTestID="retirement-retry"
        onRetry={data.retry}
      />
    );
  }
  if (data.status === "loading") {
    return skeleton ? (
      <HeroFigure
        label={RETIREMENT_PAGE.title}
        value={null}
        loading
        loadingLabel={RETIREMENT_PAGE.loading}
        testID="retirement-hero-loading"
      />
    ) : null;
  }
  return <Ready data={data} {...props} />;
}

/** What the person typed into the what-if, on screen only: never saved, never sent. */
interface ScenarioEdits {
  /** The switch and the two option lists. */
  choices: Partial<
    Pick<RetirementScenarioValues, "useQualifyingEarnings" | "growthCase" | "withdrawalMethod">
  >;
  /** What each typed input holds now: null while blank, NaN for words it cannot read. */
  typed: Partial<Record<RetirementInputKey, number | null>>;
  /** Why an input cannot take what it holds. The lower pay lines are the engine's. */
  errors: Partial<Record<RetirementInputKey, string>>;
}

/** The typed figures the what-if can use. A blank or refused input leaves the saved plan's. */
const usableFigures = ({ typed, errors }: ScenarioEdits) => {
  const usable: Partial<Record<RetirementInputKey, number>> = {};
  for (const key of TYPED_KEYS) {
    const value = typed[key] ?? null;
    if (value !== null && !errors[key]) {
      usable[key] = value;
    }
  }
  return usable;
};

/** Words an input could not read are held as NaN: the input itself then holds null. */
const shownFigure = (value: number | null) => (Number.isNaN(value) ? null : value);

const NO_EDITS: ScenarioEdits = { choices: {}, typed: {}, errors: {} };

/** Within the engine's bounds, in its steps (ages whole, the percentage in halves). */
const fits = (value: number, bounds: RetirementInputBounds, halves = false) =>
  value >= bounds.min &&
  value <= bounds.max &&
  (halves ? Number.isInteger(value * 2) : Number.isInteger(value));

/** Why an input cannot take what was typed, or undefined. A blank one stands for the saved plan. */
function inputError(
  key: RetirementInputKey,
  value: number | null,
  bounds: RetirementScenario["bounds"],
): string | undefined {
  if (value === null || key === "lowerPayFromAge" || key === "lowerPayYearly") {
    // Lower pay left blank is not used, and the engine says what a figure there must be.
    return undefined;
  }
  if (key === "employeePercent") {
    return Number.isNaN(value)
      ? unreadableError("percent", 1)
      : fits(value, bounds.contribution, true)
        ? undefined
        : contributionInputError(bounds.contribution.max);
  }
  if (key === "extraMonthly") {
    return Number.isNaN(value)
      ? unreadableError("money")
      : fits(value, bounds.extraMonthly)
        ? undefined
        : extraMonthlyInputError(retirementWholePounds(RETIREMENT_EXTRA_MONTHLY_MAX));
  }
  if (Number.isNaN(value)) {
    return unreadableError("whole");
  }
  return fits(value, bounds[key]) ? undefined : ageInputError(bounds[key].min, bounds[key].max);
}

function Ready({
  data,
  offline,
  offersLowerPay,
  offersSpendingSteps,
  offersFinalSalary,
  onAddBirthYear,
  onOpenPension,
  onShowDetails,
  onDetailsLayout,
}: { data: RetirementReady } & ReadyProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  // From 840 the what-if's inputs sit beside its outcome (web's `SimulatorSplitLayout` in the zone)
  // and "Pot each year" grows with the outcome's column, as web's chart does from `md`.
  const { wide } = usePageLayout();
  const { page, planArgs, today } = data;
  const [zoneOpen, setZoneOpen] = useState(false);
  const [edits, setEdits] = useState<ScenarioEdits>(NO_EDITS);
  const savePlan = useSaveRetirementPlan();
  // Offline on a phone that keeps changes (11 December 2026): the form stays and Save plan keeps
  // the change here to send on reconnect; otherwise offline shows the saved values read only.
  const keepsEdits = useOutboxContext() !== null;
  const savesLater = offline && keepsEdits;
  const saidNotSaved = useSaidNotSaved();
  // The saved details in place of their form: nothing can be saved offline or in an example.
  const readOnly = useExample() !== null || (offline && !savesLater);
  // A change waiting on this phone to the plan or to the profile it reads: said under the hero.
  const notSent = useNotSentNote(RETIREMENT_ROWS);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  // "It is sent once Flump can be reached" is true only while the plan waits, whatever else does.
  const planWaits = useRowWaitsToSend(RETIREMENT_PLAN_ROW);
  const savedLine = saveSuccess === OFFLINE_EDITS.kept && !planWaits ? null : saveSuccess;
  const [conflictCount, setConflictCount] = useState(0);
  // Open until the saved plan makes an estimate (the form is how to get one), then closed to its
  // summary and remembered on this phone (choice E). Read once, on arrival, as web's. A save does
  // not remount the screen here (web's does), so the section and its save message stay as they are.
  const [detailsOpen, setDetailsOpen] = useRememberedOpen(PLAN_DETAILS_KEY, !page.saved.plan);
  const detailsToggle = useRef<PressableRef>(null);
  const [detailsAsked, setDetailsAsked] = useState(0);
  // "Add your plan details" and "Update your details": shown now, not remembered (as a link to
  // the section on web), scrolled to, and a screen reader moved to the section's title.
  const openDetails = () => {
    setDetailsOpen(true, false);
    onShowDetails();
    setDetailsAsked((n) => n + 1);
  };
  // After the section is drawn open, so its title is not read as still collapsed.
  useEffect(() => {
    if (detailsAsked > 0) {
      focusScreenReader(detailsToggle.current);
    }
  }, [detailsAsked]);
  // "Add your State Pension forecast" on its card: the form opens with that box ready to type in.
  // Offline and read only there is no box, so it opens the saved details.
  const [focusField, setFocusField] = useState<RetirementPlanFormProps["focusField"]>(null);
  const openStatePensionField = (field: RetirementStatePensionField) => {
    if (offline && !savesLater) {
      openDetails();
      return;
    }
    setDetailsOpen(true, false);
    onShowDetails();
    setFocusField((was) => ({ field, key: (was?.key ?? 0) + 1 }));
  };
  const seed = page.scenarioSeed;
  const values = useMemo<RetirementScenarioValues>(
    () => ({ ...seed, ...edits.choices, ...usableFigures(edits) }),
    [seed, edits],
  );
  const changed = SCENARIO_KEYS.filter((key) => values[key] !== seed[key]);
  const isModified = changed.length > 0;
  const contributionEdited = changed.includes("employeePercent");
  const scenario = useMemo(
    () =>
      selectRetirementScenario({
        page,
        planArgs,
        values,
        isModified,
        contributionEdited,
        offersLowerPay,
        now: today,
        formatPounds: retirementPounds,
      }),
    [page, planArgs, values, isModified, contributionEdited, offersLowerPay, today],
  );

  const onType = (key: RetirementInputKey, value: number | null) => {
    const error = inputError(key, value, scenario.bounds);
    setEdits((was) => {
      const typed = { ...was.typed, [key]: value };
      const errors = { ...was.errors, [key]: error };
      if (key === "retirementAge" && ((typed.planToAge ?? null) === null || errors.planToAge)) {
        // Another retirement age moves the plan-to-age limits, so a plan-to-age that was blank or
        // refused under the old ones goes back to the figure the result uses.
        delete typed.planToAge;
        delete errors.planToAge;
      }
      return { ...was, typed, errors };
    });
  };
  const onChange = <K extends "useQualifyingEarnings" | "growthCase" | "withdrawalMethod">(
    key: K,
    value: RetirementScenarioValues[K],
  ) => setEdits((was) => ({ ...was, choices: { ...was.choices, [key]: value } }));

  const handleSavePlan = async (
    body: RetirementPlanSaveBody,
    updatedAt: string | null | undefined,
    changedElsewhere: boolean,
  ) => {
    if (offline && !savesLater) {
      return;
    }
    setFocusField(null);
    setSaving(true);
    setSaveError(null);
    setSaveSuccess(null);
    try {
      const result = changedElsewhere ? "conflict" : await savePlan(body, updatedAt);
      // What happened to this save (kept here, or sent), whatever the network.
      if (result === "kept") {
        setSaveSuccess(OFFLINE_EDITS.kept);
      } else if (result === "saved") {
        setSaveSuccess(RETIREMENT_PLAN_SAVED);
      } else if (result === "unchanged") {
        setSaveSuccess(PLAN_DETAILS.nothingToSave);
      } else if (result === "conflict") {
        setSaveError(PLAN_DETAILS.conflict);
        // Re-seed the form from the freshly fetched plan after a 412.
        setConflictCount((n) => n + 1);
      } else {
        setSaveError(PLAN_DETAILS.saveFailed);
      }
    } finally {
      setSaving(false);
    }
  };

  const hero = page.hero;
  const heroAction =
    hero.emptyAction === "addBirthYear"
      ? {
          label: RETIREMENT_PAGE.addBirthYear,
          onPress: onAddBirthYear,
          testID: "retirement-add-birth-year",
        }
      : hero.emptyAction === "addPlanDetails"
        ? {
            label: RETIREMENT_PAGE.addPlanDetails,
            onPress: openDetails,
            testID: "retirement-add-plan-details",
          }
        : undefined;
  const errors = { ...edits.errors, ...scenario.lowerPay.errors };
  const announcement =
    isModified && scenario.resultFigure && !Object.values(errors).some(Boolean)
      ? `${scenario.resultLabel}, ${scenario.resultFigure}`
      : "";
  /** What an input shows: what was typed while blank or refused, else the figure the result uses. */
  const shownIn = (key: RetirementInputKey) => {
    const typed = edits.typed[key];
    if (typed === null || (typed !== undefined && edits.errors[key])) {
      return shownFigure(typed);
    }
    return key === "planToAge" ? scenario.planToAge : shownFigure(values[key]);
  };
  // The zone's two parts; whether the outcome shows is decided there, once.
  const whatIf = retirementWhatIfParts({
    scenario,
    values,
    caseLabels: page.caseLabels,
    hasWorkplace: page.workplace !== null,
    typed: {
      retirementAge: shownIn("retirementAge"),
      planToAge: shownIn("planToAge"),
      employeePercent: shownIn("employeePercent"),
      extraMonthly: shownIn("extraMonthly"),
      lowerPayFromAge: shownIn("lowerPayFromAge"),
      lowerPayYearly: shownIn("lowerPayYearly"),
    },
    errors,
    onType,
    onChange,
    countedLine: page.countedLine,
    workplaceSalaryNotSet: data.workplaceSalaryNotSet && !page.salaryPaysFinalSalary,
    onOpenPension,
    wide,
  });

  return (
    <>
      <HeroFigure
        label={hero.label}
        value={null}
        text={hero.value ?? undefined}
        caption={hero.value ? hero.subline : null}
        estimateLabel={RETIREMENT_PAGE.estimateLabel}
        emptyPrompt={hero.emptyPrompt ?? undefined}
        emptyAction={heroAction}
        explain={hero.explain}
        status={notSent}
        testID="retirement-hero"
      />
      {page.pensionAccessLine ? (
        <Text color="secondary" tabular testID="retirement-pension-access">
          {page.pensionAccessLine}
        </Text>
      ) : null}
      {page.lifetimeIsaLine ? (
        <Text color="secondary" tabular testID="retirement-lifetime-isa">
          {page.lifetimeIsaLine}
        </Text>
      ) : null}
      {page.finalSalaryLines.length > 0 ? (
        <View style={styles.lines} testID="retirement-final-salary-lines">
          {page.finalSalaryLines.map((line, index) => (
            <Text key={`${index}-${line}`} color="secondary" tabular>
              {line}
            </Text>
          ))}
        </View>
      ) : null}
      {page.spendingLines.length > 0 ? (
        <View style={styles.lines} testID="retirement-spending-lines">
          {page.spendingLines.map((line) => (
            <Text key={line} color="secondary" tabular>
              {line}
            </Text>
          ))}
        </View>
      ) : null}
      {page.periodNote ? (
        <Text color="secondary" tabular testID="retirement-period-note">
          {page.periodNote}
        </Text>
      ) : null}
      {page.refusalLine ? (
        <Text color="secondary" tabular testID="retirement-refusal">
          {page.refusalLine}
        </Text>
      ) : null}
      {page.strip ? (
        <KpiStrip
          stackAll
          items={page.strip.map(({ key, label, value, subtext, missing }) => ({
            key,
            label,
            value: null,
            caption: subtext,
            ...(missing
              ? {
                  notSetLabel: value,
                  emptyAction: {
                    label: missing.label,
                    onPress: () => openStatePensionField(missing.field),
                    testID: "retirement-strip-sp-add",
                  },
                }
              : { text: value }),
          }))}
          testID="retirement-strip"
        />
      ) : null}
      <View
        style={styles.details}
        testID="retirement-plan-details"
        onLayout={(e) => onDetailsLayout(e.nativeEvent.layout.y)}
      >
        <CollapsibleSection
          title={PLAN_DETAILS.title}
          description={readOnly ? PLAN_DETAILS.readOnlyDescription : PLAN_DETAILS.description}
          summary={planDetailsSummary(data.savedPlan)}
          tile={{ name: "clipboard-list", tone: "neutral" }}
          open={detailsOpen}
          onOpenChange={(next) => {
            setFocusField(null);
            setDetailsOpen(next);
          }}
          toggleRef={detailsToggle}
          testID="retirement-plan-details-section"
        >
          {readOnly ? (
            <PlanDetails
              data={data}
              showSpendingSteps={offersSpendingSteps}
              showFinalSalary={offersFinalSalary}
            />
          ) : (
            <RetirementPlanForm
              key={conflictCount}
              savedPlan={data.savedPlan}
              accounts={page.accounts}
              accountsNotes={accountsNotesOf(page)}
              budgetLines={page.budgetLines}
              saving={saving}
              saveError={saveError}
              saveSuccess={savedLine}
              savesLater={savesLater}
              offersSpendingSteps={offersSpendingSteps}
              offersFinalSalary={offersFinalSalary}
              onSave={(body, changedElsewhere) =>
                handleSavePlan(body, data.savedPlan.updatedAt, changedElsewhere)
              }
              headed={false}
              focusField={focusField}
              testID="retirement-plan-form"
            />
          )}
        </CollapsibleSection>
      </View>
      {page.saved.plan ? (
        <ScenarioZone
          title={ZONE.tryTitle}
          intro={ZONE.intro}
          collapsible
          open={zoneOpen}
          onOpenChange={setZoneOpen}
          showLabel={ZONE.tryShow}
          basis={scenario.basis}
          summary={scenario.summary}
          isModified={isModified || Object.keys(edits.typed).length > 0}
          onReset={() => setEdits(NO_EDITS)}
          announcement={announcement}
          noticeLead={ZONE.noticeLead}
          result={whatIf.outcome}
          footer={
            <Button
              label={ZONE.updateDetails}
              variant="ghost"
              flush="wide"
              size="sm"
              testID="retirement-update-details"
              onPress={() => (saidNotSaved() ? undefined : openDetails())}
            />
          }
          testID="retirement-what-if-zone"
        >
          {whatIf.inputs}
        </ScenarioZone>
      ) : null}
      <RulesDrawer
        {...unusedPensionSavingsDrawer(getUkCalendarDate(today))}
        testID="retirement-unused-savings"
      />
      {data.isSelfEmployed ? (
        <RulesDrawer {...selfEmployedPensionsDrawer()} testID="retirement-self-employed" />
      ) : null}
      <MoneyHelperGuidance testID="retirement-moneyhelper" />
    </>
  );
}

/** The plan details' fixed name on this phone (web's `PLAN_DETAILS_KEY`). */
const PLAN_DETAILS_KEY = "retirement.plan-details";

/** A saved value, or web's "Not set" for an empty one (never 0). */
const orNotSet = (text: string) => (text === "" ? NOT_SET : text);

/** The what-if's typed inputs. */
const TYPED_KEYS = [
  "retirementAge",
  "planToAge",
  "extraMonthly",
  "employeePercent",
  "lowerPayFromAge",
  "lowerPayYearly",
] as const satisfies ReadonlyArray<RetirementInputKey>;

/** Every what-if input, so the edits can be compared with the saved plan key by key. */
const SCENARIO_KEYS = [
  ...TYPED_KEYS,
  "useQualifyingEarnings",
  "growthCase",
  "withdrawalMethod",
] as const satisfies ReadonlyArray<keyof RetirementScenarioValues>;

/** A saved rate the form seed gives as text ("4"), shown with its sign. */
const percent = (text: string) => `${text}%`;

const accountsNotesOf = (page: RetirementPage): Array<string> =>
  [page.finalSalaryAccountNote, page.lifetimeIsaAccountNote].filter((note) => note !== null);

/**
 * "Your plan details", read only while offline: the saved values as a list, with no form and no
 * "Save plan" button.
 */
function PlanDetails({
  data,
  showSpendingSteps,
  showFinalSalary,
}: {
  data: RetirementReady;
  showSpendingSteps: boolean;
  showFinalSalary: boolean;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { page, savedPlan } = data;
  const form = retirementPlanFormSeed(savedPlan);
  const excluded = new Set(form.excludedAccountIds);
  // The section's header says the title and the read-only description.
  return (
    <>
      <DataList
        rows={[
          {
            id: "retirement-age",
            label: PLAN_DETAILS.retirementAge,
            figure: orNotSet(form.retirementAge),
          },
          {
            id: "plan-to-age",
            label: PLAN_DETAILS.planToAge,
            figure:
              typeof savedPlan.planToAge === "number" ? untilAgeText(savedPlan.planToAge) : NOT_SET,
          },
        ]}
        testID="retirement-plan-details-ages"
      />
      <DataList
        caption={PLAN_DETAILS.target}
        rows={
          form.targetMode === "typed"
            ? [
                {
                  id: "target",
                  label: PLAN_DETAILS.typedTarget,
                  figure:
                    savedPlan.target?.kind === "typed"
                      ? retirementWholePounds(savedPlan.target.yearlyAmount)
                      : NOT_SET,
                },
              ]
            : page.budgetLines.length === 0
              ? [
                  {
                    id: "target",
                    label: PLAN_DETAILS.budgetTarget,
                    figure: PLAN_DETAILS.noBudgetLines,
                  },
                ]
              : page.budgetLines.map(({ line, amountText }) => {
                  const status = form.lineStatuses[line.id] ?? "continues";
                  return {
                    id: line.id,
                    label: line.name,
                    figure: amountText,
                    // A saved "changes" line has no word on web's form either.
                    note: line.endsByRetirement
                      ? PLAN_DETAILS.endsByRetirement
                      : status === "continues"
                        ? PLAN_DETAILS.continues
                        : status === "stops"
                          ? PLAN_DETAILS.stops
                          : null,
                  };
                })
        }
        testID="retirement-plan-details-target"
      />
      {showSpendingSteps && savedPlan.spendingSteps?.length ? (
        <DataList
          caption={PLAN_DETAILS.spendingSteps}
          rows={savedPlan.spendingSteps.map((step) => ({
            id: `spending-${step.fromAge}`,
            label: `${PLAN_DETAILS.spendingFromAge} ${step.fromAge}`,
            figure: retirementWholePounds(step.yearlyAmount),
          }))}
          testID="retirement-plan-details-spending"
        />
      ) : null}
      {showFinalSalary && savedPlan.finalSalaryPensions?.length ? (
        <DataList
          caption={PLAN_DETAILS.finalSalary}
          rows={savedPlan.finalSalaryPensions.map((pension, index) => ({
            id: `final-salary-${index}`,
            label: `${PLAN_DETAILS.finalSalaryFromAge} ${pension.fromAge}`,
            figure: retirementWholePounds(pension.yearlyAmount),
            note: [
              pension.risesWithPrices
                ? PLAN_DETAILS.finalSalaryRises
                : PLAN_DETAILS.finalSalaryLevel,
              ...(pension.paidFromSalary ? [PLAN_DETAILS.finalSalaryFromPay] : []),
            ].join(". "),
          }))}
          testID="retirement-plan-details-final-salary"
        />
      ) : null}
      <DataList
        rows={[
          {
            id: "sp-age",
            label: PLAN_DETAILS.statePensionAge,
            figure: orNotSet(form.statePensionAge),
          },
          {
            id: "sp-forecast",
            label: PLAN_DETAILS.forecast,
            figure:
              typeof savedPlan.statePensionAnnualForecastGbp === "number"
                ? retirementWholePounds(savedPlan.statePensionAnnualForecastGbp)
                : NOT_SET,
          },
          {
            id: "sp-years",
            label: PLAN_DETAILS.qualifyingYears,
            figure: orNotSet(form.qualifyingYears),
          },
        ]}
        testID="retirement-plan-details-state-pension"
      />
      <Button
        label={PLAN_DETAILS.statePensionAgeLink}
        variant="link"
        size="sm"
        accessibilityRole="link"
        style={styles.link}
        testID="retirement-plan-details-gov-uk"
        onPress={() => void Linking.openURL(PLAN_DETAILS.statePensionAgeUrl)}
      />
      <DataList
        caption={PLAN_DETAILS.growth}
        rows={[
          { id: "lower", label: PLAN_DETAILS.lower, figure: percent(form.lower) },
          { id: "middle", label: PLAN_DETAILS.middle, figure: percent(form.middle) },
          { id: "higher", label: PLAN_DETAILS.higher, figure: percent(form.higher) },
          { id: "inflation", label: PLAN_DETAILS.inflation, figure: percent(form.inflation) },
        ]}
        testID="retirement-plan-details-growth"
      />
      {page.accounts.length === 0 ? (
        <View style={styles.group}>
          <Text textStyle="label.md" color="secondary">
            {PLAN_DETAILS.accounts}
          </Text>
          <Text color="secondary">{PLAN_DETAILS.noAccounts}</Text>
        </View>
      ) : (
        // Every account that could count, as web lists them, each with web's tick in words.
        <DataList
          caption={PLAN_DETAILS.accounts}
          rows={page.accounts.map((account) => ({
            id: account.id,
            label: account.label,
            figure: account.hint,
            note: excluded.has(account.id) ? PLAN_DETAILS.leftOut : PLAN_DETAILS.counted,
          }))}
          testID="retirement-plan-details-accounts"
        />
      )}
      {accountsNotesOf(page).map((note) => (
        <Text key={note} color="secondary">
          {note}
        </Text>
      ))}
    </>
  );
}
