import type { BudgetEntryItem } from "./ai-context-pack.js";
import {
  calculateBudgetLoanEstimate,
  calculateIncomeMultipleRange,
  DEFAULT_INCOME_MULTIPLE_HIGH,
  DEFAULT_INCOME_MULTIPLE_LOW,
  resolveEstimateTermMonths,
} from "./mortgage-affordability.js";
import type {
  BudgetLoanEstimateInput,
  BudgetLoanEstimateResult,
  IncomeMultipleRangeInput,
  IncomeMultipleRangeResult,
} from "./mortgage-affordability.js";
import type { RateChange, RepaymentType } from "./mortgage-page.js";
import { roundRateChange, selectRateChange } from "./mortgage-page.js";
import {
  isMortgageRateTableStale,
  MORTGAGE_RATE_TABLE_AS_OF,
} from "./mortgage-rate-assumptions.js";
import type { MortgageRateBand } from "./mortgage-rate-assumptions.js";
import { selectBudgetFigures } from "./picture/budget-figures.js";
import { budgetEntryFromRow } from "./picture/budget-rows.js";
import type { BudgetRowLike } from "./picture/budget-rows.js";
import { isFigureKnown } from "./picture/figure.js";
import type { Figure } from "./picture/figure.js";
import { profileFactsFromProfile } from "./picture/input.js";
import type { StoredProfile } from "./picture/input.js";
import { fixedRateEnd } from "./picture/selectors/housing-cost.js";
import type { FixedRateEndFact, HousingPayment } from "./picture/selectors/housing-cost.js";
import { selectHousingRoom } from "./picture/selectors/housing-room.js";
import type { HousingRoom } from "./picture/selectors/housing-room.js";
import { selectSafeToSpend } from "./picture/selectors/safe-to-spend.js";
import type { SafeToSpend } from "./picture/selectors/safe-to-spend.js";
import type { TakeHome } from "./picture/selectors/take-home.js";
import { PortfolioSnapshot } from "./portfolio.js";
import type { RawAccount, RawAccountDetail } from "./portfolio.js";
import type { PropertyPriceSolution, PropertyPriceTaxAnswers } from "./property-price-solver.js";
import { formatEstimate as estimateText } from "./round-estimate.js";
import type { UkTaxYear } from "./types.js";
import {
  calculatePropertyTransactionTax,
  PROPERTY_TAX_REGIME_META,
} from "./uk-property-transaction-tax.js";
import type {
  PropertyTransactionTaxResult,
  UkPropertyTaxJurisdiction,
} from "./uk-property-transaction-tax.js";
import {
  getUkCalendarDate,
  getUkTaxYearContext,
  getUkTaxYearForDate,
  UnsupportedUkTaxYearError,
} from "./uk-tax-year-calendar.js";

/*
 * The Mortgage estimates page (`/app/mortgage-estimates`, E39 sections 4 to 6 and 10a) as rules:
 * every sum, default, fallback, rounding, limit and state choice web's container and its five
 * components worked out inline, moved here (E12 S22 PR A) so web and the mobile app show the same
 * figures. The words stay with each app; this module returns numbers, figure text and which
 * prompt, note or label to show. Nothing here builds a formatter at module level.
 */

// ---------------------------------------------------------------------------------------------
// Shared shapes
// ---------------------------------------------------------------------------------------------

/** One figure, or a low to high range. */
export type EstimateSpan =
  | { kind: "one"; value: number }
  | { kind: "range"; low: number; high: number };

/** "~£180,000" or "~£180,000 to ~£203,000": each end rounded to three significant figures. */
export const estimateSpanText = (span: EstimateSpan, formatPounds: (value: number) => string) =>
  span.kind === "one"
    ? estimateText(span.value, formatPounds)
    : `${estimateText(span.low, formatPounds)} to ${estimateText(span.high, formatPounds)}`;

/** The deposit row under a loan figure: what is left of the deposit, the price and loan to value. */
export interface EstimateDepositRow {
  /** The deposit less other buying costs (and any stamp duty estimate), in pounds. */
  depositGbp: number;
  propertyPrice: EstimateSpan;
  /** Loan to value in whole percent. */
  loanToValuePct: EstimateSpan;
}

/** Limits a typed field holds to. */
export interface FieldLimits {
  min: number;
  max: number;
  step: number;
}

// ---------------------------------------------------------------------------------------------
// Container: the saved half
// ---------------------------------------------------------------------------------------------

/** A number from a saved field that may arrive as a string, or null when it is not one. */
export const toNumber = (value: unknown): number | null => {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};

/** The saved figures the page reads, as `buildFinancialPicture` returns them. */
export interface MortgageEstimatesFigures {
  takeHome: Figure<TakeHome>;
  budgetRows: ReadonlyArray<BudgetEntryItem>;
  safeToSpend: Figure<SafeToSpend>;
  housingPayment: HousingPayment | null;
  /** Left each month before housing with both switches off. */
  housingRoom: Figure<HousingRoom>;
}

