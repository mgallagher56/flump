import { categorizeAccountType } from "./account-category.js";
import type { AccountCategoryInput } from "./account-category.js";
import type { BudgetEntryItem, BuildContextPackInput } from "./ai-context-pack.js";
import { budgetLineAt, budgetLineTiming } from "./budget-dates.js";
import type { BudgetMonth } from "./budget-dates.js";
import { applyAccountShare } from "./joint-share.js";
import { figureUnknown } from "./picture/figure.js";
import { SAVINGS_CATEGORY } from "./picture/selectors/budget-totals.js";
import { rentAtShare } from "./picture/selectors/housing-cost.js";
import { withLinkedBudgetRows } from "./picture/selectors/linked-budget-rows.js";
import { isBuyToLetAccount } from "./picture/selectors/loan-to-value.js";
import { PortfolioSnapshot } from "./portfolio.js";
import type { RawAccount } from "./portfolio.js";
import type { RetirementWithdrawalMethod } from "./retirement-tax.js";
import {
  DEFAULT_RETIREMENT_GROWTH_CASES,
  DEFAULT_RETIREMENT_INFLATION_RATE,
  doesAccountCountTowardsRetirement,
  isHousingBudgetLine,
} from "./retirement.js";
import type {
  BudgetLineRetirementStatus,
  RetirementBudgetTargetLine,
  RetirementGrowthBand,
  RetirementHousingInput,
  RetirementHousingOverride,
  RetirementFinalSalaryPension,
  RetirementLowerPay,
  RetirementPlanInput,
  RetirementPotAccountInput,
  RetirementSpendingStep,
  RetirementStatePensionInput,
  RetirementTargetInput,
} from "./retirement.js";
import type { UkTaxRegion } from "./types.js";
import { pensionAccessAgeForBirthYear } from "./uk-pension-access.js";
import { getUkMonth } from "./uk-tax-year-calendar.js";
import { resolveUkTaxYear } from "./uk-tax-year.js";
import type { WorkplacePensionInput } from "./workplace-pension.js";

/**
 * The one place a saved retirement plan and the user's saved figures become a
 * `RetirementPlanInput` (E33). The web page and both MCP tools call it, so they give the same
 * figures. It never fills in an age, a target or a State Pension amount the user has not given.
 */

/** The saved plan as the backend returns it (the `RetirementPlanDto` shape, plain data). */
export interface RetirementSavedPlanInput {
  retirementAge?: number | null;
  planToAge?: number | null;
  target?:
    | { kind: "typed"; yearlyAmount: number }
    | {
        kind: "budget";
        lineSettings: ReadonlyArray<{ budgetEntryId: string; status?: BudgetLineRetirementStatus }>;
      }
    | null;
  housingOverride?: RetirementHousingOverride | null;
  statePensionAge?: number | null;
  statePensionAnnualForecastGbp?: number | null;
  statePensionQualifyingYears?: number | null;
  growthRates?: RetirementGrowthBand<number> | null;
  inflationRate?: number | null;
  cashSavingsNominalRate?: number | null;
  realRentGrowthRate?: number | null;
  excludedAccountIds?: ReadonlyArray<string> | null;
  /** Spending that changes with age. Counted only where the caller asks (`countSpendingSteps`). */
  spendingSteps?: ReadonlyArray<RetirementSpendingStep> | null;
  /** Pensions paying a set yearly amount. Counted only where asked (`countFinalSalary`). */
  finalSalaryPensions?: ReadonlyArray<RetirementFinalSalaryPension> | null;
}

/** What-if values that sit on top of the saved plan. They are never saved. */
export interface RetirementInputOverrides {
  retirementAge?: number;
  planToAge?: number;
  targetYearlyGbp?: number;
  statePensionAge?: number;
  statePensionAnnualForecastGbp?: number;
  statePensionQualifyingYears?: number;
  growthRates?: Partial<RetirementGrowthBand<number>>;
  inflationRate?: number;
  additionalMonthlyPensionContributionGbp?: number;
  /** Your workplace contribution as a percentage of pay. Applies only when a salary is saved. */
  employeePercent?: number;
  /** Count only pay inside the qualifying earnings band. Applies only when a salary is saved. */
  useQualifyingEarnings?: boolean;
  /** Lower pay from an age before retirement. Applies only when a salary is saved. */
  lowerPay?: RetirementLowerPay | null;
  /** How pension money is taken (E33 S6). The saved figures always use "ufpls". */
  withdrawalMethod?: RetirementWithdrawalMethod;
}

