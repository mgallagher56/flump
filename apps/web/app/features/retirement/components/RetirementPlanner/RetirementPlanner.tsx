import type {
  RetirementBudgetLineStatusDto,
  UpsertRetirementPlanRequest,
} from "@flump/api-contract";
import {
  applyBudgetEntryShare,
  buildRetirementPlanInput,
  calculateRetirementPlan,
  contributionMonthlyFromPercent,
  DEFAULT_RETIREMENT_GROWTH_CASES,
  DEFAULT_RETIREMENT_INFLATION_RATE,
  doesAccountCountTowardsRetirement,
  getUkTaxYearRules,
  resolveBudgetEntrySharePercent,
  resolveUkTaxYear,
  retirementBudgetLines,
  selectRetirementCountedSeries,
  toSnapshotRows,
  UK_QUALIFYING_EARNINGS_LOWER,
  UK_QUALIFYING_EARNINGS_UPPER,
} from "@flump/finance-engine";
import type {
  AccountDetailInput,
  BuildRetirementPlanInputArgs,
  RetirementGrowthCase,
  RetirementInputBuildResult,
  RetirementInputOverrides,
  RetirementPlanResult,
  RetirementWithdrawalMethod,
  WorkplacePensionInput,
} from "@flump/finance-engine";
import {
  Button,
  Checkbox,
  CollapsibleDrawer,
  CurrencyInput,
  formatMoney,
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
  SimulatorSplitLayout,
  SliderField,
  Th,
  useTableSort,
  WholeNumberInput,
} from "@repo/ui";
import type { KpiStripItems } from "@repo/ui";
import { Calendar, ClipboardList } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { FC, ReactNode } from "react";
import { Link } from "react-router";
import {
  contributionSliderHelper,
  MAX_CONTRIBUTION_PERCENT,
} from "~/features/pension/contribution";
import { londonDate } from "~/features/snapshot/snapshotModel";
import { useScenarioState } from "~/hooks/useScenarioState";
import { formatEstimate, roundEstimate } from "~/utils/roundEstimate";
import { RetirementPotChart } from "../RetirementPotChart";
import { SelfEmployedPensions } from "../SelfEmployedPensions";
import { UnusedPensionSavings } from "../UnusedPensionSavings";
import { WorkplaceSalaryNotSet } from "../WorkplaceSalaryNotSet";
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
  plannerStack,
  promptLink,
  resultsStack,
  scheduleCell,
  scheduleHeaderCell,
  scheduleTable,
  toggleRow,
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
}

/** The contribution basis, the same for every user (E33 S7). */
export const CONTRIBUTION_BASIS_LINE =
  "Monthly pension contributions are counted as the full amount going into the pension, including tax relief the provider adds.";
export const EXTRA_CONTRIBUTION_HELPER =
  "The amount going into the pension each month, including any tax relief.";

/** Year of birth lives in the age and pay section of the Profile tab. */
export const PROFILE_PATH = "/app/profile#settings-age-and-pay";
export const STATE_PENSION_AGE_CHECKER_URL = "https://www.gov.uk/state-pension-age";
export const PENSION_DETAILS_PATH = "/app/pension#pension-details";
/** The qualifying earnings InfoTip's hidden text, named by the checkbox (owner item 23). */
const QUALIFYING_INFO_ID = "retirement-qualifying-info";

const gbpFormatter = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GBP",
  maximumFractionDigits: 0,
});
const pctFormatter = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 });

/** A saved, present-day figure: exact whole pounds. */
function formatWholeGbp(amount: number): string {
  const rounded = Math.round(amount);
  if (rounded < 0) {
    return `-${gbpFormatter.format(Math.abs(rounded))}`;
  }
  return gbpFormatter.format(rounded);
}

const pct = (rate: number) => `${pctFormatter.format(rate * 100)}%`;

/** An exact nothing is a fact, not an estimate: "£0", never "~£0". */
const formatEstimateOrNil = (amount: number): string =>
  Math.round(amount) === 0 ? formatWholeGbp(0) : formatEstimate(amount);

const GROWTH_CASES = ["lower", "middle", "higher"] as const;

/** The headline income: after income tax, or before tax when income tax is refused. */
const headlineIncome = (plan: RetirementPlanResult) =>
  plan.estimatedYearlyIncomeAfterTaxGbp ?? plan.estimatedYearlyIncomeGbp;

