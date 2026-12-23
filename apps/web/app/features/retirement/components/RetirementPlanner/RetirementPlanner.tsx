import type {
  RetirementBudgetLineStatusDto,
  UpsertRetirementPlanRequest,
} from "@flump/api-contract";
import {
  ASSUMPTIONS,
  COUNTED,
  PERIOD,
  PLAN_DETAILS,
  planDetailsSummary,
  RETIREMENT_PAGE,
  ZONE,
} from "@flump/copy/retirement";
import {
  parseRetirementAmount,
  parseRetirementRate,
  parseRetirementWhole,
  PLAN_TO_AGE_LABEL,
  RETIREMENT_GROWTH_CASES,
  RETIREMENT_FINAL_SALARY_MAX,
  RETIREMENT_SPENDING_STEPS_MAX,
  retirementFinalSalaryName,
  retirementFormMessage,
  retirementPlanFormSeed,
  retirementPlanSaveBody,
  retirementSpendingStepName,
  retirementWholePounds,
  selectRetirementPage,
  selectRetirementScenario,
  UNTIL_AGE_PREFIX,
  untilAgeText,
  withFinalSalaryAdded,
  withFinalSalaryChanged,
  withSpendingStepAdded,
} from "@flump/finance-engine/retirement";
import type {
  AccountDetailInput,
  BuildRetirementPlanInputArgs,
  RetirementCaseRow,
  RetirementPeriod,
  RetirementFormRowError,
  RetirementFinalSalaryForm,
  RetirementSpendingStepForm,
  RetirementStatePensionField,
  RetirementStripCard,
  RetirementYearRow,
} from "@flump/finance-engine/retirement";
import { Calendar, ClipboardList } from "@flump/icons/web";
import {
  Button,
  Checkbox,
  CollapsibleDrawer,
  CollapsibleSection,
  controlProps,
  CurrencyInput,
  FormField,
  HeroFigure,
  InfoTip,
  KpiCard,
  KpiStrip,
  MoneyHelperGuidance,
  PageBody,
  PageHeader,
  PageSection,
  PercentInput,
  ProjectionNotice,
  ResultBlock,
  ScenarioZone,
  SegmentedControl,
  SimulatorSplitLayout,
  Skeleton,
  SliderField,
  Th,
  useRememberedOpen,
  useTableSort,
  WholeNumberInput,
} from "@repo/ui";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import type { FC } from "react";
import { Link } from "react-router";
import { HouseholdRetirementView } from "~/features/household/components/HouseholdRetirementView/HouseholdRetirementView";
import { HouseholdViewSwitch } from "~/features/household/components/HouseholdViewSwitch/HouseholdViewSwitch";
import type {
  HouseholdRetirementViewData,
  HouseholdViewMode,
} from "~/features/household/household";
import { PageHelp } from "~/features/intro/components/PageHelp/PageHelp";
import { londonDate } from "~/features/snapshot/snapshotModel";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { useScenarioState } from "~/hooks/useScenarioState";
import { wholePoundsText } from "~/utils/roundEstimate";
import { SelfEmployedPensions } from "../SelfEmployedPensions/SelfEmployedPensions";
import { UnusedPensionSavings } from "../UnusedPensionSavings/UnusedPensionSavings";
import { WorkplaceSalaryNotSet } from "../WorkplaceSalaryNotSet/WorkplaceSalaryNotSet";
import {
  budgetLineAmount,
  budgetLineItem,
  budgetLineName,
  budgetLinesList,
  chartPlaceholder,
  checkboxRow,
  controlsCard,
  fieldGrid,
  fieldGroup,
  fieldLabel,
  mutedNote,
  planDetailsSummaryText,
  heroGroup,
  fieldsetFields,
  fieldsetGroup,
  fieldsetLegend,
  promptLink,
  resultsStack,
  scheduleCell,
  scheduleHeaderCell,
  groupAction,
  scheduleTable,
  spendingStep,
  spendingStepName,
  targetChoice,
  yearSchedule,
} from "./RetirementPlanner.styles";

/* The chart library loads after the page, inside the page's weight budget (W1 G11). If its file
   can't be fetched, the page goes without the chart. */
const RetirementPotChart = lazy(async () => {
  try {
    const module = await import("../RetirementPotChart/RetirementPotChart");
    return { default: module.RetirementPotChart };
  } catch {
    return { default: () => null };
  }
});

export interface RetirementPlannerProps {
  /** The saved data for the shared engine builder (no what-if overrides). */
  planArgs: BuildRetirementPlanInputArgs;
  accountDetails: ReadonlyArray<AccountDetailInput>;
  etag?: string | null;
  isSaving?: boolean;
  saveError?: string | null;
  saveSuccess?: string | null;
  onSavePlan?: (payload: UpsertRetirementPlanRequest, etag: string | null) => void;
  /**
   * A workplace pension rate is saved but no salary is (`workplaceSalaryNotSet`): the projection
   * leaves the contribution out, and the assumptions say so.
   */
  workplaceSalaryNotSet?: boolean;
  /** The saved employment type is self-employed: shows "Pensions when you are self-employed". */
  isSelfEmployed?: boolean;
  /** Household retirement view (E34 C6); null or undefined hides the Me / Household switch. */
  householdRetirement?: HouseholdRetirementViewData | null;
  isSavingHouseholdTarget?: boolean;
  householdTargetSaveError?: string | null;
  householdTargetSaveSuccess?: string | null;
  onSaveHouseholdTarget?: (yearlyGbp: number | null) => void;
}

/** Year of birth lives in the age and pay section of the Profile page. */
const PROFILE_PATH = "/app/profile#settings-age-and-pay";
const PENSION_DETAILS_PATH = "/app/pension#pension-details";
/** Remembered open or closed per device (optional storage): a fixed section name only. */
const PLAN_DETAILS_KEY = "retirement.plan-details";
/** The section's disclosure button: SectionHeader names it after the section's header id. */
const PLAN_DETAILS_TOGGLE_ID = "retirement-plan-details-header-toggle";

/** The qualifying earnings InfoTip's hidden text, named by the checkbox (owner item 23). */
const QUALIFYING_INFO_ID = "retirement-qualifying-info";