export interface BuildRetirementPlanInputArgs {
  plan: RetirementSavedPlanInput | null;
  /** The saved birth year from the profile, or null when not saved. */
  birthYear: number | null | undefined;
  /** "Now", for working out the current age from the birth year. */
  now: Date;
  /** The saved housing status ("renting", "mortgage", "own_outright", "living_with_family"). */
  housingStatus?: string | null;
  /** The saved monthly rent or housing payment. */
  monthlyHousingCostGbp?: number | null;
  /** The user's accounts as stored (signed balances, ownership and share fields). */
  accounts: ReadonlyArray<RawAccount>;
  /** Saved budget entries, needed when the saved target is built from budget lines. */
  budgetEntries?: ReadonlyArray<BudgetEntryItem>;
  /** The saved workplace pension (`workplacePensionFromProfile`), or null without a salary. */
  workplacePension?: WorkplacePensionInput | null;
  /**
   * The saved tax region from the profile ("ENGLAND", "WALES", "SCOTLAND", "NORTHERN_IRELAND").
   * Null or anything else: England, Wales and NI bands, marked as assumed.
   */
  taxRegion?: string | null;
  /**
   * Count the saved spending changes (`retirementSpendingByAge`, a dark area). Off when left out,
   * so a plan that holds some gives the figures it gave without them while the area is off.
   */
  countSpendingSteps?: boolean;
  /** Count the saved final salary pensions (`retirementFinalSalary`, a dark area). As above. */
  countFinalSalary?: boolean;
  /** Add the government bonus to Lifetime ISA payments (`retirementLifetimeIsa`, a dark area). */
  countLifetimeIsaBonus?: boolean;
  overrides?: RetirementInputOverrides;
}

export type RetirementInputMissingField = "birthYear" | "retirementAge" | "planToAge";
export type RetirementStatePensionMissingField = "statePensionAge" | "statePensionAmount";

/** An account that could count towards retirement, for the "counts towards retirement" list. */
export interface RetirementCountableAccount {
  id: string;
  name: string;
  type: string;
  /** The user's share of the balance (joint accounts at their share). */
  balanceGbp: number;
  counts: boolean;
}

interface BuildCommon {
  /** Accounts mapped for the engine (shared balances, exclusions applied). */
  accounts: Array<RetirementPotAccountInput & { id: string }>;
  /** Accounts the user can choose to count: never property or debts. */
  countableAccounts: Array<RetirementCountableAccount>;
  currentAge: number | null;
}

export type RetirementInputBuildResult =
  | (BuildCommon & {
      ok: true;
      input: RetirementPlanInput;
      currentAge: number;
      /** True when the saved retirement age was below the current age and was raised to it. */
      retirementAgeAdjusted: boolean;
      /** What stops the State Pension going into the estimate; empty when it is included. */
      statePensionMissing: Array<RetirementStatePensionMissingField>;
    })
  | (BuildCommon & { ok: false; missing: Array<RetirementInputMissingField> });

const HOUSING_STATUSES = ["renting", "mortgage", "own_outright", "living_with_family"] as const;
type HousingStatus = (typeof HOUSING_STATUSES)[number];

function normaliseHousingStatus(raw: string | null | undefined): HousingStatus | null {
  const value = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  return isHousingStatus(value) ? value : null;
}

function isHousingStatus(value: string): value is HousingStatus {
  return HOUSING_STATUSES.some((status) => status === value);
}

const EWNI_REGIONS = new Set(["ENGLAND", "WALES", "NORTHERN_IRELAND", "ENGLAND_NI_WALES"]);

/** The saved profile region as a tax region, or null when none is saved (an assumed region). */
export function retirementTaxRegion(raw: string | null | undefined): UkTaxRegion | null {
  if (raw === "SCOTLAND") {
    return "SCOTLAND";
  }
  return typeof raw === "string" && EWNI_REGIONS.has(raw) ? "ENGLAND_NI_WALES" : null;
}

function finiteOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function wholeAge(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null;
}

function shareInput(a: RawAccount) {
  return {
    type: a.type ?? null,
    name: a.name ?? null,
    accountSubtype: a.accountSubtype ?? null,
    ownership: a.ownership ?? null,
    sharePercent: a.sharePercent ?? null,
  };
}

