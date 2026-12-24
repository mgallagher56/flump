import { moneyFormat } from "@flump/format";
/**
 * The Pension page's sums and rules (E12 S12, moved from web's Pension page unchanged): the pots,
 * the saved salary, rates and method, what goes in each month, the "UK pension rules" lines, the
 * £100,000 line, what a details save sends, and the contribution what-if with its take-home
 * effect. Web's page and the mobile app's Pension screen both call these. The contribution parts
 * (`pensionPagePots`, `savedContributionFacts`, `selectContributionChange`, the phrases) are
 * separate functions so the Retirement plan can reuse them (S21).
 *
 * The take-home effect is `whatIfSacrificeChange`, the same what-if web used before. It labels
 * from the generated tax sign-off table (`tax-signoff-table.generated.ts`), so this file reaches
 * no tax vector catalogue (ruling 1).
 */

import {
  CONTRIBUTION_EDITED_TEXT,
  contributionPercentText,
  MAX_CONTRIBUTION_PERCENT,
} from "./contribution-phrases.js";
import type { FigureWorking } from "./figure-working.js";
import { futureValue } from "./forecast.js";
import type { ProfileFacts, StoredProfile } from "./picture/input.js";
import { profileFactsFromProfile, salarySacrificeFromProfile } from "./picture/input.js";
import { incomeScenarioFromFacts } from "./picture/selectors/income-scenario.js";
import { PortfolioSnapshot } from "./portfolio.js";
import type { RawAccount, RawAccountDetail } from "./portfolio.js";
import {
  calculateRealRate,
  DEFAULT_RETIREMENT_GROWTH_CASES,
  DEFAULT_RETIREMENT_INFLATION_RATE,
} from "./real-rate.js";
import type { TaxTrapAnalysis } from "./types.js";
import { scenarioWithPublishedRates } from "./uk-take-home-core.js";
import type { UkTakeHomeOptions } from "./uk-take-home-core.js";
import { getUkTaxYearContext } from "./uk-tax-year-calendar.js";
import type { UkTaxYearContext } from "./uk-tax-year-calendar.js";
import {
  getUkTaxYearRules,
  PENSION_RELIEF_BASIC_AMOUNT_GBP,
  reliefAtSourceGrossUp,
  resolveUkTaxYear,
  scottishRatesRefusal,
} from "./uk-tax-year.js";
import type { UkTaxYearRules } from "./uk-tax-year.js";
import { calculate100kTaxTrap, isInTaxTrapAlertBand } from "./uk-tax.js";
import { whatIfSacrificeChange } from "./uk-what-if.js";
import type { UkComponentDeltas, UkWhatIfResult } from "./uk-what-if.js";
import {
  contributionMonthlyFromPercent,
  selectPensionMonthlyGoingIn,
  selectPensionPotsTotal,
} from "./workplace-pension.js";

// ---------------------------------------------------------------------------------------------
// Formatting, en-GB, made on first use (a module-level `new` is a side effect bundlers keep)

let percentOneFormatter: Intl.NumberFormat | undefined;

const wholePoundsFormat = () => moneyFormat(0);
const pencePoundsFormat = () => moneyFormat(2);
const percentOneFormat = () =>
  (percentOneFormatter ??= new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 }));

const wholePounds = (n: number): string => wholePoundsFormat().format(n);

/** Pounds, with pence only when the amount has them: "£60,000", "£12,547.60". */
const rulePounds = (n: number): string =>
  Number.isInteger(n) ? wholePounds(n) : pencePoundsFormat().format(n);

/** A percentage to at most one place, with the sign: "5%", "5.5%". */
const percentOneText = (n: number): string => `${percentOneFormat().format(n)}%`;

// ---------------------------------------------------------------------------------------------
// The contribution rules and phrases (shared with the Retirement plan). The ceiling and the input
// helper live in `contribution-phrases.ts`, so the Retirement entry does not reach this file.

export {
  contributionInputMax,
  contributionMonthlyHint,
  contributionPercentHint,
  contributionSliderHelper,
  MAX_CONTRIBUTION_PERCENT,
} from "./contribution-phrases.js";

/**
 * A saved pension rate as the user gave it, or null when it was never answered. The profile
 * stores null for an unanswered rate (owner decision 3), so a stored 5 and 3 is the user's own
 * choice like any other value.
 */
export const savedPensionRate = (value: number | null | undefined): number | null =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;

/**
 * Where the rate is the fact being described: "5% of salary, about £175 a month", or the
 * percentage alone when the pounds are not known (no salary saved) or the rate is 0%.
 */
