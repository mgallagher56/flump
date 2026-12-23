import { currencySymbol, currencyWords, moneyFormat } from "@flump/format";
/**
 * The Retirement plan page's sums, rounding, choices and sentences (E12 S21 PR A), moved from web's
 * page unchanged: the loader's mapping into `buildRetirementPlanInput`, the saved figures (header
 * line, hero, refusal line, strip, counted line, accounts and budget lines), the what-if (seed,
 * overrides, bounds, result, note, chart rows, drawer), the two rule drawers' lines, and what a
 * save sends. Web's page and the mobile app's Retirement screen both call these.
 *
 * Every figure is `calculateRetirementPlan`'s; nothing here changes a tax figure. A sentence that
 * carries a rounded estimate ("~£206,000") takes the caller's pound formatter, as
 * `contributionSliderHelper` does, so each app keeps its own currency text. Exact whole pounds
 * ("£20,000") use the page's own en-GB formatter, as web's page did.
 *
 * This file reaches no tax vector catalogue, no sign-off check, no take-home what-if and not the
 * Pension page (`retirement-entry.test.ts` pins all seven).
 */

import type { BudgetEntryItem } from "./ai-context-pack.js";
import { applyBudgetEntryShare, resolveBudgetEntrySharePercent } from "./budget-entry-share.js";
import { toSnapshotRows } from "./check-in.js";
import type { AccountDetailInput } from "./check-in.js";
import { contributionSliderHelper, MAX_CONTRIBUTION_PERCENT } from "./contribution-phrases.js";
import { budgetEntryFromRow } from "./picture/budget-rows.js";
import type { BudgetRowLike } from "./picture/budget-rows.js";
import type { RawAccount } from "./portfolio.js";
import {
  buildRetirementPlanInput,
  countedFinalSalaryPensions,
  isPlanListedAccount,
  retirementBudgetLines,
  retirementLineTiming,
  workplacePensionForPots,
} from "./retirement-input.js";
import type {
  BuildRetirementPlanInputArgs,
  RetirementBudgetLine,
  RetirementInputBuildResult,
  RetirementInputMissingField,
  RetirementInputOverrides,
  RetirementSavedPlanInput,
} from "./retirement-input.js";
import type { RetirementWithdrawalMethod } from "./retirement-tax.js";
import {
  calculateRetirementPlan,
  DEFAULT_RETIREMENT_GROWTH_CASES,
  DEFAULT_RETIREMENT_INFLATION_RATE,
  doesAccountCountTowardsRetirement,
  selectRetirementCountedSeries,
} from "./retirement.js";
import type {
  BudgetLineRetirementStatus,
  RetirementAccumulationPoint,
  RetirementGrowthBand,
  RetirementGrowthCase,
  RetirementHousingKind,
  RetirementLifetimeIsaResult,
  RetirementLowerPay,
  RetirementPlanResult,
  RetirementFinalSalaryPension,
  RetirementSpendingStep,
} from "./retirement.js";
import { estimateStep, formatEstimate, roundEstimate } from "./round-estimate.js";
import { isLifetimeIsa, UK_LIFETIME_ISA_RULES } from "./uk-lifetime-isa.js";
import { pensionAccessChangeNote, UK_PENSION_ACCESS_RULES } from "./uk-pension-access.js";
import { arePensionInheritanceRulesInForce } from "./uk-pension-death-rules.js";
import type {
  UkPensionInheritanceRules,
  UkSelfEmployedPensionRules,
} from "./uk-pension-death-rules.js";
import {
  getUkPensionAllowances,
  getUkStatePensionRules,
  getUkTaxYearRules,
  reliefAtSourceGross,
  resolveUkTaxYear,
} from "./uk-tax-year.js";
import {
  calculateWorkplacePensionContributions,
  contributionMonthlyFromPercent,
  UK_QUALIFYING_EARNINGS_LOWER,
  UK_QUALIFYING_EARNINGS_UPPER,
  workplacePensionFromProfile,
  workplaceSalaryNotSet,
} from "./workplace-pension.js";
import type { WorkplacePensionInput } from "./workplace-pension.js";

/** Pounds as the calling app writes them ("£206,000"); used inside a rounded estimate. */
export type PoundsFormatter = (value: number) => string;

// ---------------------------------------------------------------------------------------------
// Formatting, en-GB, made on first use (a module-level `new` is a side effect bundlers keep)

let percentFormatter: Intl.NumberFormat | undefined;
let monthFormatter: Intl.DateTimeFormat | undefined;
let ruleDateFormatter: Intl.DateTimeFormat | undefined;

const wholePoundsFormat = () => moneyFormat(0);
const pencePoundsFormat = () => moneyFormat(2);
const percentFormat = () =>
  (percentFormatter ??= new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 }));
const monthFormat = () =>
  (monthFormatter ??= new Intl.DateTimeFormat("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }));
const ruleDateFormat = () =>
  (ruleDateFormatter ??= new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }));

/** A saved, present-day figure: exact whole pounds, a hyphen before a negative ("-£5"). */
export function retirementWholePounds(amount: number): string {
  const rounded = Math.round(amount);
  if (rounded < 0) {
    return `-${wholePoundsFormat().format(Math.abs(rounded))}`;
  }
  return wholePoundsFormat().format(rounded);
}

/** An exact nothing is a fact, not an estimate: "£0", never "~£0". */
export const formatEstimateOrNil = (amount: number, formatPounds: PoundsFormatter): string =>
  Math.round(amount) === 0 ? retirementWholePounds(0) : formatEstimate(amount, formatPounds);

/**
 * A signed long-range change: "+~£1,200" or "−~£800" (U+2212, a minus sign, not a hyphen),
 * rounded to three significant figures.
 */
export function formatSignedEstimate(amount: number, formatPounds: PoundsFormatter): string {
  const rounded = roundEstimate(amount);
  if (rounded === 0) {
    return formatEstimate(0, formatPounds);
  }
  return `${rounded > 0 ? "+" : "−"}${formatEstimate(Math.abs(rounded), formatPounds)}`;
}

/** Whether the page shows its income figures for a year or for a month. A view only, never saved. */
export type RetirementPeriod = "year" | "month";

/**
 * How the page writes a yearly amount for the period shown. A month is a twelfth of the yearly
 * figure, divided before it is rounded, so income tax is still worked out on the year. Whether an
 * amount is nil is decided on the year: one too small to show by the month reads "under £1", with
 * the sign the yearly figure would carry.
 */
const periodFigures = (period: RetirementPeriod, formatPounds: PoundsFormatter) => {
  const monthly = period === "month";
  const share = (yearly: number) => (monthly ? yearly / 12 : yearly);
  const small = (yearly: number, plus = "") =>
    monthly && Math.round(yearly) !== 0 && Math.round(share(yearly)) === 0
      ? `${yearly < 0 ? "\u2212" : plus}under ${retirementWholePounds(1)}`
      : null;
  const whole = (yearly: number) => small(yearly) ?? retirementWholePounds(share(yearly));
  /** The number a figure shows once `round` is applied; one that reads "under £1" stays as it is. */
  const shown = (yearly: number, round: (amount: number) => number) =>
    small(yearly) === null ? round(share(yearly)) : share(yearly);
  return {
    adjective: monthly ? "monthly" : "yearly",
    each: monthly ? "a month" : "a year",
    /** The same, starting a sentence. */
    eachStart: monthly ? "A month" : "A year",
    /** An amount that is exact, not an estimate, in whole pounds. */
    whole,
    estimate: (yearly: number) => small(yearly) ?? formatEstimate(share(yearly), formatPounds),
    estimateOrNil: (yearly: number) =>
      small(yearly) ?? formatEstimateOrNil(share(yearly), formatPounds),
    /**
     * An estimate less an exact amount, both as the page shows them, so the three figures add up.
     * Never rounded again. One within the estimate's own rounding could have either sign, so words
     * take its place.
     */
    difference: (estimate: number, exact: number) => {
      const apart = shown(estimate, roundEstimate) - shown(exact, Math.round);
      const rounding = small(estimate) === null ? estimateStep(share(estimate)) / 2 : 0;
      const isNil = Math.round(estimate) === 0;
      if (apart === 0 || (!isNil && Math.abs(apart) <= rounding)) {
        return "too small to show once rounded";
      }
      const size = Math.abs(Math.round(apart));
      const words = size === 0 ? `under ${retirementWholePounds(1)}` : `~${formatPounds(size)}`;
      return `${apart < 0 ? "\u2212" : ""}${words} ${monthly ? "a month" : "a year"}`;
    },
    signed: (yearly: number) =>
      small(yearly, "+") ?? formatSignedEstimate(share(yearly), formatPounds),
    /** The saved yearly target: by the month, with the figure the person saved beside it. */
    targetAmount: (yearly: number) =>
      monthly
        ? `${whole(yearly)} a month (${retirementWholePounds(yearly)} a year)`
        : `${retirementWholePounds(yearly)} a year`,
  };
};

type PeriodFigures = ReturnType<typeof periodFigures>;

const MONTH_NOTE =
  "A month here is one twelfth of the yearly estimate. The State Pension is usually paid every 4 weeks, so the amount in a calendar month can differ.";

/** A rate as a decimal shown as a percentage: 0.045 is "4.5%". */
export const retirementRatePercent = (rate: number): string =>
  `${percentFormat().format(rate * 100)}%`;

/** A rate as a decimal shown in a percentage field, without the sign: 0.045 is "4.5". */
export const retirementRateText = (rate: number): string => percentFormat().format(rate * 100);

/** Rule figures in whole pounds: "£325,000". */
const rulePounds = (n: number): string => wholePoundsFormat().format(n);

/** A percentage already in percent (6 means 6%). */
const percentPoints = (points: number): string => `${percentFormat().format(points)}%`;

/** "2026-10" becomes "October 2026"; anything else is kept as it is. */
export function formatMonthKey(key: string): string {
  const [year, month] = key.split("-").map(Number);
  if (!year || !month) {
    return key;
  }
  return monthFormat().format(new Date(Date.UTC(year, month - 1, 1)));
}

/** "2026/27" in a sentence: "2026 to 2027" (copy guide 4.3). */
export function taxYearInSentence(year: string): string {
  const start = Number.parseInt(year.slice(0, 4), 10);
  return Number.isFinite(start) ? `${start} to ${start + 1}` : year;
}

/** Whole percentages read "5%", others keep one decimal place: "5.5%". */
export const contributionPercentDigits = (value: number): number =>
  Number.isInteger(value) ? 0 : 1;

// ---------------------------------------------------------------------------------------------
// The saved rows, into the shared engine builder (web's `retirementInput.ts`, moved whole)

/** The saved data the Retirement plan reads, as plain values. */
export interface RetirementSavedData {
  userProfile: {
    birthYear?: number | null;
    housingStatus?: string | null;
    monthlyHousingCost?: number | null;
    /** Saved employment type: self-employed or other has no workplace pension. */
    employmentType?: string | null;
    /** Saved workplace pension facts, from the Pension page's details. */
    annualSalary?: number | null;
    pensionPercent?: number | null;
    pensionEmployerPercent?: number | null;
    isSalarySacrifice?: boolean | null;
    isSalarySacrificeEmployerNi?: boolean | null;
    /** Saved tax region, for income tax in retirement (Scotland has its own bands). */
    taxRegion?: string | null;
  } | null;
  accounts: ReadonlyArray<RawAccount>;
  budgetEntries: ReadonlyArray<BudgetEntryItem>;
  retirementPlan: RetirementSavedPlanInput | null;
}

/** The same saved data with the budget lines as the API sends them (`budgetEntryFromRow`). */
export interface RetirementPageRows extends Omit<RetirementSavedData, "budgetEntries"> {
  budgetEntries: ReadonlyArray<BudgetRowLike>;
}

const EMPLOYMENT_TYPES = ["employed", "self-employed", "other"] as const;

const employmentTypeOf = (profile: NonNullable<RetirementSavedData["userProfile"]>) =>
  EMPLOYMENT_TYPES.find((type) => type === profile.employmentType) ?? null;

/**
 * The saved workplace pension from the profile's pension fields, or null without a salary or for
 * a self-employed or other employment type.
 */