/** A saved mortgage account as the page reads it. */
export interface MortgageEstimatesAccount {
  type?: string;
  propertyCategory?: string | null;
  balance?: number | string | null;
  interestRate?: number | string | null;
  remainingTermMonths?: number | null;
  remainingTermYears?: number | null;
}

/** The two switches in "Your details". */
export interface HousingRoomSwitches {
  includeSavings: boolean;
  includeOtherSpending: boolean;
}

/**
 * Left each month before housing for the switches: the saved figure with both off, otherwise worked
 * out again from the saved take-home, budget rows, safe to spend and housing payment.
 */
export function mortgageEstimatesHousingRoom(
  figures: MortgageEstimatesFigures,
  switches: HousingRoomSwitches,
): Figure<HousingRoom> {
  if (!switches.includeSavings && !switches.includeOtherSpending) {
    return figures.housingRoom;
  }
  return selectHousingRoom(
    {
      takeHome: figures.takeHome,
      budgetRows: figures.budgetRows,
      safeToSpend: figures.safeToSpend,
      housingPayment: figures.housingPayment,
    },
    switches,
  );
}

/**
 * The mortgage the page starts from: the first one not marked buy to let, as web has always picked
 * it (S22 question 6: `residentialMortgage.ts` prefers the one linked to the home; a change is its
 * own decision).
 */
export const estimatesResidentialMortgage = <A extends MortgageEstimatesAccount>(
  accounts: ReadonlyArray<A>,
): A | null =>
  accounts.find((acc) => acc.type === "Mortgage" && acc.propertyCategory !== "buy_to_let") ?? null;

/** The saved salary, or null when none above £0 is saved. */
export const estimatesSavedSalary = (annualSalary: number | null | undefined): number | null =>
  annualSalary !== null && annualSalary !== undefined && annualSalary > 0 ? annualSalary : null;

/** The page's saved half: its figures and the facts the scenario starts from. */
export interface MortgageEstimatesSaved<A extends MortgageEstimatesAccount> {
  figures: MortgageEstimatesFigures;
  residentialMortgage: A | null;
  salaryGbp: number | null;
  mortgageBalanceGbp: number | null;
  mortgageRatePct: number | null;
  /** The saved term as saved, in years (235 months reads 19.583...), or 25 when none is saved. */
  mortgageTermYears: number;
}

/** The saved half from figures the caller already has (web's picture). */
export function selectMortgageEstimatesSaved<A extends MortgageEstimatesAccount>(input: {
  figures: MortgageEstimatesFigures;
  accounts: ReadonlyArray<A>;
  profile: StoredProfile | null | undefined;
}): MortgageEstimatesSaved<A> {
  const residentialMortgage = estimatesResidentialMortgage(input.accounts);
  return {
    figures: input.figures,
    residentialMortgage,
    salaryGbp: estimatesSavedSalary(profileFactsFromProfile(input.profile).annualSalary),
    mortgageBalanceGbp: toNumber(residentialMortgage?.balance),
    mortgageRatePct: toNumber(residentialMortgage?.interestRate),
    // Saved term as saved (E39 section 4c): 235 months stays 235, never rounded to whole years.
    mortgageTermYears: resolveEstimateTermMonths(residentialMortgage) / 12,
  };
}

/** The four saved reads the mobile app makes, as the API returns them. */
export interface MortgageEstimatesRows {
  accounts?: ReadonlyArray<RawAccount> | null;
  details?: ReadonlyArray<RawAccountDetail> | null;
  budgetEntries?: ReadonlyArray<BudgetRowLike | null | undefined> | null;
  profile?: StoredProfile | null;
  /** The date the take-home's tax year is read from. */
  today: Date;
}

/**
 * The saved half straight from the four reads, for the mobile app: the same take-home, budget
 * rows, safe to spend, housing payment and housing room `buildFinancialPicture` works out
 * (through `selectBudgetFigures`, as `selectBudgetPageFromRows` does), then
 * `selectMortgageEstimatesSaved`. The caller does no sums.
 */
export function selectMortgageEstimatesFromRows(
  rows: MortgageEstimatesRows,
): MortgageEstimatesSaved<RawAccount> {
  const accounts = Array.isArray(rows.accounts) ? [...rows.accounts] : [];
  const details = Array.isArray(rows.details) ? [...rows.details] : [];
  const savedRows = Array.isArray(rows.budgetEntries) ? rows.budgetEntries : [];
  const budget = savedRows.flatMap((row, index) =>
    row == null ? [] : [budgetEntryFromRow(row, index)],
  );
  const snapshot = new PortfolioSnapshot(accounts, details);
  const taxYear = ratesYearOn(rows.today);
  const { takeHome, housingPayment, linked } = selectBudgetFigures(
    { profile: profileFactsFromProfile(rows.profile), accounts, budget },
    snapshot,
    { taxYear },
  );
  const budgetRows = linked.rows;
  const safeToSpend = selectSafeToSpend(takeHome, budgetRows, snapshot);
  return selectMortgageEstimatesSaved({
    figures: {
      takeHome,
      budgetRows,
      safeToSpend,
      housingPayment,
      housingRoom: selectHousingRoom(
        { takeHome, budgetRows, safeToSpend, housingPayment },
        { snapshot },
      ),
    },
    accounts,
    profile: rows.profile,
  });
}