function mapAccounts(
  accounts: ReadonlyArray<RawAccount>,
  excluded: ReadonlySet<string>,
): Array<RetirementPotAccountInput & { id: string }> {
  const out: Array<RetirementPotAccountInput & { id: string }> = [];
  for (const a of accounts) {
    if (!a.id) {
      continue;
    }
    const id = String(a.id);
    const share = shareInput(a);
    const balance = finiteOrNull(a.balance) ?? 0;
    const contribution = finiteOrNull(a.monthlyContribution);
    const mapped: RetirementPotAccountInput & { id: string } = {
      id,
      name: a.name ?? "",
      type: a.type ?? null,
      accountSubtype: a.accountSubtype ?? null,
      childMoney: a.childMoney ?? null,
      balanceGbp: applyAccountShare(balance, share),
      monthlyContributionGbp: contribution === null ? null : applyAccountShare(contribution, share),
      interestRatePct: finiteOrNull(a.interestRate),
      ownership: a.ownership ?? undefined,
      sharePercent: a.sharePercent ?? undefined,
    };
    if (excluded.has(id)) {
      mapped.countsTowardsRetirement = false;
    }
    out.push(mapped);
  }
  return out;
}

/**
 * The closed accounts as the counted-pots history reads them: £0 now, and left out of the history
 * when the saved plan leaves them out, as an open account is.
 */
export function selectClosedRetirementPots(
  closedAccounts: ReadonlyArray<RawAccount>,
  excludedAccountIds: ReadonlyArray<string> | null | undefined,
): Array<RetirementPotAccountInput & { id: string }> {
  const closedOn = new Map(closedAccounts.map((a) => [String(a.id), a.closedOn ?? null]));
  return mapAccounts(closedAccounts, new Set((excludedAccountIds ?? []).map(String))).map((a) => ({
    ...a,
    closedOn: closedOn.get(a.id),
  }));
}

/**
 * Whether the plan details form lists this account, to count or leave out: one that
 * can count towards retirement (never property, a debt, a mortgage, a student loan or a child's money),
 * and not a current account. The one rule for the form's list and for what an agent may leave out.
 */
export function isPlanListedAccount(account: AccountCategoryInput): boolean {
  return (
    doesAccountCountTowardsRetirement({ ...account, countsTowardsRetirement: true }) &&
    categorizeAccountType(account.type) !== "cash"
  );
}

function countableAccounts(
  mapped: ReadonlyArray<RetirementPotAccountInput & { id: string }>,
): Array<RetirementCountableAccount> {
  return mapped.flatMap((a) =>
    isPlanListedAccount(a)
      ? [
          {
            id: a.id,
            name: a.name ?? "",
            type: String(a.type ?? ""),
            balanceGbp: a.balanceGbp,
            counts: doesAccountCountTowardsRetirement(a),
          },
        ]
      : [],
  );
}

function mortgageDetails(accounts: ReadonlyArray<RawAccount>): RetirementHousingInput["mortgage"] {
  // The home mortgage only: a buy-to-let mortgage is not a housing cost (HM-8).
  const mortgage = accounts.find(
    (a) => categorizeAccountType(a.type) === "mortgages" && !isBuyToLetAccount(a),
  );
  if (!mortgage) {
    return null;
  }
  const share = shareInput(mortgage);
  const balance = Math.abs(finiteOrNull(mortgage.balance) ?? 0);
  const payment = finiteOrNull(mortgage.monthlyContribution);
  const rate = finiteOrNull(mortgage.interestRate);
  const term = finiteOrNull(mortgage.termMonths);
  // No invented interest rate: without a saved rate or payment the term cannot be costed.
  if (rate === null && (payment === null || payment <= 0)) {
    return null;
  }
  return {
    balanceGbp: applyAccountShare(balance, share),
    interestRateApr: rate,
    remainingTermMonths: term,
    monthlyPaymentGbp: payment === null ? null : applyAccountShare(payment, share),
  };
}

/** A budget line the retirement spending target can count, before its continues/stops setting. */
export interface RetirementBudgetLine {
  /** The stored budget entry id, the key its continues/stops setting is saved under. */
  id: string;
  name: string;
  category: string;
  amount: number;
  frequency: BudgetEntryItem["frequency"];
  isIncome: boolean;
  /**
   * E34 C1 (audit JO-4): a joint line counts at the person's share, as the budget counts it. A
   * linked debt line is already at the account's share, so it is always sole here.
   */
  ownership: BudgetEntryItem["ownership"];
  sharePercent: BudgetEntryItem["sharePercent"];
  /**
   * True when the line's last month is in the year retirement starts or earlier: it has finished by
   * then, so it stops whatever its continues/stops setting says.
   */
  endsByRetirement: boolean;
}