function workplacePensionFromSaved(
  profile: RetirementSavedData["userProfile"],
): WorkplacePensionInput | null {
  if (!profile) {
    return null;
  }
  return workplacePensionFromProfile({
    employmentType: employmentTypeOf(profile),
    annualSalary: profile.annualSalary ?? null,
    pensionPercent: profile.pensionPercent ?? undefined,
    pensionEmployerPercent: profile.pensionEmployerPercent ?? undefined,
    isSalarySacrifice: profile.isSalarySacrifice ?? undefined,
    isSalarySacrificeEmployerNi: profile.isSalarySacrificeEmployerNi ?? undefined,
  });
}

/** True when a workplace pension rate is saved but no salary is (the engine's one rule). */
export function retirementWorkplaceSalaryNotSet(
  profile: RetirementSavedData["userProfile"],
): boolean {
  if (!profile) {
    return false;
  }
  return workplaceSalaryNotSet({
    employmentType: employmentTypeOf(profile),
    annualSalary: profile.annualSalary ?? null,
    pensionPercent: profile.pensionPercent ?? null,
    pensionEmployerPercent: profile.pensionEmployerPercent ?? null,
  });
}

/**
 * The page's mapping into the shared engine builder (`buildRetirementPlanInput`). The MCP tools
 * use `retirementArgsFromContextInput` over the same saved data; a parity test keeps the two
 * giving identical figures. A birth year counts only as a whole number.
 */
export function retirementArgsFromSaved(
  data: RetirementSavedData,
  now: Date,
): BuildRetirementPlanInputArgs {
  const birthYear = data.userProfile?.birthYear;
  return {
    plan: data.retirementPlan,
    birthYear: typeof birthYear === "number" && Number.isInteger(birthYear) ? birthYear : null,
    now,
    housingStatus: data.userProfile?.housingStatus ?? null,
    monthlyHousingCostGbp: data.userProfile?.monthlyHousingCost ?? null,
    accounts: data.accounts,
    budgetEntries: data.budgetEntries,
    workplacePension: workplacePensionFromSaved(data.userProfile),
    taxRegion: data.userProfile?.taxRegion ?? null,
  };
}

/** `retirementArgsFromSaved` from the API's rows: each budget row read by `budgetEntryFromRow`. */
export const retirementArgsFromRows = (
  rows: RetirementPageRows,
  now: Date,
): BuildRetirementPlanInputArgs =>
  retirementArgsFromSaved(
    { ...rows, budgetEntries: rows.budgetEntries.map((row, idx) => budgetEntryFromRow(row, idx)) },
    now,
  );

/** True when the saved employment type is self-employed (E33 S7, the self-employed view). */
export const isRetirementSelfEmployed = (profile: RetirementSavedData["userProfile"]): boolean =>
  profile?.employmentType === "self-employed";

/** The version a save is checked against: the saved plan's `updatedAt`, quoted, or none yet. */
export const retirementPlanVersion = (updatedAt: string | null | undefined): string | null =>
  updatedAt ? `"${updatedAt}"` : null;

// ---------------------------------------------------------------------------------------------
// Build then calculate

export interface RetirementComputed {
  built: RetirementInputBuildResult;
  plan: RetirementPlanResult | null;
  /** The builder had what it needed but the engine could not work the plan out. */
  failed: boolean;
}