/**
 * The tax year the take-home is worked out in on a date: today's rates year, as the picture uses
 * with no year given. Before the earliest supported year the calendar year is passed as it is, so
 * the take-home reads "unsupported year", as the picture does on that date (as `budget-page.ts`).
 */
function ratesYearOn(today: Date): UkTaxYear {
  try {
    return getUkTaxYearContext(today).ratesYear;
  } catch (error) {
    if (error instanceof UnsupportedUkTaxYearError) {
      return getUkTaxYearForDate(getUkCalendarDate(today)) as UkTaxYear;
    }
    throw error;
  }
}

/** The hero and the strip of three, in whole pounds, or null while the figure is unknown. */
export interface HousingRoomShown {
  monthly: number;
  takeHomeMonthly: number;
  essentialsWithoutHousing: number;
  debtCommitment: number;
}

export const housingRoomShown = (room: Figure<HousingRoom>): HousingRoomShown | null =>
  isFigureKnown(room)
    ? {
        monthly: Math.round(room.value.monthly),
        takeHomeMonthly: Math.round(room.value.takeHomeMonthly),
        essentialsWithoutHousing: Math.round(room.value.essentialsWithoutHousing),
        debtCommitment: Math.round(room.value.debtCommitment),
      }
    : null;

/** The monthly payment the first tool starts from: what is left before housing, in whole pounds. */
export const estimatesDefaultMonthlyPayment = (room: Figure<HousingRoom>): number | null =>
  isFigureKnown(room) && room.value.monthly > 0 ? Math.round(room.value.monthly) : null;

// ---------------------------------------------------------------------------------------------
// Container: the scenario
// ---------------------------------------------------------------------------------------------

/** The rate change the "If rates change" tool starts from, in percentage points. */
export const DEFAULT_RATE_CHANGE_DELTA_PCT = 1;

/**
 * Everything the zone holds. Never stored and never sent. A type, not an interface, so it reads as
 * a record of plain values (web's `useScenarioState`).
 */
export type MortgageEstimatesScenario = {
  monthlyPaymentGbp: number | null;
  annualRatePct: number | null;
  termYears: number;
  depositGbp: number | null;
  buyingCostsGbp: number | null;
  primaryAnnualIncomeGbp: number | null;
  secondAnnualIncomeGbp: number | null;
  lowMultiple: number;
  highMultiple: number;
  rateChangeLoanGbp: number | null;
  rateChangeRatePct: number | null;
  rateChangeDeltaPct: number;
  stampDutyPriceGbp: number | null;
  propertyJurisdiction: UkPropertyTaxJurisdiction | null;
  allFirstTimeBuyersMainHome: boolean | null;
};

/** What the zone starts from (and resets to). */
export const mortgageEstimatesSavedScenario = (saved: {
  monthlyPaymentGbp: number | null;
  termYears: number;
  salaryGbp: number | null;
}): MortgageEstimatesScenario => ({
  monthlyPaymentGbp: saved.monthlyPaymentGbp,
  annualRatePct: null,
  termYears: saved.termYears,
  depositGbp: null,
  buyingCostsGbp: null,
  primaryAnnualIncomeGbp: saved.salaryGbp,
  secondAnnualIncomeGbp: null,
  lowMultiple: DEFAULT_INCOME_MULTIPLE_LOW,
  highMultiple: DEFAULT_INCOME_MULTIPLE_HIGH,
  rateChangeLoanGbp: null,
  rateChangeRatePct: null,
  rateChangeDeltaPct: DEFAULT_RATE_CHANGE_DELTA_PCT,
  // Stamp duty (E39 MA7): no prefill. The saved tax region cannot tell England from Wales, so the
  // user always chooses where the property is.
  stampDutyPriceGbp: null,
  propertyJurisdiction: null,
  allFirstTimeBuyersMainHome: null,
});

/** A term in years as whole months, never below 0. */
export const estimateTermMonths = (termYears: number): number =>
  Math.max(0, Math.round(termYears * 12));

/** The monthly payment tool's input, without the tax answers. */
export const estimatesBudgetLoanInput = (v: {
  monthlyPaymentGbp: number | null;
  termYears: number;
  annualRatePct: number | null;
  depositGbp: number | null;
  buyingCostsGbp: number | null;
}): BudgetLoanEstimateInput => ({
  monthlyPaymentGbp: v.monthlyPaymentGbp ?? 0,
  termMonths: estimateTermMonths(v.termYears),
  annualRatePct: v.annualRatePct,
  depositGbp: v.depositGbp,
  buyingCostsGbp: v.buyingCostsGbp,
});