export const contributionRateText = (
  percent: number,
  monthly: number | null | undefined,
  formatPounds: (value: number) => string,
): string => {
  const rate = `${contributionPercentText(percent)}% of salary`;
  return percent > 0 && typeof monthly === "number" && Number.isFinite(monthly)
    ? `${rate}, about ${formatPounds(monthly)} a month`
    : rate;
};

// ---------------------------------------------------------------------------------------------
// The pots

export interface PensionPagePot {
  /** At the person's share, or the stored balance when the snapshot has no row for it. */
  balance: number;
  interestRate: number | null;
  /** A pot still paid into; only `isCurrent: false` marks a past pot. */
  isCurrent: boolean;
  /** Counted only on a current pot; 0 otherwise. */
  monthlyContribution: number;
}

/** The Pension page's pots ("Current pot" or "Past pot"), each balance at the person's share. */
export function pensionPagePots<A extends RawAccount>(
  accounts: ReadonlyArray<A>,
  details: ReadonlyArray<RawAccountDetail>,
): Array<Omit<A, keyof PensionPagePot> & PensionPagePot> {
  const snapshot = new PortfolioSnapshot([...accounts], [...details]);
  return accounts.flatMap((acc) => {
    if (acc.type !== "Pension") {
      return [];
    }
    const resolved = snapshot.getAccount(acc.id ?? "");
    const isCurrent = acc.isCurrent !== false;
    const pot = {
      ...acc,
      balance: resolved?.nominalBalance ?? (Number(acc.balance) || 0),
      interestRate:
        acc.interestRate !== undefined && acc.interestRate !== null
          ? Number(acc.interestRate)
          : null,
      isCurrent,
      monthlyContribution:
        isCurrent && acc.monthlyContribution !== undefined && acc.monthlyContribution !== null
          ? Number(acc.monthlyContribution)
          : 0,
    };
    return [pot];
  });
}

/** Payments set on the pots themselves, current pots only, a month. */
export const potPaymentsMonthly = (pots: ReadonlyArray<PensionPagePot>): number =>
  pots
    .filter((pot) => pot.isCurrent !== false)
    .reduce((sum, pot) => sum + (Number(pot.monthlyContribution) || 0), 0);

// ---------------------------------------------------------------------------------------------
// The saved salary, rates and method

/** The profile fields the page reads. */
export type PensionProfile = StoredProfile & {
  annualSalary?: number | null;
  pensionPercent?: number | null;
  pensionEmployerPercent?: number | null;
  isSalarySacrifice?: boolean | null;
  isSalarySacrificeEmployerNi?: boolean | null;
  employmentType?: string | null;
};

export interface SavedContributionFacts {
  /** The saved salary, or null; no salary is a real state, never a stand-in figure. */
  storedSalary: number | null;
  hasSalary: boolean;
  /** `storedSalary`, or 0 where a figure needs a number. */
  annualSalary: number;
  /** A rate never answered is null and reads "Not set". */
  savedEmployeePercent: number | null;
  savedEmployerPercent: number | null;
  ratesNotSet: boolean;
  /** An unset rate counts as no contribution where a figure needs a number. */
  employeePercent: number;
  /** The method when the person chose it, else null ("Not set"). */
  storedSalarySacrifice: boolean | null;
  methodSet: boolean;
  isSalarySacrifice: boolean;
  isSalarySacrificeEmployerNi: boolean;
  employmentType: string | null;
}

/**
 * The saved salary, rates and method. Each is read from `profile`, then from `fallback` when the
 * profile has none (web's page reads its loader's profile behind the root one).
 */
export function savedContributionFacts(
  profile: PensionProfile | null | undefined,
  fallback?: PensionProfile | null,
): SavedContributionFacts {
  const p = profile ?? {};
  const storedSalary = p.annualSalary ?? fallback?.annualSalary ?? null;
  const hasSalary = storedSalary !== null && storedSalary > 0;
  const savedEmployeePercent = savedPensionRate(p.pensionPercent ?? fallback?.pensionPercent);
  const savedEmployerPercent = savedPensionRate(
    p.pensionEmployerPercent ?? fallback?.pensionEmployerPercent,
  );
  const storedSalarySacrifice = salarySacrificeFromProfile({
    isSalarySacrifice: p.isSalarySacrifice ?? fallback?.isSalarySacrifice,
  });
  return {
    storedSalary,
    hasSalary,
    annualSalary: storedSalary ?? 0,
    savedEmployeePercent,
    savedEmployerPercent,
    ratesNotSet: savedEmployeePercent === null || savedEmployerPercent === null,
    employeePercent: savedEmployeePercent ?? 0,
    storedSalarySacrifice,
    methodSet: storedSalarySacrifice !== null,
    isSalarySacrifice: storedSalarySacrifice ?? false,
    isSalarySacrificeEmployerNi: Boolean(
      p.isSalarySacrificeEmployerNi ?? fallback?.isSalarySacrificeEmployerNi ?? false,
    ),
    employmentType: p.employmentType ?? fallback?.employmentType ?? null,
  };
}