/** The three growth cases side by side. Sorting only: three rows whose order (lower, middle, higher) carries meaning. */
const CaseTable: FC<{ rows: ReadonlyArray<RetirementCaseRow>; incomeHeading: string }> = ({
  rows,
  incomeHeading,
}) => {
  const { sortedRows, getSortProps } = useTableSort({
    rows,
    columns: {
      income: { value: (r) => r.incomeGbp, firstDirection: "desc" },
      pot: { value: (r) => r.potGbp, firstDirection: "desc" },
    },
  });
  return (
    <table className={scheduleTable()}>
      <thead>
        <tr>
          <th className={scheduleHeaderCell()}>{ASSUMPTIONS.caseColumn}</th>
          <Th bare className={scheduleHeaderCell()} {...getSortProps("income")}>
            {incomeHeading}
          </Th>
          <Th bare className={scheduleHeaderCell()} {...getSortProps("pot")}>
            {ASSUMPTIONS.potsColumn}
          </Th>
        </tr>
      </thead>
      <tbody>
        {sortedRows.map((row) => (
          <tr key={row.growthCase}>
            <td className={scheduleCell()}>{row.label}</td>
            <td className={scheduleCell()}>{row.income}</td>
            <td className={scheduleCell()}>{row.pot}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
};

/** Law 3: a table over eight rows keeps the rest behind "Show all". */
const VISIBLE_YEARS = 8;

/**
 * Income by age for the chosen case. A schedule: age order until a header sorts it, no filter. The
 * first eight rows show, with the rest behind "Show all 33 years".
 */
const YearScheduleTable: FC<{ rows: ReadonlyArray<RetirementYearRow>; taxed: boolean }> = ({
  rows,
  taxed,
}) => {
  const [showAll, setShowAll] = useState(false);
  // Income tax refused (Scottish rates not published): before-tax columns only.
  const { sortedRows, getSortProps } = useTableSort({
    rows,
    columns: {
      age: { value: (r) => r.age },
      beforeTax: { value: (r) => r.beforeTaxGbp, firstDirection: "desc" },
      tax: { value: (r) => r.taxGbp, firstDirection: "desc" },
      afterTax: { value: (r) => r.afterTaxGbp, firstDirection: "desc" },
      housing: { value: (r) => r.housingGbp, firstDirection: "desc" },
      afterHousing: { value: (r) => r.afterHousingGbp, firstDirection: "desc" },
    },
  });
  const shown = showAll ? sortedRows : sortedRows.slice(0, VISIBLE_YEARS);
  return (
    <div className={yearSchedule()}>
      <table className={scheduleTable()}>
        <thead>
          <tr>
            <Th bare className={scheduleHeaderCell()} {...getSortProps("age")}>
              {ASSUMPTIONS.ageColumn}
            </Th>
            <Th bare className={scheduleHeaderCell()} {...getSortProps("beforeTax")}>
              {ASSUMPTIONS.beforeTax}
            </Th>
            {taxed && (
              <Th bare className={scheduleHeaderCell()} {...getSortProps("tax")}>
                {ASSUMPTIONS.incomeTax}
              </Th>
            )}
            {taxed && (
              <Th bare className={scheduleHeaderCell()} {...getSortProps("afterTax")}>
                {ASSUMPTIONS.afterTax}
              </Th>
            )}
            <Th bare className={scheduleHeaderCell()} {...getSortProps("housing")}>
              {ASSUMPTIONS.housing}
            </Th>
            <Th bare className={scheduleHeaderCell()} {...getSortProps("afterHousing")}>
              {ASSUMPTIONS.afterHousing}
            </Th>
          </tr>
        </thead>
        <tbody>
          {shown.map((row) => (
            <tr key={row.age}>
              <td className={scheduleCell()}>{row.age}</td>
              <td className={scheduleCell()}>{row.beforeTax}</td>
              {taxed && <td className={scheduleCell()}>{row.tax}</td>}
              {taxed && <td className={scheduleCell()}>{row.afterTax}</td>}
              <td className={scheduleCell()}>{row.housing}</td>
              <td className={scheduleCell()}>{row.afterHousing}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > VISIBLE_YEARS ? (
        <Button
          aria-expanded={showAll}
          size="sm"
          type="button"
          variant="outline"
          onClick={() => setShowAll((was) => !was)}
        >
          {showAll ? ASSUMPTIONS.showFewerYears : ASSUMPTIONS.showAllYears(rows.length)}
        </Button>
      ) : null}
    </div>
  );
};

/** The plan form's box for each part of the State Pension. */
const STATE_PENSION_INPUT_IDS = {
  statePensionAge: "sp-age-input",
  forecast: "sp-forecast-input",
} as const satisfies Record<RetirementStatePensionField, string>;

/** One card of the strip, as the engine words it; a missing part opens the form at its box. */
const kpiCard = (
  card: RetirementStripCard,
  openField: (field: RetirementStatePensionField) => void,
) => {
  const { missing } = card;
  return missing ? (
    <KpiCard
      key={card.key}
      label={card.label}
      value={null}
      notSetLabel={card.value}
      subtext={card.subtext}
      emptyAction={
        <Button size="sm" type="button" variant="link" onClick={() => openField(missing.field)}>
          {missing.label}
        </Button>
      }
    />
  ) : (
    <KpiCard key={card.key} label={card.label} value={card.value} subtext={card.subtext} />
  );
};

/**
 * Binds a shared numeric input to a text state. A number writes its text; text that does not parse
 * is kept as typed, so Save can say what is wrong; an empty field clears it.
 */
function bindNumber(setText: (text: string) => void) {
  let invalidRaw: string | null = null;
  return {
    onInvalid: (raw: string) => {
      invalidRaw = raw;
    },
    onValueChange: (value: number | null) => {
      setText(value === null ? (invalidRaw ?? "") : String(value));
      invalidRaw = null;
    },
  };
}

/** An optional figure as typed: null while the field is empty, NaN for text it cannot read. */
const typedFigure = (id: string, value: number | null): number | null => {
  const field = document.getElementById(id);
  return value === null && field instanceof HTMLInputElement && field.value.trim() !== ""
    ? Number.NaN
    : value;
};

const ROW_LIST_IDS = {
  spendingSteps: "retirement-spending-step",
  finalSalaryPensions: "retirement-final-salary",
} as const;
const ROW_FIELD_IDS = {
  fromAge: "age",
  yearlyAmount: "amount",
  // The first of the two answers.
  risesWithPrices: "once-paid-rises",
} as const;
const rowFieldId = (
  list: RetirementFormRowError["list"],
  key: number,
  field: RetirementFormRowError["field"],
) => `${ROW_LIST_IDS[list]}-${key}-${ROW_FIELD_IDS[field]}`;

/** What is wrong with a field of one list, when the last save was refused for it. */
const rowErrorOf =
  (rowError: RetirementFormRowError | null, list: RetirementFormRowError["list"]) =>
  (key: number, field: RetirementFormRowError["field"]) =>
    rowError?.list === list && rowError.key === key && rowError.field === field
      ? rowError.error
      : undefined;

/**
 * Moves focus to a control once it is on the page: a new row's first field, or the add button after
 * a row is taken out, so focus never falls to the page (as the Budget dates dialog does).
 */
const useFocusNext = (rows: ReadonlyArray<object>) => {
  const next = useRef<string | null>(null);
  useEffect(() => {
    if (next.current) {
      document.getElementById(next.current)?.focus();
      next.current = null;
    }
  }, [rows]);
  return (id: string) => {
    next.current = id;
  };
};

const ADD_SPENDING_STEP_ID = "retirement-add-spending-step";

/** "Spending that changes with age" in the plan details: up to three ages, each with an amount. */
const SpendingSteps: FC<{
  steps: ReadonlyArray<RetirementSpendingStepForm>;
  /** The target is built from budget lines, which count housing apart. */
  fromBudget: boolean;
  /** The change the last save was refused for. */
  rowError: RetirementFormRowError | null;
  onChange: (steps: Array<RetirementSpendingStepForm>) => void;
}> = ({ steps, fromBudget, rowError, onChange }) => {
  const errorOf = rowErrorOf(rowError, "spendingSteps");
  const focusNext = useFocusNext(steps);
  const add = () => {
    const next = withSpendingStepAdded(steps);
    focusNext(rowFieldId("spendingSteps", next.at(-1)?.key ?? 0, "fromAge"));
    onChange(next);
  };
  const remove = (key: number) => {
    focusNext(ADD_SPENDING_STEP_ID);
    onChange(steps.filter((step) => step.key !== key));
  };
  const edit = (key: number, change: Partial<RetirementSpendingStepForm>) =>
    onChange(steps.map((step) => (step.key === key ? { ...step, ...change } : step)));
  return (
    <fieldset className={fieldsetGroup()}>
      <legend className={fieldLabel()}>{PLAN_DETAILS.spendingSteps}</legend>
      <p className={mutedNote()}>
        {PLAN_DETAILS.spendingStepsHelper}
        {fromBudget ? ` ${PLAN_DETAILS.spendingStepsHousing}` : ""}
      </p>
      {steps.map((step, index) => (
        <fieldset key={step.key} className={spendingStep()}>
          <legend className={spendingStepName()}>{retirementSpendingStepName(index)}</legend>
          <FormField
            id={rowFieldId("spendingSteps", step.key, "fromAge")}
            label={PLAN_DETAILS.spendingFromAge}
            error={errorOf(step.key, "fromAge")}
          >
            {(field) => (
              <WholeNumberInput
                {...controlProps(field)}
                value={parseRetirementWhole(step.fromAge)}
                {...bindNumber((fromAge) => edit(step.key, { fromAge }))}
              />
            )}
          </FormField>
          <FormField
            id={rowFieldId("spendingSteps", step.key, "yearlyAmount")}
            label={PLAN_DETAILS.spendingYearly}
            error={errorOf(step.key, "yearlyAmount")}
          >
            {(field) => (
              <CurrencyInput
                {...controlProps(field)}
                min={0}
                value={parseRetirementAmount(step.yearlyAmount)}
                {...bindNumber((yearlyAmount) => edit(step.key, { yearlyAmount }))}
              />
            )}
          </FormField>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className={groupAction()}
            aria-label={`${PLAN_DETAILS.removeSpendingStep} ${retirementSpendingStepName(index).toLowerCase()}`}
            onClick={() => remove(step.key)}
          >
            {PLAN_DETAILS.removeSpendingStep}
          </Button>
        </fieldset>
      ))}
      {steps.length < RETIREMENT_SPENDING_STEPS_MAX && (
        <Button
          id={ADD_SPENDING_STEP_ID}
          type="button"
          size="sm"
          variant="secondary"
          className={groupAction()}
          onClick={add}
        >
          {PLAN_DETAILS.addSpendingStep}
        </Button>
      )}
    </fieldset>
  );
};

const ADD_FINAL_SALARY_ID = "retirement-add-final-salary";

/** "Final salary or career average pensions" in the plan details: up to three. */
const FinalSalaryPensions: FC<{
  pensions: ReadonlyArray<RetirementFinalSalaryForm>;
  /** The pension the last save was refused for. */
  rowError: RetirementFormRowError | null;
  onChange: (pensions: Array<RetirementFinalSalaryForm>) => void;
}> = ({ pensions, rowError, onChange }) => {
  const errorOf = rowErrorOf(rowError, "finalSalaryPensions");
  const focusNext = useFocusNext(pensions);
  const add = () => {
    const next = withFinalSalaryAdded(pensions);
    focusNext(rowFieldId("finalSalaryPensions", next.at(-1)?.key ?? 0, "yearlyAmount"));
    onChange(next);
  };
  const remove = (key: number) => {
    focusNext(ADD_FINAL_SALARY_ID);
    onChange(pensions.filter((pension) => pension.key !== key));
  };
  const edit = (key: number, change: Partial<RetirementFinalSalaryForm>) =>
    onChange(withFinalSalaryChanged(pensions, key, change));
  return (
    <fieldset className={fieldsetGroup()}>
      <legend className={fieldLabel()}>{PLAN_DETAILS.finalSalary}</legend>
      <p className={mutedNote()}>{PLAN_DETAILS.finalSalaryHelper}</p>
      {pensions.map((pension, index) => {
        const name = retirementFinalSalaryName(index);
        return (
          <fieldset key={pension.key} className={spendingStep()}>
            <legend className={spendingStepName()}>{name}</legend>
            <FormField
              id={rowFieldId("finalSalaryPensions", pension.key, "yearlyAmount")}
              error={errorOf(pension.key, "yearlyAmount")}
              label={PLAN_DETAILS.finalSalaryAmount}
              hint={PLAN_DETAILS.finalSalaryAmountHelper}
            >
              {(field) => (
                <CurrencyInput
                  {...controlProps(field)}
                  min={0}
                  value={parseRetirementAmount(pension.yearlyAmount)}
                  {...bindNumber((yearlyAmount) => edit(pension.key, { yearlyAmount }))}
                />
              )}
            </FormField>
            <FormField
              id={rowFieldId("finalSalaryPensions", pension.key, "fromAge")}
              label={PLAN_DETAILS.finalSalaryFromAge}
              error={errorOf(pension.key, "fromAge")}
              hint={PLAN_DETAILS.finalSalaryFromAgeHelper}
            >
              {(field) => (
                <WholeNumberInput
                  {...controlProps(field)}
                  value={parseRetirementWhole(pension.fromAge)}
                  {...bindNumber((fromAge) => edit(pension.key, { fromAge }))}
                />
              )}
            </FormField>
            <FormField
              id={`${ROW_LIST_IDS.finalSalaryPensions}-${pension.key}-once-paid`}
              label={PLAN_DETAILS.finalSalaryOncePaid}
              hint={PLAN_DETAILS.finalSalaryOncePaidHelper}
              error={errorOf(pension.key, "risesWithPrices")}
            >
              {(field) => (
                <SegmentedControl
                  id={field.id}
                  hideLegend
                  legend={PLAN_DETAILS.finalSalaryOncePaid}
                  aria-describedby={field.describedBy}
                  options={[
                    { value: "rises", label: PLAN_DETAILS.finalSalaryRises },
                    { value: "level", label: PLAN_DETAILS.finalSalaryLevel },
                  ]}
                  value={
                    pension.risesWithPrices === null
                      ? null
                      : pension.risesWithPrices
                        ? "rises"
                        : "level"
                  }
                  onValueChange={(next) => edit(pension.key, { risesWithPrices: next === "rises" })}
                />
              )}
            </FormField>
            <Checkbox
              label={PLAN_DETAILS.finalSalaryFromPay}
              checked={pension.paidFromSalary}
              onChange={(e) => edit(pension.key, { paidFromSalary: e.target.checked })}
            />
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className={groupAction()}
              aria-label={`${PLAN_DETAILS.removeSpendingStep} ${name.toLowerCase()}`}
              onClick={() => remove(pension.key)}
            >
              {PLAN_DETAILS.removeSpendingStep}
            </Button>
          </fieldset>
        );
      })}
      {pensions.length < RETIREMENT_FINAL_SALARY_MAX && (
        <Button
          id={ADD_FINAL_SALARY_ID}
          type="button"
          size="sm"
          variant="secondary"
          className={groupAction()}
          onClick={add}
        >
          {PLAN_DETAILS.addFinalSalary}
        </Button>
      )}
    </fieldset>
  );
};

export const RetirementPlanner: FC<RetirementPlannerProps> = ({
  planArgs: savedArgs,
  accountDetails,
  etag = null,
  isSaving = false,
  saveError = null,
  saveSuccess = null,
  onSavePlan,
  workplaceSalaryNotSet = false,
  isSelfEmployed = false,
  householdRetirement = null,
  isSavingHouseholdTarget = false,
  householdTargetSaveError = null,
  householdTargetSaveSuccess = null,
  onSaveHouseholdTarget,
}) => {
  const [viewMode, setViewMode] = useState<HouseholdViewMode>("me");
  const savedPlan = savedArgs.plan;
  // Dark areas, so unknown flags count as off.
  const features = useRolloutFeatures();
  const offersSpendingSteps = features?.includes("retirementSpendingByAge") === true;
  const countsLifetimeIsaBonus = features?.includes("retirementLifetimeIsa") === true;
  const offersFinalSalary = features?.includes("retirementFinalSalary") === true;
  const planArgs = useMemo(
    () => ({
      ...savedArgs,
      countSpendingSteps: offersSpendingSteps,
      countLifetimeIsaBonus: countsLifetimeIsaBonus,
      countFinalSalary: offersFinalSalary,
    }),
    [savedArgs, offersSpendingSteps, countsLifetimeIsaBonus, offersFinalSalary],
  );
  // A view only: nothing saves it, and each visit starts with the yearly figures.
  const offersMonths = features?.includes("retirementMonthly") === true;
  const offersLowerPay = features?.includes("retirementLowerPay") === true;
  const [chosenPeriod, setChosenPeriod] = useState<RetirementPeriod>("year");
  const period = offersMonths ? chosenPeriod : "year";

  // ---- Saved figures (hero, KpiStrip): saved data only ----
  const page = useMemo(
    () => selectRetirementPage({ planArgs, accountDetails, formatPounds: wholePoundsText, period }),
    [planArgs, accountDetails, period],
  );
  const savedResult = page.saved.plan;
  const workplace = page.workplace;
  const caseLabels = page.caseLabels;

  // ---- Scenario (what-if): never written to saved data ----
  const scenario = useScenarioState(page.scenarioSeed);
  const selectedCase = scenario.values.growthCase;
  const contributionEdited = scenario.isEdited("employeePercent");
  const view = useMemo(
    () =>
      selectRetirementScenario({
        page,
        planArgs,
        values: scenario.values,
        isModified: scenario.isModified,
        contributionEdited,
        offersLowerPay,
        now: planArgs.now,
        formatPounds: wholePoundsText,
      }),
    [page, planArgs, scenario.values, scenario.isModified, contributionEdited, offersLowerPay],
  );
  const scenarioResult = view.result;

  // ---- Saved plan details form ----
  const [seed] = useState(() => retirementPlanFormSeed(savedPlan));
  const [retirementAgeInput, setRetirementAgeInput] = useState(seed.retirementAge);
  const [planToAgeInput, setPlanToAgeInput] = useState(seed.planToAge);
  const [statePensionAgeInput, setStatePensionAgeInput] = useState(seed.statePensionAge);
  const [qualifyingYearsInput, setQualifyingYearsInput] = useState(seed.qualifyingYears);
  const [forecastInput, setForecastInput] = useState(seed.forecast);
  const [targetMode, setTargetMode] = useState<"typed" | "budget">(seed.targetMode);
  const [typedTargetInput, setTypedTargetInput] = useState(seed.typedTarget);
  const [lineStatuses, setLineStatuses] = useState<Record<string, RetirementBudgetLineStatusDto>>(
    seed.lineStatuses,
  );
  const [lowerInput, setLowerInput] = useState(seed.lower);
  const [middleInput, setMiddleInput] = useState(seed.middle);
  const [higherInput, setHigherInput] = useState(seed.higher);
  const [inflationInput, setInflationInput] = useState(seed.inflation);
  const [excluded, setExcluded] = useState<Set<string>>(() => new Set(seed.excludedAccountIds));
  const [spendingSteps, setSpendingSteps] = useState(seed.spendingSteps);
  const [finalSalaryPensions, setFinalSalaryPensions] = useState(seed.finalSalaryPensions);
  const [formError, setFormError] = useState<string | null>(null);
  const [rowError, setRowError] = useState<RetirementFormRowError | null>(null);
  const [dirtyAfterSave, setDirtyAfterSave] = useState(false);

  useEffect(() => {
    setDirtyAfterSave(false);
  }, [saveSuccess, isSaving]);

  /**
   * After an edit that can move a row or put it right: the message names a row by its place, and
   * its age is checked against the plan's own ages.
   */
  const clearRowError = () => {
    if (rowError) {
      setRowError(null);
      setFormError(null);
    }
  };

  const handleSave = () => {
    if (!onSavePlan) {
      return;
    }
    const result = retirementPlanSaveBody(
      {
        retirementAge: retirementAgeInput,
        planToAge: planToAgeInput,
        statePensionAge: statePensionAgeInput,
        qualifyingYears: qualifyingYearsInput,
        forecast: forecastInput,
        targetMode,
        typedTarget: typedTargetInput,
        lineStatuses,
        lower: lowerInput,
        middle: middleInput,
        higher: higherInput,
        inflation: inflationInput,
        excludedAccountIds: [...excluded],
        spendingSteps,
        finalSalaryPensions,
      },
      page.budgetLines.map(({ line }) => line),
      offersSpendingSteps,
      offersFinalSalary,
    );
    setRowError("row" in result ? (result.row ?? null) : null);
    if ("error" in result) {
      if (result.row) {
        // Save is far below the change at fault, so the person is taken to it.
        const { list, key, field } = result.row;
        document.getElementById(rowFieldId(list, key, field))?.focus();
      }
      return setFormError(result.error);
    }
    setFormError(null);
    onSavePlan(result.body, etag);
  };

  // Open until the saved plan makes an estimate (the form is how to get one), then closed. A save
  // remounts the page (new version): while its message shows, the form it came from stays open.
  const [detailsOpen, setDetailsOpen] = useRememberedOpen(
    PLAN_DETAILS_KEY,
    !savedResult || saveSuccess !== null || saveError !== null,
  );
  const openDetailsAt = (elementId: string, block: ScrollLogicalPosition) => {
    // Opened from elsewhere on the page: shown now, not remembered, as a link to the section does.
    setDetailsOpen(true, false);
    window.requestAnimationFrame(() => {
      const target = document.getElementById(elementId);
      target?.scrollIntoView?.({ block });
      target?.focus({ preventScroll: true });
    });
  };
  const openDetails = () => openDetailsAt(PLAN_DETAILS_TOGGLE_ID, "start");
  const openStatePensionField = (field: RetirementStatePensionField) =>
    openDetailsAt(STATE_PENSION_INPUT_IDS[field], "center");

  const hero = page.hero;
  const message = retirementFormMessage({ formError, saveError, saveSuccess, dirtyAfterSave });
  const drawer = view.drawer;

  return (
    <PageBody>
      <PageHeader
        title={RETIREMENT_PAGE.heading}
        titleAside={<PageHelp page="retirement" />}
        subtitle={page.subtitle}
      />

      {householdRetirement ? <HouseholdViewSwitch value={viewMode} onChange={setViewMode} /> : null}

      {householdRetirement && viewMode === "household" ? (
        <HouseholdRetirementView
          data={householdRetirement}
          isSavingTarget={isSavingHouseholdTarget}
          targetSaveError={householdTargetSaveError}
          targetSaveSuccess={householdTargetSaveSuccess}
          onSaveTarget={onSaveHouseholdTarget}
        />
      ) : (
        <>
          {offersMonths && savedResult && (
            <SegmentedControl
              legend={PERIOD.label}
              options={PERIOD.options}
              value={period}
              onValueChange={setChosenPeriod}
            />
          )}

          <div className={heroGroup()}>
            <HeroFigure
              label={hero.label}
              value={hero.value}
              estimateLabel={RETIREMENT_PAGE.estimateLabel}
              subline={hero.subline}
              emptyPrompt={hero.emptyPrompt ?? undefined}
              emptyAction={
                hero.emptyAction === "addBirthYear" ? (
                  <Link className={promptLink()} to={PROFILE_PATH}>
                    {RETIREMENT_PAGE.addBirthYear}
                  </Link>
                ) : hero.emptyAction === "addPlanDetails" ? (
                  <a className={promptLink()} href="#retirement-plan-details">
                    {RETIREMENT_PAGE.addPlanDetails}
                  </a>
                ) : undefined
              }
              explain={hero.explain}
            />

            {page.pensionAccessLine && (
              <p className={mutedNote()} id="retirement-pension-access">
                {page.pensionAccessLine}
              </p>
            )}

            {page.lifetimeIsaLine && (
              <p className={mutedNote()} id="retirement-lifetime-isa">
                {page.lifetimeIsaLine}
              </p>
            )}

            {/* Two pensions alike give the same line twice, so its place is in the key. */}
            {page.finalSalaryLines.map((line, index) => (
              <p key={`${index}-${line}`} className={mutedNote()}>
                {line}
              </p>
            ))}

            {page.spendingLines.map((line) => (
              <p key={line} className={mutedNote()}>
                {line}
              </p>
            ))}

            {page.periodNote && (
              <p className={mutedNote()} id="retirement-period-note">
                {page.periodNote}
              </p>
            )}

            {page.refusalLine && (
              <p className={mutedNote()} id="retirement-tax-refusal">
                {page.refusalLine}
              </p>
            )}
          </div>

          {page.strip && (
            <KpiStrip
              items={[
                kpiCard(page.strip[0], openStatePensionField),
                kpiCard(page.strip[1], openStatePensionField),
                kpiCard(page.strip[2], openStatePensionField),
                kpiCard(page.strip[3], openStatePensionField),
              ]}
            />
          )}

          {/* Choice E (Marc, 9 Dec 2026): the one place that saves, above the what-if. Open until a
            plan makes an estimate, then closed to its summary and remembered per device. */}
          <CollapsibleSection
            id="retirement-plan-details"
            title={PLAN_DETAILS.title}
            description={PLAN_DETAILS.description}
            icon={ClipboardList}
            open={detailsOpen}
            onOpenChange={(next) => setDetailsOpen(next)}
            summary={
              <span className={planDetailsSummaryText()}>{planDetailsSummary(savedPlan)}</span>
            }
          >
            <div className={controlsCard()} onChangeCapture={() => setDirtyAfterSave(true)}>
              <div className={fieldGrid()}>
                <div className={fieldGroup()}>
                  <label className={fieldLabel()} htmlFor="ret-age-input">
                    {PLAN_DETAILS.retirementAge}
                  </label>
                  <WholeNumberInput
                    id="ret-age-input"
                    value={parseRetirementWhole(retirementAgeInput)}
                    {...bindNumber((age) => {
                      setRetirementAgeInput(age);
                      clearRowError();
                    })}
                  />
                </div>
                <div className={fieldGroup()}>
                  <label className={fieldLabel()} htmlFor="plan-to-age-input">
                    {PLAN_TO_AGE_LABEL}
                  </label>
                  <WholeNumberInput
                    id="plan-to-age-input"
                    aria-label={`${PLAN_TO_AGE_LABEL} ${UNTIL_AGE_PREFIX}`}
                    prefix={UNTIL_AGE_PREFIX}
                    value={parseRetirementWhole(planToAgeInput)}
                    {...bindNumber((age) => {
                      setPlanToAgeInput(age);
                      clearRowError();
                    })}
                  />
                </div>
              </div>

              <div className={fieldGroup()}>
                <SegmentedControl
                  className={targetChoice()}
                  legend={PLAN_DETAILS.target}
                  options={[
                    { value: "typed", label: PLAN_DETAILS.typedTarget },
                    { value: "budget", label: PLAN_DETAILS.budgetTarget },
                  ]}
                  value={targetMode}
                  onValueChange={(next) => {
                    setTargetMode(next);
                    setDirtyAfterSave(true);
                  }}
                />
                {targetMode === "typed" ? (
                  <CurrencyInput
                    aria-label={PLAN_DETAILS.typedTargetAriaLabel}
                    aria-describedby="retirement-target-after-tax-note"
                    min={0}
                    value={parseRetirementAmount(typedTargetInput)}
                    {...bindNumber(setTypedTargetInput)}
                  />
                ) : (
                  <div className={budgetLinesList()}>
                    {page.budgetLines.length === 0 ? (
                      <p className={mutedNote()}>{PLAN_DETAILS.noBudgetLines}</p>
                    ) : (
                      page.budgetLines.map(({ line: entry, amountText }) => {
                        const currentStatus = lineStatuses[entry.id] ?? "continues";
                        return (
                          <div key={entry.id} className={budgetLineItem()}>
                            <div>
                              <div className={budgetLineName()}>{entry.name}</div>
                              {/* E34 C1 (JO-4): a joint line shows the person's share, as the plan counts it. */}
                              <div
                                className={budgetLineAmount()}
                                data-testid={`retirement-budget-line-amount-${entry.id}`}
                                id={`retirement-budget-line-amount-${entry.id}`}
                              >
                                {amountText}
                              </div>
                            </div>
                            {entry.endsByRetirement ? (
                              <p className={mutedNote()}>{PLAN_DETAILS.endsByRetirement}</p>
                            ) : (
                              <SegmentedControl
                                hideLegend
                                legend={`${entry.name} in retirement`}
                                options={[
                                  { value: "continues", label: PLAN_DETAILS.continues },
                                  { value: "stops", label: PLAN_DETAILS.stops },
                                ]}
                                // A line saved with a changed amount names neither option.
                                value={typeof currentStatus === "string" ? currentStatus : null}
                                onValueChange={(status) => {
                                  setLineStatuses((prev) => ({ ...prev, [entry.id]: status }));
                                  setDirtyAfterSave(true);
                                }}
                              />
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
                <p className={mutedNote()} id="retirement-target-after-tax-note">
                  {targetMode === "typed" ? PLAN_DETAILS.targetNote : PLAN_DETAILS.budgetTargetNote}
                </p>
              </div>

              {offersSpendingSteps && (
                <SpendingSteps
                  steps={spendingSteps}
                  fromBudget={targetMode === "budget"}
                  rowError={rowError}
                  onChange={(steps) => {
                    clearRowError();
                    setSpendingSteps(steps);
                    setDirtyAfterSave(true);
                  }}
                />
              )}

              <div className={fieldGrid()}>
                <div className={fieldGroup()}>
                  <label className={fieldLabel()} htmlFor="sp-age-input">
                    {PLAN_DETAILS.statePensionAge}
                  </label>
                  <WholeNumberInput
                    id="sp-age-input"
                    value={parseRetirementWhole(statePensionAgeInput)}
                    {...bindNumber(setStatePensionAgeInput)}
                  />
                  <a
                    className={promptLink()}
                    href={PLAN_DETAILS.statePensionAgeUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {PLAN_DETAILS.statePensionAgeLink}
                  </a>
                </div>
                <div className={fieldGroup()}>
                  <label className={fieldLabel()} htmlFor="sp-forecast-input">
                    {PLAN_DETAILS.forecast}
                  </label>
                  <CurrencyInput
                    id="sp-forecast-input"
                    min={0}
                    value={parseRetirementAmount(forecastInput)}
                    {...bindNumber(setForecastInput)}
                  />
                </div>
                <div className={fieldGroup()}>
                  <label className={fieldLabel()} htmlFor="sp-years-input">
                    {PLAN_DETAILS.qualifyingYears}
                  </label>
                  <WholeNumberInput
                    id="sp-years-input"
                    value={parseRetirementWhole(qualifyingYearsInput)}
                    {...bindNumber(setQualifyingYearsInput)}
                  />
                </div>
              </div>

              {offersFinalSalary && (
                <FinalSalaryPensions
                  pensions={finalSalaryPensions}
                  rowError={rowError}
                  onChange={(pensions) => {
                    clearRowError();
                    setFinalSalaryPensions(pensions);
                    setDirtyAfterSave(true);
                  }}
                />
              )}

              <div className={fieldGroup()}>
                <span className={fieldLabel()}>{PLAN_DETAILS.growth}</span>
                <div className={fieldGrid()}>
                  {(
                    [
                      ["growth-lower-input", PLAN_DETAILS.lower, lowerInput, setLowerInput],
                      ["growth-middle-input", PLAN_DETAILS.middle, middleInput, setMiddleInput],
                      ["growth-higher-input", PLAN_DETAILS.higher, higherInput, setHigherInput],
                      [
                        "inflation-input",
                        PLAN_DETAILS.inflation,
                        inflationInput,
                        setInflationInput,
                      ],
                    ] as const
                  ).map(([id, label, value, setValue]) => (
                    <div key={id} className={fieldGroup()}>
                      <label className={fieldLabel()} htmlFor={id}>
                        {label}
                      </label>
                      <PercentInput
                        id={id}
                        value={parseRetirementRate(value)}
                        {...bindNumber(setValue)}
                      />
                    </div>
                  ))}
                </div>
              </div>

              <CollapsibleDrawer
                title={PLAN_DETAILS.accounts}
                itemCount={page.accounts.length}
                itemNoun={{ one: "account", other: "accounts" }}
                openLabel="Hide accounts"
                closedLabel="Show accounts"
              >
                {page.accounts.length === 0 ? (
                  <p className={mutedNote()}>{PLAN_DETAILS.noAccounts}</p>
                ) : (
                  <div className={budgetLinesList()}>
                    {page.accounts.map((account) => (
                      <Checkbox
                        key={account.id}
                        label={account.label}
                        hint={account.hint}
                        checked={!excluded.has(account.id)}
                        onChange={(e) => {
                          const counts = e.target.checked;
                          setExcluded((prev) => {
                            const next = new Set(prev);
                            if (counts) {
                              next.delete(account.id);
                            } else {
                              next.add(account.id);
                            }
                            return next;
                          });
                        }}
                      />
                    ))}
                  </div>
                )}
                {page.finalSalaryAccountNote && (
                  <p className={mutedNote()}>{page.finalSalaryAccountNote}</p>
                )}
                {page.lifetimeIsaAccountNote && (
                  <p className={mutedNote()}>{page.lifetimeIsaAccountNote}</p>
                )}
              </CollapsibleDrawer>

              {message.alert && (
                <p className={mutedNote()} role="alert">
                  {message.alert}
                </p>
              )}

              {message.status && (
                // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a live region on the existing element; <output> is a form-associated element and would change the markup and accessibility tree.
                <p className={mutedNote()} role="status">
                  {message.status}
                </p>
              )}

              {onSavePlan && (
                <Button type="button" variant="primary" disabled={isSaving} onClick={handleSave}>
                  {isSaving ? PLAN_DETAILS.saving : PLAN_DETAILS.save}
                </Button>
              )}
            </div>
          </CollapsibleSection>

          {savedResult && (
            <ScenarioZone
              title={ZONE.tryTitle}
              basis={view.basis}
              collapsible
              intro={ZONE.intro}
              showLabel={ZONE.tryShow}
              footer={
                <Button size="sm" type="button" variant="ghost" onClick={openDetails}>
                  {ZONE.updateDetails}
                </Button>
              }
              summary={view.summary}
              isModified={scenario.isModified}
              onReset={scenario.reset}
              notice={<ProjectionNotice lead={ZONE.noticeLead} />}
            >
              <SimulatorSplitLayout
                controls={
                  <div className={controlsCard()}>
                    <SliderField
                      label={ZONE.retirementAge}
                      value={view.retirementAge}
                      min={view.bounds.retirementAge.min}
                      max={view.bounds.retirementAge.max}
                      step={view.bounds.retirementAge.step}
                      onChange={(v) => scenario.set("retirementAge", v)}
                      formatValue={(v) => `Age ${v}`}
                    />
                    <SliderField
                      label={PLAN_TO_AGE_LABEL}
                      value={view.planToAge}
                      min={view.bounds.planToAge.min}
                      max={view.bounds.planToAge.max}
                      step={view.bounds.planToAge.step}
                      onChange={(v) => scenario.set("planToAge", v)}
                      unitPrefix={`${UNTIL_AGE_PREFIX} `}
                      formatValue={untilAgeText}
                    />
                    {workplace ? (
                      <div className={fieldGroup()}>
                        <SliderField
                          label={ZONE.contribution}
                          format="percent"
                          fractionDigits={view.contributionDigits}
                          value={scenario.values.employeePercent}
                          min={view.bounds.contribution.min}
                          max={view.bounds.contribution.max}
                          step={view.bounds.contribution.step}
                          // The pounds follow the basis ticked below: whole salary or pay that counts.
                          helperText={view.contributionHelper}
                          onChange={(v) => scenario.set("employeePercent", v)}
                        />
                        <div className={checkboxRow}>
                          <Checkbox
                            aria-describedby={QUALIFYING_INFO_ID}
                            label={ZONE.qualifyingEarnings}
                            checked={scenario.values.useQualifyingEarnings}
                            onChange={(e) =>
                              scenario.set("useQualifyingEarnings", e.target.checked)
                            }
                          />
                          <InfoTip
                            descriptionId={QUALIFYING_INFO_ID}
                            term={ZONE.qualifyingEarningsTerm}
                          >
                            {view.qualifyingEarningsTip}
                          </InfoTip>
                        </div>
                      </div>
                    ) : (
                      <SliderField
                        label={ZONE.extraMonthly}
                        value={scenario.values.extraMonthly}
                        min={view.bounds.extraMonthly.min}
                        max={view.bounds.extraMonthly.max}
                        step={view.bounds.extraMonthly.step}
                        onChange={(v) => scenario.set("extraMonthly", v)}
                        formatValue={(v) => retirementWholePounds(v)}
                        helperText={ZONE.extraMonthlyHelper}
                      />
                    )}
                    {(view.lowerPay.offered || view.lowerPay.needsWorkplace) && (
                      <fieldset className={fieldsetGroup()}>
                        <legend className={fieldsetLegend()}>{ZONE.lowerPay}</legend>
                        {view.lowerPay.offered ? (
                          <div className={fieldsetFields()}>
                            <FormField
                              label={ZONE.lowerPayFromAge}
                              error={view.lowerPay.errors.lowerPayFromAge}
                            >
                              {(field) => (
                                <WholeNumberInput
                                  {...controlProps(field)}
                                  value={scenario.values.lowerPayFromAge}
                                  onValueChange={(v) =>
                                    scenario.set("lowerPayFromAge", typedFigure(field.id, v))
                                  }
                                />
                              )}
                            </FormField>
                            <FormField
                              label={ZONE.lowerPayYearly}
                              error={view.lowerPay.errors.lowerPayYearly}
                            >
                              {(field) => (
                                <CurrencyInput
                                  {...controlProps(field)}
                                  value={scenario.values.lowerPayYearly}
                                  onValueChange={(v) =>
                                    scenario.set("lowerPayYearly", typedFigure(field.id, v))
                                  }
                                />
                              )}
                            </FormField>
                          </div>
                        ) : (
                          <p className={mutedNote()}>{ZONE.lowerPayNotOffered}</p>
                        )}
                        {view.lowerPay.notes.map((note) => (
                          <p key={note} className={mutedNote()}>
                            {note}
                          </p>
                        ))}
                      </fieldset>
                    )}
                    <SegmentedControl
                      legend={ZONE.growthCase}
                      options={RETIREMENT_GROWTH_CASES.map((c) => ({
                        value: c,
                        label: caseLabels[c],
                      }))}
                      value={selectedCase}
                      onValueChange={(c) => scenario.set("growthCase", c)}
                    />
                    <SegmentedControl
                      legend={ZONE.taxFreeCash}
                      options={[
                        { value: "ufpls", label: ZONE.ufpls },
                        { value: "lumpSum", label: ZONE.lumpSum },
                      ]}
                      value={scenario.values.withdrawalMethod}
                      onValueChange={(method) => scenario.set("withdrawalMethod", method)}
                    />
                  </div>
                }
                content={
                  <div className={resultsStack()}>
                    <ResultBlock
                      id="retirement-scenario-outcome"
                      label={view.resultLabel}
                      figure={view.resultFigure}
                      emptyPrompt={ZONE.resultEmpty}
                      note={view.note}
                      row={
                        view.pensionRow && view.row
                          ? [view.pensionRow, view.row]
                          : (view.pensionRow ?? view.row)
                      }
                    />

                    {view.finalSalaryLines.length + view.spendingLines.length > 0 && (
                      <div className={fieldGroup()}>
                        {view.finalSalaryLines.map((line, index) => (
                          <p key={`${index}-${line}`} className={mutedNote()}>
                            {line}
                          </p>
                        ))}
                        {view.spendingLines.map((line) => (
                          <p key={line} className={mutedNote()}>
                            {line}
                          </p>
                        ))}
                      </div>
                    )}

                    {/* Drawn from three years to retirement: fewer points make no useful chart. */}
                    {scenarioResult && view.showChart && (
                      <Suspense
                        fallback={<Skeleton className={chartPlaceholder()} shape="block" />}
                      >
                        <RetirementPotChart
                          points={scenarioResult.accumulation}
                          growthCase={selectedCase}
                        />
                      </Suspense>
                    )}

                    {page.countedLine && (
                      <PageSection
                        title={COUNTED.title}
                        titleAddon={<InfoTip term={COUNTED.title}>{COUNTED.info}</InfoTip>}
                        icon={Calendar}
                      >
                        <p className={mutedNote()}>{page.countedLine}</p>
                      </PageSection>
                    )}
                  </div>
                }
              />

              {/* Under both columns, at the zone's full width: beside the inputs the tables left an
                  empty column below them (Marc, 22 December 2026). */}
              {scenarioResult && drawer && (
                <CollapsibleDrawer
                  title={ASSUMPTIONS.title}
                  itemCount={scenarioResult.yearlySchedule.length}
                  itemNoun={{ one: "year", other: "years" }}
                >
                  <div className={resultsStack()}>
                    <p className={mutedNote()}>{drawer.growthBandLine}</p>
                    <p className={mutedNote()}>{ASSUMPTIONS.contributionBasis}</p>
                    {drawer.incomeTaxNotes.map((line) => (
                      <p key={line} className={mutedNote()}>
                        {line}
                      </p>
                    ))}
                    {[
                      ...drawer.pensionAccessNotes,
                      ...drawer.finalSalaryNotes,
                      ...drawer.lifetimeIsaNotes,
                    ].map((line) => (
                      <p key={line} className={mutedNote()}>
                        {line}
                      </p>
                    ))}
                    <p className={mutedNote()}>{drawer.statePensionLine}</p>
                    {drawer.workplaceLine && (
                      <p className={mutedNote()}>
                        {drawer.workplaceLine}{" "}
                        <Link className={promptLink()} to={PENSION_DETAILS_PATH}>
                          {drawer.workplaceLinkLabel}
                        </Link>
                      </p>
                    )}
                    {!workplace && !page.salaryPaysFinalSalary && workplaceSalaryNotSet ? (
                      <WorkplaceSalaryNotSet />
                    ) : null}
                    {drawer.wholeYearNote && <p className={mutedNote()}>{drawer.wholeYearNote}</p>}
                    <CaseTable rows={drawer.caseRows} incomeHeading={drawer.caseIncomeHeading} />
                    <YearScheduleTable rows={drawer.yearRows} taxed={drawer.taxed} />
                  </div>
                </CollapsibleDrawer>
              )}
            </ScenarioZone>
          )}

          {/* E33 S7: UK rules as facts, closed by default; no estimate and none of the user's figures. */}
          <UnusedPensionSavings todayIso={londonDate(planArgs.now)} />
          {isSelfEmployed && <SelfEmployedPensions />}
        </>
      )}

      {/* Owner decision RD11: the same quiet line for every user, with or without a plan. */}
      <MoneyHelperGuidance />
    </PageBody>
  );
};