/** The income tool's input, without the tax answers. */
export const estimatesIncomeInput = (v: {
  primaryAnnualIncomeGbp: number | null;
  secondAnnualIncomeGbp: number | null;
  lowMultiple: number;
  highMultiple: number;
  depositGbp: number | null;
  buyingCostsGbp: number | null;
}): IncomeMultipleRangeInput => ({
  primaryAnnualIncomeGbp: v.primaryAnnualIncomeGbp ?? 0,
  secondAnnualIncomeGbp: v.secondAnnualIncomeGbp,
  lowMultiple: v.lowMultiple,
  highMultiple: v.highMultiple,
  depositGbp: v.depositGbp,
  buyingCostsGbp: v.buyingCostsGbp,
});

/** The three tools, in web's order. */
export type MortgageEstimateTool = "from-payment" | "from-income" | "rate-change";

/**
 * The property price the stamp duty section uses: the active tool's when it has one (a loan and a
 * deposit left after other buying costs), or null to ask for a typed price. Whether the tool has a
 * price is read without the tax, so answering the tax questions never swaps the section back to a
 * typed price.
 */
export function estimatesStampDutyFromTool(input: {
  activeTool: MortgageEstimateTool;
  budgetInput: BudgetLoanEstimateInput;
  budgetEstimate: BudgetLoanEstimateResult;
  incomeInput: IncomeMultipleRangeInput;
  propertyTax: PropertyPriceTaxAnswers | null;
}): StampDutyFromEstimate | null {
  const { activeTool, budgetInput, budgetEstimate, incomeInput, propertyTax } = input;
  if (activeTool === "from-payment") {
    if (calculateBudgetLoanEstimate(budgetInput).lowPropertyPriceGbp === null) {
      return null;
    }
    return { low: budgetEstimate.lowPriceSolution, high: budgetEstimate.highPriceSolution };
  }
  if (activeTool === "from-income") {
    const plain = calculateIncomeMultipleRange(incomeInput);
    // The tool shows a price only with some income, so the section follows it.
    if (plain.lowPropertyPriceGbp === null || !(plain.combinedAnnualIncomeGbp > 0)) {
      return null;
    }
    const taxed = calculateIncomeMultipleRange({ ...incomeInput, propertyTax });
    return { low: taxed.lowPriceSolution, high: taxed.highPriceSolution };
  }
  return null;
}

/**
 * The loan "If rates change" starts from: typed, else the monthly payment tool's loan (or the low
 * end of its range), else the saved balance above £0.
 */
export const estimatesRateChangeLoan = (input: {
  typedLoanGbp: number | null;
  budgetEstimate: BudgetLoanEstimateResult;
  savedBalanceGbp: number | null;
}): number | null =>
  input.typedLoanGbp ??
  input.budgetEstimate.loanGbp ??
  input.budgetEstimate.lowLoanGbp ??
  (input.savedBalanceGbp && input.savedBalanceGbp > 0 ? input.savedBalanceGbp : null);

/**
 * The rate "If rates change" starts from: typed there, else typed in the monthly payment tool,
 * else the low end of its default band, else the saved rate above 0%.
 */
export const estimatesRateChangeRate = (input: {
  typedRatePct: number | null;
  loanToolRatePct: number | null;
  budgetEstimate: BudgetLoanEstimateResult;
  savedRatePct: number | null;
}): number | null =>
  input.typedRatePct ??
  input.loanToolRatePct ??
  input.budgetEstimate.lowAnnualRatePct ??
  (input.savedRatePct && input.savedRatePct > 0 ? input.savedRatePct : null);

/**
 * Whether a stamp duty figure is on screen, so the zone's one notice leads with "Unverified
 * estimate" (R6, copy guide 7.3).
 */
export const estimatesShowsStampDuty = (
  input: StampDutyInputs & { fromEstimate: StampDutyFromEstimate | null },
): boolean =>
  input.fromEstimate !== null
    ? stampDutyFromEstimateFigures(input.fromEstimate) !== null
    : estimateStampDuty(input) !== null;

// ---------------------------------------------------------------------------------------------
// Your details
// ---------------------------------------------------------------------------------------------

/** Which label the current housing payment takes: rent, mortgage payment or housing payment. */
export type CurrentHousingLabel = "rent" | "mortgage" | "housing";

export interface CurrentHousingFact {
  label: CurrentHousingLabel;
  monthly: number;
  /** Shown with "(estimate)". */
  estimated: boolean;
}

/** The current housing payment as a plain fact, or null when none is saved. */
export const currentHousingFact = (room: HousingRoom): CurrentHousingFact | null => {
  if (room.currentHousingMonthly === null) {
    return null;
  }
  const kind = room.currentHousingKind;
  return {
    label: kind === "rent" ? "rent" : kind === "mortgage" ? "mortgage" : "housing",
    monthly: room.currentHousingMonthly,
    estimated: room.currentHousingEstimated,
  };
};

// ---------------------------------------------------------------------------------------------
// The two loan tools
// ---------------------------------------------------------------------------------------------