/** The employment types the facts know; any other saved text reads as not answered. */
const EMPLOYMENT_TYPES = ["employed", "self-employed", "other"] as const;

/** The facts `pensionProfileFacts` gives: for the take-home engine, and for the what-if. */
export interface PensionProfileFactsPair {
  savedFacts: ProfileFacts;
  takeHomeFacts: ProfileFacts;
}

/**
 * The saved facts for the take-home engine and the £100,000 line (region and student loan plans
 * included), and the facts the what-if reads, where an unanswered rate or method stays null so
 * the what-if asks for it instead of presuming one.
 */
export function pensionProfileFacts(
  profile: PensionProfile | null | undefined,
  fallback: PensionProfile | null | undefined,
  facts: SavedContributionFacts,
): PensionProfileFactsPair {
  // The saved profile over the fallback, an empty answer keeping the fallback's.
  const stored = { ...fallback };
  for (const [key, value] of Object.entries(profile ?? {})) {
    if (value !== null && value !== undefined) {
      Object.assign(stored, { [key]: value });
    }
  }
  const savedFacts: ProfileFacts = {
    ...profileFactsFromProfile(stored),
    annualSalary: facts.annualSalary,
    employmentType: EMPLOYMENT_TYPES.find((type) => type === facts.employmentType) ?? null,
    isSalarySacrifice: facts.isSalarySacrifice,
    pensionPercent: facts.employeePercent,
  };
  return {
    savedFacts,
    takeHomeFacts: {
      ...savedFacts,
      pensionPercent: facts.savedEmployeePercent,
      isSalarySacrifice: facts.storedSalarySacrifice,
    },
  };
}

// ---------------------------------------------------------------------------------------------
// The £100,000 line

export interface PensionTaxTrap {
  /** The saved region as the tax bands read it, or null when none is saved. */
  knownRegion: "SCOTLAND" | "ENGLAND_NI_WALES" | null;
  analysis: TaxTrapAnalysis;
  /** Saved adjusted net income is in the alert band: the line shows. */
  showTrapNote: boolean;
  /** The line's first sentence, with the taper start from the year's rules. */
  sentence: string;
}

const taperStartOf = (rules: UkTaxYearRules): number => rules.ewni.personalAllowanceTaperStart;

/**
 * The Personal Allowance taper line, from the saved profile only. A year with no Scottish rates
 * refuses the Scottish bands, so adjusted net income and the contribution back to the taper start,
 * which no band decides, are read under the other UK bands.
 */
export function selectPensionTaxTrap(input: {
  taxRegion: ProfileFacts["taxRegion"];
  annualSalary: number;
  employeePercent: number;
  isSalarySacrifice: boolean;
  /** Paid into the pots themselves in a year, with any top-up. It lowers adjusted net income too. */
  potPaymentsYearly?: number;
  today: Date;
}): PensionTaxTrap {
  const knownRegion =
    input.taxRegion === null
      ? null
      : input.taxRegion === "SCOTLAND"
        ? "SCOTLAND"
        : "ENGLAND_NI_WALES";
  const taxYear = resolveUkTaxYear(undefined, input.today);
  const rules = getUkTaxYearRules(taxYear);
  const scottishRefused =
    knownRegion === "SCOTLAND" && scottishRatesRefusal(rules, knownRegion) !== null;
  const analysis = calculate100kTaxTrap(
    input.annualSalary,
    input.employeePercent,
    input.isSalarySacrifice,
    scottishRefused ? "ENGLAND_NI_WALES" : (knownRegion ?? "ENGLAND_NI_WALES"),
    taxYear,
    input.potPaymentsYearly,
  );
  const line = wholePounds(taperStartOf(rules));
  return {
    knownRegion,
    analysis,
    showTrapNote: isInTaxTrapAlertBand(analysis.adjustedNetIncome),
    sentence: analysis.isInTaxTrap
      ? `Your adjusted net income is above ${line}, where the Personal Allowance reduces.`
      : `The Personal Allowance reduces when adjusted net income is above ${line}.`,
  };
}