/** Runs the shared builder and the engine; never throws (fails soft). */
export function computeRetirementPlan(args: BuildRetirementPlanInputArgs): RetirementComputed {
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

/** The headline income: after income tax, or before tax when income tax is refused. */
export const retirementHeadlineIncome = (
  plan: RetirementPlanResult,
): RetirementGrowthBand<number> =>
  plan.estimatedYearlyIncomeAfterTaxGbp ?? plan.estimatedYearlyIncomeGbp;

/** The income once pensions join: after income tax, or before tax when it is refused, or null. */
const incomeWithPensions = (plan: RetirementPlanResult): RetirementGrowthBand<number> | null =>
  plan.estimatedYearlyIncomeFromPensionAccessAgeAfterTaxGbp ??
  plan.estimatedYearlyIncomeFromPensionAccessAgeGbp;

/** True when the plan counts pension money that joins after the retirement age. */
const pensionsJoinLater = (plan: RetirementPlanResult): boolean =>
  plan.pensionAccess.startsLater && plan.projectedPotByGroupGbp.pensions.higher > 0;

/** The same, for a plan that lasts until they join. */
const pensionsJoinInsidePlan = (plan: RetirementPlanResult): boolean =>
  pensionsJoinLater(plan) && plan.pensionAccess.insidePlan;

/** True when a final salary pension that is counted does not rise. */
const hasFlatPension = (plan: RetirementPlanResult): boolean =>
  plan.finalSalaryPensions.some((pension) => pension.insidePlan && !pension.risesWithPrices);

/**
 * True when income differs from one year to the next: it follows spending, or a pension stays the
 * same amount. A figure is then for one age, not from it on.
 */
const incomeVariesByYear = (plan: RetirementPlanResult | null): boolean =>
  plan !== null && (plan.incomeFollowsSpending || hasFlatPension(plan));

const fromOrAt = (plan: RetirementPlanResult | null): "at" | "from" =>
  incomeVariesByYear(plan) ? "at" : "from";

/**
 * When pension money is counted from, for a plan that starts before it can usually be taken, or
 * null when there is no such gap. The same words whatever the figures are (R1).
 */
function pensionAccessSentence(plan: RetirementPlanResult): string | null {
  if (!pensionsJoinLater(plan)) {
    return null;
  }
  const age = plan.pensionAccess.startAge;
  // A final salary pension has its own age, so these words are for pension accounts only.
  if (plan.finalSalaryPensions.length > 0) {
    return plan.pensionAccess.insidePlan
      ? `Pension accounts are counted from age ${age}, the usual minimum age for taking them.`
      : `This plan ends before age ${age}, the usual minimum age for taking a pension, so it includes no income from pension accounts.`;
  }
  return plan.pensionAccess.insidePlan
    ? `Pensions are counted from age ${age}, the usual minimum age for taking them. Before then, this estimate counts ${lifetimeIsaJoiningLater(plan) ? "your savings and investments other than your Lifetime ISA" : "your other savings and investments only"}.`
    : `This plan ends before age ${age}, the usual minimum age for taking a pension, so it includes no pension income.`;
}

/** The sentence above with the estimate from that age, for the line under the hero. */
function pensionAccessLine(plan: RetirementPlanResult, per: PeriodFigures): string | null {
  const sentence = pensionAccessSentence(plan);
  const income = incomeWithPensions(plan);
  return sentence === null || income === null
    ? sentence
    : `${sentence} Estimate ${fromOrAt(plan)} age ${plan.pensionAccess.startAge}: ${per.estimate(income.middle)} ${per.each}.`;
}

/**
 * The minimum pension age lines under the assumptions: the rule and the age used, then, for the
 * birth years around the change, what a whole-year estimate cannot show.
 */
export function pensionAccessNotes(
  minimumAge: number,
  birthYear: number | null | undefined,
): Array<string> {
  const { ageBefore, ageFrom, risesOn } = UK_PENSION_ACCESS_RULES;
  const rises = formatRuleDate(risesOn);
  const lines = [
    `The usual minimum age for taking a personal or workplace pension is ${ageBefore}, rising to ${ageFrom} on ${rises}. This estimate uses ${minimumAge}, from your birth year, and assumes nothing is paid into pensions after you retire.`,
    "Some people can take theirs earlier. Examples are a protected pension age, ill health, and some police, fire and armed forces schemes.",
  ];
  const note = typeof birthYear === "number" ? pensionAccessChangeNote(birthYear) : null;
  if (note === "gapBefore57") {
    lines.push(
      `If you are ${ageFrom - 1} on ${rises}, the rules may stop you taking a pension until your ${ageFrom}th birthday. This estimate does not show that gap.`,
    );
  }
  if (note === "windowAt55") {
    lines.push(
      `You may be able to take a pension between your ${ageBefore}th birthday and the change on ${rises}. This estimate leaves that out.`,
    );
  }
  return lines;
}

/** A Lifetime ISA that is counted only after the plan starts, or null. */
const lifetimeIsaJoiningLater = (
  plan: RetirementPlanResult,
): RetirementLifetimeIsaResult | null => {
  const isa = plan.lifetimeIsa;
  return isa?.startsLater && (isa.yearlyIncomeGbp > 0 || !isa.insidePlan) ? isa : null;
};

/**
 * When a Lifetime ISA is counted from and its own income then, or that the plan ends first; null
 * when it counts from the retirement age. Its own income, where the pension line gives the total.
 */
function lifetimeIsaLine(plan: RetirementPlanResult, per: PeriodFigures): string | null {
  const isa = lifetimeIsaJoiningLater(plan);
  if (isa === null) {
    return null;
  }
  return isa.insidePlan
    ? `Your Lifetime ISA is counted from age ${isa.startAge}, when money can be taken out without a charge. From your Lifetime ISA: estimate ${per.estimateOrNil(isa.yearlyIncomeGbp)} ${per.each} ${fromOrAt(plan)} age ${isa.startAge}.`
    : `Your Lifetime ISA is counted from age ${isa.startAge}. This plan ends by then, so it includes no income from it.`;
}

/** The Lifetime ISA lines under the assumptions: what is counted as paid in, then the rules used. */
function lifetimeIsaNotes(plan: RetirementPlanResult): Array<string> {
  const isa = plan.lifetimeIsa;
  if (isa === null) {
    return [];
  }
  const { yearlyPaymentLimitGbp, bonusRate, paymentsEndAge, freeAccessAge } = UK_LIFETIME_ISA_RULES;
  const limit = rulePounds(yearlyPaymentLimitGbp);
  const lines: Array<string> = [];
  if (isa.countedYearlyGbp > 0) {
    const until = isa.paymentsEndAtAgeLimit ? `the year you turn ${paymentsEndAge}` : "you retire";
    const bonus = isa.bonusCounted
      ? `A ${bonusRate * 100}% government bonus is added to them, and counts as paid in.`
      : "The government bonus is not counted.";
    lines.push(`Payments into your Lifetime ISA are counted until ${until}. ${bonus}`);
  } else if (isa.enteredYearlyGbp > 0) {
    lines.push(
      plan.currentAge >= paymentsEndAge
        ? `Payments into a Lifetime ISA stop at age ${paymentsEndAge}, so yours are not counted.`
        : "You retire this year in this plan, so payments into your Lifetime ISA are not counted.",
    );
  }
  if (isa.paymentLimitApplied) {
    lines.push(
      `You can pay up to ${limit} a tax year into a Lifetime ISA. This estimate counts ${limit} a year of the ${retirementWholePounds(isa.enteredYearlyGbp)} a year entered.`,
    );
  }
  lines.push(
    `Money can be taken out of a Lifetime ISA without a charge from age ${freeAccessAge}. This estimate assumes nothing is taken out before then, and that today's rules stay as they are, with the ${limit} limit rising with prices.`,
  );
  return lines;
}

/**
 * One line for each final salary pension: when it is counted from, what it is worth by then if it
 * does not rise, and the whole estimate from an age after the retirement age. Never a value for
 * the pension as a pot (R1).
 */
function finalSalaryLines(
  plan: RetirementPlanResult,
  growthCase: RetirementGrowthCase,
  per: PeriodFigures,
): Array<string> {
  return plan.finalSalaryPensions.map((pension, index, all) => {
    if (!pension.insidePlan) {
      return `A pension paid from age ${pension.fromAge} is not counted, because this plan ends at age ${plan.planToAge}.${pension.paidFromSalary ? " Payments into it from your salary are not counted either." : ""}`;
    }
    const age = pension.countedFromAge;
    const parts = [
      `A pension of ${per.whole(pension.yearlyAmount)} ${per.each} before tax is counted from age ${age}${pension.fromAge < plan.retirementAge ? ", when this estimate starts" : ""}.`,
    ];
    if (!pension.risesWithPrices) {
      if (Math.round(pension.firstYearGbp) < Math.round(pension.yearlyAmount)) {
        parts.push(
          `By then it is worth ${per.whole(pension.firstYearGbp)} ${per.each} in today's money.`,
        );
      }
      parts.push("Once paid, it stays the same amount each year, so it buys less as prices rise.");
    }
    const year = plan.yearlySchedule.find((r) => r.age === age);
    // Said once for each age, after the last pension counted from it.
    const saidLater = all.slice(index + 1).some((p) => p.insidePlan && p.countedFromAge === age);
    if (age > plan.retirementAge && year && !saidLater) {
      const income = (year.yearlyIncomeAfterTax ?? year.grossYearlyIncome)[growthCase];
      parts.push(
        `Whole estimate ${fromOrAt(plan)} age ${age}: ${per.estimate(income)} ${per.each} ${year.yearlyIncomeAfterTax ? "after income tax" : "before tax"}.`,
      );
    }
    return parts.join(" ");
  });
}

/** The final salary lines under the assumptions: tax, rises, and what is left out. */
function finalSalaryNotes(plan: RetirementPlanResult): Array<string> {
  const pensions = plan.finalSalaryPensions;
  if (pensions.length === 0) {
    return [];
  }
  const rises = pensions.some((pension) => pension.risesWithPrices)
    ? " Once paid, one that goes up with prices is counted as going up by the full rise each year. Some schemes limit how much it goes up."
    : "";
  const lines = [
    "All of a final salary or career average pension is counted as taxable income. A lump sum from the scheme is not counted, and neither is the part of the lump sum allowance it would use.",
    `Until it is paid, the amount is counted as keeping up with prices.${rises}`,
  ];
  if (pensions.some((pension) => pension.paidFromSalary)) {
    lines.push(
      "Payments from your salary go into this pension, so they are not counted as savings of their own. Monthly amounts saved on a pension account are still counted.",
      "The annual allowance for this kind of pension is tested on how much the pension grows in a year, not on what is paid in. This estimate does not work that out, so payments from your salary are left out of the amount paid into pensions.",
    );
  }
  return lines;
}

const FINAL_SALARY_ACCOUNT_NOTE =
  "If you also added a final salary or career average pension as an account, untick that account so it is not counted twice.";

const LIFETIME_ISA_ACCOUNT_NOTE =
  "A Lifetime ISA can also be used for a first home. You choose here whether it counts.";

// ---------------------------------------------------------------------------------------------
// The saved figures: header line, hero, refusal, strip, counted line, accounts, budget lines

export const RETIREMENT_GROWTH_CASES = ["lower", "middle", "higher"] as const;

/** What the housing figure is, under it: whose payments, and for how long. */
const housingSubtext = (
  { kind, mortgageEndAge }: RetirementPlanResult["housing"],
  per: PeriodFigures,
): string => {
  const texts: Record<RetirementHousingKind, string> = {
    "mortgage-ends-before-retirement": "Your mortgage ends before you retire",
    "mortgage-continues": `Mortgage payments ${per.each}`,
    "rent-for-life": `Rent ${per.each}, for life`,
    "own-outright": "No rent or mortgage payments",
    custom: `${per.eachStart}, from your own housing figure`,
  };
  return kind === "mortgage-continues" && mortgageEndAge !== null
    ? `${texts[kind]}, until age ${Math.ceil(mortgageEndAge)}`
    : texts[kind];
};

// The plan-to-age field label lives in a plain strings file, so web's change review can name the
// field without loading this module's sums.
export { PLAN_TO_AGE_LABEL } from "./retirement-labels.js";

/** Leading prefix shown inside the age input ("Until age 95"). */
export const UNTIL_AGE_PREFIX = "Until age";

/** Formats the age your money should last until ("Until age 95"). */
export const untilAgeText = (age: number): string => `${UNTIL_AGE_PREFIX} ${age}`;

const MISSING_LABELS: Record<RetirementInputMissingField, string> = {
  birthYear: "your year of birth",
  retirementAge: "your retirement age",
  planToAge: "how long your money should last",
};

function joinList(items: Array<string>): string {
  if (items.length <= 1) {
    return items[0] ?? "";
  }
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

const BEFORE_TAX_LINE = "The figures here are before income tax.";
const UNTAXED_LINE =
  "Withdrawals from ISAs, general investment accounts and cash savings are not taxed here. Capital gains tax, dividend tax and tax on savings interest are not included.";

/** Where the hero's prompt sends the person: the Profile's year of birth, or the plan form. */
export type RetirementHeroAction = "addBirthYear" | "addPlanDetails";

export interface RetirementHero {
  label: string;
  /** The middle case, rounded, or null when there is no estimate. */
  value: string | null;
  subline: string;
  explain: string;
  /** Why there is no estimate, or null when there is one. */
  emptyPrompt: string | null;
  emptyAction: RetirementHeroAction | null;
}

/** The plan form's box that holds what a card is missing. */
export type RetirementStatePensionField = "statePensionAge" | "forecast";

export interface RetirementStripCard {
  key: "sp" | "pensions" | "isa-savings" | "housing";
  label: string;
  value: string;
  subtext: string;
  /** What the State Pension card needs, and the box to open; absent once it has a figure. */
  missing?: { field: RetirementStatePensionField; label: string };
}

/** The strip's four cards, in order: State Pension, pensions, ISAs and savings, housing. */
export type RetirementStrip = readonly [
  RetirementStripCard,
  RetirementStripCard,
  RetirementStripCard,
  RetirementStripCard,
];

export interface RetirementAccountRow {
  id: string;
  label: string;
  /** "Pension, £120,000": the type and the balance at the person's share. */
  hint: string;
}

export interface RetirementBudgetLineRow {
  line: RetirementBudgetLine;
  /** "£80 / monthly, your 50% share": a joint line at the person's share, as the plan counts it. */
  amountText: string;
}

/** What the what-if zone starts from: the saved plan, the saved rate, the middle case. */
// A type, not an interface: a what-if state keyed by input name takes it as a plain record.
export type RetirementScenarioValues = {
  retirementAge: number;
  planToAge: number;
  extraMonthly: number;
  employeePercent: number;
  useQualifyingEarnings: boolean;
  growthCase: RetirementGrowthCase;
  withdrawalMethod: RetirementWithdrawalMethod;
  /** Lower pay before retirement: empty until typed, and used only once both are. */
  lowerPayFromAge: number | null;
  lowerPayYearly: number | null;
};

export interface RetirementPageInput {
  /** The saved data for the shared engine builder (no what-if overrides). */
  planArgs: BuildRetirementPlanInputArgs;
  /** The saved monthly check-in values, for "Counted towards retirement". */
  accountDetails: ReadonlyArray<AccountDetailInput>;
  formatPounds: PoundsFormatter;
  /** The period the income figures are for; a year when left out. The what-if follows the page. */
  period?: RetirementPeriod;
}

export interface RetirementPage {
  saved: RetirementComputed;
  growthRates: RetirementGrowthBand<number>;
  inflationRate: number;
  /** "5% a year": the growth each case assumes, before inflation. */
  caseLabels: Record<RetirementGrowthCase, string>;
  /** "Estimates in today's prices, after income tax." (or "before tax."). */
  subtitle: string;
  period: RetirementPeriod;
  hero: RetirementHero;
  /** What a month means here, or null when the figures are for a year. */
  periodNote: string | null;
  /** When pensions join, if after the retirement age, and the estimate from then; else null. */
  pensionAccessLine: string | null;
  /** When a Lifetime ISA joins, if after the retirement age, and its income then; else null. */
  lifetimeIsaLine: string | null;
  /** Under the accounts that count, when one is a Lifetime ISA; else null. */
  lifetimeIsaAccountNote: string | null;
  /** One line for each final salary pension; empty with none or while the area is off. */
  finalSalaryLines: Array<string>;
  /** Under the accounts that count, when a final salary pension is saved; else null. */
  finalSalaryAccountNote: string | null;
  /** One line for each spending change inside the plan, then what they do to the estimate. */
  spendingLines: Array<string>;
  /** The refusal notice and the before-tax line, or null when income tax is worked out. */
  refusalLine: string | null;
  strip: RetirementStrip | null;
  /** "October 2026: £149,000", from the latest check-in, or null without one. */
  countedLine: string | null;
  workplace: WorkplacePensionInput | null;
  /** The salary payments go into a final salary pension, so `workplace` is null. */
  salaryPaysFinalSalary: boolean;
  savedEmployeePercent: number;
  currentAge: number;
  savedRetirementAge: number;
  savedPlanToAge: number;
  scenarioSeed: RetirementScenarioValues;
  accounts: Array<RetirementAccountRow>;
  budgetLines: Array<RetirementBudgetLineRow>;
}

/** The State Pension card while the plan leaves it out: what is missing, and where it goes. */
const statePensionMissing = (
  hasStatePensionAge: boolean,
): Pick<RetirementStripCard, "subtext" | "missing"> =>
  hasStatePensionAge
    ? {
        subtext: "Your forecast amount is missing.",
        missing: { field: "forecast", label: "Add your State Pension forecast" },
      }
    : {
        subtext: "Your State Pension age is missing.",
        missing: { field: "statePensionAge", label: "Add your State Pension age" },
      };

/** "if investments grow 5% a year": what the page's own figures assume. */
const growthWords = (caseLabels: Record<RetirementGrowthCase, string>): string =>
  `if investments grow ${caseLabels.middle}`;

const stripCards = (
  plan: RetirementPlanResult,
  caseLabels: Record<RetirementGrowthCase, string>,
  hasStatePensionAge: boolean,
  per: PeriodFigures,
): RetirementStrip => {
  // Income tax refused: the same items before tax, said so.
  const bySource = plan.incomeAfterTaxBySource;
  const taxWord = bySource ? "after income tax" : "before tax";
  const housing = plan.housing;
  const sp = plan.statePension;
  const spAge = Math.max(sp?.statePensionAge ?? plan.retirementAge, plan.retirementAge);
  const growth = growthWords(caseLabels);
  const follows = plan.incomeFollowsSpending;
  // These pots pay a different amount in some years, so their figure names its age.
  const joiningIsa = lifetimeIsaJoiningLater(plan);
  const potsDiffer = follows || joiningIsa?.insidePlan === true;
  // The year the pot figures are for when they differ by year: the taxed year while the plan lasts,
  // else the first with pensions (the first of all when the plan ends before they join).
  const taxedYear = bySource && bySource.age < plan.planToAge ? bySource : null;
  const potsAge =
    taxedYear?.age ??
    (plan.pensionAccess.insidePlan ? plan.pensionAccess.startAge : plan.retirementAge);
  // The savings figure waits for a Lifetime ISA too, so no part of it is missing from "from age N".
  const savingsAge = joiningIsa?.insidePlan ? Math.max(potsAge, joiningIsa.startAge) : potsAge;
  const savingsYear = potsDiffer
    ? plan.yearlySchedule.find((year) => year.age === savingsAge)
    : undefined;
  // Before tax (income tax refused), the pensions figure is for the year every pension has started.
  const counted = plan.finalSalaryPensions.filter((pension) => pension.insidePlan);
  const pensionsAge = Math.max(
    plan.pensionAccess.insidePlan ? plan.pensionAccess.startAge : plan.retirementAge,
    ...counted.map((pension) => pension.countedFromAge),
  );
  const pensionsYear = plan.yearlySchedule.find((year) => year.age === pensionsAge);
  const pensionsBeforeTax =
    counted.length > 0 && pensionsYear
      ? pensionsYear.pensionWithdrawalYearly.middle + pensionsYear.finalSalaryYearlyGbp
      : plan.annualPensionWithdrawalGbp.middle;
  return [
    {
      key: "sp",
      label: "State Pension",
      value: sp
        ? per.whole(bySource ? bySource.statePensionGbp : sp.annualAmountGbp)
        : "Not included yet",
      ...(sp
        ? { subtext: `${per.eachStart} from age ${spAge}, ${taxWord}` }
        : statePensionMissing(hasStatePensionAge)),
    },
    {
      key: "pensions",
      label: "From pensions",
      value: per.estimateOrNil(bySource ? bySource.pensionsGbp.middle : pensionsBeforeTax),
      subtext: bySource
        ? `${per.eachStart} ${fromOrAt(plan)} age ${bySource.age} after income tax, ${growth}`
        : follows || counted.length > 0 || pensionsJoinInsidePlan(plan)
          ? `${per.eachStart} ${fromOrAt(plan)} age ${counted.length > 0 ? pensionsAge : plan.pensionAccess.startAge} before tax, ${growth}`
          : `${per.eachStart} before tax, ${growth}`,
    },
    {
      key: "isa-savings",
      label: "From ISAs and savings",
      value: per.estimateOrNil(
        savingsYear
          ? savingsYear.potDrawdownYearly.middle - savingsYear.pensionWithdrawalYearly.middle
          : plan.annualOtherPotIncomeGbp.middle,
      ),
      subtext: potsDiffer
        ? `${per.eachStart} ${follows ? "at" : "from"} age ${savingsAge}, ${growth}`
        : `${per.eachStart}, ${growth}`,
    },
    {
      key: "housing",
      label: "Housing in retirement",
      value: per.estimateOrNil(housing.annualCostAtRetirementGbp),
      subtext: housingSubtext(housing, per),
    },
  ];
};

/**
 * Under the headline: the figure is before housing costs, so the target it is compared with has to
 * include them. A target built from budget lines already does (the engine adds the yearly housing
 * cost); a typed one is the person's own figure, so it is asked for.
 */
const heroSubline = (
  plan: RetirementPlanResult | null,
  isTyped: boolean,
  per: PeriodFigures,
): string => {
  const target = plan?.targetYearlyIncome ?? null;
  const amount = target === null ? null : per.targetAmount(target);
  if (!plan || plan.housing.annualCostAtRetirementGbp <= 0) {
    return amount === null ? "No target set yet." : `Your target: ${amount}.`;
  }
  if (amount === null) {
    return "Your housing costs are not taken off. No target set yet.";
  }
  // Payments that stop part way are spread over every year by the engine, so the target holds less
  // than the first year's cost shown on the housing card.
  const { averageAnnualCostGbp, annualCostAtRetirementGbp } = plan.housing;
  const averaged = averageAnnualCostGbp !== annualCostAtRetirementGbp;
  return isTyped
    ? `Your housing costs are not taken off, so count them in your target of ${amount}.`
    : `Your housing costs are not taken off. Your target of ${amount} includes them${
        averaged ? ", averaged over your retirement" : ""
      }.`;
};

const heroOf = (
  saved: RetirementComputed,
  caseLabels: Record<RetirementGrowthCase, string>,
  isTypedTarget: boolean,
  per: PeriodFigures,
): RetirementHero => {
  const plan = saved.plan;
  const refusal = plan?.tax.refusal ?? null;
  const missing = saved.built.ok === false ? saved.built.missing : [];
  let emptyPrompt: string | null = null;
  let emptyAction: RetirementHeroAction | null = null;
  if (missing.length > 0) {
    emptyPrompt = `To see an estimate, add ${joinList(missing.map((m) => MISSING_LABELS[m]))}.`;
    emptyAction = missing.includes("birthYear") ? "addBirthYear" : "addPlanDetails";
  } else if (saved.failed) {
    emptyPrompt =
      "The estimate cannot be worked out from your saved details. Check your plan details below.";
  }
  return {
    label: plan
      ? refusal
        ? `Estimated ${per.adjective} income before tax ${fromOrAt(plan)} age ${plan.retirementAge}`
        : `Estimated ${per.adjective} income ${fromOrAt(plan)} age ${plan.retirementAge}`
      : `Estimated ${per.adjective} income in retirement`,
    value: plan ? per.estimateOrNil(retirementHeadlineIncome(plan).middle) : null,
    subline: heroSubline(plan, isTypedTarget, per),
    explain: `Built from the accounts that count towards retirement, ${plan?.finalSalaryPensions.some((pension) => pension.insidePlan) ? "your final salary or career average pensions, " : ""}your State Pension details, ${refusal ? "before tax" : "after income tax"} and before housing costs, in today's prices, ${growthWords(caseLabels)}.`,
    emptyPrompt,
    emptyAction,
  };
};

/**
 * Each spending change inside the plan with the estimate and target from its age, then what the
 * changes do to the estimate, or why one is not used. Empty for a plan with none.
 */
function spendingLines(
  plan: RetirementPlanResult,
  { plan: savedPlan, countSpendingSteps }: BuildRetirementPlanInputArgs,
  growthCase: RetirementGrowthCase,
  per: PeriodFigures,
): Array<string> {
  const steps = countSpendingSteps === true ? (savedPlan?.spendingSteps ?? []) : [];
  if (steps.length === 0) {
    return [];
  }
  if (!plan.targetYearlyIncome) {
    return [
      `Your spending changes are not used, because there is no yearly target above ${rulePounds(0)}.`,
    ];
  }
  const lines = plan.spendingSteps.flatMap(({ fromAge, yearlyAmount }) => {
    const year = plan.yearlySchedule.find((r) => r.age === fromAge);
    if (!year) {
      return [];
    }
    const income = (year.yearlyIncomeAfterTax ?? year.grossYearlyIncome)[growthCase];
    return [
      `At age ${fromAge}: estimate ${per.estimateOrNil(income)} ${per.each}. Your target from age ${fromAge}: ${per.whole(yearlyAmount)} ${per.each}. Difference at age ${fromAge}: ${per.difference(income, yearlyAmount)}.`,
    ];
  });
  // Of the changes at or before the retirement age only the latest counts.
  const atStart = steps.filter((step) => step.fromAge <= plan.retirementAge).at(-1);
  if (atStart) {
    lines.push(`Your spending from age ${atStart.fromAge} applies from the start of this plan.`);
  }
  for (const step of steps.filter((s) => s.fromAge >= plan.planToAge)) {
    lines.push(
      `Your spending from age ${step.fromAge} is not used, because this plan ends at age ${plan.planToAge}.`,
    );
  }
  if (plan.incomeFollowsSpending && plan.projectedPotAtRetirementGbp.higher > 0) {
    lines.push(spendingChangesNote(plan));
  }
  return lines;
}

const spendingChangesNote = (plan: RetirementPlanResult) =>
  plan.finalSalaryPensions.some((pension) => pension.insidePlan)
    ? "Your spending changes with age. This estimate takes money from your savings and pension accounts in line with it, over the years each one is used. The State Pension and your final salary or career average pensions do not change with your spending."
    : "Your spending changes with age. This estimate takes money from your savings and pensions in line with it, over the years each one is used. The State Pension does not change with your spending.";

/**
 * Whether the target in use is a figure the person typed. A change in spending from the retirement
 * age or earlier takes the target's place, also when the target is built from budget lines.
 */
const targetIsTyped = (
  plan: RetirementPlanResult | null,
  { plan: savedPlan, countSpendingSteps }: BuildRetirementPlanInputArgs,
): boolean =>
  savedPlan?.target?.kind === "typed" ||
  (countSpendingSteps === true &&
    plan !== null &&
    (savedPlan?.spendingSteps ?? []).some((step) => step.fromAge <= plan.retirementAge));

/** The page's saved figures, from saved data only: no what-if input reaches them. */
export function selectRetirementPage({
  planArgs,
  accountDetails,
  formatPounds,
  period = "year",
}: RetirementPageInput): RetirementPage {
  const per = periodFigures(period, formatPounds);
  const savedPlan = planArgs.plan;
  const saved = computeRetirementPlan(planArgs);
  const plan = saved.plan;
  const growthRates = plan?.assumptions.growthRates ??
    savedPlan?.growthRates ?? { ...DEFAULT_RETIREMENT_GROWTH_CASES };
  const inflationRate =
    plan?.assumptions.inflationRate ??
    savedPlan?.inflationRate ??
    DEFAULT_RETIREMENT_INFLATION_RATE;
  const caseLabels = {
    lower: `${retirementRatePercent(growthRates.lower)} a year`,
    middle: `${retirementRatePercent(growthRates.middle)} a year`,
    higher: `${retirementRatePercent(growthRates.higher)} a year`,
  };
  const refusal = plan?.tax.refusal ?? null;

  const counted = saved.built.accounts.filter((a) => doesAccountCountTowardsRetirement(a));
  const latestCounted = selectRetirementCountedSeries(counted, toSnapshotRows(accountDetails)).at(
    -1,
  );

  // Null when salary payments go into a final salary pension: they build no pot to try changes on.
  const workplace = workplacePensionForPots(planArgs);
  const savedEmployeePercent = workplace?.employeePercent ?? 0;
  const currentAge = saved.built.currentAge ?? 0;
  const savedRetirementAge = plan?.retirementAge ?? currentAge;

  return {
    saved,
    growthRates,
    inflationRate,
    caseLabels,
    subtitle: refusal
      ? "Estimates in today's prices, before tax."
      : "Estimates in today's prices, after income tax.",
    period,
    hero: heroOf(saved, caseLabels, targetIsTyped(plan, planArgs), per),
    periodNote: plan && period === "month" ? MONTH_NOTE : null,
    pensionAccessLine: plan ? pensionAccessLine(plan, per) : null,
    lifetimeIsaLine: plan ? lifetimeIsaLine(plan, per) : null,
    lifetimeIsaAccountNote: saved.built.accounts.some(
      (a) => isLifetimeIsa(a) && isPlanListedAccount(a),
    )
      ? LIFETIME_ISA_ACCOUNT_NOTE
      : null,
    finalSalaryLines: plan ? finalSalaryLines(plan, "middle", per) : [],
    finalSalaryAccountNote:
      countedFinalSalaryPensions(planArgs).length > 0 && saved.built.countableAccounts.length > 0
        ? FINAL_SALARY_ACCOUNT_NOTE
        : null,
    spendingLines: plan ? spendingLines(plan, planArgs, "middle", per) : [],
    refusalLine: refusal ? `${refusal.notice} ${BEFORE_TAX_LINE}` : null,
    strip: plan ? stripCards(plan, caseLabels, Boolean(savedPlan?.statePensionAge), per) : null,
    countedLine: latestCounted
      ? `${formatMonthKey(latestCounted.month)}: ${retirementWholePounds(latestCounted.totalCountedGbp)}${latestCounted.hasCarriedForward ? " (includes balances carried forward)" : ""}`
      : null,
    workplace,
    salaryPaysFinalSalary: countedFinalSalaryPensions(planArgs).some((p) => p.paidFromSalary),
    savedEmployeePercent,
    currentAge,
    savedRetirementAge,
    savedPlanToAge: plan?.planToAge ?? savedRetirementAge + 1,
    scenarioSeed: {
      retirementAge: plan?.retirementAge ?? 0,
      planToAge: plan?.planToAge ?? 0,
      extraMonthly: 0,
      employeePercent: savedEmployeePercent,
      useQualifyingEarnings: workplace?.useQualifyingEarnings === true,
      growthCase: "middle",
      // The saved figures take 25% of each withdrawal tax-free; a lump sum is a what-if only.
      withdrawalMethod: "ufpls",
      lowerPayFromAge: null,
      lowerPayYearly: null,
    },
    accounts: saved.built.countableAccounts.map((account) => ({
      id: account.id,
      label: account.name || account.type,
      hint: `${account.type}, ${retirementWholePounds(account.balanceGbp)}`,
    })),
    // The same lines the plan counts (`retirementBudgetLines`): a debt line linked to a loan shows
    // the loan's payment, never its stored £0, and a linked line that is Not set is not listed.
    budgetLines: retirementBudgetLines(
      planArgs.budgetEntries ?? [],
      planArgs.accounts,
      retirementLineTiming(planArgs.now, currentAge, savedRetirementAge),
    ).map((line) => ({
      line,
      amountText: `${retirementWholePounds(applyBudgetEntryShare(line.amount, line))} / ${line.frequency}${line.ownership === "joint" ? `, your ${resolveBudgetEntrySharePercent(line)}% share` : ""}`,
    })),
  };
}

// ---------------------------------------------------------------------------------------------
// The what-if

/** An input's range. */
export interface RetirementInputBounds {
  min: number;
  max: number;
  step: number;
}

export interface RetirementScenarioRow {
  label: string;
  value: string;
}

export interface RetirementCaseRow {
  growthCase: RetirementGrowthCase;
  label: string;
  incomeGbp: number;
  potGbp: number;
  income: string;
  pot: string;
}

/** One year of the year-by-year table, with the numbers it sorts on and the words it shows. */
export interface RetirementYearRow {
  age: number;
  beforeTaxGbp: number;
  /** 0 when income tax is refused (the column is then not shown). */
  taxGbp: number;
  afterTaxGbp: number;
  housingGbp: number;
  afterHousingGbp: number;
  beforeTax: string;
  tax: string;
  afterTax: string;
  housing: string;
  afterHousing: string;
}

export interface RetirementDrawer {
  /** "Growth band: ..." (ends "after income tax." or "before tax."). */
  growthBandLine: string;
  incomeTaxNotes: Array<string>;
  /** The usual minimum age for taking a pension, and the age this estimate uses. */
  pensionAccessNotes: Array<string>;
  /** What is counted as paid into a Lifetime ISA, and the rules used; empty without one. */
  lifetimeIsaNotes: Array<string>;
  /** How final salary pensions are counted, and what is left out; empty without one. */
  finalSalaryNotes: Array<string>;
  statePensionLine: string;
  /** The workplace pension sentence, with the National Insurance one when it applies. */
  workplaceLine: string | null;
  workplaceLinkLabel: string | null;
  caseIncomeHeading: string;
  caseRows: Array<RetirementCaseRow>;
  /** Said when the page shows months: the figures by case and by age stay yearly. */
  wholeYearNote: string | null;
  /** False when income tax is refused: before-tax columns only. */
  taxed: boolean;
  yearRows: Array<RetirementYearRow>;
}

export interface RetirementScenarioInput {
  page: RetirementPage;
  planArgs: BuildRetirementPlanInputArgs;
  values: RetirementScenarioValues;
  /** True once any what-if input differs from the seed. */
  isModified: boolean;
  /** True once the contribution input has been changed. */
  contributionEdited: boolean;
  /** "Lower pay before retirement" (`retirementLowerPay`, a dark area): off when left out. */
  offersLowerPay?: boolean;
  /** For the annual allowance's tax year. */
  now: Date;
  formatPounds: PoundsFormatter;
}

/** "Lower pay before retirement" in the what-if. */
export interface RetirementLowerPayView {
  /** False without workplace contributions to lower, or with no year left before retirement. */
  offered: boolean;
  /** True when no saved salary and rates give a workplace contribution to work from. */
  needsWorkplace: boolean;
  /** A typed figure the what-if cannot take. While one shows, no result does. */
  errors: { lowerPayFromAge?: string; lowerPayYearly?: string };
  /** What the lower pay changes and what it leaves alone; empty while it is not in use. */
  notes: Array<string>;
}

export interface RetirementScenario {
  computed: RetirementComputed | null;
  result: RetirementPlanResult | null;
  retirementAge: number;
  /** Never below the retirement age plus one. */
  planToAge: number;
  basis: string;
  summary: string;
  bounds: {
    retirementAge: RetirementInputBounds;
    planToAge: RetirementInputBounds;
    contribution: RetirementInputBounds;
    extraMonthly: RetirementInputBounds;
  };
  contributionDigits: number;
  contributionHelper: string | undefined;
  qualifyingEarningsTip: string;
  resultLabel: string;
  resultFigure: string | undefined;
  /** The result's note: the target, tax, lump sum, change and allowance sentences in order. */
  note: string;
  row: RetirementScenarioRow | undefined;
  /** The income once pensions join, when that is after the retirement age. */
  pensionRow: RetirementScenarioRow | undefined;
  /** As the page's `spendingLines`, for the what-if's plan and growth case. */
  spendingLines: Array<string>;
  /** As the page's `finalSalaryLines`, for the what-if's plan and growth case. */
  finalSalaryLines: Array<string>;
  /** The chart is drawn from three years to retirement: fewer points make no useful chart. */
  showChart: boolean;
  drawer: RetirementDrawer | null;
  lowerPay: RetirementLowerPayView;
}

/** The what-if's ceilings and steps (web's sliders). */
// £5,000 a month is £60,000 a year, the standard pension annual allowance (the engine applies
// no allowance itself; this is only how far the what-if reaches).
export const RETIREMENT_EXTRA_MONTHLY_MAX = 5000;
const RETIREMENT_AGE_CEILING = 80;
const PLAN_TO_AGE_CEILING = 105;

/**
 * The workplace pension line under the assumptions: the chosen rates, or, for a rate that is not
 * set (owner decision 3), that it is not set and its contribution is not included. Never a
 * stand-in rate.
 */
export function workplaceNote(workplace: WorkplacePensionInput): string {
  const notSet = workplace.notSet ?? [];
  const ownSet = !notSet.includes("pensionPercent");
  const employerSet = !notSet.includes("pensionEmployerPercent");
  const salary = retirementWholePounds(workplace.annualSalary);
  if (ownSet && employerSet) {
    return `Workplace pension: ${percentPoints(workplace.employeePercent)} from you and ${percentPoints(workplace.employerPercent)} from your employer, of your saved salary of ${salary}, from your pension details.`;
  }
  if (!ownSet && !employerSet) {
    return "Workplace pension: your contribution and your employer's are not set, so they are not included.";
  }
  return ownSet
    ? `Workplace pension: your employer's contribution is not set, so it is not included. ${percentPoints(workplace.employeePercent)} from you, of your saved salary of ${salary}, is included.`
    : `Workplace pension: your contribution is not set, so it is not included. ${percentPoints(workplace.employerPercent)} from your employer, of your saved salary of ${salary}, is included.`;
}

/**
 * The income tax lines under the assumptions (E33 S6 decisions D2 to D5): one tax year for every
 * year, the region (saved or assumed, the same line for everyone without one), how tax-free cash
 * is taken, and what is not taxed. The same words whichever method gives more (R1).
 */
export function incomeTaxNotes(
  tax: RetirementPlanResult["tax"],
  /** The age the tax-free lump sum is taken when that is after the retirement age, or "never". */
  laterLumpSumAge: number | "never" | null = null,
  /** True when withdrawals follow spending that changes with age. */
  followsSpending = false,
): Array<string> {
  if (tax.refusal) {
    return [`${tax.refusal.notice} ${BEFORE_TAX_LINE}`, UNTAXED_LINE];
  }
  const region =
    tax.region === "SCOTLAND"
      ? "Scottish income tax bands are used, from your saved tax region."
      : tax.regionAssumed
        ? "No tax region is saved, so England, Wales and Northern Ireland bands are used."
        : "England, Wales and Northern Ireland bands are used, from your saved tax region.";
  const allowance = retirementWholePounds(tax.lumpSumAllowanceGbp);
  const method =
    tax.withdrawalMethod === "lumpSum"
      ? `This illustration takes a tax-free lump sum at ${laterLumpSumAge === null ? "retirement" : `age ${laterLumpSumAge}`}: 25% of your pensions, up to the lump sum allowance of ${allowance}. The rest is ${followsSpending ? "taken in line with your spending" : "taken evenly"} and taxed.`
      : `25% of each pension withdrawal is tax-free until the lump sum allowance of ${allowance} is reached. The rest is taxed.`;
  return [
    `Income tax on pension withdrawals and the State Pension uses the ${taxYearInSentence(tax.taxYear)} tax year's allowances and bands for every year, in today's prices. ${region}`,
    // A plan that ends before pensions join takes no lump sum, so nothing is said about one.
    ...(tax.withdrawalMethod === "lumpSum" && laterLumpSumAge === "never" ? [] : [method]),
    UNTAXED_LINE,
  ];
}

const drawerOf = (
  plan: RetirementPlanResult,
  page: RetirementPage,
  workplace: WorkplacePensionInput | null,
  growthCase: RetirementGrowthCase,
  birthYear: number | null | undefined,
  lowerPay: RetirementLowerPay | null,
  formatPounds: PoundsFormatter,
): RetirementDrawer => {
  const { growthRates, inflationRate } = page;
  const taxed = plan.tax.refusal === null;
  const headline = retirementHeadlineIncome(plan);
  const sp = plan.statePension;
  return {
    growthBandLine: `Growth band: ${retirementRatePercent(growthRates.lower)}, ${retirementRatePercent(growthRates.middle)} and ${retirementRatePercent(growthRates.higher)} a year before inflation, with ${retirementRatePercent(inflationRate)} inflation. These are a reference for three cases, not a prediction. Figures are in today's prices, ${plan.tax.refusal ? "before tax" : "after income tax"}.`,
    incomeTaxNotes: incomeTaxNotes(
      plan.tax,
      pensionsJoinLater(plan)
        ? plan.pensionAccess.insidePlan
          ? plan.pensionAccess.startAge
          : "never"
        : null,
      plan.incomeFollowsSpending,
    ),
    pensionAccessNotes: pensionAccessNotes(plan.pensionAccess.minimumAge, birthYear),
    lifetimeIsaNotes: lifetimeIsaNotes(plan),
    finalSalaryNotes: finalSalaryNotes(plan),
    statePensionLine: sp
      ? `State Pension: ${retirementWholePounds(sp.annualAmountGbp)} a year from age ${sp.statePensionAge}, at ${sp.taxYear} rates.`
      : "State Pension is not included yet. Add your State Pension age and a forecast or qualifying years to include it.",
    workplaceLine: workplace
      ? `${workplaceNote(workplace)}${workplace.isSalarySacrifice && workplace.passEmployerNi ? " Through salary sacrifice, your employer also adds the National Insurance it saves." : ""}${lowerPay ? ` In this illustration, pay is ${retirementWholePounds(lowerPay.annualSalary)} a year from age ${lowerPay.fromAge}.` : ""}`
      : null,
    workplaceLinkLabel: workplace
      ? (workplace.notSet ?? []).length > 0
        ? "Add your rates on the Pension page"
        : "Change them on the Pension page"
      : null,
    // When something joins after the retirement age, the heading says which year the income is for.
    caseIncomeHeading: `${plan.tax.refusal ? "Yearly income before tax" : "Yearly income after tax"}${incomeVariesByYear(plan) || pensionsJoinLater(plan) || lifetimeIsaJoiningLater(plan) || plan.finalSalaryPensions.some((pension) => pension.insidePlan && pension.countedFromAge > plan.retirementAge) ? ` ${fromOrAt(plan)} age ${plan.retirementAge}` : ""}`,
    caseRows: RETIREMENT_GROWTH_CASES.map((c) => ({
      growthCase: c,
      label: page.caseLabels[c],
      incomeGbp: headline[c],
      potGbp: plan.projectedPotAtRetirementGbp[c],
      income: formatEstimateOrNil(headline[c], formatPounds),
      pot: formatEstimate(plan.projectedPotAtRetirementGbp[c], formatPounds),
    })),
    wholeYearNote:
      page.period === "month"
        ? "The figures by growth case and by age are for a whole year."
        : null,
    taxed,
    yearRows: plan.yearlySchedule.map((r) => {
      const tax = r.incomeTaxYearly?.[growthCase] ?? 0;
      const afterTax = r.yearlyIncomeAfterTax?.[growthCase] ?? 0;
      const afterHousing = (r.yearlyIncomeAfterTaxAndHousing ?? r.yearlyIncomeAfterHousing)[
        growthCase
      ];
      return {
        age: r.age,
        beforeTaxGbp: r.grossYearlyIncome[growthCase],
        taxGbp: tax,
        afterTaxGbp: afterTax,
        housingGbp: r.housingCostYearlyGbp,
        afterHousingGbp: afterHousing,
        beforeTax: formatEstimateOrNil(r.grossYearlyIncome[growthCase], formatPounds),
        tax: formatEstimateOrNil(tax, formatPounds),
        afterTax: formatEstimateOrNil(afterTax, formatPounds),
        housing: formatEstimateOrNil(r.housingCostYearlyGbp, formatPounds),
        afterHousing: formatEstimate(afterHousing, formatPounds),
      };
    }),
  };
};

const noteOf = (
  result: RetirementPlanResult | null,
  page: RetirementPage,
  values: RetirementScenarioValues,
  isModified: boolean,
  now: Date,
  lowerPay: RetirementLowerPay | null,
  formatPounds: PoundsFormatter,
  per: PeriodFigures,
): string => {
  const growthCase = values.growthCase;
  const savedResult = page.saved.plan;
  // After income tax, or before tax when income tax is refused (the notice says so).
  const taxed = result?.tax.refusal === null;
  const income = result ? retirementHeadlineIncome(result)[growthCase] : null;
  const tax = result?.estimatedIncomeTaxYearlyGbp?.[growthCase] ?? null;
  const lumpSum = result?.tax.taxFreeLumpSumGbp?.[growthCase] ?? null;
  // Against the saved plan in the same growth case, so only the moved inputs count; hidden while
  // nothing but the case has changed, and when it rounds to £0.
  const rawChange =
    isModified && income !== null && savedResult
      ? income - retirementHeadlineIncome(savedResult)[growthCase]
      : null;
  const change = rawChange !== null && Math.round(rawChange) !== 0 ? rawChange : null;
  // With a gap before pensions join, extra pension money changes only the income from that age.
  const joins = result !== null && pensionsJoinInsidePlan(result);
  const startAge = result?.pensionAccess.startAge ?? null;
  const withPensions = joins ? incomeWithPensions(result) : null;
  const savedWithPensions =
    savedResult?.pensionAccess.startAge === startAge ? incomeWithPensions(savedResult) : null;
  const rawLaterChange =
    isModified && withPensions && savedWithPensions
      ? withPensions[growthCase] - savedWithPensions[growthCase]
      : 0;
  const laterChange = Math.round(rawLaterChange) !== 0 ? rawLaterChange : null;
  const laterTax = joins
    ? (result.yearlySchedule.find((r) => r.age === startAge)?.incomeTaxYearly?.[growthCase] ?? null)
    : null;
  const annualAllowance = getUkTaxYearRules(
    resolveUkTaxYear(undefined, now),
  ).pensionAnnualAllowance;
  const paidInYearly = result?.pensionPaidInYearlyGbp ?? 0;
  const aboveAllowance = result !== null && paidInYearly > annualAllowance;
  const parts = [
    income !== null && result?.targetYearlyIncome != null
      ? `Your target: ${per.targetAmount(result.targetYearlyIncome)}. Difference: ${per.difference(income, result.targetYearlyIncome)}.`
      : "Add your own yearly target in your plan details to compare.",
  ];
  const accessSentence = result ? pensionAccessSentence(result) : null;
  const laterDifference =
    (taxed
      ? result?.differenceFromPensionAccessAgeYearlyAfterTax
      : result?.differenceFromPensionAccessAgeYearly
    )?.[growthCase] ?? null;
  if (result && accessSentence !== null) {
    const laterIncome = incomeWithPensions(result)?.[growthCase] ?? null;
    if (laterDifference !== null && laterIncome !== null) {
      // The target in use at that age: a change in spending can have replaced the first one.
      const laterTarget = Math.round((laterIncome - laterDifference) * 100) / 100;
      parts.push(
        ` Difference ${fromOrAt(result)} age ${result.pensionAccess.startAge}: ${per.difference(laterIncome, laterTarget)}.`,
      );
    }
    // The row above the note holds the figure from that age, so the note only says why.
    const kind = result.finalSalaryPensions.length > 0 ? "Pension accounts" : "Pensions";
    parts.push(joins ? ` ${kind} are counted from age ${startAge}.` : ` ${accessSentence}`);
  }
  const isa = result ? lifetimeIsaJoiningLater(result) : null;
  if (isa !== null) {
    parts.push(
      isa.insidePlan
        ? ` Lifetime ISA counted from age ${isa.startAge}: estimate ${per.estimateOrNil(isa.yearlyIncomeGbp)} ${per.each}${incomeVariesByYear(result) ? ` at age ${isa.startAge}` : ""}.`
        : ` This plan ends by age ${isa.startAge}, so no Lifetime ISA income is included.`,
    );
  }
  if (tax !== null && result !== null) {
    const firstTax = `${per.estimateOrNil(tax)} ${per.each}`;
    parts.push(
      laterTax === null
        ? ` Estimated income tax: ${firstTax}${incomeVariesByYear(result) ? ` at age ${result.retirementAge}` : ""}.`
        : ` Estimated income tax: ${firstTax} at age ${result.retirementAge} and ${per.estimateOrNil(laterTax)} ${per.each} at age ${startAge}.`,
    );
  }
  if (lumpSum !== null && result !== null && (joins || !pensionsJoinLater(result))) {
    parts.push(
      ` Tax-free lump sum at age ${joins ? startAge : result.retirementAge}: ${formatEstimateOrNil(lumpSum, formatPounds)}.`,
    );
  }
  if (change !== null) {
    parts.push(` Change from your saved plan: ${per.signed(change)} ${per.each}.`);
  }
  if (laterChange !== null) {
    parts.push(
      ` Change from your saved plan ${fromOrAt(result)} age ${startAge}: ${per.signed(laterChange)} ${per.each}.`,
    );
  }
  if (aboveAllowance) {
    parts.push(
      ` In this illustration ${formatPounds(paidInYearly)} a year is paid into pensions${lowerPay && lowerPay.fromAge > page.currentAge ? ` until age ${lowerPay.fromAge}` : ""}. The standard annual allowance is ${formatPounds(annualAllowance)}.`,
    );
  }
  return parts.join("");
};

/** The lower pay fields: whether they are offered, what is wrong in them, and what they change. */
const lowerPayOf = (
  page: RetirementPage,
  values: RetirementScenarioValues,
): RetirementLowerPayView & { applied: RetirementLowerPay | null } => {
  const { workplace, currentAge } = page;
  const { retirementAge, lowerPayFromAge: fromAge, lowerPayYearly: pay } = values;
  // The saved rates count too, so the fields stay while the contribution is tried at 0%.
  const hasRates =
    workplace !== null &&
    Math.max(workplace.employerPercent, page.savedEmployeePercent, values.employeePercent) > 0;
  const view = {
    offered: hasRates && retirementAge > currentAge,
    // Payments into a final salary pension build no pot, so adding rates would change nothing.
    needsWorkplace: !hasRates && !page.salaryPaysFinalSalary,
    errors: {},
    notes: [],
    applied: null,
  };
  if (!view.offered || workplace === null || fromAge === null || pay === null) {
    return view;
  }
  const errors: RetirementLowerPayView["errors"] = {};
  const lastAge = retirementAge - 1;
  if (!(Number.isInteger(fromAge) && fromAge >= currentAge && fromAge <= lastAge)) {
    errors.lowerPayFromAge =
      currentAge === lastAge
        ? `Enter age ${currentAge}, the last year before retirement.`
        : `Enter an age from ${currentAge} to ${lastAge}.`;
  }
  // The message shows whole pounds, so a salary with pence takes the pound it is shown as.
  const salary = workplace.annualSalary;
  if (!(pay >= 0 && pay <= Math.max(salary, Math.round(salary)))) {
    errors.lowerPayYearly = `Enter an amount from ${rulePounds(0)} to your saved salary of ${retirementWholePounds(salary)}.`;
  }
  if (Object.keys(errors).length > 0) {
    return { ...view, errors };
  }
  const { monthlyTotal } = calculateWorkplacePensionContributions({
    ...workplace,
    annualSalary: pay,
    employeePercent: values.employeePercent,
    useQualifyingEarnings: values.useQualifyingEarnings,
  });
  return {
    ...view,
    notes: [
      monthlyTotal > 0
        ? `Workplace pension contributions are worked out on the lower pay from age ${fromAge}, at the same rates. This assumes you stay in your workplace pension and your employer keeps paying in.`
        : `No workplace pension contributions are counted from age ${fromAge}.`,
      "Monthly amounts saved on your accounts stay as they are.",
      "Your State Pension figure is not changed here. It depends on the National Insurance record you build up. You can check your forecast on GOV.UK.",
    ],
    applied: { fromAge, annualSalary: pay },
  };
};

/** The view while the area is off: nothing offered, and nothing typed earlier counts. */
const NO_LOWER_PAY: ReturnType<typeof lowerPayOf> = {
  offered: false,
  needsWorkplace: false,
  errors: {},
  notes: [],
  applied: null,
};

/**
 * The what-if: the saved plan with the zone's inputs over it. It never writes to saved data, and
 * no hero or strip figure reads it. With a saved salary the contribution is a percentage of pay;
 * without one, extra pounds a month.
 */
export function selectRetirementScenario({
  page,
  planArgs,
  values,
  isModified,
  contributionEdited,
  offersLowerPay = false,
  now,
  formatPounds,
}: RetirementScenarioInput): RetirementScenario {
  const per = periodFigures(page.period, formatPounds);
  const workplace = page.workplace;
  const retirementAge = values.retirementAge;
  const planToAge = Math.max(retirementAge + 1, values.planToAge);
  const { applied: lowerPay, ...lowerPayView } = offersLowerPay
    ? lowerPayOf(page, values)
    : NO_LOWER_PAY;
  let computed: RetirementComputed | null = null;
  if (page.saved.plan && Object.keys(lowerPayView.errors).length === 0) {
    const overrides: RetirementInputOverrides = {
      retirementAge,
      planToAge,
      ...(workplace
        ? {
            employeePercent: values.employeePercent,
            useQualifyingEarnings: values.useQualifyingEarnings,
          }
        : { additionalMonthlyPensionContributionGbp: values.extraMonthly }),
      withdrawalMethod: values.withdrawalMethod,
      lowerPay,
    };
    computed = computeRetirementPlan({ ...planArgs, overrides });
  }
  const result = computed?.plan ?? null;
  const income = result ? retirementHeadlineIncome(result)[values.growthCase] : null;
  const fromSpa = result?.estimatedYearlyIncomeBeforeStatePensionAgeGbp
    ? result.tax.refusal === null
      ? result.estimatedYearlyIncomeFromStatePensionAgeAfterTaxGbp
      : result.estimatedYearlyIncomeFromStatePensionAgeGbp
    : null;
  const withPensions = result && pensionsJoinLater(result) ? incomeWithPensions(result) : null;
  const spaForRow = result?.statePension?.statePensionAge ?? null;
  const { savedRetirementAge, savedPlanToAge } = page;

  return {
    computed,
    result,
    retirementAge,
    planToAge,
    basis: `Starting from your saved plan: retiring at ${savedRetirementAge}, money lasting until age ${savedPlanToAge}.`,
    summary: isModified
      ? `Your illustration: retiring at ${retirementAge}, money lasting until age ${planToAge}.`
      : `Starting from your saved plan: retiring at ${savedRetirementAge}, money lasting until age ${savedPlanToAge}.`,
    bounds: {
      retirementAge: {
        min: page.currentAge,
        max: Math.max(RETIREMENT_AGE_CEILING, savedRetirementAge),
        step: 1,
      },
      planToAge: {
        min: retirementAge + 1,
        max: Math.max(PLAN_TO_AGE_CEILING, savedPlanToAge),
        step: 1,
      },
      contribution: {
        min: 0,
        max: Math.max(MAX_CONTRIBUTION_PERCENT, page.savedEmployeePercent),
        step: 0.5,
      },
      extraMonthly: { min: 0, max: RETIREMENT_EXTRA_MONTHLY_MAX, step: 50 },
    },
    contributionDigits: contributionPercentDigits(values.employeePercent),
    // The pounds follow the basis chosen: whole salary or pay that counts.
    contributionHelper: workplace
      ? contributionSliderHelper(
          contributionMonthlyFromPercent(values.employeePercent, {
            annualSalary: workplace.annualSalary,
            useQualifyingEarnings: values.useQualifyingEarnings,
          }),
          contributionEdited,
          retirementWholePounds,
        )
      : undefined,
    qualifyingEarningsTip: `Counts only pay between ${retirementWholePounds(UK_QUALIFYING_EARNINGS_LOWER)} and ${retirementWholePounds(UK_QUALIFYING_EARNINGS_UPPER)} a year.`,
    resultLabel: `Estimated ${per.adjective} income ${fromOrAt(result)} age ${result?.retirementAge ?? retirementAge}`,
    resultFigure: income === null ? undefined : per.estimateOrNil(income),
    note: noteOf(result, page, values, isModified, now, lowerPay, formatPounds, per),
    row:
      fromSpa && spaForRow !== null
        ? {
            label: `${incomeVariesByYear(result) ? "At" : "From"} State Pension age (${spaForRow})`,
            value: `${per.estimate(fromSpa[values.growthCase])} ${per.each}`,
          }
        : undefined,
    pensionRow:
      result && withPensions
        ? {
            label: `${incomeVariesByYear(result) ? "At" : "From"} age ${result.pensionAccess.startAge}, with ${result.finalSalaryPensions.length > 0 ? "pension accounts" : "pensions"}`,
            value: `${per.estimate(withPensions[values.growthCase])} ${per.each}`,
          }
        : undefined,
    spendingLines: result ? spendingLines(result, planArgs, values.growthCase, per) : [],
    finalSalaryLines: result ? finalSalaryLines(result, values.growthCase, per) : [],
    showChart: result !== null && result.accumulation.length >= 3,
    drawer: result
      ? drawerOf(
          result,
          page,
          workplace,
          values.growthCase,
          planArgs.birthYear,
          lowerPay,
          formatPounds,
        )
      : null,
    lowerPay: lowerPayView,
  };
}

/**
 * Shown when a workplace pension rate is saved but no salary is (`workplaceSalaryNotSet`): the
 * contribution in pounds cannot be worked out, so the projection leaves it out and says so.
 */
export const WORKPLACE_SALARY_NOT_SET_TEXT =
  "Workplace pension: your salary is not set, so your contributions are not included.";

// ---------------------------------------------------------------------------------------------
// Pot each year

export const RETIREMENT_POT_CHART_COPY = {
  title: "Pot each year",
  paidIn: "Paid in",
  growth: "Growth",
  ageColumn: "Age",
  potColumn: "Estimated pot",
  caption: "Estimated pots by age, in today's prices",
} as const;

export interface PotChartRow {
  age: number;
  yearIndex: number;
  pot: number;
  paidIn: number;
  /** Pot minus paid in, never below £0 (a lower case can fall short of what was paid in). */
  growth: number;
}

/** One row per year for the chosen growth case: what was paid in and the growth on top. */
export const potChartRows = (
  points: ReadonlyArray<RetirementAccumulationPoint>,
  growthCase: RetirementGrowthCase,
): Array<PotChartRow> =>
  points.map((p) => {
    const pot = p.potGbp[growthCase];
    return {
      age: p.age,
      yearIndex: p.yearIndex,
      pot,
      paidIn: p.paidInGbp,
      growth: Math.max(0, pot - p.paidInGbp),
    };
  });

/** Today's row is a saved figure, exact; every later year is an estimate, rounded with "~". */
export const potChartYearFigure = (
  n: number,
  yearIndex: number,
  formatPounds: PoundsFormatter,
): string => (yearIndex === 0 ? formatPounds(Math.round(n)) : formatEstimate(n, formatPounds));

/** The one line under the chart's title, with one figure (P10.1). */
export const potChartSummary = (
  rows: ReadonlyArray<PotChartRow>,
  formatPounds: PoundsFormatter,
): string => {
  const last = rows.at(-1);
  return last
    ? `Reaches ${formatEstimate(last.pot, formatPounds)} at retirement, in today's prices.`
    : "Your estimated pots each year to retirement, in today's prices.";
};

// ---------------------------------------------------------------------------------------------
// The two rule drawers

/** "2027-04-06" as "6 April 2027". */
export const formatRuleDate = (iso: string): string =>
  ruleDateFormat().format(new Date(`${iso}T00:00:00Z`));

/** 1 -> "first", up to 12; the payment deadline is the sixth month. */
const ORDINALS = [
  "",
  "first",
  "second",
  "third",
  "fourth",
  "fifth",
  "sixth",
  "seventh",
  "eighth",
  "ninth",
  "tenth",
  "eleventh",
  "twelfth",
];

/** "£2,000,000" as "£2 million" when it is whole millions. */
function millions(amount: number): string {
  return amount % 1_000_000 === 0
    ? `${currencySymbol()}${amount / 1_000_000} million`
    : rulePounds(amount);
}

/** Every line of "What happens to unused pension savings", built from the engine's rules. */
export function unusedPensionSavingsLines(rules: UkPensionInheritanceRules) {
  const from = formatRuleDate(rules.appliesToDeathsFrom);
  const gbp = rulePounds;
  return {
    intro:
      "UK rules for pension savings left when someone dies. This is general information, the same for everyone, and does not use your figures.",
    notYetLaw: `These rules are proposed and not yet law. They may change before ${from}.`,
    notBefore: `These rules apply to deaths on or after ${from}. They do not apply before that date.`,
    inheritanceTax: [
      `From ${from}, most unused pension savings and pension death benefits count as part of a person's estate for inheritance tax.`,
      "An estate is everything a person owns when they die.",
      "Anything left to a spouse or civil partner, or to charity, is free of inheritance tax.",
      "Death in service benefits and scheme pensions paid to dependants are not counted.",
      "The people dealing with the estate report the pension and pay any tax. They can usually ask the pension scheme to pay its share.",
      `Inheritance tax is due by the end of the ${ORDINALS[rules.paymentDueMonthAfterDeath] ?? `${rules.paymentDueMonthAfterDeath}th`} month after the death.`,
    ],
    thresholds: [
      `Inheritance tax is usually charged at ${Math.round(rules.rate * 100)}% on the part of an estate above its tax-free thresholds.`,
      `The standard threshold is ${gbp(rules.nilRateBandGbp)}. A further ${gbp(rules.residenceNilRateBandGbp)} can apply when a home passes to children or grandchildren.`,
      `The further threshold reduces by ${currencySymbol()}1 for every ${currencySymbol()}${rules.residenceTaperDivisor} of estate above ${millions(rules.residenceTaperThresholdGbp)}.`,
      `Unused thresholds can pass to a surviving spouse or civil partner. These figures are fixed until ${formatRuleDate(rules.thresholdsFixedUntil)}.`,
    ],
    incomeTax: [
      `After a death before age ${rules.incomeTaxFreeBeforeAge}, the pension is usually free of income tax. Lump sums are tax-free up to the lump sum and death benefit allowance, ${gbp(rules.lumpSumAndDeathBenefitAllowanceGbp)} for most people.`,
      `After a death at ${rules.incomeTaxFreeBeforeAge} or over, the pension is taxed as income of the person who receives it.`,
      "Inheritance tax paid on the pension is taken off the amount taxed as income.",
    ],
    noEstimate:
      "Flump does not estimate inheritance tax. It does not hold details of a will, gifts or other belongings.",
    checked: `Rules checked on ${formatRuleDate(rules.checkedOn)}.`,
  };
}

/**
 * Which status line the unused pension savings drawer shows: "not yet law" while the rules are
 * proposed, "not before" once enacted until they apply (today in the UK), then none.
 */
export function unusedPensionSavingsNotice(
  rules: UkPensionInheritanceRules,
  todayIso: string,
): "notYetLaw" | "notBefore" | null {
  if (rules.status !== "enacted") {
    return "notYetLaw";
  }
  return arePensionInheritanceRulesInForce(todayIso, rules) ? null : "notBefore";
}

/** "2026/27" as "2026 to 2027". */
function taxYearWords(year: string): string {
  const [start, end] = year.split("/");
  return `${start} to ${start?.slice(0, 2)}${end}`;
}

/** The example payment for relief at source: £80 paid. */
const EXAMPLE_PAYMENT_GBP = 80;

/** Every line of "Pensions when you are self-employed", built from the engine's rules. */
export function selfEmployedPensionLines(rules: UkSelfEmployedPensionRules) {
  const gbp = rulePounds;
  const grossed = reliefAtSourceGross(EXAMPLE_PAYMENT_GBP, rules.taxYear);
  const minYears = getUkStatePensionRules(rules.taxYear).minQualifyingYears;
  const annualAllowance = getUkPensionAllowances(rules.taxYear).pensionAnnualAllowance;
  return {
    intro: `Shown because your employment type is self-employed. UK rules for the ${taxYearWords(rules.taxYear)} tax year.`,
    facts: [
      "There is no employer paying in and no automatic enrolment. A self-employed person can set up their own pension.",
      `In most personal pensions, the provider adds basic rate tax relief. A payment of ${gbp(EXAMPLE_PAYMENT_GBP)} becomes ${gbp(grossed)} in the pension.`,
      "Higher and additional rate relief is claimed through Self Assessment. Scottish income tax rates give different amounts.",
      `Tax relief covers contributions up to a year's UK earnings. Where earnings are lower, it covers up to ${gbp(rules.basicAmountGbp)} a year, including the relief.`,
      `Contributions above the annual allowance, ${gbp(annualAllowance)} for most people, can lead to a tax charge.`,
      "Pension contributions do not reduce Class 4 National Insurance.",
      `With profits of ${gbp(rules.class2SmallProfitsThresholdGbp)} or more, Class 2 National Insurance is treated as paid. That adds a qualifying year for the State Pension.`,
      `Below that, voluntary Class 2 contributions cost ${pencePoundsFormat().format(rules.class2VoluntaryWeeklyGbp)} a week. Any new State Pension takes at least ${minYears} qualifying years.`,
    ],
  };
}

// ---------------------------------------------------------------------------------------------
// "Your plan details": the form's seed, its checks and what a save sends

/** A whole number from typed text: null when empty, NaN when it is not a whole number. */
export function parseRetirementWhole(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === "") {
    return null;
  }
  const n = Number(trimmed);
  return Number.isInteger(n) ? n : Number.NaN;
}

/** Pounds from typed text ("£1,200"): null when empty, NaN when not a number of 0 or more. */
export function parseRetirementAmount(text: string): number | null {
  const trimmed = text.trim().replaceAll(/[\p{Sc},]/gu, "");
  if (trimmed === "") {
    return null;
  }
  const n = Number(trimmed);
  return Number.isFinite(n) && n >= 0 ? n : Number.NaN;
}

/** A percentage from typed text: null when empty. */
export function parseRetirementRate(text: string): number | null {
  const trimmed = text.trim();
  return trimmed === "" ? null : Number(trimmed);
}

const asText = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n));