/** "Deposit and buying costs" starts open when either already holds an amount above £0. */
export const depositDrawerStartsOpen = (
  depositGbp: number | null,
  buyingCostsGbp: number | null,
): boolean =>
  (depositGbp !== null && depositGbp > 0) || (buyingCostsGbp !== null && buyingCostsGbp > 0);

let rateTableMonth: string | undefined;
/** Month and year of the default rate table, for example "November 2026". */
export const rateTableMonthLabel = (): string => {
  if (rateTableMonth === undefined) {
    const [asOfYear, asOfMonth] = MORTGAGE_RATE_TABLE_AS_OF.split("-").map(Number);
    rateTableMonth = new Intl.DateTimeFormat("en-GB", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(Date.UTC(asOfYear as number, (asOfMonth as number) - 1, 1));
  }
  return rateTableMonth;
};

/** The monthly payment tool's fields: rate 0% to 12%, term 5 to 40 years. */
export const LOAN_FROM_PAYMENT_LIMITS: Readonly<{ ratePct: FieldLimits; termYears: FieldLimits }> =
  {
    ratePct: { min: 0, max: 12, step: 0.05 },
    termYears: { min: 5, max: 40, step: 1 },
  };

/** Which line sits under the rate: the default band, no band above 90%, or one rate. */
export type LoanRateHelper = "band" | "above-90" | "one-rate";

/** What the result block asks for when there is no figure. */
export type LoanFromPaymentPrompt = "payment" | "above-90" | "rate-or-deposit";

export interface LoanFromPaymentView {
  result: BudgetLoanEstimateResult;
  /** The default band in use (no rate typed), or null. */
  band: MortgageRateBand | null;
  rateHelper: LoanRateHelper;
  /** The band in use comes from a table more than six months old. */
  showsStaleNotice: boolean;
  figure: EstimateSpan | null;
  depositRow: EstimateDepositRow | null;
  prompt: LoanFromPaymentPrompt;
  /** Decimal places the term shows with: whole years none, a part year two. */
  termFractionDigits: number;
}

/** "From a monthly payment" (E39 sections 4a, 5, 6, 10a MA5). */
export function loanFromPaymentView(input: {
  monthlyPaymentGbp: number | null;
  annualRatePct: number | null;
  termYears: number;
  depositGbp: number | null;
  buyingCostsGbp: number | null;
  propertyTax: PropertyPriceTaxAnswers | null;
  referenceDate: Date;
}): LoanFromPaymentView {
  const { monthlyPaymentGbp, annualRatePct, termYears } = input;
  const result = calculateBudgetLoanEstimate({
    ...estimatesBudgetLoanInput(input),
    propertyTax: input.propertyTax,
  });
  const band = annualRatePct === null ? result.matchedRateBand : null;
  const above90LtvWithoutRate =
    annualRatePct === null &&
    result.netDepositGbp !== null &&
    result.netDepositGbp > 0 &&
    result.matchedRateBand === null &&
    (monthlyPaymentGbp ?? 0) > 0;

  let figure: EstimateSpan | null = null;
  if (result.loanGbp !== null) {
    figure = { kind: "one", value: result.loanGbp };
  } else if (result.lowLoanGbp !== null && result.highLoanGbp !== null) {
    figure = { kind: "range", low: result.lowLoanGbp, high: result.highLoanGbp };
  }

  let depositRow: EstimateDepositRow | null = null;
  if (result.netDepositGbp !== null && result.netDepositGbp > 0) {
    if (result.propertyPriceGbp !== null && result.ltvPct !== null) {
      depositRow = {
        depositGbp: result.netDepositGbp,
        propertyPrice: { kind: "one", value: result.propertyPriceGbp },
        loanToValuePct: { kind: "one", value: Math.round(result.ltvPct) },
      };
    } else if (
      result.lowPropertyPriceGbp !== null &&
      result.highPropertyPriceGbp !== null &&
      result.lowLtvPct !== null &&
      result.highLtvPct !== null
    ) {
      depositRow = rangeDepositRow(result.netDepositGbp, {
        lowPropertyPriceGbp: result.lowPropertyPriceGbp,
        highPropertyPriceGbp: result.highPropertyPriceGbp,
        lowLtvPct: result.lowLtvPct,
        highLtvPct: result.highLtvPct,
      });
    }
  }

  return {
    result,
    band,
    rateHelper: band ? "band" : above90LtvWithoutRate ? "above-90" : "one-rate",
    showsStaleNotice: band !== null && isMortgageRateTableStale(input.referenceDate),
    figure,
    depositRow,
    prompt: !(monthlyPaymentGbp && monthlyPaymentGbp > 0)
      ? "payment"
      : above90LtvWithoutRate
        ? "above-90"
        : "rate-or-deposit",
    termFractionDigits: Number.isInteger(termYears) ? 0 : 2,
  };
}

function rangeDepositRow(
  depositGbp: number,
  ends: {
    lowPropertyPriceGbp: number;
    highPropertyPriceGbp: number;
    lowLtvPct: number;
    highLtvPct: number;
  },
): EstimateDepositRow {
  return {
    depositGbp,
    propertyPrice: {
      kind: "range",
      low: ends.lowPropertyPriceGbp,
      high: ends.highPropertyPriceGbp,
    },
    loanToValuePct: {
      kind: "range",
      low: Math.round(ends.lowLtvPct),
      high: Math.round(ends.highLtvPct),
    },
  };
}

/** The income multiples a person can type: 0 to 10 times. */
export const INCOME_MULTIPLE_LIMITS: Readonly<{ min: number; max: number }> = { min: 0, max: 10 };

/** A typed multiple, or null when it is not a number from 0 to 10. */
export const readIncomeMultiple = (raw: string): number | null => {
  const parsed = Number(raw.trim());
  return Number.isFinite(parsed) &&
    parsed >= INCOME_MULTIPLE_LIMITS.min &&
    parsed <= INCOME_MULTIPLE_LIMITS.max
    ? parsed
    : null;
};

/** What a multiple field shows again after an unreadable entry: the one held, or the default. */
export const incomeMultipleFallback = (held: number, end: "low" | "high"): number =>
  held || (end === "low" ? DEFAULT_INCOME_MULTIPLE_LOW : DEFAULT_INCOME_MULTIPLE_HIGH);

export interface IncomeMultipleView {
  result: IncomeMultipleRangeResult;
  hasIncome: boolean;
  figure: EstimateSpan | null;
  depositRow: EstimateDepositRow | null;
  /** The note's parts: the combined income and the two multiples, or null without income. */
  note: { incomeGbp: number; lowMultiple: number; highMultiple: number } | null;
}

/** "From income" (E39 sections 4a, 6, 10a MA2). */
export function incomeMultipleView(input: {
  primaryAnnualIncomeGbp: number | null;
  secondAnnualIncomeGbp: number | null;
  lowMultiple: number;
  highMultiple: number;
  depositGbp: number | null;
  buyingCostsGbp: number | null;
  propertyTax: PropertyPriceTaxAnswers | null;
}): IncomeMultipleView {
  const result = calculateIncomeMultipleRange({
    ...estimatesIncomeInput(input),
    propertyTax: input.propertyTax,
  });
  const hasIncome = result.combinedAnnualIncomeGbp > 0;
  const figure: EstimateSpan | null = hasIncome
    ? result.lowLoanGbp === result.highLoanGbp
      ? { kind: "one", value: result.lowLoanGbp }
      : { kind: "range", low: result.lowLoanGbp, high: result.highLoanGbp }
    : null;
  const depositRow =
    hasIncome &&
    result.netDepositGbp !== null &&
    result.netDepositGbp > 0 &&
    result.lowPropertyPriceGbp !== null &&
    result.highPropertyPriceGbp !== null &&
    result.lowLtvPct !== null &&
    result.highLtvPct !== null
      ? rangeDepositRow(result.netDepositGbp, {
          lowPropertyPriceGbp: result.lowPropertyPriceGbp,
          highPropertyPriceGbp: result.highPropertyPriceGbp,
          lowLtvPct: result.lowLtvPct,
          highLtvPct: result.highLtvPct,
        })
      : null;
  return {
    result,
    hasIncome,
    figure,
    depositRow,
    note: hasIncome
      ? {
          incomeGbp: result.combinedAnnualIncomeGbp,
          lowMultiple: result.lowMultiple,
          highMultiple: result.highMultiple,
        }
      : null,
  };
}

// ---------------------------------------------------------------------------------------------
// If rates change
// ---------------------------------------------------------------------------------------------

/** The rate change tool's fields: rate 0% to 12%, the change 0.25 to 5 points. */
export const RATE_CHANGE_LIMITS: Readonly<{ ratePct: FieldLimits; deltaPct: FieldLimits }> = {
  ratePct: { min: 0, max: 12, step: 0.05 },
  deltaPct: { min: 0.25, max: 5, step: 0.25 },
};

let longMonthYearFormatter: Intl.DateTimeFormat | undefined;
/**
 * "March 2028" for a stored YYYY-MM-DD date, or null when it cannot be read. The long month, where
 * `formatIsoMonthYear` writes the short one ("Mar 2028") for the Mortgage page's line and charts.
 */
export function formatLongMonthYear(isoDate: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) {
    return null;
  }
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (!Number.isFinite(date.getTime())) {
    return null;
  }
  longMonthYearFormatter ??= new Intl.DateTimeFormat("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  return longMonthYearFormatter.format(date);
}

/** "point" for exactly 1, otherwise "points". */
export const rateChangeDeltaUnit = (deltaPct: number): "point" | "points" =>
  deltaPct === 1 ? "point" : "points";

/** Which note sits under the result: from the balance at the fix end, over the term, or none. */
export type RateChangeNote =
  | { kind: "fix-end"; balanceGbp: number; monthYear: string }
  | { kind: "term"; termYears: number; mortgageType: RepaymentType }
  | null;

export interface RateChangeView {
  /** The comparison, its whole-pound figures and the fix end's month, or null without inputs. */
  calculation:
    | (RateChange & { shown: ReturnType<typeof roundRateChange>; fixEndLabel: string | null })
    | null;
  /** The month the rate is fixed until, for the saved mortgage's basis line, or null. */
  fixedUntilLabel: string | null;
  deltaUnit: "point" | "points";
  note: RateChangeNote;
}

/**
 * "If rates change" (E39 sections 4c, 6, 10a MA5): the engine's comparison and rounding, the fix
 * end's month, which note shows and "point" or "points".
 */
export function rateChangeView(input: {
  loanGbp: number | null;
  annualRatePct: number | null;
  termYears: number | null;
  deltaPct: number;
  mortgageType: RepaymentType;
  fixEnd: FixedRateEndFact | null;
  currentMonthlyPaymentGbp: number | null;
}): RateChangeView {
  const result = selectRateChange(input);
  const calculation = result
    ? {
        ...result,
        shown: roundRateChange(result.rates),
        fixEndLabel: result.fixEndDate ? formatLongMonthYear(result.fixEndDate) : null,
      }
    : null;
  const { fixEnd, termYears } = input;
  let note: RateChangeNote = null;
  if (calculation?.fixEndLabel && calculation.balanceAtFixEndGbp !== null) {
    note = {
      kind: "fix-end",
      balanceGbp: Math.round(calculation.balanceAtFixEndGbp),
      monthYear: calculation.fixEndLabel,
    };
  } else if (calculation !== null && termYears !== null && termYears > 0) {
    note = { kind: "term", termYears, mortgageType: input.mortgageType };
  }
  return {
    calculation,
    fixedUntilLabel: fixEnd && !fixEnd.ended ? formatLongMonthYear(fixEnd.date) : null,
    deltaUnit: rateChangeDeltaUnit(input.deltaPct),
    note,
  };
}

/** The fix-end fact for a stored date, measured from the reference date, or null. */
export const rateChangeFixEnd = (
  fixEndDate: string | null,
  referenceDate: Date,
): FixedRateEndFact | null => (fixEndDate ? fixedRateEnd(fixEndDate, referenceDate) : null);

// ---------------------------------------------------------------------------------------------
// Stamp duty
// ---------------------------------------------------------------------------------------------

export interface StampDutyInputs {
  /** Property price typed in the scenario, in pounds. `null` until typed. */
  propertyPriceGbp: number | null;
  /** Where the property is. `null` until the user chooses: never prefilled (E39 MA7). */
  jurisdiction: UkPropertyTaxJurisdiction | null;
  /** Whether every buyer is a first-time buyer buying this as their main home. `null` until answered. */
  allFirstTimeBuyersMainHome: boolean | null;
}

/**
 * The solver's results for the property price the active loan tool works out (E39 S1c). `low` and
 * `high` are the two ends of the tool's range, the same result when it has one figure, and `null`
 * until the place and first-time buyer answers are in.
 */
export interface StampDutyFromEstimate {
  low: PropertyPriceSolution | null;
  high: PropertyPriceSolution | null;
}

/** True when the regime for this place has first-time buyer relief, so the question is asked. */
export const asksFirstTimeBuyerQuestion = (
  jurisdiction: UkPropertyTaxJurisdiction | null,
): boolean =>
  jurisdiction !== null && PROPERTY_TAX_REGIME_META[jurisdiction].hasFirstTimeBuyerRelief;

/**
 * The place and first-time buyer answers the engine needs, once every needed answer is in, or
 * `null`. The page passes these to the loan tools so the solver takes the tax off the deposit.
 */
export const stampDutyTaxAnswers = ({
  jurisdiction,
  allFirstTimeBuyersMainHome,
}: Pick<
  StampDutyInputs,
  "jurisdiction" | "allFirstTimeBuyersMainHome"
>): PropertyPriceTaxAnswers | null => {
  if (jurisdiction === null) {
    return null;
  }
  const asksFtb = asksFirstTimeBuyerQuestion(jurisdiction);
  if (asksFtb && allFirstTimeBuyersMainHome === null) {
    return null;
  }
  return { jurisdiction, isFirstTimeBuyer: asksFtb ? allFirstTimeBuyersMainHome === true : false };
};

/** The tax figure a solver result shows: at the solved price, or at a price equal to the loan when the deposit is short. */
export const solutionTax = (
  solution: PropertyPriceSolution | null,
): PropertyTransactionTaxResult | null => {
  if (solution?.status === "solved") {
    return solution.propertyTax;
  }
  if (solution?.status === "deposit-short") {
    return solution.propertyTaxAtLoan;
  }
  return null;
};

/**
 * The engine's estimate once every needed answer is in, or `null`. The figure is
 * `calculatePropertyTransactionTax` only.
 */
export const estimateStampDuty = ({
  propertyPriceGbp,
  jurisdiction,
  allFirstTimeBuyersMainHome,
}: StampDutyInputs): PropertyTransactionTaxResult | null => {
  if (propertyPriceGbp === null || !(propertyPriceGbp > 0)) {
    return null;
  }
  const answers = stampDutyTaxAnswers({ jurisdiction, allFirstTimeBuyersMainHome });
  if (answers === null) {
    return null;
  }
  return calculatePropertyTransactionTax({ propertyPriceGbp, ...answers });
};

/**
 * What the section shows for the solver's results: the low and high tax figures (the same when the
 * tool has one figure) and whether the deposit falls short at each end. `null` until both ends
 * have a result. A short deposit at the low end means it is short at the high end too, as tax
 * never falls when the loan rises.
 */
export const stampDutyFromEstimateFigures = (
  fromEstimate: StampDutyFromEstimate,
): {
  low: PropertyTransactionTaxResult;
  high: PropertyTransactionTaxResult;
  lowIsShort: boolean;
  highIsShort: boolean;
} | null => {
  const low = solutionTax(fromEstimate.low);
  const high = solutionTax(fromEstimate.high);
  if (low === null || high === null) {
    return null;
  }
  return {
    low,
    high,
    lowIsShort: fromEstimate.low?.status === "deposit-short",
    highIsShort: fromEstimate.high?.status === "deposit-short",
  };
};

let longDateFormatter: Intl.DateTimeFormat | undefined;
/** "1 April 2025": the full en-GB date for prose (copy guide 4.3). */
export const formatLongDate = (iso: string): string => {
  const [y, m, d] = iso.split("-").map(Number);
  longDateFormatter ??= new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  return longDateFormatter.format(Date.UTC(y as number, (m as number) - 1, d));
};

/** The engine's figure as returned: whole pounds stay whole, pence stay (SDLT is floored by the engine). */
export const formatTax = (value: number): string =>
  new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: Number.isInteger(value) ? 0 : 2,
  }).format(value);