/** When a retirement target is worked out: this month, and the year retirement starts (or null). */
export interface RetirementLineTiming {
  month: BudgetMonth;
  retirementYear: number | null;
}

/** The timing for a retirement age, counting years as the plan does (from the current age). */
export function retirementLineTiming(
  now: Date,
  currentAge: number,
  retirementAge: number,
): RetirementLineTiming {
  return {
    month: getUkMonth(now),
    retirementYear: now.getUTCFullYear() + Math.max(0, retirementAge - currentAge),
  };
}

/**
 * The budget lines a "from budget lines" retirement target is built from, in budget order: every
 * spending line except housing (modelled on its own) and savings. A line linked to a saved fact
 * reads that fact, never its stored £0: a debt line linked to a card or loan (audit slice 5) is the
 * account's monthly payment at the person's share, as the budget counts it; a take-home or housing
 * line is left out with income and housing; a linked line that is Not set (no saved payment, the
 * account gone) has no figure, so it is left out. The Retirement page lists exactly these, so the
 * line on screen and the figure the plan counts are one value.
 *
 * A line that has ended is left out. One yet to start is in, at its first amount; one running is at
 * this month's amount.
 */
export function retirementBudgetLines(
  entries: ReadonlyArray<BudgetEntryItem>,
  accounts: ReadonlyArray<RawAccount>,
  timing: RetirementLineTiming,
): Array<RetirementBudgetLine> {
  const { month, retirementYear } = timing;
  const resolved = withLinkedBudgetRows(entries, {
    month,
    takeHome: figureUnknown(["annualSalary"], "not-set"),
    housing: null,
    accounts: new PortfolioSnapshot([...accounts]),
  })
    .everyMonth.filter((row) => budgetLineTiming(row, month) !== "ended")
    .map((row) => budgetLineAt(row, month));
  const lines: Array<RetirementBudgetLine> = [];
  for (const row of resolved) {
    if (row.isIncome || isHousingBudgetLine({ category: row.category })) {
      continue;
    }
    if (row.category.trim().toLowerCase() === SAVINGS_CATEGORY) {
      continue;
    }
    const endsByRetirement =
      retirementYear !== null && row.endMonth
        ? Number(row.endMonth.slice(0, 4)) <= retirementYear
        : false;
    if (row.linked) {
      if (row.linked !== "debt" || row.notSet || !row.linkedRowId) {
        continue;
      }
      // Keyed by its stored id, so its continues/stops setting stays with the line.
      lines.push({
        id: row.linkedRowId,
        name: row.name,
        category: row.category,
        amount: row.amount,
        frequency: row.frequency,
        isIncome: false,
        ownership: "sole",
        sharePercent: null,
        endsByRetirement,
      });
      continue;
    }
    lines.push({
      id: row.id,
      name: row.name,
      category: row.category,
      amount: row.amount,
      frequency: row.frequency,
      isIncome: row.isIncome,
      ownership: row.ownership,
      sharePercent: row.sharePercent,
      endsByRetirement,
    });
  }
  return lines;
}

/**
 * The saved rent at the person's share (audit slice 5, JO-8): the same rule the budget's linked
 * housing line and the housing cost use (`rentAtShare`). A household contribution is already the
 * person's own; a mortgage holder's figure is passed as it is (Retirement models the mortgage).
 */
function savedHousingAtShare(args: BuildRetirementPlanInputArgs): number | null {
  const saved = finiteOrNull(args.monthlyHousingCostGbp);
  const status = normaliseHousingStatus(args.housingStatus);
  if (saved === null || status !== "renting") {
    return saved;
  }
  return rentAtShare(saved, args.budgetEntries ?? []);
}