export type RetirementTargetMode = "typed" | "budget";

/** The most spending changes a plan holds. */
export const RETIREMENT_SPENDING_STEPS_MAX = 3;

/** The ages a change can start at whatever the plan's own ages, as the API takes them. */
const SPENDING_STEP_AGES = { min: 19, max: 119 } as const;

/** One spending change as typed text; `key` tells the rows apart while they are edited. */
export interface RetirementSpendingStepForm {
  key: number;
  fromAge: string;
  yearlyAmount: string;
}

/** The rows with an empty one added, up to the most a plan holds. */
export const withSpendingStepAdded = (
  steps: ReadonlyArray<RetirementSpendingStepForm>,
): Array<RetirementSpendingStepForm> =>
  steps.length >= RETIREMENT_SPENDING_STEPS_MAX
    ? [...steps]
    : [
        ...steps,
        { key: Math.max(-1, ...steps.map((s) => s.key)) + 1, fromAge: "", yearlyAmount: "" },
      ];

/** The most final salary pensions a plan holds, and the ages one can be paid from. */
export const RETIREMENT_FINAL_SALARY_MAX = 3;
const FINAL_SALARY_AGES = { min: 50, max: 75 } as const;

/** One final salary pension as typed; `key` tells the rows apart while they are edited. */
export interface RetirementFinalSalaryForm {
  key: number;
  yearlyAmount: string;
  fromAge: string;
  /** What it does once it is paid; null until the person chooses, as schemes differ. */
  risesWithPrices: boolean | null;
  paidFromSalary: boolean;
}