/** The second sentence, inside the taper, before its "Model this contribution" button. */
export const taxTrapContributionSentence = (
  amount: number,
  formatPounds: (value: number) => string,
): string =>
  `In this estimate, an extra contribution of ${formatPounds(amount)} a year brings it back to that line.`;

/** The same for a self-employed person, whose payment gets the provider's top-up. */
export const ownTaxTrapContributionSentence = (
  amount: number,
  formatPounds: (value: number) => string,
): string =>
  `In this estimate, an extra ${formatPounds(amount)} a year into your pension brings it back to that line. That counts the provider's top-up.`;

/**
 * "Model this contribution": the rate that brings adjusted net income back to the taper start,
 * up to the input's half-percent step and at most 40%. Null without a salary.
 */
export function trapContributionPercent(
  employeePercent: number,
  annualSalary: number,
  contributionRequired: number,
): number | null {
  if (annualSalary <= 0) {
    return null;
  }
  const needed = employeePercent + (Math.max(0, contributionRequired) / annualSalary) * 100;
  return Math.min(MAX_CONTRIBUTION_PERCENT, Math.ceil(needed * 2) / 2);
}

// ---------------------------------------------------------------------------------------------
// UK pension rules

/** The auto-enrolment minimum, of the pay that counts for a pension (not a tax figure). */
export const AUTO_ENROLMENT_MINIMUM_PERCENT = 8;
/** The part of the auto-enrolment minimum that comes from the employer. */
export const AUTO_ENROLMENT_EMPLOYER_MINIMUM_PERCENT = 3;

/**
 * "UK pension rules": one line per item, the year's figures from its rules, the paid-in line only
 * when known and the method as saved.
 */
export function pensionRulesLines(input: {
  /** Paid in each year at the saved figures, or null when unknown. */
  annualPaidIn: number | null;
  methodSet: boolean;
  isSalarySacrifice: boolean;
  passEmployerNi: boolean;
  /** Self-employed: the lines about an employer give way to the limit on tax relief. */
  paysOwnPension?: boolean;
  today: Date;
}): Array<string> {
  const rules = getUkTaxYearRules(resolveUkTaxYear(undefined, input.today));
  const lines: Array<string> = [];
  if (input.annualPaidIn !== null) {
    lines.push(
      `At your saved figures, ${rulePounds(Math.round(input.annualPaidIn))} a year is paid in.`,
    );
  }
  lines.push(
    `The standard annual allowance is ${rulePounds(rules.pensionAnnualAllowance)} a year.`,
  );
  if (rules.pensionLumpSumAllowance !== null) {
    lines.push(`The tax-free lump sum allowance is ${rulePounds(rules.pensionLumpSumAllowance)}.`);
  }
  lines.push(
    `The full new State Pension is ${rulePounds(rules.statePension.fullNewAnnual)} a year.`,
  );
  if (input.paysOwnPension === true) {
    lines.push(
      `Tax relief is given on pension payments up to your earnings for the year, or up to ${rulePounds(PENSION_RELIEF_BASIC_AMOUNT_GBP)} if that is more. Both limits count the provider's top-up.`,
    );
    return lines;
  }
  lines.push(
    `The auto-enrolment minimum is ${AUTO_ENROLMENT_MINIMUM_PERCENT}% of the pay that counts for your pension. At least ${AUTO_ENROLMENT_EMPLOYER_MINIMUM_PERCENT}% of that comes from your employer.`,
    !input.methodSet
      ? "Contribution method: not set in your details."
      : input.isSalarySacrifice
        ? input.passEmployerNi
          ? "Your details say this is paid by salary sacrifice and your employer adds its National Insurance."
          : "Your details say this is paid by salary sacrifice."
        : "Your details say this is not paid by salary sacrifice.",
  );
  return lines;
}

// ---------------------------------------------------------------------------------------------
// What a details save sends

export interface PensionDetailsSaveValues {
  annualSalary: number | null;
  employeePercent: number | null;
  employerPercent: number | null;
  isSalarySacrifice: boolean;
  isSalarySacrificeEmployerNi: boolean;
  /** The method is sent only when the person changed it. */
  methodChanged: boolean;
}

