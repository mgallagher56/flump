import type {
  RetirementBudgetLineStatusDto,
  UpsertRetirementPlanRequest,
} from "@flump/api-contract";
import {
  parseRetirementAmount,
  parseRetirementRate,
  parseRetirementWhole,
  PLAN_TO_AGE_LABEL,
  RETIREMENT_GROWTH_CASES,
  retirementFormMessage,
  retirementPlanFormSeed,
  retirementPlanSaveBody,
  retirementWholePounds,
  selectRetirementPage,
  selectRetirementScenario,
  UNTIL_AGE_PREFIX,
  untilAgeText,
} from "@flump/finance-engine/retirement";
import type {
  AccountDetailInput,
  BuildRetirementPlanInputArgs,
  RetirementSavedPlanInput,
  RetirementCaseRow,
  RetirementStripCard,
  RetirementYearRow,
} from "@flump/finance-engine/retirement";
import { currencyWords } from "@flump/format";
import { Calendar, ClipboardList } from "@flump/icons/web";
import {
  Button,
  Checkbox,
  CollapsibleDrawer,
  CollapsibleSection,
  CurrencyInput,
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
  SliderField,
  Th,
  useRememberedOpen,
  useTableSort,
  WholeNumberInput,
} from "@repo/ui";
import { useEffect, useMemo, useState } from "react";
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
import { useScenarioState } from "~/hooks/useScenarioState";
import { wholePoundsText } from "~/utils/roundEstimate";
import { RetirementPotChart } from "../RetirementPotChart/RetirementPotChart";
import { SelfEmployedPensions } from "../SelfEmployedPensions/SelfEmployedPensions";
import { UnusedPensionSavings } from "../UnusedPensionSavings/UnusedPensionSavings";
import { WorkplaceSalaryNotSet } from "../WorkplaceSalaryNotSet/WorkplaceSalaryNotSet";
import {
  budgetLineAmount,
  budgetLineItem,
  budgetLineName,
  budgetLinesList,
  checkboxRow,
  controlsCard,
  fieldGrid,
  fieldGroup,
  fieldLabel,
  mutedNote,
  planDetailsSummaryText,
  heroGroup,
  promptLink,
  resultsStack,
  scheduleCell,
  scheduleHeaderCell,
  scheduleTable,
  targetChoice,
} from "./RetirementPlanner.styles";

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

/** The contribution basis, the same for every user (E33 S7). */
export const CONTRIBUTION_BASIS_LINE =
  "Monthly pension contributions are counted as the full amount going into the pension, including tax relief the provider adds.";
export const EXTRA_CONTRIBUTION_HELPER =
  "The amount going into the pension each month, including any tax relief.";

/** Year of birth lives in the age and pay section of the Profile page. */
const PROFILE_PATH = "/app/profile#settings-age-and-pay";
const STATE_PENSION_AGE_CHECKER_URL = "https://www.gov.uk/state-pension-age";
const PENSION_DETAILS_PATH = "/app/pension#pension-details";
const PLAN_DETAILS_DESCRIPTION =
  "These saved details make the estimate. Nothing changes until you select Save plan.";
const ESTIMATE_A_CHANGE_TITLE = "Estimate a change";
const UPDATE_DETAILS_LABEL = "Update your details";
/** Remembered open or closed per device (optional storage): a fixed section name only. */
const PLAN_DETAILS_KEY = "retirement.plan-details";
/** The section's disclosure button: SectionHeader names it after the section's header id. */
const PLAN_DETAILS_TOGGLE_ID = "retirement-plan-details-header-toggle";

/** The closed plan details' one line, from the SAVED plan only. */
const planDetailsSummary = (plan: RetirementSavedPlanInput | null | undefined): string => {
  const parts: Array<string> = [];
  if (plan?.retirementAge) {
    parts.push(`Retirement age ${plan.retirementAge}.`);
  }
  if (plan?.planToAge) {
    parts.push(`${untilAgeText(plan.planToAge)}.`);
  }
  if (plan?.target?.kind === "typed") {
    parts.push(`Target ${retirementWholePounds(plan.target.yearlyAmount)} a year.`);
  } else if (plan?.target?.kind === "budget") {
    parts.push("Target from your budget lines.");
  }
  return parts.length > 0
    ? parts.join(" ")
    : "Add your retirement age and target to see an estimate.";
};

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
          <th className={scheduleHeaderCell()}>Case</th>
          <Th bare className={scheduleHeaderCell()} {...getSortProps("income")}>
            {incomeHeading}
          </Th>
          <Th bare className={scheduleHeaderCell()} {...getSortProps("pot")}>
            Pots at retirement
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