/** The rows with an empty one added, up to the most a plan holds. */
export const withFinalSalaryAdded = (
  pensions: ReadonlyArray<RetirementFinalSalaryForm>,
): Array<RetirementFinalSalaryForm> =>
  pensions.length >= RETIREMENT_FINAL_SALARY_MAX
    ? [...pensions]
    : [
        ...pensions,
        {
          key: Math.max(-1, ...pensions.map((p) => p.key)) + 1,
          yearlyAmount: "",
          fromAge: "",
          risesWithPrices: null,
          paidFromSalary: false,
        },
      ];

/** The rows with one changed. Salary pays into one pension, so ticking one unticks the others. */
export const withFinalSalaryChanged = (
  pensions: ReadonlyArray<RetirementFinalSalaryForm>,
  key: number,
  change: Partial<RetirementFinalSalaryForm>,
): Array<RetirementFinalSalaryForm> =>
  pensions.map((pension) => {
    if (pension.key === key) {
      return { ...pension, ...change };
    }
    return change.paidFromSalary === true ? { ...pension, paidFromSalary: false } : pension;
  });

/** The form's fields as typed text, with the target and the accounts left out. */
export interface RetirementPlanForm {
  retirementAge: string;
  planToAge: string;
  statePensionAge: string;
  qualifyingYears: string;
  forecast: string;
  targetMode: RetirementTargetMode;
  typedTarget: string;
  /** Each budget line's setting by its id; a line not here continues. */
  lineStatuses: Record<string, BudgetLineRetirementStatus>;
  /** Growth rates and inflation as percentages ("5" is 5%). */
  lower: string;
  middle: string;
  higher: string;
  inflation: string;
  excludedAccountIds: Array<string>;
  spendingSteps: Array<RetirementSpendingStepForm>;
  finalSalaryPensions: Array<RetirementFinalSalaryForm>;
}