export interface PensionDetailsSaveBody {
  annualSalary?: number;
  pensionPercent: number | null;
  pensionEmployerPercent: number | null;
  isSalarySacrifice?: boolean;
  isSalarySacrificeEmployerNi?: boolean;
}

const roundTo2dp = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;

/**
 * The profile update a details save sends: a salary only above 0, each rate to two places (a
 * blank rate as not set, never 0 or a stand-in), and the method only when it was changed, since
 * the form starts from a guess when none is stored.
 */
export function pensionDetailsSaveBody(values: PensionDetailsSaveValues): PensionDetailsSaveBody {
  const salaryValue = Math.max(0, values.annualSalary ?? 0);
  const rates = {
    pensionPercent:
      values.employeePercent === null ? null : roundTo2dp(Math.max(0, values.employeePercent)),
    pensionEmployerPercent:
      values.employerPercent === null ? null : roundTo2dp(Math.max(0, values.employerPercent)),
  };
  // The salary goes first when it is sent, as the form has always sent it.
  const body: PensionDetailsSaveBody =
    salaryValue > 0 ? { annualSalary: salaryValue, ...rates } : rates;
  if (values.methodChanged) {
    body.isSalarySacrifice = values.isSalarySacrifice;
    body.isSalarySacrificeEmployerNi =
      values.isSalarySacrifice && values.isSalarySacrificeEmployerNi;
  }
  return body;
}

// ---------------------------------------------------------------------------------------------
// The contribution what-if

/**
 * The closed zone's one line: the saved starting figures, or the contribution being illustrated
 * once it differs from the saved one.
 */
export const pensionZoneSummary = (
  salary: number,
  savedPercent: number,
  scenarioPercent: number,
  isModified: boolean,
): string => {
  if (isModified) {
    return `Your illustration: a contribution of ${percentOneText(scenarioPercent)} instead of ${percentOneText(savedPercent)}.`;
  }
  const monthly = contributionMonthlyFromPercent(savedPercent, { annualSalary: salary });
  const pounds = monthly === null ? "" : `, about ${wholePounds(monthly)} a month`;
  return `Starting from your contribution of ${percentOneText(savedPercent)} of your ${wholePounds(salary)} salary${pounds}.`;
};

/** The pounds a year the contribution changes by, from the percentage change. */
export const contributionChangeYearly = (
  salary: number,
  scenarioPercent: number,
  savedPercent: number,
): number => (salary * (scenarioPercent - savedPercent)) / 100;

/** The take-home parts that can change with a contribution, in the table's order. */
export type ContributionChangeRowKey = Exclude<keyof UkComponentDeltas, "pension">;
const ROW_ORDER: ReadonlyArray<ContributionChangeRowKey> = [
  "incomeTax",
  "nationalInsurance",
  "studentLoan",
  "hicbc",
];

/**
 * Which note says how the change is paid: salary sacrifice assumed (no method saved), from pay
 * before Income Tax (net pay), from the person's own bank account with the provider's top-up
 * (relief at source, self-employed), or by salary sacrifice like the saved contribution (any other).
 */
export type ContributionChangeMethod =
  | "assumed"
  | "net-pay"
  | "relief-at-source"
  | "salary-sacrifice";

export interface ContributionChangeFigures {
  /** The change in take-home pay a month (negative when it falls). */
  takeHomeMonthly: number;
  /** The change in what reaches the pension a month. */
  pensionMonthly: number;
  /** What tax and National Insurance relief covers a month, never below 0. */
  reliefMonthly: number;
  /** What the change adds to the pot (below 0: takes from it) after `POT_EFFECT_YEARS`. */
  potChange: number;
  /** The parts that change, in order; the table shows these. */
  rowKeys: Array<ContributionChangeRowKey>;
  method: ContributionChangeMethod;
}

export interface ContributionChange {
  /** Saved facts still missing before the engine can work out take-home pay. */
  missing: ReadonlyArray<string>;
  /** `null` when facts are missing, the year is refused or the change is zero. */
  result: UkWhatIfResult | null;
  /** True when the saved facts carry no pension method, so salary sacrifice is assumed. */
  methodAssumed: boolean;
  /**
   * The one line shown in place of the outcome when the year's rates for this person are not
   * published (Scottish 2027/28); null otherwise. Never a zero or a carried-forward figure.
   */
  refusalNotice: string | null;
  /** What the result leaves out (a student loan plan with no published threshold). */
  notes: ReadonlyArray<string>;
  /** Payments above the income are left out: said even when that leaves no change to show. */
  cappedNote?: string;
  /** A tax figure is shown that rests on something not yet signed off: the notice's lead. */
  isUnverified: boolean;
  /** The shown figures, or null without a result. */
  figures: ContributionChangeFigures | null;
}