/** The three growth cases side by side. Sorting only: three rows whose order (lower, middle, higher) carries meaning. */
const CaseTable: FC<{
  plan: RetirementPlanResult;
  caseLabel: (c: RetirementGrowthCase) => string;
}> = ({ plan, caseLabel }) => {
  const { sortedRows, getSortProps } = useTableSort({
    rows: GROWTH_CASES,
    columns: {
      income: { value: (c) => headlineIncome(plan)[c], firstDirection: "desc" },
      pot: { value: (c) => plan.projectedPotAtRetirementGbp[c], firstDirection: "desc" },
    },
  });
  return (
    <table className={scheduleTable()}>
      <thead>
        <tr>
          <th className={scheduleHeaderCell()}>Case</th>
          <Th bare className={scheduleHeaderCell()} {...getSortProps("income")}>
            {plan.tax.refusal ? "Yearly income before tax" : "Yearly income after tax"}
          </Th>
          <Th bare className={scheduleHeaderCell()} {...getSortProps("pot")}>
            Pots at retirement
          </Th>
        </tr>
      </thead>
      <tbody>
        {sortedRows.map((c) => (
          <tr key={c}>
            <td className={scheduleCell()}>{caseLabel(c)}</td>
            <td className={scheduleCell()}>{formatEstimate(headlineIncome(plan)[c])}</td>
            <td className={scheduleCell()}>
              {formatEstimate(plan.projectedPotAtRetirementGbp[c])}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
};

/** Income by age for the chosen case. A schedule: age order until a header sorts it, no filter. */
const YearScheduleTable: FC<{
  plan: RetirementPlanResult;
  selectedCase: RetirementGrowthCase;
}> = ({ plan, selectedCase }) => {
  // Income tax refused (Scottish rates not published): before-tax columns only.
  const taxed = plan.tax.refusal === null;
  const afterHousing = (r: RetirementPlanResult["yearlySchedule"][number]) =>
    r.yearlyIncomeAfterTaxAndHousing ?? r.yearlyIncomeAfterHousing;
  const { sortedRows, getSortProps } = useTableSort({
    rows: plan.yearlySchedule,
    columns: {
      age: { value: (r) => r.age },
      beforeTax: { value: (r) => r.grossYearlyIncome[selectedCase], firstDirection: "desc" },
      tax: { value: (r) => r.incomeTaxYearly?.[selectedCase] ?? 0, firstDirection: "desc" },
      afterTax: {
        value: (r) => r.yearlyIncomeAfterTax?.[selectedCase] ?? 0,
        firstDirection: "desc",
      },
      housing: { value: (r) => r.housingCostYearlyGbp, firstDirection: "desc" },
      afterHousing: {
        value: (r) => afterHousing(r)[selectedCase],
        firstDirection: "desc",
      },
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
            <td className={scheduleCell()}>
              {formatEstimate(row.grossYearlyIncome[selectedCase])}
            </td>
            {taxed && (
              <td className={scheduleCell()}>
                {formatEstimateOrNil(row.incomeTaxYearly?.[selectedCase] ?? 0)}
              </td>
            )}
            {taxed && (
              <td className={scheduleCell()}>
                {formatEstimate(row.yearlyIncomeAfterTax?.[selectedCase] ?? 0)}
              </td>
            )}
            <td className={scheduleCell()}>{formatEstimateOrNil(row.housingCostYearlyGbp)}</td>
            <td className={scheduleCell()}>{formatEstimate(afterHousing(row)[selectedCase])}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
};

const monthFormatter = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
/** "2026-10" becomes "October 2026". */
function formatMonthKey(key: string): string {
  const [year, month] = key.split("-").map(Number);
  if (!year || !month) {
    return key;
  }
  return monthFormatter.format(new Date(Date.UTC(year, month - 1, 1)));
}
/** A percentage already in percent (6 means 6%). */
const pctPoints = (points: number) => `${pctFormatter.format(points)}%`;

/**
 * The workplace pension line under the assumptions: the chosen rates, or, for a rate that is not
 * set (owner decision 3), that it is not set and its contribution is not included. Never a
 * stand-in rate.
 */
export function workplaceNote(workplace: WorkplacePensionInput): string {
  const notSet = workplace.notSet ?? [];
  const ownSet = !notSet.includes("pensionPercent");
  const employerSet = !notSet.includes("pensionEmployerPercent");
  const salary = formatWholeGbp(workplace.annualSalary);
  if (ownSet && employerSet) {
    return `Workplace pension: ${pctPoints(workplace.employeePercent)} from you and ${pctPoints(workplace.employerPercent)} from your employer, of your saved salary of ${salary}, from your pension details.`;
  }
  if (!ownSet && !employerSet) {
    return "Workplace pension: your contribution and your employer's are not set, so they are not included.";
  }
  return ownSet
    ? `Workplace pension: your employer's contribution is not set, so it is not included. ${pctPoints(workplace.employeePercent)} from you, of your saved salary of ${salary}, is included.`
    : `Workplace pension: your contribution is not set, so it is not included. ${pctPoints(workplace.employerPercent)} from your employer, of your saved salary of ${salary}, is included.`;
}

/** "2026/27" in a sentence: "2026 to 2027" (copy guide 4.3). */
function taxYearInSentence(year: string): string {
  const start = Number.parseInt(year.slice(0, 4), 10);
  return Number.isFinite(start) ? `${start} to ${start + 1}` : year;
}

const BEFORE_TAX_LINE = "The figures here are before income tax.";
const UNTAXED_LINE =
  "Withdrawals from ISAs, general investment accounts and cash savings are not taxed here. Capital gains tax, dividend tax and tax on savings interest are not included.";

/**
 * The income tax lines under the assumptions (E33 S6 decisions D2 to D5): one tax year for every
 * year, the region (saved or assumed, the same line for everyone without one), how tax-free cash
 * is taken, and what is not taxed. The same words whichever method gives more (R1).
 */
export function incomeTaxNotes(tax: RetirementPlanResult["tax"]): Array<string> {
  if (tax.refusal) {
    return [`${tax.refusal.notice} ${BEFORE_TAX_LINE}`, UNTAXED_LINE];
  }
  const region =
    tax.region === "SCOTLAND"
      ? "Scottish income tax bands are used, from your saved tax region."
      : tax.regionAssumed
        ? "No tax region is saved, so England, Wales and Northern Ireland bands are used."
        : "England, Wales and Northern Ireland bands are used, from your saved tax region.";
  const allowance = formatWholeGbp(tax.lumpSumAllowanceGbp);
  const method =
    tax.withdrawalMethod === "lumpSum"
      ? `This illustration takes a tax-free lump sum at retirement: 25% of your pensions, up to the lump sum allowance of ${allowance}. The rest is taken evenly and taxed.`
      : `25% of each pension withdrawal is tax-free until the lump sum allowance of ${allowance} is reached. The rest is taxed.`;
  return [
    `Income tax on pension withdrawals and the State Pension uses the ${taxYearInSentence(tax.taxYear)} tax year's allowances and bands for every year, in today's prices. ${region}`,
    method,
    UNTAXED_LINE,
  ];
}

/**
 * A signed long-range change: "+~£1,200" or "−~£800" (U+2212, a minus sign, not a hyphen),
 * rounded to three significant figures.
 */
function formatSignedEstimate(amount: number): string {
  const rounded = roundEstimate(amount);
  if (rounded === 0) {
    return formatEstimate(0);
  }
  return `${rounded > 0 ? "+" : "\u2212"}${formatEstimate(Math.abs(rounded))}`;
}

/** Whole percentages read "5%", others keep one decimal place: "5.5%". */
const percentDigits = (value: number): number => (Number.isInteger(value) ? 0 : 1);

const CASE_NAMES: Record<RetirementGrowthCase, string> = {
  lower: "Lower case",
  middle: "Middle case",
  higher: "Higher case",
};

const HOUSING_LABELS: Record<string, string> = {
  "mortgage-ends-before-retirement": "Mortgage ends before retirement",
  "mortgage-continues": "Mortgage payments continue",
  "rent-for-life": "Rent for life",
  "own-outright": "No housing payments",
  custom: "Your own housing figure",
};

const MISSING_LABELS: Record<string, string> = {
  birthYear: "your year of birth",
  retirementAge: "your retirement age",
  planToAge: "the age to plan to",
};

function joinList(items: Array<string>): string {
  if (items.length <= 1) {
    return items[0] ?? "";
  }
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

function parseWhole(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === "") {
    return null;
  }
  const n = Number(trimmed);
  return Number.isInteger(n) ? n : Number.NaN;
}

function parseAmount(text: string): number | null {
  const trimmed = text.trim().replaceAll(/[£,]/g, "");
  if (trimmed === "") {
    return null;
  }
  const n = Number(trimmed);
  return Number.isFinite(n) && n >= 0 ? n : Number.NaN;
}

const asText = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n));

function parseRate(text: string): number | null {
  const trimmed = text.trim();
  return trimmed === "" ? null : Number(trimmed);
}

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
const rateText = (rate: number) => pctFormatter.format(rate * 100);

interface Computed {
  built: RetirementInputBuildResult;
  plan: RetirementPlanResult | null;
  failed: boolean;
}

/** Runs the shared builder and the engine; never throws during render (fails soft). */
function compute(args: BuildRetirementPlanInputArgs): Computed {
  const built = buildRetirementPlanInput(args);
  if (!built.ok) {
    return { built, plan: null, failed: false };
  }
  try {
    return { built, plan: calculateRetirementPlan(built.input), failed: false };
  } catch {
    return { built, plan: null, failed: true };
  }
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
}) => {
  const savedPlan = planArgs.plan;
  const budgetEntries = planArgs.budgetEntries ?? [];

  // ---- Saved figures (hero, KpiStrip): saved data only ----
  const saved = useMemo(() => compute(planArgs), [planArgs]);
  const savedResult = saved.plan;
  const growthRates = savedResult?.assumptions.growthRates ??
    savedPlan?.growthRates ?? { ...DEFAULT_RETIREMENT_GROWTH_CASES };
  const inflationRate =
    savedResult?.assumptions.inflationRate ??
    savedPlan?.inflationRate ??
    DEFAULT_RETIREMENT_INFLATION_RATE;
  const caseLabel = (c: RetirementGrowthCase) => `${CASE_NAMES[c]} (${pct(growthRates[c])})`;

  // ---- Scenario (what-if): never written to saved data ----
  const workplace = planArgs.workplacePension ?? null;
  const savedEmployeePercent = workplace?.employeePercent ?? 0;
  const scenarioSeed = useMemo(
    () => ({
      retirementAge: savedResult?.retirementAge ?? 0,
      planToAge: savedResult?.planToAge ?? 0,
      extraMonthly: 0,
      employeePercent: savedEmployeePercent,
      useQualifyingEarnings: workplace?.useQualifyingEarnings === true,
      growthCase: "middle" as RetirementGrowthCase,
      // The saved figures take 25% of each withdrawal tax-free; a lump sum is a what-if only.
      withdrawalMethod: "ufpls" as RetirementWithdrawalMethod,
    }),
    [
      savedResult?.retirementAge,
      savedResult?.planToAge,
      savedEmployeePercent,
      workplace?.useQualifyingEarnings,
    ],
  );
  const scenario = useScenarioState(scenarioSeed);
  const selectedCase = scenario.values.growthCase as RetirementGrowthCase;
  const scenarioComputed = useMemo(() => {
    if (!savedResult) {
      return null;
    }
    const overrides: RetirementInputOverrides = {
      retirementAge: scenario.values.retirementAge,
      planToAge: Math.max(scenario.values.retirementAge + 1, scenario.values.planToAge),
      // With a saved salary the contribution is a percentage of pay; without one, a £ amount.
      ...(workplace
        ? {
            employeePercent: scenario.values.employeePercent,
            useQualifyingEarnings: scenario.values.useQualifyingEarnings,
          }
        : { additionalMonthlyPensionContributionGbp: scenario.values.extraMonthly }),
      withdrawalMethod: scenario.values.withdrawalMethod as RetirementWithdrawalMethod,
    };
    return compute({ ...planArgs, overrides });
  }, [planArgs, savedResult, scenario.values, workplace]);
  const scenarioResult = scenarioComputed?.plan ?? null;

  // ---- Saved plan details form ----
  const [retirementAgeInput, setRetirementAgeInput] = useState(asText(savedPlan?.retirementAge));
  const [planToAgeInput, setPlanToAgeInput] = useState(asText(savedPlan?.planToAge));
  const [statePensionAgeInput, setStatePensionAgeInput] = useState(
    asText(savedPlan?.statePensionAge),
  );
  const [qualifyingYearsInput, setQualifyingYearsInput] = useState(
    asText(savedPlan?.statePensionQualifyingYears),
  );
  const [forecastInput, setForecastInput] = useState(
    asText(savedPlan?.statePensionAnnualForecastGbp),
  );
  const [targetMode, setTargetMode] = useState<"typed" | "budget">(
    savedPlan?.target?.kind ?? "typed",
  );
  const [typedTargetInput, setTypedTargetInput] = useState(
    savedPlan?.target?.kind === "typed" ? String(savedPlan.target.yearlyAmount) : "",
  );
  const [lineStatuses, setLineStatuses] = useState<Record<string, RetirementBudgetLineStatusDto>>(
    () => {
      const map: Record<string, RetirementBudgetLineStatusDto> = {};
      if (savedPlan?.target?.kind === "budget") {
        for (const item of savedPlan.target.lineSettings) {
          map[item.budgetEntryId] = item.status ?? "continues";
        }
      }
      return map;
    },
  );
  const savedRates = savedPlan?.growthRates ?? DEFAULT_RETIREMENT_GROWTH_CASES;
  const [lowerInput, setLowerInput] = useState(rateText(savedRates.lower));
  const [middleInput, setMiddleInput] = useState(rateText(savedRates.middle));
  const [higherInput, setHigherInput] = useState(rateText(savedRates.higher));
  const [inflationInput, setInflationInput] = useState(
    rateText(savedPlan?.inflationRate ?? DEFAULT_RETIREMENT_INFLATION_RATE),
  );
  const [excluded, setExcluded] = useState<Set<string>>(
    () => new Set(savedPlan?.excludedAccountIds ?? []),
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [dirtyAfterSave, setDirtyAfterSave] = useState(false);

  useEffect(() => {
    setDirtyAfterSave(false);
  }, [saveSuccess, isSaving]);

  // The same lines the plan counts (`retirementBudgetLines`): a debt line linked to a loan shows
  // the loan's payment, never its stored £0, and a linked line that is Not set is not listed.
  const nonHousingBudgetLines = useMemo(
    () => retirementBudgetLines(budgetEntries, planArgs.accounts),
    [budgetEntries, planArgs.accounts],
  );

  const countedSeries = useMemo(() => {
    const counted = saved.built.accounts.filter((a) => doesAccountCountTowardsRetirement(a));
    return selectRetirementCountedSeries(counted, toSnapshotRows(accountDetails));
  }, [saved.built.accounts, accountDetails]);

  const handleSave = () => {
    if (!onSavePlan) {
      return;
    }
    const retirementAge = parseWhole(retirementAgeInput);
    const planToAge = parseWhole(planToAgeInput);
    const statePensionAge = parseWhole(statePensionAgeInput);
    const qualifyingYears = parseWhole(qualifyingYearsInput);
    const forecast = parseAmount(forecastInput);
    const typedTarget = parseAmount(typedTargetInput);
    const rates = [lowerInput, middleInput, higherInput].map((t) => Number(t.trim()));
    const inflation = Number(inflationInput.trim());

    const wholeOk = [retirementAge, planToAge, statePensionAge, qualifyingYears].every(
      (n) => n === null || Number.isFinite(n),
    );
    if (!wholeOk) {
      return setFormError("Ages and qualifying years need to be whole numbers.");
    }
    if (Number.isNaN(forecast) || Number.isNaN(typedTarget)) {
      return setFormError("Amounts need to be numbers in pounds.");
    }
    if (retirementAge !== null && planToAge !== null && planToAge <= retirementAge) {
      return setFormError("The age to plan to needs to be later than the retirement age.");
    }
    if (rates.some((r) => !(r >= 0 && r <= 100)) || !(inflation >= -20 && inflation <= 50)) {
      return setFormError("Growth rates go from 0% to 100% and inflation from -20% to 50%.");
    }
    setFormError(null);

    const payload: UpsertRetirementPlanRequest = {
      retirementAge,
      planToAge,
      statePensionAge,
      statePensionAnnualForecastGbp: forecast,
      statePensionQualifyingYears: qualifyingYears,
      growthRates: {
        lower: (rates[0] ?? 0) / 100,
        middle: (rates[1] ?? 0) / 100,
        higher: (rates[2] ?? 0) / 100,
      },
      inflationRate: inflation / 100,
      excludedAccountIds: [...excluded],
      target:
        targetMode === "typed"
          ? typedTarget === null
            ? null
            : { kind: "typed", yearlyAmount: typedTarget }
          : {
              kind: "budget",
              lineSettings: nonHousingBudgetLines.map((entry) => ({
                budgetEntryId: entry.id,
                status: lineStatuses[entry.id] ?? "continues",
              })),
            },
    };
    onSavePlan(payload, etag);
  };

  // ---- Hero ----
  const missing = saved.built.ok === false ? saved.built.missing : [];
  const taxRefusal = savedResult?.tax.refusal ?? null;
  const heroLabel = savedResult
    ? taxRefusal
      ? `Estimated yearly income before tax from age ${savedResult.retirementAge}`
      : `Estimated yearly income from age ${savedResult.retirementAge}`
    : "Estimated yearly income in retirement";
  let emptyPrompt: ReactNode;
  let emptyAction: ReactNode;
  if (missing.length > 0) {
    emptyPrompt = `To see an estimate, add ${joinList(missing.map((m) => MISSING_LABELS[m] ?? m))}.`;
    emptyAction = missing.includes("birthYear") ? (
      <Link className={promptLink()} to={PROFILE_PATH}>
        Add your year of birth
      </Link>
    ) : (
      <a className={promptLink()} href="#retirement-plan-details">
        Add your plan details
      </a>
    );
  } else if (saved.failed) {
    emptyPrompt =
      "The estimate cannot be worked out from your saved details. Check your plan details below.";
  }
  const targetYearly = savedResult?.targetYearlyIncome ?? null;
  const heroSubline =
    targetYearly !== null
      ? `Your target: ${formatWholeGbp(targetYearly)} a year.`
      : "No target set yet.";

  // ---- KpiStrip: yearly income after income tax by source (decisions RD3, S6 D1), saved data only ----
  let kpis: KpiStripItems | null = null;
  if (savedResult) {
    // Income tax refused: the same items before tax, said so.
    const bySource = savedResult.incomeAfterTaxBySource;
    const taxWord = bySource ? "after income tax" : "before tax";
    const housing = savedResult.housing;
    const sp = savedResult.statePension;
    const spAge = bySource?.age ?? sp?.statePensionAge ?? savedResult.retirementAge;
    kpis = [
      <KpiCard
        key="sp"
        label="State Pension"
        value={
          sp
            ? formatWholeGbp(bySource ? bySource.statePensionGbp : sp.annualAmountGbp)
            : "Not included yet"
        }
        subtext={
          sp ? `A year from age ${spAge}, ${taxWord}` : "Add your State Pension details below"
        }
      />,
      <KpiCard
        key="pensions"
        label="From pensions"
        value={formatEstimateOrNil(
          bySource ? bySource.pensionsGbp.middle : savedResult.annualPensionWithdrawalGbp.middle,
        )}
        subtext={
          bySource
            ? `A year from age ${bySource.age} after income tax, ${caseLabel("middle").toLowerCase()}`
            : `A year before tax, ${caseLabel("middle").toLowerCase()}`
        }
      />,
      <KpiCard
        key="isa-savings"
        label="From ISAs and savings"
        value={formatEstimateOrNil(savedResult.annualOtherPotIncomeGbp.middle)}
        subtext={`A year, ${caseLabel("middle").toLowerCase()}`}
      />,
      <KpiCard
        key="housing"
        label="Housing in retirement"
        value={formatEstimateOrNil(housing.annualCostAtRetirementGbp)}
        subtext={
          housing.kind === "mortgage-continues" && housing.mortgageEndAge !== null
            ? `A year, until age ${Math.ceil(housing.mortgageEndAge)}`
            : housing.kind === "rent-for-life"
              ? "A year, for life"
              : (HOUSING_LABELS[housing.kind] ?? housing.kind)
        }
      />,
    ];
  }

  // ---- Scenario outcome ----
  // After income tax, or before tax when income tax is refused (the notice says so).
  const scenarioTaxed = scenarioResult !== null && scenarioResult.tax.refusal === null;
  const scenarioIncome = scenarioResult ? headlineIncome(scenarioResult)[selectedCase] : null;
  const scenarioDifference =
    (scenarioTaxed ? scenarioResult?.differenceYearlyAfterTax : scenarioResult?.differenceYearly)?.[
      selectedCase
    ] ?? null;
  const scenarioFromSpa = scenarioResult?.estimatedYearlyIncomeBeforeStatePensionAgeGbp
    ? scenarioTaxed
      ? scenarioResult.estimatedYearlyIncomeFromStatePensionAgeAfterTaxGbp
      : scenarioResult.estimatedYearlyIncomeFromStatePensionAgeGbp
    : null;
  const scenarioTax = scenarioResult?.estimatedIncomeTaxYearlyGbp?.[selectedCase] ?? null;
  const scenarioLumpSum = scenarioResult?.tax.taxFreeLumpSumGbp?.[selectedCase] ?? null;
  const spaForRow = scenarioResult?.statePension?.statePensionAge ?? null;
  // Against the saved plan in the same growth case, so only the moved inputs count; hidden while
  // nothing but the case has changed.
  const rawChange =
    scenario.isModified && scenarioIncome !== null && savedResult
      ? scenarioIncome - headlineIncome(savedResult)[selectedCase]
      : null;
  const changeFromSaved = rawChange !== null && Math.round(rawChange) !== 0 ? rawChange : null;
  const annualAllowance = getUkTaxYearRules(resolveUkTaxYear()).pensionAnnualAllowance;
  const paidInYearly = scenarioResult?.pensionPaidInYearlyGbp ?? 0;
  const aboveAllowance = scenarioResult !== null && paidInYearly > annualAllowance;
  const wholeMoney = (n: number) => formatMoney(n, { fractionDigits: 0 }).text;
  const targetSentence =
    scenarioDifference !== null && scenarioResult?.targetYearlyIncome != null
      ? `Your target: ${formatWholeGbp(scenarioResult.targetYearlyIncome)} a year. Difference: ${formatEstimate(scenarioDifference)} a year.`
      : "Add your own yearly target in your plan details to compare.";
  const taxSentence =
    scenarioTax === null
      ? null
      : ` Estimated income tax: ${formatEstimateOrNil(scenarioTax)} a year.`;
  const lumpSumSentence =
    scenarioLumpSum === null || scenarioResult === null
      ? null
      : ` Tax-free lump sum at age ${scenarioResult.retirementAge}: ${formatEstimateOrNil(scenarioLumpSum)}.`;
  const scenarioNote = (
    <>
      {targetSentence}
      {taxSentence}
      {lumpSumSentence}
      {changeFromSaved !== null
        ? ` Change from your saved plan: ${formatSignedEstimate(changeFromSaved)} a year.`
        : null}
      {aboveAllowance ? (
        <>
          {" "}
          In this illustration {wholeMoney(paidInYearly)} a year is paid into pensions. The standard
          annual allowance is {wholeMoney(annualAllowance)}.
        </>
      ) : null}
    </>
  );

  const currentAge = saved.built.currentAge ?? 0;
  const savedRetirementAge = savedResult?.retirementAge ?? currentAge;
  const savedPlanToAge = savedResult?.planToAge ?? savedRetirementAge + 1;
  const scenarioRetirementAge = scenario.values.retirementAge;
  const scenarioPlanToAge = Math.max(scenarioRetirementAge + 1, scenario.values.planToAge);

  const latestCounted = countedSeries[countedSeries.length - 1];

  return (
    <PageBody>
      <div className={plannerStack()}>
        <PageHeader
          title="Retirement plan"
          subtitle={
            taxRefusal
              ? "Estimates in today's prices, before tax."
              : "Estimates in today's prices, after income tax."
          }
        />

        <HeroFigure
          label={heroLabel}
          value={savedResult ? formatEstimate(headlineIncome(savedResult).middle) : null}
          estimateLabel="Unverified estimate"
          subline={heroSubline}
          emptyPrompt={emptyPrompt}
          emptyAction={emptyAction}
          explain={`Built from the accounts that count towards retirement, your State Pension details and your housing in retirement, ${taxRefusal ? "before tax" : "after income tax"}, in today's prices, middle growth case.`}
        />

        {taxRefusal && (
          <p className={mutedNote()} id="retirement-tax-refusal">
            {taxRefusal.notice} {BEFORE_TAX_LINE}
          </p>
        )}

        {kpis && <KpiStrip items={kpis} />}

        {savedResult && (
          <ScenarioZone
            basis={`Starting from your saved plan: retiring at ${savedRetirementAge}, planning to age ${savedPlanToAge}.`}
            collapsible
            showLabel="Show what-if: change your plan"
            summary={
              scenario.isModified
                ? `Your illustration: retiring at ${scenarioRetirementAge}, planning to age ${scenarioPlanToAge}.`
                : `Starts from your saved plan: retiring at ${savedRetirementAge}, planning to age ${savedPlanToAge}.`
            }
            isModified={scenario.isModified}
            onReset={scenario.reset}
            notice={<ProjectionNotice lead="Unverified estimate." />}
          >
            <SimulatorSplitLayout
              controls={
                <div className={controlsCard()}>
                  <SliderField
                    label="Retirement age"
                    value={scenarioRetirementAge}
                    min={currentAge}
                    max={Math.max(80, savedRetirementAge)}
                    step={1}
                    onChange={(v) => scenario.set("retirementAge", v)}
                    formatValue={(v) => `Age ${v}`}
                  />
                  <SliderField
                    label="Plan to age"
                    value={scenarioPlanToAge}
                    min={scenarioRetirementAge + 1}
                    max={Math.max(105, savedPlanToAge)}
                    step={1}
                    onChange={(v) => scenario.set("planToAge", v)}
                    formatValue={(v) => `Age ${v}`}
                    helperText="The age you want your retirement money to last until."
                  />
                  {workplace ? (
                    <div className={fieldGroup()}>
                      <SliderField
                        label="Your contribution"
                        format="percent"
                        fractionDigits={percentDigits(scenario.values.employeePercent)}
                        value={scenario.values.employeePercent}
                        min={0}
                        max={Math.max(MAX_CONTRIBUTION_PERCENT, savedEmployeePercent)}
                        step={0.5}
                        // The pounds follow the basis ticked below: whole salary or pay that counts.
                        helperText={contributionSliderHelper(
                          contributionMonthlyFromPercent(scenario.values.employeePercent, {
                            annualSalary: workplace.annualSalary,
                            useQualifyingEarnings: scenario.values.useQualifyingEarnings,
                          }),
                          scenario.isEdited("employeePercent"),
                          formatWholeGbp,
                        )}
                        onChange={(v) => scenario.set("employeePercent", v)}
                      />
                      <div className={checkboxRow}>
                        <Checkbox
                          aria-describedby={QUALIFYING_INFO_ID}
                          label="Base contributions on pay that counts for your pension"
                          checked={scenario.values.useQualifyingEarnings}
                          onChange={(e) => scenario.set("useQualifyingEarnings", e.target.checked)}
                        />
                        <InfoTip descriptionId={QUALIFYING_INFO_ID} term="Pay that counts">
                          {`Counts only pay between ${formatWholeGbp(UK_QUALIFYING_EARNINGS_LOWER)} and ${formatWholeGbp(UK_QUALIFYING_EARNINGS_UPPER)} a year.`}
                        </InfoTip>
                      </div>
                    </div>
                  ) : (
                    <SliderField
                      label="Extra monthly contribution"
                      value={scenario.values.extraMonthly}
                      min={0}
                      max={2000}
                      step={50}
                      onChange={(v) => scenario.set("extraMonthly", v)}
                      formatValue={(v) => formatWholeGbp(v)}
                      helperText={EXTRA_CONTRIBUTION_HELPER}
                    />
                  )}
                  <div className={fieldGroup()}>
                    <span className={fieldLabel()}>Growth case</span>
                    <div className={toggleRow()}>
                      {(["lower", "middle", "higher"] as const).map((c) => (
                        <Button
                          key={c}
                          type="button"
                          variant={selectedCase === c ? "primary" : "secondary"}
                          size="sm"
                          aria-pressed={selectedCase === c}
                          onClick={() => scenario.set("growthCase", c)}
                        >
                          {caseLabel(c)}
                        </Button>
                      ))}
                    </div>
                  </div>
                  <div className={fieldGroup()}>
                    <span className={fieldLabel()}>Tax-free cash</span>
                    <div className={toggleRow()}>
                      {(
                        [
                          ["ufpls", "25% of each withdrawal"],
                          ["lumpSum", "Lump sum at retirement"],
                        ] as const
                      ).map(([method, label]) => (
                        <Button
                          key={method}
                          type="button"
                          variant={
                            scenario.values.withdrawalMethod === method ? "primary" : "secondary"
                          }
                          size="sm"
                          aria-pressed={scenario.values.withdrawalMethod === method}
                          onClick={() => scenario.set("withdrawalMethod", method)}
                        >
                          {label}
                        </Button>
                      ))}
                    </div>
                  </div>
                </div>
              }
              content={
                <div className={resultsStack()}>
                  <ResultBlock
                    id="retirement-scenario-outcome"
                    label={`Estimated yearly income from age ${scenarioResult?.retirementAge ?? scenarioRetirementAge}`}
                    figure={scenarioIncome === null ? undefined : formatEstimate(scenarioIncome)}
                    emptyPrompt="The estimate cannot be worked out for these figures."
                    note={scenarioNote}
                    row={
                      scenarioFromSpa && spaForRow !== null
                        ? {
                            label: `From State Pension age (${spaForRow})`,
                            value: `${formatEstimate(scenarioFromSpa[selectedCase])} a year`,
                          }
                        : undefined
                    }
                  />

                  {/* Drawn from three years to retirement: fewer points make no useful chart. */}
                  {scenarioResult && scenarioResult.accumulation.length >= 3 && (
                    <RetirementPotChart
                      points={scenarioResult.accumulation}
                      growthCase={selectedCase}
                    />
                  )}

                  {latestCounted && (
                    <PageSection
                      title="Counted towards retirement"
                      titleAddon={
                        <InfoTip term="Counted towards retirement">
                          The accounts that count towards retirement, from your monthly check-ins.
                        </InfoTip>
                      }
                      icon={Calendar}
                    >
                      <p className={mutedNote()}>
                        {formatMonthKey(latestCounted.month)}:{" "}
                        {formatWholeGbp(latestCounted.totalCountedGbp)}
                        {latestCounted.hasCarriedForward
                          ? " (includes balances carried forward)"
                          : ""}
                      </p>
                    </PageSection>
                  )}

                  {scenarioResult && (
                    <CollapsibleDrawer
                      title="Assumptions, pots and year by year"
                      itemCount={scenarioResult.yearlySchedule.length}
                      itemNoun={{ one: "year", other: "years" }}
                    >
                      <div className={resultsStack()}>
                        <p className={mutedNote()}>
                          Growth band: {pct(growthRates.lower)}, {pct(growthRates.middle)} and{" "}
                          {pct(growthRates.higher)} a year before inflation, with{" "}
                          {pct(inflationRate)} inflation. These are a reference for three cases, not
                          a prediction. Figures are in today&apos;s prices, after income tax.
                        </p>
                        <p className={mutedNote()}>{CONTRIBUTION_BASIS_LINE}</p>
                        {incomeTaxNotes(scenarioResult.tax).map((line) => (
                          <p key={line} className={mutedNote()}>
                            {line}
                          </p>
                        ))}
                        <p className={mutedNote()}>
                          {scenarioResult.statePension
                            ? `State Pension: ${formatWholeGbp(scenarioResult.statePension.annualAmountGbp)} a year from age ${scenarioResult.statePension.statePensionAge}, at ${scenarioResult.statePension.taxYear} rates.`
                            : "State Pension is not included yet. Add your State Pension age and a forecast or qualifying years to include it."}
                        </p>
                        {workplace && (
                          <p className={mutedNote()}>
                            {workplaceNote(workplace)}
                            {workplace.isSalarySacrifice && workplace.passEmployerNi
                              ? " Through salary sacrifice, your employer also adds the National Insurance it saves."
                              : ""}{" "}
                            <Link className={promptLink()} to={PENSION_DETAILS_PATH}>
                              {(workplace.notSet ?? []).length > 0
                                ? "Add your rates on the Pension page"
                                : "Change them on the Pension page"}
                            </Link>
                          </p>
                        )}
                        {!workplace && workplaceSalaryNotSet ? <WorkplaceSalaryNotSet /> : null}
                        <CaseTable caseLabel={caseLabel} plan={scenarioResult} />
                        <YearScheduleTable plan={scenarioResult} selectedCase={selectedCase} />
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

        {/* Owner decision RD11: the same quiet line for every user, with or without a plan. */}
        <MoneyHelperGuidance />

        <PageSection
          id="retirement-plan-details"
          title="Your plan details"
          description="These saved details make the estimate. Nothing changes until you select Save plan."
          icon={ClipboardList}
        >
          <div className={controlsCard()} onChangeCapture={() => setDirtyAfterSave(true)}>
            <div className={fieldGrid()}>
              <div className={fieldGroup()}>
                <label className={fieldLabel()} htmlFor="ret-age-input">
                  Retirement age
                </label>
                <WholeNumberInput
                  id="ret-age-input"
                  value={parseWhole(retirementAgeInput)}
                  {...bindNumber(setRetirementAgeInput)}
                />
              </div>
              <div className={fieldGroup()}>
                <label className={fieldLabel()} htmlFor="plan-to-age-input">
                  Plan to age
                </label>
                <WholeNumberInput
                  id="plan-to-age-input"
                  aria-describedby="plan-to-age-helper"
                  value={parseWhole(planToAgeInput)}
                  {...bindNumber(setPlanToAgeInput)}
                />
                <p className={mutedNote()} id="plan-to-age-helper">
                  The age you want your retirement money to last until.
                </p>
              </div>
            </div>

            <div className={fieldGroup()}>
              <span className={fieldLabel()}>
                Your yearly target: spending after tax (today&apos;s prices)
              </span>
              <div className={toggleRow()}>
                <Button
                  type="button"
                  variant={targetMode === "typed" ? "primary" : "secondary"}
                  size="sm"
                  aria-pressed={targetMode === "typed"}
                  onClick={() => {
                    setTargetMode("typed");
                    setDirtyAfterSave(true);
                  }}
                >
                  Typed figure
                </Button>
                <Button
                  type="button"
                  variant={targetMode === "budget" ? "primary" : "secondary"}
                  size="sm"
                  aria-pressed={targetMode === "budget"}
                  onClick={() => {
                    setTargetMode("budget");
                    setDirtyAfterSave(true);
                  }}
                >
                  From budget lines
                </Button>
              </div>
              {targetMode === "typed" ? (
                <CurrencyInput
                  aria-label="Yearly target, spending after tax, in pounds"
                  aria-describedby="retirement-target-after-tax-note"
                  min={0}
                  value={parseAmount(typedTargetInput)}
                  {...bindNumber(setTypedTargetInput)}
                />
              ) : (
                <div className={budgetLinesList()}>
                  {nonHousingBudgetLines.length === 0 ? (
                    <p className={mutedNote()}>No spending lines other than housing saved yet.</p>
                  ) : (
                    nonHousingBudgetLines.map((entry) => {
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
                              {formatWholeGbp(applyBudgetEntryShare(entry.amount, entry))} /{" "}
                              {entry.frequency}
                              {entry.ownership === "joint"
                                ? `, your ${resolveBudgetEntrySharePercent(entry)}% share`
                                : null}
                            </div>
                          </div>
                          <div className={toggleRow()}>
                            {(["continues", "stops"] as const).map((status) => (
                              <Button
                                key={status}
                                type="button"
                                size="sm"
                                variant={currentStatus === status ? "primary" : "secondary"}
                                aria-pressed={currentStatus === status}
                                onClick={() => {
                                  setLineStatuses((prev) => ({ ...prev, [entry.id]: status }));
                                  setDirtyAfterSave(true);
                                }}
                              >
                                {status === "continues" ? "Continues" : "Stops"}
                              </Button>
                            ))}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
              <p className={mutedNote()} id="retirement-target-after-tax-note">
                Your target is compared with your estimated income after income tax. If you typed it
                as a figure before tax, you can change it here.
              </p>
            </div>

            <div className={fieldGrid()}>
              <div className={fieldGroup()}>
                <label className={fieldLabel()} htmlFor="sp-age-input">
                  State Pension age
                </label>
                <WholeNumberInput
                  id="sp-age-input"
                  value={parseWhole(statePensionAgeInput)}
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
                  value={parseAmount(forecastInput)}
                  {...bindNumber(setForecastInput)}
                />
              </div>
              <div className={fieldGroup()}>
                <label className={fieldLabel()} htmlFor="sp-years-input">
                  Or National Insurance qualifying years
                </label>
                <WholeNumberInput
                  id="sp-years-input"
                  value={parseWhole(qualifyingYearsInput)}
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
                    ["inflation-input", "Inflation (% a year)", inflationInput, setInflationInput],
                  ] as const
                ).map(([id, label, value, setValue]) => (
                  <div key={id} className={fieldGroup()}>
                    <label className={fieldLabel()} htmlFor={id}>
                      {label}
                    </label>
                    <PercentInput id={id} value={parseRate(value)} {...bindNumber(setValue)} />
                  </div>
                ))}
              </div>
            </div>

            <CollapsibleDrawer
              title="Accounts that count towards retirement"
              itemCount={saved.built.countableAccounts.length}
              itemNoun={{ one: "account", other: "accounts" }}
              openLabel="Hide accounts"
              closedLabel="Show accounts"
            >
              {saved.built.countableAccounts.length === 0 ? (
                <p className={mutedNote()}>No pensions, investments or savings saved yet.</p>
              ) : (
                <div className={budgetLinesList()}>
                  {saved.built.countableAccounts.map((account) => (
                    <Checkbox
                      key={account.id}
                      label={account.name || account.type}
                      hint={`${account.type}, ${formatWholeGbp(account.balanceGbp)}`}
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

            {(formError || saveError) && (
              <p className={mutedNote()} role="alert">
                {formError ?? saveError}
              </p>
            )}

            {saveSuccess && !dirtyAfterSave && !formError && !saveError && (
              // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a live region on the existing element; <output> is a form-associated element and would change the markup and accessibility tree.
              <p className={mutedNote()} role="status">
                {saveSuccess}
              </p>
            )}

            {onSavePlan && (
              <Button type="button" variant="primary" disabled={isSaving} onClick={handleSave}>
                {isSaving ? "Saving..." : "Save plan"}
              </Button>
            )}
          </div>
        </PageSection>
      </div>
    </PageBody>
  );
};