/** The form as the saved plan fills it: rates times 100, a budget line with no status continues. */
export function retirementPlanFormSeed(
  savedPlan: RetirementSavedPlanInput | null | undefined,
): RetirementPlanForm {
  const lineStatuses: Record<string, BudgetLineRetirementStatus> = {};
  if (savedPlan?.target?.kind === "budget") {
    for (const item of savedPlan.target.lineSettings) {
      lineStatuses[item.budgetEntryId] = item.status ?? "continues";
    }
  }
  const rates = savedPlan?.growthRates ?? DEFAULT_RETIREMENT_GROWTH_CASES;
  return {
    retirementAge: asText(savedPlan?.retirementAge),
    planToAge: asText(savedPlan?.planToAge),
    statePensionAge: asText(savedPlan?.statePensionAge),
    qualifyingYears: asText(savedPlan?.statePensionQualifyingYears),
    forecast: asText(savedPlan?.statePensionAnnualForecastGbp),
    targetMode: savedPlan?.target?.kind ?? "typed",
    typedTarget: savedPlan?.target?.kind === "typed" ? String(savedPlan.target.yearlyAmount) : "",
    lineStatuses,
    lower: retirementRateText(rates.lower),
    middle: retirementRateText(rates.middle),
    higher: retirementRateText(rates.higher),
    inflation: retirementRateText(savedPlan?.inflationRate ?? DEFAULT_RETIREMENT_INFLATION_RATE),
    excludedAccountIds: [...(savedPlan?.excludedAccountIds ?? [])],
    spendingSteps: (savedPlan?.spendingSteps ?? []).map((step, key) => ({
      key,
      fromAge: String(step.fromAge),
      yearlyAmount: String(step.yearlyAmount),
    })),
    finalSalaryPensions: (savedPlan?.finalSalaryPensions ?? []).map((pension, key) => ({
      key,
      yearlyAmount: String(pension.yearlyAmount),
      fromAge: String(pension.fromAge),
      risesWithPrices: pension.risesWithPrices,
      paidFromSalary: pension.paidFromSalary,
    })),
  };
}