/**
 * The take-home effect of changing the yearly pension contribution by `deltaYear` pounds
 * (rounded to whole pounds), from the take-home core.
 */
export function selectContributionChange(
  facts: ProfileFacts,
  deltaYear: number,
  opts: UkTakeHomeOptions = {},
): ContributionChange {
  return contributionChangeOf(incomeScenarioFromFacts(facts), Math.round(deltaYear), opts);
}

/** The effect of a change in the yearly payment on one income. */
function contributionChangeOf(
  { scenario, missing }: ReturnType<typeof incomeScenarioFromFacts>,
  rounded: number,
  opts: UkTakeHomeOptions,
): ContributionChange {
  const methodAssumed = scenario.pension === undefined;
  const checked = scenarioWithPublishedRates(scenario, opts);
  if (checked.status === "refused") {
    return {
      missing,
      result: null,
      methodAssumed,
      refusalNotice: missing.length === 0 ? checked.refusal.notice : null,
      notes: [],
      isUnverified: false,
      figures: null,
    };
  }
  const result =
    missing.length === 0 && rounded !== 0
      ? whatIfSacrificeChange(checked.scenario, rounded, opts)
      : null;
  return {
    missing,
    result,
    methodAssumed,
    refusalNotice: null,
    notes: checked.notes,
    isUnverified: Boolean(
      result?.before.isUnverifiedEstimate || result?.after.isUnverifiedEstimate,
    ),
    figures: result === null ? null : contributionChangeFigures(result, methodAssumed),
  };
}

/** How far ahead the contribution what-if looks at the pot. */
export const POT_EFFECT_YEARS = 10;

/** The growth the pot estimate assumes, in percent a year: the retirement plan's middle case. */
export const POT_EFFECT_GROWTH_PERCENT = DEFAULT_RETIREMENT_GROWTH_CASES.middle * 100;

/** The inflation the pot estimate takes off that growth, in percent a year. */
export const POT_EFFECT_INFLATION_PERCENT = DEFAULT_RETIREMENT_INFLATION_RATE * 100;

/**
 * What a change in the monthly payment comes to in the pot after `POT_EFFECT_YEARS`, in today's
 * money: each payment grows at the retirement plan's middle case less its inflation, before
 * charges. The rest of the pot grows the same either way, so it is left out. Negative for a cut.
 */
export function contributionPotChange(pensionMonthly: number): number {
  const realRate = calculateRealRate(DEFAULT_RETIREMENT_GROWTH_CASES.middle);
  const size = futureValue(
    0,
    Math.abs(pensionMonthly),
    (1 + realRate) ** (1 / 12) - 1,
    POT_EFFECT_YEARS * 12,
  );
  return pensionMonthly < 0 ? -size : size;
}

function contributionChangeFigures(
  result: UkWhatIfResult,
  methodAssumed: boolean,
): ContributionChangeFigures {
  const takeHomeMonthly = result.deltaTakeHome / 12;
  const pensionMonthly = result.deltaPensionGross / 12;
  return {
    takeHomeMonthly,
    pensionMonthly,
    potChange: contributionPotChange(pensionMonthly),
    reliefMonthly: Math.max(0, Math.abs(pensionMonthly) - Math.abs(takeHomeMonthly)),
    rowKeys: ROW_ORDER.filter((key) => result.components[key] !== 0),
    method: methodAssumed ? "assumed" : (result.after.pensionMethod ?? "salary-sacrifice"),
  };
}

// ---------------------------------------------------------------------------------------------
// The self-employed view: payments into the person's own pots, with no employer and no rate

/** A payment above the year's income: the core leaves the rest out, so the outcome says so. */
const CAPPED_AT_INCOME_NOTE =
  "Payments above your income, with the top-up, are left out of this estimate.";

export interface OwnContribution {
  /** What the person pays a month now, before the top-up: the seed of the what-if's input. */
  savedMonthly: number;
  /** The most the input offers: the annual allowance a month, or the saved amount if higher. */
  maxMonthly: number;
}

/**
 * What a self-employed person pays a month before the provider's top-up. A pot holds the full
 * amount going in, so the basic rate comes off it (FA 2004 s.192(1)).
 */