/** "stamp duty" in England and Northern Ireland; the tax's own name in Scotland and Wales (MA7). */
export const taxLabel = (result: PropertyTransactionTaxResult): string =>
  result.regime === "SDLT" ? "stamp duty" : result.taxName;

/** What the section asks for when there is no figure. */
export type StampDutyPrompt = "price" | "place" | "rate" | "first-time-buyer";

export interface StampDutyView {
  /** The active loan tool supplies the price, so the section asks for none. */
  usesEstimate: boolean;
  asksFirstTimeBuyer: boolean;
  /** The result whose regime and dates the line uses (one place, so both ends share them). */
  result: PropertyTransactionTaxResult | null;
  /** "~£2,500" or "~£2,009 to ~£2,500", or null without a result. */
  figure: string | null;
  /** "stamp duty", or the tax's own name, with a result. */
  taxLabel: string | null;
  /** Whether the deposit falls short at both ends ("low") or only the higher one ("high"). */
  shortNote: "low" | "high" | null;
  prompt: StampDutyPrompt;
  ratesEffectiveFrom: string | null;
  sourcesCheckedOn: string | null;
}

/**
 * The stamp duty estimate (E39 S2 and S1c, section 10a MA7): with the active tool's price, the tax
 * the solver took off the deposit; otherwise the tax on a typed price.
 */