function budgetTarget(
  lineSettings: ReadonlyArray<{ budgetEntryId: string; status?: BudgetLineRetirementStatus }>,
  entries: ReadonlyArray<BudgetEntryItem>,
  accounts: ReadonlyArray<RawAccount>,
  timing: RetirementLineTiming,
): RetirementTargetInput | null {
  const statuses = new Map(lineSettings.map((s) => [s.budgetEntryId, s.status]));
  const lines: Array<RetirementBudgetTargetLine> = retirementBudgetLines(
    entries,
    accounts,
    timing,
  ).map(({ endsByRetirement, ...line }) => ({
    ...line,
    status: endsByRetirement ? "stops" : (statuses.get(line.id) ?? "continues"),
  }));
  return lines.length === 0 ? null : { kind: "budget", lines };
}

/** The saved final salary pensions the caller counts: none while their area is off. */
export const countedFinalSalaryPensions = (
  args: Pick<BuildRetirementPlanInputArgs, "plan" | "countFinalSalary">,
): ReadonlyArray<RetirementFinalSalaryPension> =>
  args.countFinalSalary === true ? (args.plan?.finalSalaryPensions ?? []) : [];

/**
 * The workplace pension that builds a pot, or null. Salary payments into a final salary pension
 * build none: what it pays is set by the scheme's rules, so they are left out.
 */
export const workplacePensionForPots = (
  args: Pick<BuildRetirementPlanInputArgs, "plan" | "countFinalSalary" | "workplacePension">,
): WorkplacePensionInput | null =>
  countedFinalSalaryPensions(args).some((pension) => pension.paidFromSalary)
    ? null
    : (args.workplacePension ?? null);

/**
 * Builds the engine input from the saved plan and saved figures, with optional what-if overrides.
 * Returns the missing details instead when the birth year, retirement age or plan-to age is not
 * known. A retirement age below the current age is raised to it, and a plan-to age at or below
 * the retirement age is raised to one year after it, so the engine never throws on saved data.
 */