export function selectOwnContribution(potPayments: number, today: Date): OwnContribution {
  const rules = getUkTaxYearRules(resolveUkTaxYear(undefined, today));
  const beforeTopUp = (withTopUp: number) =>
    roundTo2dp(Math.max(0, withTopUp) / reliefAtSourceGrossUp(rules));
  const savedMonthly = beforeTopUp(potPayments);
  return {
    savedMonthly,
    maxMonthly: Math.max(beforeTopUp(rules.pensionAnnualAllowance / 12), savedMonthly),
  };
}

/** A yearly amount with the top-up, as whole pounds to pay a month before it, rounded up. */
export function ownMonthlyPaymentFor(withTopUpYearly: number, today: Date): number {
  const rules = getUkTaxYearRules(resolveUkTaxYear(undefined, today));
  return Math.ceil(roundTo2dp(Math.max(0, withTopUpYearly) / reliefAtSourceGrossUp(rules) / 12));
}

/**
 * The effect of a self-employed person paying `monthly` into their own pension in place of
 * `savedMonthly`, both before the top-up. The provider adds the basic rate and any relief above it
 * comes off the tax bill; Class 4 National Insurance does not change.
 */
export function selectOwnContributionChange(
  facts: ProfileFacts,
  savedMonthly: number,
  monthly: number,
  opts: UkTakeHomeOptions = {},
): ContributionChange {
  const { scenario, missing } = incomeScenarioFromFacts(facts);
  // Relief stops at the year's income, so a payment above it is left out of both sides: taken from
  // one side only, a cut from above the limit would read as money that was never relieved.
  const rules = getUkTaxYearRules(resolveUkTaxYear(undefined, opts.now));
  const limit = roundTo2dp((facts.annualSalary ?? 0) / reliefAtSourceGrossUp(rules));
  const before = roundTo2dp(savedMonthly * 12);
  const after = roundTo2dp(monthly * 12);
  const change = contributionChangeOf(
    {
      scenario: {
        ...scenario,
        selfEmployed: true,
        pension: { method: "relief-at-source", amount: Math.min(before, limit) },
      },
      missing: missing.filter((fact) => fact === "annualSalary"),
    },
    roundTo2dp(Math.min(after, limit) - Math.min(before, limit)),
    opts,
  );
  const capped = change.missing.length === 0 && Math.max(before, after) > limit;
  return capped ? { ...change, cappedNote: CAPPED_AT_INCOME_NOTE } : change;
}

/**
 * The closed zone's one line for a self-employed person, as `pensionZoneSummary` for a rate. With
 * no payment on a pot it never says they pay £0: Flump does not know that.
 */
export const ownPensionZoneSummary = (savedMonthly: number, monthly: number): string => {
  if (monthly === savedMonthly) {
    return savedMonthly > 0
      ? `Starting from the ${rulePounds(savedMonthly)} a month you pay in now before the top-up is added.`
      : "Starting from no monthly payment set on your pots.";
  }
  const instead = savedMonthly > 0 ? ` instead of ${rulePounds(savedMonthly)}` : "";
  return `Your illustration: you pay in ${rulePounds(monthly)} a month${instead}.`;
};

/** The helper under the input: "£500 a month with the top-up. Edited. Not saved." */
export const ownContributionHelper = (monthly: number, edited: boolean, today: Date): string => {
  const rules = getUkTaxYearRules(resolveUkTaxYear(undefined, today));
  const withTopUp = roundTo2dp(monthly * reliefAtSourceGrossUp(rules));
  const hint = `Before the provider's top-up. That makes ${rulePounds(withTopUp)} a month with it.`;
  return edited ? `${hint} ${CONTRIBUTION_EDITED_TEXT}` : hint;
};

// ---------------------------------------------------------------------------------------------
// The page

export interface PensionPageInput<A extends RawAccount> {
  accounts: ReadonlyArray<A>;
  details: ReadonlyArray<RawAccountDetail>;
  profile: PensionProfile | null | undefined;
  /** Read for a field the profile lacks (web's loader profile behind the root one). */
  fallbackProfile?: PensionProfile | null;
  /** The date the tax year is read from. */
  today: Date;
}