export function stampDutyView(
  input: StampDutyInputs & { fromEstimate: StampDutyFromEstimate | null },
): StampDutyView {
  const { propertyPriceGbp, jurisdiction, allFirstTimeBuyersMainHome, fromEstimate } = input;
  const usesEstimate = fromEstimate !== null;
  const typed = usesEstimate ? null : estimateStampDuty(input);
  const solved = fromEstimate ? stampDutyFromEstimateFigures(fromEstimate) : null;
  const result = solved ? solved.high : typed;

  // Every answer is in but the estimate has no result: only the monthly payment tool does this,
  // when no default rate band fits once the tax comes off the deposit and no rate is typed.
  const answersComplete =
    stampDutyTaxAnswers({ jurisdiction, allFirstTimeBuyersMainHome }) !== null;
  const prompt: StampDutyPrompt =
    !usesEstimate && (propertyPriceGbp === null || !(propertyPriceGbp > 0))
      ? "price"
      : jurisdiction === null
        ? "place"
        : usesEstimate && answersComplete
          ? "rate"
          : "first-time-buyer";

  let figure: string | null = null;
  if (solved) {
    figure =
      solved.low.taxGbp === solved.high.taxGbp
        ? `~${formatTax(solved.high.taxGbp)}`
        : `~${formatTax(solved.low.taxGbp)} to ~${formatTax(solved.high.taxGbp)}`;
  } else if (typed) {
    figure = `~${formatTax(typed.taxGbp)}`;
  }

  return {
    usesEstimate,
    asksFirstTimeBuyer: asksFirstTimeBuyerQuestion(jurisdiction),
    result,
    figure,
    taxLabel: result ? taxLabel(result) : null,
    shortNote: solved?.lowIsShort ? "low" : solved?.highIsShort ? "high" : null,
    prompt,
    ratesEffectiveFrom: result ? formatLongDate(result.ratesEffectiveFrom) : null,
    sourcesCheckedOn: result ? formatLongDate(result.sourcesCheckedOn) : null,
  };
}