/** Income by age for the chosen case. A schedule: age order until a header sorts it, no filter. */
const YearScheduleTable: FC<{ rows: ReadonlyArray<RetirementYearRow>; taxed: boolean }> = ({
  rows,
  taxed,
}) => {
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
  return (
    <table className={scheduleTable()}>
      <thead>
        <tr>
          <Th bare className={scheduleHeaderCell()} {...getSortProps("age")}>
            Age
          </Th>
          <Th bare className={scheduleHeaderCell()} {...getSortProps("beforeTax")}>
            Before tax
          </Th>
          {taxed && (
            <Th bare className={scheduleHeaderCell()} {...getSortProps("tax")}>
              Income tax
            </Th>
          )}
          {taxed && (
            <Th bare className={scheduleHeaderCell()} {...getSortProps("afterTax")}>
              After tax
            </Th>
          )}
          <Th bare className={scheduleHeaderCell()} {...getSortProps("housing")}>
            Housing
          </Th>
          <Th bare className={scheduleHeaderCell()} {...getSortProps("afterHousing")}>
            After housing
          </Th>
        </tr>
      </thead>
      <tbody>
        {sortedRows.map((row) => (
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
  );
};

/** One card of the strip, as the engine words it. */
const kpiCard = (card: RetirementStripCard) => (
  <KpiCard key={card.key} label={card.label} value={card.value} subtext={card.subtext} />
);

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

export const RetirementPlanner: FC<RetirementPlannerProps> = ({
  planArgs,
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
  const savedPlan = planArgs.plan;

  // ---- Saved figures (hero, KpiStrip): saved data only ----
  const page = useMemo(
    () => selectRetirementPage({ planArgs, accountDetails, formatPounds: wholePoundsText }),
    [planArgs, accountDetails],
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
        now: planArgs.now,
        formatPounds: wholePoundsText,
      }),
    [page, planArgs, scenario.values, scenario.isModified, contributionEdited],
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
  const [formError, setFormError] = useState<string | null>(null);
  const [dirtyAfterSave, setDirtyAfterSave] = useState(false);

  useEffect(() => {
    setDirtyAfterSave(false);
  }, [saveSuccess, isSaving]);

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
      },
      page.budgetLines.map(({ line }) => line),
    );
    if ("error" in result) {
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
  const openDetails = () => {
    // Opened from the what-if: shown now, not remembered, as a link to the section does.
    setDetailsOpen(true, false);
    window.requestAnimationFrame(() => {
      const toggle = document.getElementById(PLAN_DETAILS_TOGGLE_ID);
      toggle?.scrollIntoView?.({ block: "start" });
      toggle?.focus();
    });
  };

  const hero = page.hero;
  const message = retirementFormMessage({ formError, saveError, saveSuccess, dirtyAfterSave });
  const drawer = view.drawer;

  return (
    <PageBody>
      <PageHeader
        title="Your retirement"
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
          <div className={heroGroup()}>
            <HeroFigure
              label={hero.label}
              value={hero.value}
              estimateLabel="Unverified estimate"
              subline={hero.subline}
              emptyPrompt={hero.emptyPrompt ?? undefined}
              emptyAction={
                hero.emptyAction === "addBirthYear" ? (
                  <Link className={promptLink()} to={PROFILE_PATH}>
                    Add your year of birth
                  </Link>
                ) : hero.emptyAction === "addPlanDetails" ? (
                  <a className={promptLink()} href="#retirement-plan-details">
                    Add your plan details
                  </a>
                ) : undefined
              }
              explain={hero.explain}
            />

            {page.refusalLine && (
              <p className={mutedNote()} id="retirement-tax-refusal">
                {page.refusalLine}
              </p>
            )}
          </div>

          {page.strip && (
            <KpiStrip
              items={[
                kpiCard(page.strip[0]),
                kpiCard(page.strip[1]),
                kpiCard(page.strip[2]),
                kpiCard(page.strip[3]),
              ]}
            />
          )}

          {/* Choice E (Marc, 9 Dec 2026): the one place that saves, above the what-if. Open until a
            plan makes an estimate, then closed to its summary and remembered per device. */}
          <CollapsibleSection
            id="retirement-plan-details"
            title="Your plan details"
            description={PLAN_DETAILS_DESCRIPTION}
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
                    Retirement age
                  </label>
                  <WholeNumberInput
                    id="ret-age-input"
                    value={parseRetirementWhole(retirementAgeInput)}
                    {...bindNumber(setRetirementAgeInput)}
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
                    {...bindNumber(setPlanToAgeInput)}
                  />
                </div>
              </div>

              <div className={fieldGroup()}>
                <SegmentedControl
                  className={targetChoice()}
                  legend="Your yearly target: spending after tax (today's prices)"
                  options={[
                    { value: "typed", label: "Typed figure" },
                    { value: "budget", label: "From budget lines" },
                  ]}
                  value={targetMode}
                  onValueChange={(next) => {
                    setTargetMode(next);
                    setDirtyAfterSave(true);
                  }}
                />
                {targetMode === "typed" ? (
                  <CurrencyInput
                    aria-label={`Yearly target, spending after tax, in ${currencyWords()}`}
                    aria-describedby="retirement-target-after-tax-note"
                    min={0}
                    value={parseRetirementAmount(typedTargetInput)}
                    {...bindNumber(setTypedTargetInput)}
                  />
                ) : (
                  <div className={budgetLinesList()}>
                    {page.budgetLines.length === 0 ? (
                      <p className={mutedNote()}>No spending lines other than housing saved yet.</p>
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
                            <SegmentedControl
                              hideLegend
                              legend={`${entry.name} in retirement`}
                              options={[
                                { value: "continues", label: "Continues" },
                                { value: "stops", label: "Stops" },
                              ]}
                              // A line saved with a changed amount names neither option.
                              value={typeof currentStatus === "string" ? currentStatus : null}
                              onValueChange={(status) => {
                                setLineStatuses((prev) => ({ ...prev, [entry.id]: status }));
                                setDirtyAfterSave(true);
                              }}
                            />
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
                <p className={mutedNote()} id="retirement-target-after-tax-note">
                  Your target is compared with your estimated income after income tax. If you typed
                  it as a figure before tax, you can change it here.
                </p>
              </div>

              <div className={fieldGrid()}>
                <div className={fieldGroup()}>
                  <label className={fieldLabel()} htmlFor="sp-age-input">
                    State Pension age
                  </label>
                  <WholeNumberInput
                    id="sp-age-input"
                    value={parseRetirementWhole(statePensionAgeInput)}
                    {...bindNumber(setStatePensionAgeInput)}
                  />
                  <a
                    className={promptLink()}
                    href={STATE_PENSION_AGE_CHECKER_URL}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Check your State Pension age on GOV.UK
                  </a>
                </div>
                <div className={fieldGroup()}>
                  <label className={fieldLabel()} htmlFor="sp-forecast-input">
                    State Pension forecast (pounds a year)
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
                    Or National Insurance qualifying years
                  </label>
                  <WholeNumberInput
                    id="sp-years-input"
                    value={parseRetirementWhole(qualifyingYearsInput)}
                    {...bindNumber(setQualifyingYearsInput)}
                  />
                </div>
              </div>

              <div className={fieldGroup()}>
                <span className={fieldLabel()}>
                  Growth band and inflation (a reference, not a prediction)
                </span>
                <div className={fieldGrid()}>
                  {(
                    [
                      [
                        "growth-lower-input",
                        "Lower case growth (% a year)",
                        lowerInput,
                        setLowerInput,
                      ],
                      [
                        "growth-middle-input",
                        "Middle case growth (% a year)",
                        middleInput,
                        setMiddleInput,
                      ],
                      [
                        "growth-higher-input",
                        "Higher case growth (% a year)",
                        higherInput,
                        setHigherInput,
                      ],
                      [
                        "inflation-input",
                        "Inflation (% a year)",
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
                title="Accounts that count towards retirement"
                itemCount={page.accounts.length}
                itemNoun={{ one: "account", other: "accounts" }}
                openLabel="Hide accounts"
                closedLabel="Show accounts"
              >
                {page.accounts.length === 0 ? (
                  <p className={mutedNote()}>No pensions, investments or savings saved yet.</p>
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
                  {isSaving ? "Saving..." : "Save plan"}
                </Button>
              )}
            </div>
          </CollapsibleSection>

          {savedResult && (
            <ScenarioZone
              title={ESTIMATE_A_CHANGE_TITLE}
              basis={view.basis}
              collapsible
              intro="See how a different retirement age or contribution would change your plan."
              showLabel="Show estimate: change your plan"
              footer={
                <Button size="sm" type="button" variant="ghost" onClick={openDetails}>
                  {UPDATE_DETAILS_LABEL}
                </Button>
              }
              summary={view.summary}
              isModified={scenario.isModified}
              onReset={scenario.reset}
              notice={<ProjectionNotice lead="Unverified estimate." />}
            >
              <SimulatorSplitLayout
                controls={
                  <div className={controlsCard()}>
                    <SliderField
                      label="Retirement age"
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
                          label="Your contribution"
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
                            label="Base contributions on pay that counts for your pension"
                            checked={scenario.values.useQualifyingEarnings}
                            onChange={(e) =>
                              scenario.set("useQualifyingEarnings", e.target.checked)
                            }
                          />
                          <InfoTip descriptionId={QUALIFYING_INFO_ID} term="Pay that counts">
                            {view.qualifyingEarningsTip}
                          </InfoTip>
                        </div>
                      </div>
                    ) : (
                      <SliderField
                        label="Extra monthly contribution"
                        value={scenario.values.extraMonthly}
                        min={view.bounds.extraMonthly.min}
                        max={view.bounds.extraMonthly.max}
                        step={view.bounds.extraMonthly.step}
                        onChange={(v) => scenario.set("extraMonthly", v)}
                        formatValue={(v) => retirementWholePounds(v)}
                        helperText={EXTRA_CONTRIBUTION_HELPER}
                      />
                    )}
                    <SegmentedControl
                      legend="Growth case"
                      options={RETIREMENT_GROWTH_CASES.map((c) => ({
                        value: c,
                        label: caseLabels[c],
                      }))}
                      value={selectedCase}
                      onValueChange={(c) => scenario.set("growthCase", c)}
                    />
                    <SegmentedControl
                      legend="Tax-free cash"
                      options={[
                        { value: "ufpls", label: "25% of each withdrawal" },
                        { value: "lumpSum", label: "Lump sum at retirement" },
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
                      emptyPrompt="The estimate cannot be worked out for these figures."
                      note={view.note}
                      row={view.row}
                    />

                    {/* Drawn from three years to retirement: fewer points make no useful chart. */}
                    {scenarioResult && view.showChart && (
                      <RetirementPotChart
                        points={scenarioResult.accumulation}
                        growthCase={selectedCase}
                      />
                    )}

                    {page.countedLine && (
                      <PageSection
                        title="Counted towards retirement"
                        titleAddon={
                          <InfoTip term="Counted towards retirement">
                            The accounts that count towards retirement, from your monthly check-ins.
                          </InfoTip>
                        }
                        icon={Calendar}
                      >
                        <p className={mutedNote()}>{page.countedLine}</p>
                      </PageSection>
                    )}

                    {scenarioResult && drawer && (
                      <CollapsibleDrawer
                        title="Assumptions, pots and year by year"
                        itemCount={scenarioResult.yearlySchedule.length}
                        itemNoun={{ one: "year", other: "years" }}
                      >
                        <div className={resultsStack()}>
                          <p className={mutedNote()}>{drawer.growthBandLine}</p>
                          <p className={mutedNote()}>{CONTRIBUTION_BASIS_LINE}</p>
                          {drawer.incomeTaxNotes.map((line) => (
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
                          {!workplace && workplaceSalaryNotSet ? <WorkplaceSalaryNotSet /> : null}
                          <CaseTable
                            rows={drawer.caseRows}
                            incomeHeading={drawer.caseIncomeHeading}
                          />
                          <YearScheduleTable rows={drawer.yearRows} taxed={drawer.taxed} />
                        </div>
                      </CollapsibleDrawer>
                    )}
                  </div>
                }
              />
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