export interface PensionPageFigures<A extends RawAccount> {
  pots: Array<Omit<A, keyof PensionPagePot> & PensionPagePot>;
  potsTotal: number;
  potsWorking: FigureWorking;
  /** Payments set on current pots, a month. */
  potPayments: number;
  facts: SavedContributionFacts;
  savedFacts: ProfileFacts;
  takeHomeFacts: ProfileFacts;
  /** Going in each month, or null when unknown (never £0). */
  monthlyTotal: number | null;
  monthlyWorking: FigureWorking | null;
  /** No pot and no salary: the empty state. */
  isEmpty: boolean;
  /** The caption names pot payments. */
  includesPotPayments: boolean;
  /** Contributions also come out of the salary, so a pot with no payment of its own says so. */
  paysFromSalary: boolean;
  /** With a salary, an unset rate: the prompt asks for the rates. */
  ratesNotSet: boolean;
  /**
   * Self-employed: only the payments on the pots count, since there is no employer and no pay to
   * take a rate from. Null for everyone else.
   */
  ownContribution: OwnContribution | null;
  /** Paid in a year at the saved figures, or null when unknown. */
  annualPaidIn: number | null;
  rulesLines: Array<string>;
  taxTrap: PensionTaxTrap;
}

export function selectPensionPage<A extends RawAccount>(
  input: PensionPageInput<A>,
): PensionPageFigures<A> {
  const pots = pensionPagePots(input.accounts, input.details);
  const potsTotal = selectPensionPotsTotal(
    new PortfolioSnapshot([...input.accounts], [...input.details]),
  );
  const potPayments = potPaymentsMonthly(pots);
  const facts = savedContributionFacts(input.profile, input.fallbackProfile);
  const { savedFacts, takeHomeFacts } = pensionProfileFacts(
    input.profile,
    input.fallbackProfile,
    facts,
  );
  // Owner decision D-8-A: the profile's rates are the workplace scheme's, so a self-employed
  // person's page reads the amounts on the pots and no rate.
  const paysOwnPension = facts.employmentType === "self-employed";
  const readsRates = facts.hasSalary && !paysOwnPension;
  const goingIn = selectPensionMonthlyGoingIn({
    annualSalary: readsRates ? facts.annualSalary : null,
    employeePercent: facts.savedEmployeePercent,
    employerPercent: facts.savedEmployerPercent,
    isSalarySacrifice: facts.isSalarySacrifice,
    passEmployerNi: facts.isSalarySacrificeEmployerNi,
    directMonthly: potPayments,
    taxYear: getUkTaxYearContext(input.today).ratesYear,
  });
  const annualPaidIn = goingIn.monthlyTotal === null ? null : goingIn.monthlyTotal * 12;
  return {
    pots,
    potsTotal: potsTotal.total,
    potsWorking: potsTotal.working,
    potPayments,
    facts,
    savedFacts,
    takeHomeFacts,
    monthlyTotal: goingIn.monthlyTotal,
    monthlyWorking: goingIn.working,
    isEmpty: pots.length === 0 && !facts.hasSalary,
    includesPotPayments: readsRates && potPayments > 0,
    paysFromSalary: readsRates && facts.employeePercent + (facts.savedEmployerPercent ?? 0) > 0,
    ratesNotSet: readsRates && facts.ratesNotSet,
    ownContribution: paysOwnPension ? selectOwnContribution(potPayments, input.today) : null,
    annualPaidIn,
    rulesLines: pensionRulesLines({
      annualPaidIn,
      methodSet: facts.methodSet,
      isSalarySacrifice: facts.isSalarySacrifice,
      passEmployerNi: facts.isSalarySacrificeEmployerNi,
      paysOwnPension,
      today: input.today,
    }),
    taxTrap: selectPensionTaxTrap({
      taxRegion: savedFacts.taxRegion,
      annualSalary: facts.annualSalary,
      employeePercent: paysOwnPension ? 0 : facts.employeePercent,
      isSalarySacrifice: facts.isSalarySacrifice,
      potPaymentsYearly: potPayments * 12,
      today: input.today,
    }),
  };
}

/** The saved rows the mobile app reads, as the API returns them. */
export interface PensionPageRows {
  accounts?: ReadonlyArray<RawAccount> | null;
  details?: ReadonlyArray<RawAccountDetail> | null;
  profile?: PensionProfile | null;
  today: Date;
}

export interface PensionPage extends PensionPageFigures<RawAccount> {
  ratesContext: UkTaxYearContext;
}

/** The Pension page from the API rows: the one call the mobile app's Pension screen makes. */
export function selectPensionPageFromRows(rows: PensionPageRows): PensionPage {
  return {
    ...selectPensionPage({
      accounts: Array.isArray(rows.accounts) ? rows.accounts : [],
      details: Array.isArray(rows.details) ? rows.details : [],
      profile: rows.profile,
      today: rows.today,
    }),
    ratesContext: getUkTaxYearContext(rows.today),
  };
}