/** What a save sends (`PUT /retirement-plan`); rates as decimals. */
export interface RetirementPlanSaveBody {
  retirementAge: number | null;
  planToAge: number | null;
  statePensionAge: number | null;
  statePensionAnnualForecastGbp: number | null;
  statePensionQualifyingYears: number | null;
  growthRates: RetirementGrowthBand<number>;
  inflationRate: number;
  excludedAccountIds: Array<string>;
  /** Sent only where the area is on; left out, the server keeps what is saved. */
  spendingSteps?: Array<RetirementSpendingStep>;
  /** As above. */
  finalSalaryPensions?: Array<RetirementFinalSalaryPension>;
  target:
    | { kind: "typed"; yearlyAmount: number }
    | {
        kind: "budget";
        lineSettings: Array<{ budgetEntryId: string; status: BudgetLineRetirementStatus }>;
      }
    | null;
}

/** The row and field a check failed on, with the words for beside that field. */
export interface RetirementFormRowError {
  list: "spendingSteps" | "finalSalaryPensions";
  key: number;
  field: "fromAge" | "yearlyAmount" | "risesWithPrices";
  error: string;
}

/** A failed check, in words that stand alone; `row` where one row of the form is at fault. */
export interface RetirementFormFailure {
  ok: false;
  error: string;
  row?: RetirementFormRowError;
}