export function buildRetirementPlanInput(
  args: BuildRetirementPlanInputArgs,
): RetirementInputBuildResult {
  const plan = args.plan;
  const overrides = args.overrides ?? {};
  const excluded = new Set((plan?.excludedAccountIds ?? []).map(String));
  const accounts = mapAccounts(args.accounts, excluded);
  const countable = countableAccounts(accounts);

  const birthYear = wholeAge(args.birthYear ?? null);
  const currentAge =
    birthYear !== null && birthYear > 0 ? Math.max(0, args.now.getUTCFullYear() - birthYear) : null;
  const savedRetirementAge = wholeAge(overrides.retirementAge ?? plan?.retirementAge ?? null);
  const savedPlanToAge = wholeAge(overrides.planToAge ?? plan?.planToAge ?? null);

  const missing: Array<RetirementInputMissingField> = [];
  if (currentAge === null) {
    missing.push("birthYear");
  }
  if (savedRetirementAge === null) {
    missing.push("retirementAge");
  }
  if (savedPlanToAge === null) {
    missing.push("planToAge");
  }
  if (
    birthYear === null ||
    currentAge === null ||
    savedRetirementAge === null ||
    savedPlanToAge === null
  ) {
    return { ok: false, missing, accounts, countableAccounts: countable, currentAge };
  }

  const retirementAge = Math.max(currentAge, savedRetirementAge);
  const planToAge = Math.max(retirementAge + 1, savedPlanToAge);

  let target: RetirementTargetInput | null = null;
  if (overrides.targetYearlyGbp !== undefined) {
    target = { kind: "typed", yearlyAmount: overrides.targetYearlyGbp };
  } else if (plan?.target?.kind === "typed") {
    target = { kind: "typed", yearlyAmount: plan.target.yearlyAmount };
  } else if (plan?.target?.kind === "budget") {
    target = budgetTarget(
      plan.target.lineSettings,
      args.budgetEntries ?? [],
      args.accounts,
      retirementLineTiming(args.now, currentAge, retirementAge),
    );
  }

  const statePensionAge = wholeAge(overrides.statePensionAge ?? plan?.statePensionAge ?? null);
  const forecast = finiteOrNull(
    overrides.statePensionAnnualForecastGbp ?? plan?.statePensionAnnualForecastGbp ?? null,
  );
  const qualifyingYears = finiteOrNull(
    overrides.statePensionQualifyingYears ?? plan?.statePensionQualifyingYears ?? null,
  );
  const statePensionMissing: Array<RetirementStatePensionMissingField> = [];
  if (statePensionAge === null) {
    statePensionMissing.push("statePensionAge");
  }
  if (forecast === null && qualifyingYears === null) {
    statePensionMissing.push("statePensionAmount");
  }
  const statePension: RetirementStatePensionInput | null =
    statePensionMissing.length === 0
      ? { statePensionAge, annualForecastGbp: forecast, qualifyingYears }
      : null;

  // Decision RD4: a 2%, 5%, 8% reference band and 2% inflation until the user changes them.
  const savedRates = plan?.growthRates ?? DEFAULT_RETIREMENT_GROWTH_CASES;
  const growthRates: RetirementGrowthBand<number> = {
    lower: overrides.growthRates?.lower ?? savedRates.lower,
    middle: overrides.growthRates?.middle ?? savedRates.middle,
    higher: overrides.growthRates?.higher ?? savedRates.higher,
  };
  const inflationRate =
    overrides.inflationRate ?? plan?.inflationRate ?? DEFAULT_RETIREMENT_INFLATION_RATE;
  const cashRate = finiteOrNull(plan?.cashSavingsNominalRate ?? null);
  const realRentGrowthRate = finiteOrNull(plan?.realRentGrowthRate ?? null);

  const workplacePension = workplacePensionForPots(args);
  const input: RetirementPlanInput = {
    currentAge,
    retirementAge,
    planToAge,
    pensionAccessAge: pensionAccessAgeForBirthYear(birthYear),
    accounts,
    countLifetimeIsaBonus: args.countLifetimeIsaBonus === true,
    additionalMonthlyPensionContributionGbp: overrides.additionalMonthlyPensionContributionGbp,
    workplacePension: workplacePension
      ? {
          ...workplacePension,
          ...(overrides.employeePercent !== undefined
            ? { employeePercent: overrides.employeePercent }
            : {}),
          ...(overrides.useQualifyingEarnings !== undefined
            ? { useQualifyingEarnings: overrides.useQualifyingEarnings }
            : {}),
        }
      : null,
    lowerPay: workplacePension ? (overrides.lowerPay ?? null) : null,
    target,
    // A tried target is one figure for every age, so the saved changes stay out of it.
    spendingSteps:
      args.countSpendingSteps === true && overrides.targetYearlyGbp === undefined
        ? (plan?.spendingSteps ?? null)
        : null,
    finalSalaryPensions: countedFinalSalaryPensions(args),
    housing: {
      housingStatus: normaliseHousingStatus(args.housingStatus),
      monthlyHousingCostGbp: savedHousingAtShare(args),
      mortgage: mortgageDetails(args.accounts),
      override: plan?.housingOverride ?? null,
    },
    statePension,
    assumptions: {
      growthRates,
      inflationRate,
      ...(cashRate !== null ? { cashSavingsNominalRate: cashRate } : {}),
      ...(realRentGrowthRate !== null ? { realRentGrowthRate } : {}),
    },
    tax: {
      withdrawalMethod: overrides.withdrawalMethod ?? "ufpls",
      // The tax year of "now", so the page, the tools and their tests agree on the rules.
      taxYear: resolveUkTaxYear(undefined, args.now),
      region: retirementTaxRegion(args.taxRegion),
    },
  };

  return {
    ok: true,
    input,
    accounts,
    countableAccounts: countable,
    currentAge,
    retirementAgeAdjusted: retirementAge !== savedRetirementAge,
    statePensionMissing,
  };
}

/**
 * The MCP read model's mapping: the builder arguments from the loaded user data. The housing
 * facts come from the saved profile facts (no defaults), falling back to the baseline status.
 */
export function retirementArgsFromContextInput(
  data: BuildContextPackInput,
  now: Date,
  overrides?: RetirementInputOverrides,
): BuildRetirementPlanInputArgs {
  return {
    plan: data.retirementPlan ?? null,
    birthYear: data.birthYear ?? null,
    now,
    housingStatus: data.profileFacts?.housingStatus ?? data.baseline?.housingStatus ?? null,
    monthlyHousingCostGbp: data.profileFacts?.monthlyHousingCost ?? null,
    accounts: data.accounts ?? [],
    budgetEntries: data.budgetEntries ?? [],
    workplacePension: data.workplacePension ?? null,
    taxRegion: data.profileFacts?.taxRegion ?? null,
    // The backend sends these only while their area is on for the person.
    countSpendingSteps: true,
    countFinalSalary: true,
    countLifetimeIsaBonus: data.countLifetimeIsaBonus === true,
    overrides,
  };
}