export type RetirementPlanSaveResult =
  | { ok: true; body: RetirementPlanSaveBody }
  | RetirementFormFailure;

/** "Change 2: enter a later age...": by Save, far from the row, so it names the one at fault. */
const rowFailure = (name: string, row: RetirementFormRowError): RetirementFormFailure => ({
  ok: false,
  error: `${name}: ${row.error.charAt(0).toLowerCase()}${row.error.slice(1)}`,
  row,
});

/** Each final salary pension's name, by its place in the form. */
export const retirementFinalSalaryName = (index: number): string => `Pension ${index + 1}`;

/** Each spending change's name, by its place in the form. */
export const retirementSpendingStepName = (index: number): string => `Change ${index + 1}`;

/**
 * The typed spending changes, or what is wrong with them: an empty row is left out, each age is
 * inside the plan and after the one before, and they need a target to change from.
 */
function spendingStepsOf(
  form: RetirementPlanForm,
  retirementAge: number | null,
  planToAge: number | null,
): { ok: true; steps: Array<RetirementSpendingStep> } | RetirementFormFailure {
  const steps: Array<RetirementSpendingStep> = [];
  for (const [index, row] of form.spendingSteps.entries()) {
    const failed = (field: RetirementFormRowError["field"], error: string) =>
      rowFailure(retirementSpendingStepName(index), {
        list: "spendingSteps",
        key: row.key,
        field,
        error,
      });
    const fromAge = parseRetirementWhole(row.fromAge);
    // To the penny, as the API takes it.
    const typed = parseRetirementAmount(row.yearlyAmount);
    const yearlyAmount = typed === null ? null : Math.round(typed * 100) / 100;
    if (fromAge === null && yearlyAmount === null) {
      continue;
    }
    if (fromAge === null || !(fromAge > 0)) {
      return failed("fromAge", "Enter the age this change starts from, as a whole number.");
    }
    if (yearlyAmount === null || !(yearlyAmount > 0)) {
      return failed("yearlyAmount", `Enter a yearly amount above ${rulePounds(0)}.`);
    }
    if (
      fromAge < SPENDING_STEP_AGES.min ||
      fromAge > SPENDING_STEP_AGES.max ||
      (retirementAge !== null && fromAge <= retirementAge) ||
      (planToAge !== null && fromAge >= planToAge)
    ) {
      return failed(
        "fromAge",
        "Enter an age after your retirement age and before the age your plan ends.",
      );
    }
    if (fromAge <= (steps.at(-1)?.fromAge ?? 0)) {
      return failed("fromAge", "Enter a later age than the change before it.");
    }
    steps.push({ fromAge, yearlyAmount });
  }
  const noTarget = form.targetMode === "typed" && !parseRetirementAmount(form.typedTarget);
  return steps.length > 0 && noTarget
    ? {
        ok: false,
        error: `Enter a yearly target above ${rulePounds(0)} to use spending that changes with age.`,
      }
    : { ok: true, steps };
}

/** The typed final salary pensions, or what is wrong with them: an untouched row is left out. */
function finalSalaryPensionsOf(
  form: RetirementPlanForm,
): { ok: true; pensions: Array<RetirementFinalSalaryPension> } | RetirementFormFailure {
  const pensions: Array<RetirementFinalSalaryPension> = [];
  for (const [index, row] of form.finalSalaryPensions.entries()) {
    const failed = (field: RetirementFormRowError["field"], error: string) =>
      rowFailure(retirementFinalSalaryName(index), {
        list: "finalSalaryPensions",
        key: row.key,
        field,
        error,
      });
    const fromAge = parseRetirementWhole(row.fromAge);
    // To the penny, as the API takes it.
    const typed = parseRetirementAmount(row.yearlyAmount);
    const yearlyAmount = typed === null ? null : Math.round(typed * 100) / 100;
    const { risesWithPrices, paidFromSalary } = row;
    if (fromAge === null && yearlyAmount === null && risesWithPrices === null && !paidFromSalary) {
      continue;
    }
    if (yearlyAmount === null || !(yearlyAmount > 0)) {
      return failed("yearlyAmount", `Enter a yearly amount above ${rulePounds(0)}.`);
    }
    if (
      fromAge === null ||
      !(fromAge >= FINAL_SALARY_AGES.min && fromAge <= FINAL_SALARY_AGES.max)
    ) {
      return failed(
        "fromAge",
        `Enter the age it is paid from, from ${FINAL_SALARY_AGES.min} to ${FINAL_SALARY_AGES.max}.`,
      );
    }
    if (risesWithPrices === null) {
      return failed("risesWithPrices", "Choose whether it goes up with prices once it is paid.");
    }
    pensions.push({ fromAge, yearlyAmount, risesWithPrices, paidFromSalary });
  }
  return { ok: true, pensions };
}

/**
 * The form's checks, in order, then the body: rates divided by 100, the typed target (none
 * when empty) or every listed budget line with its setting. Never names the housing override,
 * the cash savings rate or rent growth: the server keeps what is saved.
 */
export function retirementPlanSaveBody(
  form: RetirementPlanForm,
  budgetLines: ReadonlyArray<Pick<RetirementBudgetLine, "id">>,
  /** "Spending that changes with age" (`retirementSpendingByAge`, a dark area). */
  offersSpendingSteps = false,
  /** "Final salary or career average pensions" (`retirementFinalSalary`, a dark area). */
  offersFinalSalary = false,
): RetirementPlanSaveResult {
  const retirementAge = parseRetirementWhole(form.retirementAge);
  const planToAge = parseRetirementWhole(form.planToAge);
  const statePensionAge = parseRetirementWhole(form.statePensionAge);
  const qualifyingYears = parseRetirementWhole(form.qualifyingYears);
  const forecast = parseRetirementAmount(form.forecast);
  const typedTarget = parseRetirementAmount(form.typedTarget);
  const rates = [form.lower, form.middle, form.higher].map((t) => Number(t.trim()));
  const inflation = Number(form.inflation.trim());

  const wholeOk = [retirementAge, planToAge, statePensionAge, qualifyingYears].every(
    (n) => n === null || Number.isFinite(n),
  );
  if (!wholeOk) {
    return { ok: false, error: "Ages and qualifying years need to be whole numbers." };
  }
  if (Number.isNaN(forecast) || Number.isNaN(typedTarget)) {
    return { ok: false, error: `Amounts need to be numbers in ${currencyWords()}.` };
  }
  if (retirementAge !== null && planToAge !== null && planToAge <= retirementAge) {
    return {
      ok: false,
      error: "The age your money should last until needs to be later than the retirement age.",
    };
  }
  if (rates.some((r) => !(r >= 0 && r <= 100)) || !(inflation >= -20 && inflation <= 50)) {
    return { ok: false, error: "Growth rates go from 0% to 100% and inflation from -20% to 50%." };
  }
  const spending = offersSpendingSteps ? spendingStepsOf(form, retirementAge, planToAge) : null;
  if (spending?.ok === false) {
    return spending;
  }
  const finalSalary = offersFinalSalary ? finalSalaryPensionsOf(form) : null;
  if (finalSalary?.ok === false) {
    return finalSalary;
  }
  return {
    ok: true,
    body: {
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
      excludedAccountIds: [...form.excludedAccountIds],
      target:
        form.targetMode === "typed"
          ? typedTarget === null
            ? null
            : { kind: "typed", yearlyAmount: typedTarget }
          : {
              kind: "budget",
              lineSettings: budgetLines.map((entry) => ({
                budgetEntryId: entry.id,
                status: form.lineStatuses[entry.id] ?? "continues",
              })),
            },
      // Left out while the area is off: the save body never names it, so the server keeps it.
      spendingSteps: spending?.steps,
      finalSalaryPensions: finalSalary?.pensions,
    },
  };
}

export interface RetirementFormMessage {
  alert: string | null;
  status: string | null;
}

/** The form's message: a check or the server's error, else the saved line while unchanged. */
export function retirementFormMessage({
  formError,
  saveError,
  saveSuccess,
  dirtyAfterSave,
}: {
  formError: string | null;
  saveError: string | null;
  saveSuccess: string | null;
  dirtyAfterSave: boolean;
}): RetirementFormMessage {
  return {
    alert: formError || saveError ? (formError ?? saveError) : null,
    status: saveSuccess && !dirtyAfterSave && !formError && !saveError ? saveSuccess : null,
  };
}

/** The line shown once a save has been answered. */
export const RETIREMENT_PLAN_SAVED = "Retirement plan saved.";

export interface RetirementSaveMessages {
  saveError: string | null;
  saveSuccess: string | null;
}

/**
 * Which save message the page passes down: the server's error or the saved line, only once the
 * save is answered (nothing while it is still sending).
 */
export function retirementSaveMessages(idle: boolean, answer: unknown): RetirementSaveMessages {
  const data = idle && answer && typeof answer === "object" ? answer : null;
  const failed =
    data !== null && "success" in data && data.success === false && "error" in data
      ? data.error
      : null;
  return {
    saveError: typeof failed === "string" ? failed : null,
    saveSuccess: data !== null && "ok" in data && data.ok ? RETIREMENT_PLAN_SAVED : null,
  };
}
