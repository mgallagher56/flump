import { resolveAccountSharePercent } from "./joint-share.js";
import {
  allocatePersonalAllowance,
  allowanceGoesToOtherIncomeFirst,
} from "./personal-allowance-allocation.js";
import type { PersonalAllowanceAllocation } from "./personal-allowance-allocation.js";
import {
  calculatePropertyProfit,
  calculateSelfAssessmentPayments,
  calculateTradingProfit,
} from "./uk-self-assessment.js";
import type { SelfAssessmentPayments } from "./uk-self-assessment.js";
import {
  calculateClass1AtMainRate,
  calculateClass4AnnualMaximum,
  calculateClass4Ni,
  calculateIncomeTaxOnTaxable,
  calculatePersonalAllowanceForYear,
  financeCostCreditRate,
  getUkTaxYearForDate,
  getUkTaxYearRules,
  propertyRatesFor,
  PENSION_RELIEF_BASIC_AMOUNT_GBP,
  reliefAtSourceGrossUp,
  resolveUkTaxYear,
  roundPence,
} from "./uk-tax-year.js";
import type { Class4AnnualMaximum, UkIncomeRates, UkTaxYearRules } from "./uk-tax-year.js";

export type TaxSource = "paye" | "self-employed" | "rental" | "savings";

export interface TaxRecord {
  id: string;
  userId: string;
  type: "income" | "expense";
  source: TaxSource;
  category: string;
  name: string;
  amount: number | string; // TypeORM decimal fields are often returned as strings in JSON
  frequency: "one-off" | "monthly" | "annual";
  date: string; // YYYY-MM-DD
  endDate: string | null; // YYYY-MM-DD
  notes: string | null;
  /**
   * The account the record describes (slice 7): a rental Property or its mortgage for rental
   * records, a savings account for savings records. null or missing when not linked.
   */
  accountId?: string | null;
  receiptFilename: string | null;
  receiptMimeType: string | null;
  /** Never returned by the API (E20-N15): receipts are fetched from the receipt route. */
  receiptData?: string | null;
  hasReceipt?: boolean;
  /**
   * The Google Drive file the stored receipt was copied from, for an "Open in Google Drive" link;
   * null or missing when it came from the device or from an older backend.
   */
  receiptDriveFileId?: string | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * The fields the tax maths reads. Callers that never hold receipts or row metadata (the MCP
 * context pack, E20-N15) pass this rather than inventing values for the rest of `TaxRecord`.
 */
export type TaxRecordFields = Omit<
  TaxRecord,
  | "userId"
  | "receiptFilename"
  | "receiptMimeType"
  | "receiptData"
  | "hasReceipt"
  | "receiptDriveFileId"
  | "createdAt"
  | "updatedAt"
>;

export interface UserProfile {
  id: string;
  userId: string;
  displayName: string | null;
  currency: string;
  country?: string;
  employmentType: "employed" | "self-employed" | "other" | null;
  annualSalary: number | string | null;
  monthlyTakeHome: number | string | null;
  hasSecondIncome: boolean;
  secondIncomeMonthly: number | string | null;
  hasRentalIncome: boolean;
  rentalIncomeMonthly: number | string | null;
  hasMortgage: boolean;
  propertyOwnershipShare: number | string;
  setupChecklistCompletedSteps: Array<string>;
}

/**
 * Residential finance costs not relieved in earlier years, entered once in the year they are used
 * (ITTOIA 2005 s.274AA(4)). The person's own figure, so the ownership share is not applied.
 */
export const FINANCE_COSTS_BROUGHT_FORWARD_CATEGORY = "finance_costs_brought_forward";

/** A record of finance costs brought forward: never a property cost or income of the year. */
export const isFinanceCostsBroughtForwardRecord = (record: {
  source: string;
  category: string;
}): boolean =>
  record.source === "rental" && record.category === FINANCE_COSTS_BROUGHT_FORWARD_CATEGORY;

/**
 * What a person pays into their own pension (a personal pension or SIPP) under relief at source.
 * The amount is what they paid, before the provider's top-up. It is filed under savings, since the
 * API's list of sources cannot grow while installed phone apps refuse one they do not know.
 */
export const PERSONAL_PENSION_CATEGORY = "personal_pension";

/** A pension payment the person made themselves: never a cost of any income. */
export const isPersonalPensionRecord = (record: { source: string; category: string }): boolean =>
  record.source === "savings" && record.category === PERSONAL_PENSION_CATEGORY;

/** An expense record that is no cost of the year, so no total of income after expenses counts it. */
export const isNotACostRecord = (record: { source: string; category: string }): boolean =>
  isFinanceCostsBroughtForwardRecord(record) || isPersonalPensionRecord(record);

interface TaxCategory {
  id: string;
  name: string;
  type: "income" | "expense";
}

/**
 * A source's categories from their ids and their names. The estimate reads only the ids; the names
 * are for the forms. Each list is marked pure, so a bundle with the estimate and no forms (the
 * marketing site) leaves the names out.
 */
function namedCategories<Id extends string>(
  ids: ReadonlyArray<Id>,
  names: Record<NoInfer<Id>, Omit<TaxCategory, "id">>,
): Array<TaxCategory> {
  return ids.map((id) => ({ id, ...names[id] }));
}

const RENTAL_CATEGORY_IDS = [
  "rental_income",
  "rent_rates_insurance",
  "legal_management_fees",
  "repairs_maintenance",
  "replace_domestic_items",
  "services_costs",
  "mortgage_interest",
  FINANCE_COSTS_BROUGHT_FORWARD_CATEGORY,
] as const;

export const RENTAL_CATEGORIES = /* @__PURE__ */ namedCategories(RENTAL_CATEGORY_IDS, {
  rental_income: { name: "Rental income", type: "income" },
  rent_rates_insurance: { name: "Rent, rates, insurance, ground rents", type: "expense" },
  legal_management_fees: { name: "Legal, management and other professional fees", type: "expense" },
  repairs_maintenance: { name: "Property repairs and maintenance", type: "expense" },
  replace_domestic_items: { name: "Replace domestic items", type: "expense" },
  services_costs: { name: "Costs of services provided", type: "expense" },
  mortgage_interest: {
    name: "Mortgage interest and other residential finance costs",
    type: "expense",
  },
  [FINANCE_COSTS_BROUGHT_FORWARD_CATEGORY]: {
    name: "Finance costs brought forward from earlier years",
    type: "expense",
  },
});

/** The self-employed turnover category: income the Self Assessment estimate counts as trading. */
export const SELF_EMPLOYED_INCOME_CATEGORY = "self_employed_income";

const SELF_EMPLOYED_CATEGORY_IDS = [
  SELF_EMPLOYED_INCOME_CATEGORY,
  "office_costs",
  "travel_costs",
  "clothing_costs",
  "staff_costs",
  "premises_costs",
  "legal_finance_fees",
  "advertising_marketing",
  "stock_raw_materials",
  "other_expenses",
] as const;

export const SELF_EMPLOYED_CATEGORIES = /* @__PURE__ */ namedCategories(
  SELF_EMPLOYED_CATEGORY_IDS,
  {
    [SELF_EMPLOYED_INCOME_CATEGORY]: { name: "Self-employed turnover or income", type: "income" },
    office_costs: { name: "Office, stationery, phone, internet, postage", type: "expense" },
    travel_costs: { name: "Car, van, travel expenses, fuel, parking", type: "expense" },
    clothing_costs: { name: "Uniforms, protective clothing", type: "expense" },
    staff_costs: { name: "Employee salaries, subcontractor costs", type: "expense" },
    premises_costs: { name: "Rent, rates, power, insurance", type: "expense" },
    legal_finance_fees: {
      name: "Accountant, solicitor, bank charges, business insurance",
      type: "expense",
    },
    advertising_marketing: { name: "Website, ads, marketing", type: "expense" },
    stock_raw_materials: { name: "Cost of goods sold, stock, raw materials", type: "expense" },
    other_expenses: { name: "Other business expenses", type: "expense" },
  },
);

const PAYE_CATEGORY_IDS = ["paye_salary", "paye_bonus", "paye_benefit", "paye_pension"] as const;

export const PAYE_CATEGORIES = /* @__PURE__ */ namedCategories(PAYE_CATEGORY_IDS, {
  paye_salary: { name: "Base PAYE salary", type: "income" },
  paye_bonus: { name: "Bonus, commission and overtime", type: "income" },
  paye_benefit: { name: "Taxable benefits in kind (P11D)", type: "income" },
  paye_pension: { name: "Employee pension contributions", type: "expense" },
});

const SAVINGS_CATEGORY_IDS = [
  "savings_interest",
  "dividend_income",
  "isa_interest",
  "investment_fees",
  PERSONAL_PENSION_CATEGORY,
] as const;

export const SAVINGS_CATEGORIES = /* @__PURE__ */ namedCategories(SAVINGS_CATEGORY_IDS, {
  savings_interest: { name: "Taxable bank and savings interest", type: "income" },
  dividend_income: { name: "Dividends from shares", type: "income" },
  isa_interest: { name: "ISA interest and returns (tax-free)", type: "income" },
  investment_fees: { name: "Investment management fees (not taken off for tax)", type: "expense" },
  [PERSONAL_PENSION_CATEGORY]: {
    name: "Payments into your own pension or SIPP",
    type: "expense",
  },
});

/** Every category with its source. Pure for the same reason: a top-level spread is kept otherwise. */
export const ALL_TAX_CATEGORIES = /* @__PURE__ */ (() => [
  ...PAYE_CATEGORIES.map((c) => ({ ...c, source: "paye" as const })),
  ...SELF_EMPLOYED_CATEGORIES.map((c) => ({ ...c, source: "self-employed" as const })),
  ...RENTAL_CATEGORIES.map((c) => ({ ...c, source: "rental" as const })),
  ...SAVINGS_CATEGORIES.map((c) => ({ ...c, source: "savings" as const })),
])();

export function getCategoriesForSource(source: TaxSource, type?: "income" | "expense") {
  let list: Array<{ id: string; name: string; type: "income" | "expense" }> = [];
  if (source === "rental") {
    list = RENTAL_CATEGORIES;
  } else if (source === "self-employed") {
    list = SELF_EMPLOYED_CATEGORIES;
  } else if (source === "paye") {
    list = PAYE_CATEGORIES;
  } else if (source === "savings") {
    list = SAVINGS_CATEGORIES;
  }

  if (type) {
    return list.filter((c) => c.type === type);
  }
  return list;
}

/**
 * Tax year ("YYYY/YY") containing a date. Delegates to getUkTaxYearForDate
 * (6 April boundary, no local time). Non-ISO strings fall back to Date parsing
 * so existing callers that pass full timestamps keep working.
 */
export function getTaxYearForDate(dateStr: string): string {
  if (/^\d{4}-\d{2}-\d{2}/.test(dateStr)) {
    return getUkTaxYearForDate(dateStr);
  }
  const date = new Date(dateStr);
  const pad = (n: number) => String(n).padStart(2, "0");
  return getUkTaxYearForDate(
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
  );
}

/**
 * Tax year ("YYYY/YY") a RECORD filed on `dateStr` belongs to, for listing and copying.
 * Same 6 April boundary as getTaxYearForDate (built on getUkTaxYearForDate): a record dated
 * 1-5 April belongs to the year that ends on 5 April (BE-08 M1). getRecordValueForMonth
 * buckets such a record into March so listing, copying and totals agree.
 */
export function getTaxYearForRecordDate(dateStr: string): string {
  return getTaxYearForDate(dateStr);
}

/**
 * Calendar month bucket ("YYYY-MM") for a record date. Records are bucketed by calendar month
 * (getMonthsForTaxYear), except 1-5 April, which belongs to the tax year ending on 5 April and
 * so is bucketed into that year's last month, March.
 */
export function getRecordBucketMonth(dateStr: string): string {
  const month = dateStr.slice(0, 7);
  const match = /^(\d{4})-04-0([1-5])/.exec(dateStr);
  return match ? `${match[1]}-03` : month;
}

/**
 * End date (YYYY-MM-DD) stored for an annual record: 5 April closing the tax year that
 * getTaxYearForRecordDate files `dateStr` under. The tax year starts on 6 April, so 6 April or
 * later ends 5 April of the following year, and 1 January to 5 April ends 5 April of the same
 * year (2024-04-01 ends 2024-04-05). The backend sets this on create and the BackfillAnnualTaxRecordEndDate migration mirrors it in SQL.
 */
export function getAnnualRecordEndDate(dateStr: string): string {
  const startYear = Number.parseInt(getTaxYearForRecordDate(dateStr).split("/")[0] || "0", 10);
  return `${startYear + 1}-04-05`;
}

export function getPreviousTaxYear(taxYear: string): string {
  const parts = taxYear.split("/");
  const startYear = Number.parseInt(parts[0] || "0", 10);
  if (Number.isNaN(startYear)) {
    return taxYear;
  }
  const prevStart = startYear - 1;
  return `${prevStart}/${startYear.toString().slice(-2)}`;
}

export function getNextTaxYear(taxYear: string): string {
  const parts = taxYear.split("/");
  const startYear = Number.parseInt(parts[0] || "0", 10);
  if (Number.isNaN(startYear)) {
    return taxYear;
  }
  const nextStart = startYear + 1;
  return `${nextStart}/${(nextStart + 1).toString().slice(-2)}`;
}

// Generate the 12 calendar months YYYY-MM for a tax year YYYY/YY. Record values are bucketed
// by calendar month; a record dated 1-5 April is bucketed into March (getRecordBucketMonth),
// so it counts in the year getTaxYearForRecordDate files it under.
export function getMonthsForTaxYear(taxYear: string): Array<string> {
  const parts = taxYear.split("/");
  const startYear = Number.parseInt(parts[0] || "0", 10);
  const months: Array<string> = [];
  // April to December of startYear
  for (let m = 4; m <= 12; m++) {
    months.push(`${startYear}-${m.toString().padStart(2, "0")}`);
  }
  // January to March of startYear + 1
  const endYear = startYear + 1;
  for (let m = 1; m <= 3; m++) {
    months.push(`${endYear}-${m.toString().padStart(2, "0")}`);
  }
  return months;
}

// Calculate the value of a record in a specific month YYYY-MM
export function getRecordValueForMonth(record: TaxRecordFields, monthYYYYMM: string): number {
  const amount =
    typeof record.amount === "string" ? Number.parseFloat(record.amount) : record.amount;
  if (!amount || Number.isNaN(amount)) {
    return 0;
  }
  const recordMonth = getRecordBucketMonth(record.date);

  if (record.frequency === "one-off") {
    return recordMonth === monthYYYYMM ? amount : 0;
  }

  if (record.frequency === "monthly") {
    if (recordMonth <= monthYYYYMM) {
      if (!record.endDate || getRecordBucketMonth(record.endDate) >= monthYYYYMM) {
        return amount;
      }
    }
    return 0;
  }

  if (record.frequency === "annual") {
    // E23 D16 / D-7-A: an annual record is a once-a-year figure filed under the tax year that
    // contains its `date` (record rule, getTaxYearForRecordDate). It contributes exactly once,
    // in the month of its date, and never repeats on later anniversaries, whatever `endDate`
    // says (a later endDate does not make it recur). Distinct years need distinct records.
    return recordMonth === monthYYYYMM ? amount : 0;
  }

  return 0;
}

export function getRecordAnnualTotalForTaxYear(record: TaxRecordFields, taxYear: string): number {
  const months = getMonthsForTaxYear(taxYear);
  let total = 0;
  for (const month of months) {
    total += getRecordValueForMonth(record, month);
  }
  return total;
}

export function isRecordActiveInTaxYear(record: TaxRecordFields, taxYear: string): boolean {
  return getRecordAnnualTotalForTaxYear(record, taxYear) > 0;
}

interface RecordedTotals {
  income: number;
  expenses: number;
}

/**
 * Income and costs recorded for one tax year, as entered, before any allowance. Finance costs
 * brought forward and pension payments are left out: neither is a cost of the year. Optionally for
 * one source.
 */
export function recordedTotalsForTaxYear(
  records: ReadonlyArray<TaxRecordFields>,
  taxYear: string,
  source?: TaxSource,
): RecordedTotals {
  let income = 0;
  let expenses = 0;
  for (const r of records) {
    if (source !== undefined && r.source !== source) {
      continue;
    }
    if (isNotACostRecord(r)) {
      continue;
    }
    const yearly = getRecordAnnualTotalForTaxYear(r, taxYear);
    if (r.type === "income") {
      income += yearly;
    } else {
      expenses += yearly;
    }
  }
  return { income, expenses };
}

/** A record copied to another tax year, ready to be saved as a new one. */
export type CopiedTaxRecord = Omit<TaxRecord, "id" | "userId" | "createdAt" | "updatedAt">;

/**
 * True when a monthly record counts up to the end of `sourceTaxYear`, or past it. Copying a record
 * ends it on 31 March, so one that ends there is copied just as it was before it was ended.
 */
function runsToTaxYearEnd(record: TaxRecordFields, sourceTaxYear: string): boolean {
  const lastMonth = getMonthsForTaxYear(sourceTaxYear).at(-1) ?? "";
  return (
    record.frequency === "monthly" &&
    (!record.endDate || getRecordBucketMonth(record.endDate) >= lastMonth)
  );
}

/**
 * A record of `sourceTaxYear` copied to `targetTaxYear`. Dates move by whole years, except that the
 * copy starts on 6 April of the target year when the record was already running as the source year
 * began, or runs to its end or past it and the target year is later: no month falls between the
 * earlier record's end and the copy's start. A copy that would run on into a year the original
 * already counts in ends on 31 March, or on 5 April if it starts after that.
 */
export function buildCopiedRecordForTaxYear(
  record: TaxRecordFields,
  targetTaxYear: string,
  amountOverride?: number,
  sourceTaxYear: string = getTaxYearForRecordDate(record.date),
): CopiedTaxRecord {
  const recordTaxYear = getTaxYearForRecordDate(record.date);
  const sourceStartYear = Number.parseInt(sourceTaxYear.split("/")[0] || "0", 10);
  const targetStartYear = Number.parseInt(targetTaxYear.split("/")[0] || "0", 10);
  const yearDiff =
    Number.isNaN(sourceStartYear) || Number.isNaN(targetStartYear)
      ? 1
      : targetStartYear - sourceStartYear;

  const shiftDateString = (dStr: string | null) => {
    if (!dStr) {
      return null;
    }
    const parts = dStr.split("-");
    if (parts.length !== 3) {
      return dStr;
    }
    const y = Number.parseInt(parts[0] || "0", 10) + yearDiff;
    // 29 Feb has no equivalent in a non-leap year: use 28 Feb rather than an invalid date.
    const isLeapYear = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    const day = parts[1] === "02" && parts[2] === "29" && !isLeapYear ? "28" : parts[2];
    return `${y}-${parts[1]}-${day}`;
  };

  const runsOn = targetStartYear > 0 && runsToTaxYearEnd(record, sourceTaxYear);
  const newDate =
    (runsOn && yearDiff > 0) || recordTaxYear < sourceTaxYear
      ? `${targetStartYear}-04-06`
      : shiftDateString(record.date) || record.date;
  let newEndDate = shiftDateString(record.endDate);
  if (runsOn) {
    const stillAhead = yearDiff > 0 && (!record.endDate || record.endDate >= newDate);
    const lastDay = `${targetStartYear + 1}-${newDate > `${targetStartYear + 1}-03-31` ? "04-05" : "03-31"}`;
    newEndDate = stillAhead ? record.endDate : lastDay;
  }

  // Shift name year references if present e.g. (2024/25) -> (2025/26), 24/25 -> 25/26
  let newName = record.name;
  if (recordTaxYear && targetTaxYear) {
    const shortSourceYear = `${recordTaxYear.slice(2, 4)}/${recordTaxYear.slice(5, 7)}`;
    const shortTargetYear = `${targetTaxYear.slice(2, 4)}/${targetTaxYear.slice(5, 7)}`;
    newName = newName.replace(recordTaxYear, targetTaxYear);
    newName = newName.replace(shortSourceYear, shortTargetYear);
  }

  const finalAmount =
    amountOverride !== undefined
      ? amountOverride
      : typeof record.amount === "string"
        ? Number.parseFloat(record.amount)
        : record.amount;

  return {
    name: newName,
    source: record.source,
    type: record.type,
    category: record.category,
    amount: finalAmount,
    frequency: record.frequency,
    date: newDate,
    endDate: newEndDate,
    notes: record.notes
      ? `Copied from ${sourceTaxYear}: ${record.notes}`
      : `Copied from ${sourceTaxYear}`,
    receiptFilename: null,
    receiptMimeType: null,
    receiptData: null,
  };
}

/**
 * Where a person's share of a rental record comes from (owner decision 6, slice 7): the account
 * the record is linked to, else one share for unlinked records with a basis saying why.
 */
export interface RentalShares {
  /** Share (0 to 100) of each rental Property and buy-to-let mortgage account, by account id. */
  byAccountId: Readonly<Record<string, number>>;
  unlinked: {
    share: number;
    /**
     * `only-rental`: the one rental property's share, or the share all of them have in common;
     * `shares-differ`: rental properties with different shares, so an unlinked record is counted
     * in full until it is linked; `no-rental-property`: no rental property account, so in full.
     */
    basis: "only-rental" | "shares-differ" | "no-rental-property";
  };
}

/** The account fields `rentalSharesFromAccounts` reads. */
export interface RentalShareAccount {
  /** Accounts without an id are skipped: no record can point at them. */
  id?: string | null;
  type?: string | null;
  accountSubtype?: string | null;
  ownership?: string | null;
  sharePercent?: number | string | null;
  linkedAccountId?: string | null;
}

const isRentalProperty = (a: RentalShareAccount) =>
  a.type === "Property" && a.accountSubtype === "rental";

/**
 * The share of each rental property and of each mortgage, from the accounts (owner decision 6). A
 * rental record can be linked to any mortgage (the loan whose interest is the finance cost), so a
 * record linked to one takes that loan's share; a property and its mortgage can have different
 * shares (decision 14). The unlinked share is worked out from the rental properties only.
 */
export function rentalSharesFromAccounts(
  accounts: ReadonlyArray<RentalShareAccount>,
): RentalShares {
  const byAccountId: Record<string, number> = {};
  const withIds = accounts.filter(
    (a): a is RentalShareAccount & { id: string } => typeof a.id === "string",
  );
  const rentalIds = new Set(withIds.flatMap((a) => (isRentalProperty(a) ? [a.id] : [])));
  for (const a of withIds) {
    if (isRentalProperty(a) || a.type === "Mortgage") {
      byAccountId[a.id] = resolveAccountSharePercent(a);
    }
  }
  const propertyShares = [
    ...new Set(
      [...rentalIds].map((id) => {
        const share = byAccountId[id];
        // Unreachable: the loop above sets a share for every rental property's id.
        if (share === undefined) {
          throw new Error(`No share for rental property ${id}`);
        }
        return share;
      }),
    ),
  ];
  // The shares are numbers, so the first is undefined only for none and the second only for one.
  const [firstShare, secondShare] = propertyShares;
  const unlinked: RentalShares["unlinked"] =
    firstShare === undefined
      ? { share: 100, basis: "no-rental-property" }
      : secondShare === undefined
        ? { share: firstShare, basis: "only-rental" }
        : { share: 100, basis: "shares-differ" };
  return { byAccountId, unlinked };
}

/**
 * The person's share of one rental record, as a percentage: the share of the account it is linked
 * to, else the share for unlinked records. Without `rentalShares`, `fallback` applies to every record.
 */
export function rentalShareForRecord(
  record: Pick<TaxRecordFields, "accountId">,
  rentalShares: RentalShares | undefined,
  fallback: number,
): number {
  if (!rentalShares) {
    return fallback;
  }
  const linked =
    record.accountId !== null && record.accountId !== undefined
      ? rentalShares.byAccountId[record.accountId]
      : undefined;
  return linked ?? rentalShares.unlinked.share;
}

export interface UkTaxCalculationOptions {
  /** Residential finance costs not relieved in earlier years (ITTOIA 2005 s.274AA(4)). */
  financeCostsBroughtForward?: number;
  /**
   * Where the person pays Income Tax. Scottish rates apply to non-savings income only (ITA 2007
   * s.11A); savings and dividends stay on UK rates and bands. Default England, Wales and NI.
   */
  region?: "SCOTLAND" | "ENGLAND_NI_WALES";
  /**
   * The share of each rental record, by the account it is linked to (slice 7). When left out,
   * `propertyOwnershipShare` applies to every rental record, as before.
   */
  rentalShares?: RentalShares;
  /**
   * How the employee pension in the `paye_pension` records is paid. Under salary sacrifice the
   * sacrificed amount is not pay, so it lowers the pay Class 1 is on as well as the pay Income Tax
   * is on. Net pay (false, or left out) lowers only the pay Income Tax is on. Income Tax is the
   * same either way. Callers pass the saved method through `estimateOptionsFor`.
   */
  isSalarySacrifice?: boolean;
}

/**
 * A year's payments into the person's own pension under relief at source, and what they do to the
 * bill. Rules: docs/audit/plans/decisions/2026-12-24-pension-payments.md.
 */
export interface PensionPaymentsRelief {
  /** What the person paid. */
  paid: number;
  /** The same with the basic rate top-up, before the limit: `paid` / 0.8 (FA 2004 s.192(1)). */
  withTopUp: number;
  /**
   * The most that gets relief, top-up included: the year's UK earnings, or 3,600 if that is more,
   * less what a net-pay pension already used (FA 2004 s.190).
   */
  limit: number;
  /** The part that gets relief, top-up included: `withTopUp`, never more than `limit`. */
  relieved: number;
  /** Income Tax the payments save on top of the top-up. */
  extraRelief: number;
  /** The Personal Allowance as it would be without the payments. */
  allowanceWithout: number;
}

export interface TaxCalculationResult {
  taxYear: string;
  payeSalary: number;
  propertyOwnershipShare: number;

  // PAYE
  payeIncomeGross: number;
  payeExpenses: number;
  effectivePayeSalary: number;

  // Rental totals (100% and owned share)
  rentalIncomeGross: number;
  rentalExpensesExclInterest: number;
  rentalMortgageInterest: number;
  rentalProfitBeforeInterest: number;
  rentalProfitPostInterest: number; // For normal P&L reporting

  rentalIncomeGrossShare: number;
  rentalExpensesExclInterestShare: number;
  rentalMortgageInterestShare: number;
  rentalProfitBeforeInterestShare: number; // Used for UK taxable income
  rentalProfitPostInterestShare: number; // Used for owned profit share

  // Self Employed totals
  seIncomeGross: number;
  seExpenses: number;
  /** Taxable profit: income less the recorded costs, or less the trading allowance if larger. */
  seProfit: number;
  /** Trading allowance deducted in place of the recorded costs (0 when the costs were used). */
  tradingAllowanceUsed: number;
  /** Property allowance deducted in place of the recorded costs and finance cost relief. */
  propertyAllowanceUsed: number;
  /**
   * True when the recorded costs and the property allowance give the same total tax, including
   * when there is no rent for the allowance to cover. On a tie the estimate keeps the recorded
   * costs, so `propertyAllowanceUsed` is 0.
   */
  propertyRoutesTie: boolean;

  // Savings & Dividends totals
  savingsInterestGross: number;
  isaInterestGross: number;
  dividendIncomeGross: number;
  /** Investment fees recorded. Reported only: they do not reduce the tax (ITTOIA 2005 s.370, s.384). */
  savingsExpenses: number;
  personalSavingsAllowance: number;
  dividendAllowance: number;
  taxableSavingsInterest: number;
  taxableDividends: number;
  /** Interest the starting rate for savings (0%) covers, after the Personal Allowance. */
  startingRateForSavingsUsed: number;
  /** Interest the Personal Savings Allowance covers, after the two above it. */
  personalSavingsAllowanceUsed: number;
  /** Dividends the dividend allowance covers, after the Personal Allowance. */
  dividendAllowanceUsed: number;
  /**
   * Tax on savings interest as it would be without the rent. Extra savings tax the rent causes
   * (a higher band, a smaller allowance) is in `rentalPropertyTaxDueBeforeCredit`.
   */
  savingsTaxDue: number;
  /** Tax on dividends as it would be without the rent, on the same rule as `savingsTaxDue`. */
  dividendTaxDue: number;

  // Combined taxable income
  totalGrossIncome: number; // PAYE + SE Profit + Rental Profit Before Interest Share + Savings + Dividends
  personalAllowance: number;
  /**
   * Where the Personal Allowance is set: the allocation with the lowest bill (ITA 2007 s.25(2);
   * from 2027/28 against other income first, s.25(3A)). The three add up to the allowance used,
   * which is the allowance or the total income if less. Taxable non-savings income is the
   * non-savings income less `allowanceOnNonSavings`.
   */
  allowanceOnNonSavings: number;
  allowanceOnSavings: number;
  allowanceOnDividends: number;
  totalTaxableIncome: number;
  /** Payments into the person's own pension, with the top-up and the relief they bring. */
  pensionPayments: PensionPaymentsRelief;

  // Tax breakdowns
  // Each line is the tax as it would be without the pension payments, so the lines less
  // `pensionPayments.extraRelief` add up to the bill.
  payeTaxDue: number; // Base tax on PAYE salary alone
  /**
   * Tax on the salary and the self-employed profit together, with the allowance tapered by those two
   * only, minus the PAYE tax. The profit is non-savings income, so it comes before savings and
   * dividends (ITA 2007 s.16): the allowance savings and dividends take away is not counted here.
   */
  seTaxDue: number;
  /**
   * Income Tax on the salary from the Personal Allowance that savings interest and dividends take
   * away above £100,000 (ITA 2007 s.35). Part of the bill still to pay: PAYE sees only the salary.
   */
  allowanceTaperTaxDue: number;
  /**
   * Class 4 National Insurance on the self-employed profit, after the annual maximum (SSCR 2001
   * reg 100) for someone who also pays Class 1 on a salary.
   */
  seClass4NIDue: number;
  /** Class 4 on the profit before the annual maximum: the profit's own 6% and 2%. */
  class4BeforeAnnualMaximum: number;
  /**
   * The Class 1 at the main rate the annual maximum assumes: the standard amount (annual method,
   * category A, one job) on the salary with bonus, commission and overtime. Benefit records do
   * not add to it (they carry no primary Class 1). A logged pension lowers it only under salary
   * sacrifice (`isSalarySacrifice`), where the saved salary is the pay before the sacrifice and the
   * sacrificed amount is not pay; a net-pay pension lowers the pay Income Tax is on, not Class 1
   * pay. When the method is not answered the estimate takes net pay, so a sacrificer who has not
   * answered gets Class 1 too high and Class 4 too low. The Class 1 actually taken is not an
   * input. 0 with no salary.
   */
  class1AssumedAtMainRate: number;
  /** True when the annual maximum lowered Class 4 (`seClass4NIDue` below `class4BeforeAnnualMaximum`). */
  class4AnnualMaximumApplied: boolean;
  /**
   * The annual maximum as reg 100(3) works it out, with its Case and steps, so a working can show
   * how a lowered Class 4 is reached. With no Class 1 it is never below the Class 4 on the profit.
   */
  class4AnnualMaximum: Class4AnnualMaximum;
  rentalPropertyTaxDueBeforeCredit: number;
  rentalPropertyTaxCredit: number; // Section 24 credit
  rentalPropertyTaxDueAfterCredit: number;
  /** Finance costs not relieved in earlier years, brought into this year. */
  financeCostsBroughtForward: number;
  /**
   * Finance costs not relieved this year, which carry forward to the next (ITTOIA 2005
   * s.274AA(4)): the finance costs and the amount brought forward, less the amount used.
   */
  financeCostsCarriedForward: number;

  totalIncomeTaxDue: number;
  totalNIDue: number;
  totalTaxDue: number; // Total combined tax due (Income Tax + NI)
  netAdditionalTaxToPay: number; // totalTaxDue - PAYE tax already paid
  /**
   * PAYE tax beyond the year's whole bill, which would be repaid: totalTaxDue below the PAYE tax.
   * It happens when the extra relief on pension payments is more than the rest of the bill, or when
   * the finance cost credit is more than the tax on the rent and there is too little other tax for
   * it to come off (the Scottish 19% starter rate). 0 otherwise.
   */
  estimatedRepayment: number;
  /**
   * When `netAdditionalTaxToPay` is due: the bill on 31 January after the year, plus payments on
   * account towards the next year when they apply. PAYE tax counts as taken at source.
   */
  payments: SelfAssessmentPayments;
}

/** The tax lines that stay as they are without pension relief, which has a line of its own. */
type TaxLines = Pick<
  TaxCalculationResult,
  | "savingsTaxDue"
  | "dividendTaxDue"
  | "seTaxDue"
  | "allowanceTaperTaxDue"
  | "rentalPropertyTaxDueBeforeCredit"
  | "rentalPropertyTaxCredit"
  | "rentalPropertyTaxDueAfterCredit"
>;

/** One working of the year's tax: its tax lines, and everything else. */
interface AssessedYear {
  lines: TaxLines;
  year: Omit<TaxCalculationResult, keyof TaxLines | "pensionPayments">;
}

/** One of the two ways the year's property income can be taxed. */
interface PropertyRoute {
  rentalProfitBeforeInterestShare: number;
  /** Finance costs that earn the Section 24 credit on this route, brought-forward included. */
  creditableFinanceCosts: number;
  propertyAllowanceUsed: number;
  /** The same year without the rent, used only to split the bill. */
  isWithoutRental?: boolean;
}

export function calculateUKTax(
  taxYear: string,
  records: Array<TaxRecordFields>,
  payeSalary: number,
  propertyOwnershipShare: number,
  options: UkTaxCalculationOptions = {},
): TaxCalculationResult {
  // Strict (E22): an unsupported year throws UnsupportedUkTaxYearError instead of
  // silently using 2024/25. Callers should check classifyUkTaxYear() first.
  // Every rate, threshold and band comes from the year's rules (uk-tax-year.ts): this ledger adds
  // up the records and stacks the income types, and holds no rate table of its own.
  const yearRules = getUkTaxYearRules(resolveUkTaxYear(taxYear));
  const ewni = yearRules.ewni;
  const months = getMonthsForTaxYear(taxYear);

  // 1. Calculate Gross Totals for all 4 sources
  let rentalIncomeGross = 0;
  let rentalExpensesExclInterest = 0;
  let rentalMortgageInterest = 0;

  let seIncomeGross = 0;
  let seExpenses = 0;

  let payeIncomeGross = 0;
  let payeExpenses = 0;

  let savingsInterestGross = 0;
  let isaInterestGross = 0;
  let dividendIncomeGross = 0;
  let savingsExpenses = 0;
  let pensionPaid = 0;

  const rentalRecordValues = new Map<string, Array<number>>();
  const seRecordValues = new Map<string, Array<number>>();
  const payeRecordValues = new Map<string, Array<number>>();
  const savingsRecordValues = new Map<string, Array<number>>();

  // Setup containers
  for (const id of RENTAL_CATEGORY_IDS) {
    rentalRecordValues.set(
      id,
      months.map(() => 0),
    );
  }
  for (const id of SELF_EMPLOYED_CATEGORY_IDS) {
    seRecordValues.set(
      id,
      months.map(() => 0),
    );
  }
  for (const id of PAYE_CATEGORY_IDS) {
    payeRecordValues.set(
      id,
      months.map(() => 0),
    );
  }
  for (const id of SAVINGS_CATEGORY_IDS) {
    savingsRecordValues.set(
      id,
      months.map(() => 0),
    );
  }

  for (const record of records) {
    // Counted once, below, not month by month.
    if (isFinanceCostsBroughtForwardRecord(record)) {
      continue;
    }
    for (const [i, month] of months.entries()) {
      const val = getRecordValueForMonth(record, month);
      if (val > 0) {
        if (record.source === "rental") {
          const arr = rentalRecordValues.get(record.category);
          if (arr?.[i] !== undefined) {
            arr[i] = (arr[i] ?? 0) + val;
          }
        } else if (record.source === "self-employed") {
          const arr = seRecordValues.get(record.category);
          if (arr?.[i] !== undefined) {
            arr[i] = (arr[i] ?? 0) + val;
          }
        } else if (record.source === "paye") {
          const arr = payeRecordValues.get(record.category);
          if (arr?.[i] !== undefined) {
            arr[i] = (arr[i] ?? 0) + val;
          }
        } else if (record.source === "savings") {
          const arr = savingsRecordValues.get(record.category);
          if (arr?.[i] !== undefined) {
            arr[i] = (arr[i] ?? 0) + val;
          }
        }
      }
    }
  }

  // Sum Rental
  // Finance costs brought forward: one figure for one year, counted once in the tax year of its
  // date whatever its frequency, and only as a rental expense. Not a cost of this year: it joins
  // the finance costs below (ITTOIA 2005 s.274A(3)(c)).
  let financeCostsBroughtForwardRecords = 0;
  for (const record of records) {
    if (!isFinanceCostsBroughtForwardRecord(record) || record.type !== "expense") {
      continue;
    }
    if (getTaxYearForRecordDate(record.date) !== taxYear) {
      continue;
    }
    const amount =
      typeof record.amount === "string" ? Number.parseFloat(record.amount) : record.amount;
    if (amount > 0) {
      financeCostsBroughtForwardRecords += amount;
    }
  }
  for (const [catId, arr] of rentalRecordValues) {
    const sum = arr.reduce((a, b) => a + b, 0);
    if (catId === "rental_income") {
      rentalIncomeGross += sum;
    } else if (catId === "mortgage_interest") {
      rentalMortgageInterest += sum;
    } else {
      rentalExpensesExclInterest += sum;
    }
  }

  // Sum Self Employed
  for (const [catId, arr] of seRecordValues) {
    const sum = arr.reduce((a, b) => a + b, 0);
    if (catId === "self_employed_income") {
      seIncomeGross += sum;
    } else {
      seExpenses += sum;
    }
  }

  // Sum PAYE. Salary records are kept apart from bonus, commission, overtime and benefits so
  // the extras add to the salary instead of replacing it (C-10).
  let payeSalaryRecords = 0;
  let payeExtrasRecords = 0;
  // Benefits in kind are taxable pay but carry no employee Class 1 (the employer pays Class 1A).
  let payeBenefitRecords = 0;
  for (const [catId, arr] of payeRecordValues) {
    const sum = arr.reduce((a, b) => a + b, 0);
    if (catId === "paye_pension") {
      payeExpenses += sum;
    } else if (catId === "paye_salary") {
      payeSalaryRecords += sum;
    } else {
      payeExtrasRecords += sum;
      if (catId === "paye_benefit") {
        payeBenefitRecords += sum;
      }
    }
  }
  payeIncomeGross = payeSalaryRecords + payeExtrasRecords;

  // Sum Savings & Dividends
  for (const [catId, arr] of savingsRecordValues) {
    const sum = arr.reduce((a, b) => a + b, 0);
    if (catId === "savings_interest") {
      savingsInterestGross += sum;
    } else if (catId === "isa_interest") {
      isaInterestGross += sum;
    } else if (catId === "dividend_income") {
      dividendIncomeGross += sum;
    } else if (catId === "investment_fees") {
      savingsExpenses += sum;
    } else if (catId === PERSONAL_PENSION_CATEGORY) {
      pensionPaid += sum;
    }
  }

  // Effective PAYE salary. A salary record for the whole year (frequency "annual") is the year's
  // salary and stands in for the saved one. Otherwise the salary is built month by month: a month
  // with a logged payslip uses what was logged, and every other month uses a twelfth of the saved
  // salary, so one payslip never replaces the whole salary. Bonus, commission, overtime and benefit
  // records add to that base (C-10); logged employee pension comes off.
  //
  // Months are counted by pay date, not by bucket: someone paid on the 1st has twelve pay dates in
  // the tax year, 1 May to 1 April, and the 1 April payslip is bucketed into March beside the
  // 1 March one. Counting buckets would leave April looking unpaid and add a thirteenth month.
  const hasAnnualSalaryRecord = records.some(
    (r) =>
      r.source === "paye" &&
      r.category === "paye_salary" &&
      r.frequency === "annual" &&
      getRecordAnnualTotalForTaxYear(r, taxYear) > 0,
  );
  const paidMonths = new Set<string>();
  for (const r of records) {
    if (r.source !== "paye" || r.category !== "paye_salary") {
      continue;
    }
    if (r.frequency === "one-off") {
      if (getRecordAnnualTotalForTaxYear(r, taxYear) > 0) {
        paidMonths.add(r.date.slice(0, 7));
      }
    } else if (r.frequency === "monthly") {
      for (const month of months) {
        if (getRecordValueForMonth(r, month) > 0) {
          paidMonths.add(month);
        }
      }
    }
  }
  const monthsWithoutPayslip = Math.max(0, months.length - paidMonths.size);
  const basePayeSalary = hasAnnualSalaryRecord
    ? payeSalaryRecords
    : payeSalaryRecords + (payeSalary * monthsWithoutPayslip) / months.length;
  const effectivePayeSalary = Math.max(0, basePayeSalary + payeExtrasRecords - payeExpenses);
  // The pay Class 1 is on: salary, bonus, commission and overtime. Benefits in kind carry no
  // employee Class 1, so they come off. A net-pay pension lowers the pay Income Tax is on but not
  // the pay Class 1 is on. Under salary sacrifice the sacrificed amount is not pay at all, so the
  // logged pension comes off Class 1 pay too.
  const sacrificed = options.isSalarySacrifice === true ? payeExpenses : 0;
  const class1Pay = Math.max(
    0,
    basePayeSalary + payeExtrasRecords - payeBenefitRecords - sacrificed,
  );

  // Profits as recorded (for profit and loss reporting; no allowance).
  const rentalProfitBeforeInterest = Math.max(0, rentalIncomeGross - rentalExpensesExclInterest);
  const rentalProfitPostInterest = Math.max(0, rentalProfitBeforeInterest - rentalMortgageInterest);
  // Taxable trading profit: the recorded costs or the trading allowance, whichever is larger.
  const trading = calculateTradingProfit(seIncomeGross, seExpenses, yearRules);
  const seProfit = trading.profit;

  // Ownership shares, per record: the share of the account a record is linked to, else the
  // share for unlinked records (owner decision 6). Without `rentalShares` one share applies to
  // every record, as before. All of a person's UK lettings are one property business, so a loss
  // on one property is set against the profit on another before the share is compared.
  const region = options.region ?? "ENGLAND_NI_WALES";
  const rentalShares = options.rentalShares;
  const shareOf = (record: TaxRecordFields): number =>
    rentalShareForRecord(record, rentalShares, propertyOwnershipShare);
  const unlinkedShare = rentalShares ? rentalShares.unlinked.share : propertyOwnershipShare;
  const rentalCategoryIds = new Set<string>(RENTAL_CATEGORY_IDS);
  let rentalIncomeGrossShare = 0;
  let rentalExpensesExclInterestShare = 0;
  let rentalMortgageInterestShare = 0;
  for (const record of records) {
    if (record.source !== "rental" || isFinanceCostsBroughtForwardRecord(record)) {
      continue;
    }
    if (!rentalCategoryIds.has(record.category)) {
      continue;
    }
    const yearly = getRecordAnnualTotalForTaxYear(record, taxYear) * (shareOf(record) / 100);
    if (record.category === "rental_income") {
      rentalIncomeGrossShare += yearly;
    } else if (record.category === "mortgage_interest") {
      rentalMortgageInterestShare += yearly;
    } else {
      rentalExpensesExclInterestShare += yearly;
    }
  }
  const rentalProfitBeforeInterestShareRecorded = Math.max(
    0,
    rentalIncomeGrossShare - rentalExpensesExclInterestShare,
  );

  // Property income can be taxed two ways. With the recorded costs, finance costs earn the
  // Section 24 credit. With the property allowance, neither the costs nor the finance cost credit
  // can be claimed. A return can use either, so the estimate works out both and keeps the one with
  // the lower total. With no rental income both routes are the same.
  // Finance costs not relieved in earlier years join this year's (ITTOIA 2005 s.274A(3)(c)). The
  // amount is already the person's own, so the ownership share is not applied to it.
  const financeCostsBroughtForward =
    Math.max(0, options.financeCostsBroughtForward ?? 0) + financeCostsBroughtForwardRecords;

  // Payments into the person's own pension. Relief is given up to the year's UK earnings, or the
  // basic amount if that is more (FA 2004 s.190): pay with bonuses and taxable benefits (s.189(2)(a))
  // and trading profit, never rent, interest or dividends. Contributions under net pay use the same
  // limit; an amount sacrificed is not pay, so it only lowers the earnings.
  const ukEarnings = Math.max(0, basePayeSalary + payeExtrasRecords - sacrificed) + seProfit;
  const netPayPension = payeExpenses - sacrificed;
  const reliefLimit = Math.max(
    0,
    Math.max(PENSION_RELIEF_BASIC_AMOUNT_GBP, ukEarnings) - netPayPension,
  );
  const pensionWithTopUp = roundPence(pensionPaid * reliefAtSourceGrossUp(yearRules));
  const pensionRelieved = roundPence(Math.min(pensionWithTopUp, reliefLimit));

  const withCosts = assessWithRelief({
    rentalProfitBeforeInterestShare: rentalProfitBeforeInterestShareRecorded,
    creditableFinanceCosts: rentalMortgageInterestShare + financeCostsBroughtForward,
    propertyAllowanceUsed: 0,
  });
  const allowanceRoute = calculatePropertyProfit(rentalIncomeGrossShare, 0, yearRules);
  if (allowanceRoute.allowanceUsed === 0) {
    return { ...withCosts, propertyRoutesTie: true };
  }
  const withAllowance = assessWithRelief({
    rentalProfitBeforeInterestShare: allowanceRoute.profit,
    creditableFinanceCosts: 0,
    propertyAllowanceUsed: allowanceRoute.allowanceUsed,
  });
  // On a tie the recorded costs are kept.
  if (withAllowance.totalTaxDue === withCosts.totalTaxDue) {
    return { ...withCosts, propertyRoutesTie: true };
  }
  return withAllowance.totalTaxDue < withCosts.totalTaxDue ? withAllowance : withCosts;

  /**
   * The year with the pension payments' relief. The year is worked out twice, without the payments
   * and with them: the second is the real one, so it gives the bill, the allowances used and what
   * carries forward. The tax lines stay the first one's and the difference is one figure, since the
   * relief belongs to no one income (the raised band limits and allowance apply to all of it).
   */
  function assessWithRelief(property: PropertyRoute): TaxCalculationResult {
    const without = assess(property);
    const { year } = pensionRelieved === 0 ? without : assess(property, pensionRelieved);
    return {
      ...year,
      ...without.lines,
      pensionPayments: {
        paid: pensionPaid,
        withTopUp: pensionWithTopUp,
        limit: reliefLimit,
        relieved: pensionRelieved,
        extraRelief: roundPence(without.year.totalIncomeTaxDue - year.totalIncomeTaxDue),
        allowanceWithout: without.year.personalAllowance,
      },
    };
  }

  /**
   * The year's tax on one property route. `relieved` is the pension payments that get relief, with
   * the top-up: they raise the basic rate limit and every limit above it (FA 2004 s.192(4), and
   * (4A) in Scotland) and lower the adjusted net income the allowance is tapered by (ITA 2007 s.58).
   */
  function assess(property: PropertyRoute, relieved = 0): AssessedYear {
    const { rentalProfitBeforeInterestShare, creditableFinanceCosts } = property;

    // Net taxable savings interest before PSA
    // Interest is taxed on the full amount arising (ITTOIA 2005 s.370): an individual's
    // investment fees are not deducted, so `savingsExpenses` is reported but not used here.
    const netTaxableSavingsInterest = Math.max(0, savingsInterestGross);

    // 2. Tax Calculations
    // Total income for tax rate and allowance determination
    const nonSavingsGross = effectivePayeSalary + seProfit + rentalProfitBeforeInterestShare;
    const totalGrossIncome = nonSavingsGross + netTaxableSavingsInterest + dividendIncomeGross;

    // Personal Allowance, tapered above the year's taper start.
    const taperedAllowance = (income: number): number =>
      calculatePersonalAllowanceForYear(income, yearRules);
    const personalAllowance = taperedAllowance(totalGrossIncome - relieved);

    // Tax the employer deducts under PAYE: the employer only sees the salary, so it is taxed with
    // the allowance tapered by the salary alone. Any further taper from other income is part of the
    // tax still to pay, not of the PAYE already paid.
    const payeTaxable = Math.max(0, effectivePayeSalary - taperedAllowance(effectivePayeSalary));
    const payeTaxDue = incomeTaxOn(payeTaxable);

    // Personal Savings Allowance (PSA)
    // Basic rate taxpayers: £1,000; Higher rate: £500; Additional rate: £0
    let personalSavingsAllowance = yearRules.savings.psaBasic;
    // Band is chosen from taxable income (after the tapered personal allowance), against the
    // shared EWNI thresholds: higher above basicRateBandWidth, additional above additionalRateThreshold.
    // Pension relief raises both, for a Scottish taxpayer too: s.12B(8) tests their income as if
    // they were not one.
    const taxableForPsa = Math.max(0, totalGrossIncome - personalAllowance);
    if (taxableForPsa > ewni.additionalRateThreshold + relieved) {
      personalSavingsAllowance = yearRules.savings.psaAdditional;
    } else if (taxableForPsa > ewni.basicRateBandWidth + relieved) {
      personalSavingsAllowance = yearRules.savings.psaHigher;
    }

    // Dividend Allowance (per-year table)
    const dividendAllowance = yearRules.dividends.allowance;

    // Non-savings, savings and dividend tax with the allowance set as given, stacked in the
    // ITA 2007 s.16 order.
    const stack = (allocation: PersonalAllowanceAllocation) => {
      const nonSavingsTaxable = nonSavingsGross - allocation.onNonSavings;
      const savingsAfterAllowance = netTaxableSavingsInterest - allocation.onSavings;
      const dividendsAfterAllowance = dividendIncomeGross - allocation.onDividends;
      // Starting rate for savings (0%): 5,000 less taxable non-savings income. It and the PSA are
      // 0% bands that still occupy band space, so the savings left over stack above them.
      const startingRateUsed = Math.min(
        Math.max(0, yearRules.savings.startingRateBand - nonSavingsTaxable),
        savingsAfterAllowance,
      );
      const psaUsed = Math.min(personalSavingsAllowance, savingsAfterAllowance - startingRateUsed);
      const taxableSavingsInterest = savingsAfterAllowance - startingRateUsed - psaUsed;
      const dividendAllowanceUsed = Math.min(dividendsAfterAllowance, dividendAllowance);
      const taxableDividends = dividendsAfterAllowance - dividendAllowanceUsed;

      const propertyRates = propertyRatesFor(yearRules, region);
      // From 2027/28 property income has its own rates and is the top slice of non-savings income,
      // below savings and dividends (ITA 2007 s.11CA, s.16A). The allowance goes against other
      // non-savings income first (s.25(3A)), so other income's taxable part is its income less the
      // allowance, wherever the rest of the allowance is set. A Scottish taxpayer's property income
      // stays on their Scottish rates (Scotland Act 1998 s.80C(2B)), so no split for them.
      const otherNonSavingsTaxable = Math.max(
        0,
        effectivePayeSalary + seProfit - personalAllowance,
      );
      const nonSavingsTax = propertyRates
        ? incomeTaxOn(otherNonSavingsTaxable, relieved) +
          ukIncomeTaxOn(nonSavingsTaxable, propertyRates, relieved) -
          ukIncomeTaxOn(otherNonSavingsTaxable, propertyRates, relieved)
        : incomeTaxOn(nonSavingsTaxable, relieved);

      // Savings tax (stacked above non-savings income), at the savings rates: the main rates up
      // to 2026/27, their own from 2027/28 (FA 2026 s.5).
      const zeroRatedTop = nonSavingsTaxable + startingRateUsed + psaUsed;
      const savingsTax =
        ukIncomeTaxOn(zeroRatedTop + taxableSavingsInterest, yearRules.savingsRates, relieved) -
        ukIncomeTaxOn(zeroRatedTop, yearRules.savingsRates, relieved);
      // Dividend tax (stacked at top of all income, taxed at the year's dividend rates)
      const dividendTax = calculateDividendTaxForStack(
        nonSavingsTaxable + savingsAfterAllowance,
        taxableDividends,
        dividendAllowanceUsed,
        yearRules,
        relieved,
      );
      return {
        nonSavingsTax,
        savingsTax,
        dividendTax,
        taxableSavingsInterest,
        taxableDividends,
        startingRateUsed,
        psaUsed,
        dividendAllowanceUsed,
      };
    };

    // Today's order: non-savings income, then savings, then dividends. The lines keep its
    // non-savings figures.
    const used = Math.min(personalAllowance, totalGrossIncome);
    const orderOnNonSavings = Math.min(used, nonSavingsGross);
    const orderOnSavings = Math.min(used - orderOnNonSavings, netTaxableSavingsInterest);
    const inOrder = stack({
      onNonSavings: orderOnNonSavings,
      onSavings: orderOnSavings,
      onDividends: used - orderOnNonSavings - orderOnSavings,
    });
    // The allowance where it gives the lowest bill (ITA 2007 s.25(2); from 2027/28 against other
    // income first, s.25(3A)).
    const allocation = allocatePersonalAllowance({
      rules: yearRules,
      region,
      allowance: personalAllowance,
      nonSavings: nonSavingsGross,
      savings: netTaxableSavingsInterest,
      dividends: dividendIncomeGross,
      personalSavingsAllowance,
      bandExtension: relieved,
      otherIncomeFirst: allowanceGoesToOtherIncomeFirst(yearRules)
        ? effectivePayeSalary + seProfit
        : undefined,
    });
    const lowest = stack(allocation);
    const { taxableSavingsInterest, taxableDividends } = lowest;
    // Lines: the non-savings line stays as in today's order, and the net gain comes off the savings
    // or dividend line whose tax fell, shared in proportion to each fall when both fell. So the
    // lines add up to the lowest total and neither goes below zero (each falls by no more than
    // its own fall, since the non-savings tax can only rise).
    const nonSavingsIncomeTaxBeforeCredit = inOrder.nonSavingsTax;
    const gain =
      inOrder.nonSavingsTax +
      inOrder.savingsTax +
      inOrder.dividendTax -
      (lowest.nonSavingsTax + lowest.savingsTax + lowest.dividendTax);
    const savingsFall = Math.max(0, inOrder.savingsTax - lowest.savingsTax);
    const dividendFall = Math.max(0, inOrder.dividendTax - lowest.dividendTax);
    const savingsShare = gain > 0 ? savingsFall / (savingsFall + dividendFall) : 0;
    const savingsTaxDue = inOrder.savingsTax - gain * savingsShare;
    const dividendTaxDue = inOrder.dividendTax - (gain - gain * savingsShare);

    // Section 24 Rental Property Finance Tax Credit. The limit is adjusted total income: net
    // income less savings and dividends, less every allowance wherever it was set (ITTOIA 2005
    // s.274AA(6), Step 3), so the allocation does not move it.
    const maxCreditBase = Math.min(
      creditableFinanceCosts,
      rentalProfitBeforeInterestShare,
      Math.max(0, nonSavingsGross - personalAllowance),
    );
    // At the basic rate, or the property basic rate from 2027/28 (ITTOIA 2005 s.274AA(5)).
    const rentalPropertyTaxCredit = Math.max(0, maxCreditBase * financeCostCreditRate(yearRules));
    // What is not relieved this year carries forward to the next (ITTOIA 2005 s.274AA(4)). On the
    // property allowance route no finance costs are relieved, so only the amount brought in
    // carries on: this year's costs are not deductible at all on that route.
    const financeCostsCarriedForward =
      property.propertyAllowanceUsed > 0
        ? financeCostsBroughtForward
        : Math.max(0, creditableFinanceCosts - maxCreditBase);

    // Non-savings tax without the rent. Without the rent the allowance is tapered by the other
    // income only, so the allowance the rent takes away (ITA 2007 s.35) counts against the rent,
    // not the salary or self-employment.
    const allowanceWithoutRental = taperedAllowance(
      totalGrossIncome - rentalProfitBeforeInterestShare,
    );
    const totalTaxableExclRental = Math.max(
      0,
      effectivePayeSalary + seProfit - allowanceWithoutRental,
    );
    const incomeTaxExclRental = incomeTaxOn(totalTaxableExclRental);

    // Income Tax on self-employed profit: the tax on the salary and the profit, with the
    // allowance tapered by those two only, minus the PAYE tax. The profit is non-savings income
    // and comes before savings and dividends (ITA 2007 s.16), so the allowance it takes away is
    // its own. The allowance savings and dividends take away (s.35, adjusted net income s.58) is
    // still taxed on the salary, because the allowance goes against non-savings income first; it
    // has its own line, so no tax is shown as self-employed when there is no self-employment.
    const taxOnSalaryAndProfit = incomeTaxOn(
      Math.max(
        0,
        effectivePayeSalary + seProfit - taperedAllowance(effectivePayeSalary + seProfit),
      ),
    );
    const seTaxDue = Math.max(0, taxOnSalaryAndProfit - payeTaxDue);
    const allowanceTaperTaxDue = Math.max(0, incomeTaxExclRental - taxOnSalaryAndProfit);

    // Class 4 National Insurance on self-employed profit: the main rate between the lower and
    // upper profits limits, the upper rate above. With Class 1 on a salary as well, Class 4 is no
    // more than the annual maximum (SSCR 2001 reg 100). Class 1 actually paid is not an input, so
    // it is assumed to be the standard amount on the salary here. To 2023/24 the maximum also
    // counts Class 2, assumed paid for 52 weeks: it only matters with profit above the lower
    // profits limit, which is above the threshold for Class 2 in every such year.
    const class4BeforeAnnualMaximum = calculateClass4Ni(seProfit, yearRules);
    const class1AssumedAtMainRate = calculateClass1AtMainRate(class1Pay, yearRules.ni.class1);
    const { class2 } = yearRules.ni;
    // With no Class 1 the maximum is never below the Class 4 on the profits, so it needs no guard.
    const class4AnnualMaximum = calculateClass4AnnualMaximum({
      profits: seProfit,
      class1AtMainRate: class1AssumedAtMainRate,
      ...yearRules.ni.class4,
      class2Paid: class2.abolished ? 0 : roundPence(52 * class2.weeklyRate),
      class2For53Weeks: class2.abolished ? 0 : roundPence(53 * class2.weeklyRate),
    });
    const seClass4NIDue = Math.min(class4BeforeAnnualMaximum, class4AnnualMaximum.maximum);

    // The tax on rent is the tax with the rent minus the tax without it. The rent is non-savings
    // income, and savings and dividends stack above it (ITA 2007 s.16), so the rent can also push
    // them into a higher band, shrink the starting rate for savings (s.12) and lower the Personal
    // Savings Allowance (s.12B). That extra tax counts against the rent too, so the savings and
    // dividend lines show what they would be without the rent. The parts add up to the same
    // total. "Tax on rent" has no statutory definition: this split is a chosen convention.
    // Each side uses its own lowest allocation, so the tax on rent can rise while the bill falls:
    // the rent can take allowance that would otherwise have covered dividends.
    const withoutRental =
      property.rentalProfitBeforeInterestShare > 0 && !property.isWithoutRental
        ? assess({
            rentalProfitBeforeInterestShare: 0,
            creditableFinanceCosts: 0,
            propertyAllowanceUsed: 0,
            isWithoutRental: true,
          })
        : null;
    const savingsTaxShown = withoutRental ? withoutRental.lines.savingsTaxDue : savingsTaxDue;
    const dividendTaxShown = withoutRental ? withoutRental.lines.dividendTaxDue : dividendTaxDue;
    const rentalPropertyTaxDueBeforeCredit = Math.max(
      0,
      nonSavingsIncomeTaxBeforeCredit -
        incomeTaxExclRental +
        (savingsTaxDue - savingsTaxShown) +
        (dividendTaxDue - dividendTaxShown),
    );
    const rentalPropertyTaxDueAfterCredit = Math.max(
      0,
      rentalPropertyTaxDueBeforeCredit - rentalPropertyTaxCredit,
    );

    // The credit is a tax reduction at Step 6, allowed only so far as there is tax (ITA 2007
    // s.26(1)(a), s.29(2)): it comes off the whole Income Tax bill, savings and dividends
    // included. On England, Wales and NI bands the non-savings tax always covers it; at the
    // Scottish 19% starter rate the 20% credit can be larger than the tax on the rent.
    const totalIncomeTaxDue = Math.max(
      0,
      nonSavingsIncomeTaxBeforeCredit + savingsTaxDue + dividendTaxDue - rentalPropertyTaxCredit,
    );
    const totalNIDue = seClass4NIDue;
    const totalTaxDue = totalIncomeTaxDue + totalNIDue;

    const netAdditionalTaxToPay = Math.max(0, totalTaxDue - payeTaxDue);
    const estimatedRepayment = Math.max(0, payeTaxDue - totalTaxDue);
    const totalTaxable = Math.max(0, totalGrossIncome - personalAllowance);

    return {
      lines: {
        savingsTaxDue: savingsTaxShown,
        dividendTaxDue: dividendTaxShown,
        seTaxDue,
        allowanceTaperTaxDue,
        rentalPropertyTaxDueBeforeCredit,
        rentalPropertyTaxCredit,
        rentalPropertyTaxDueAfterCredit,
      },
      year: {
        taxYear,
        payeSalary: effectivePayeSalary,
        propertyOwnershipShare: unlinkedShare,

        payeIncomeGross,
        payeExpenses,
        effectivePayeSalary,

        rentalIncomeGross,
        rentalExpensesExclInterest,
        rentalMortgageInterest,
        rentalProfitBeforeInterest,
        rentalProfitPostInterest,
        rentalIncomeGrossShare,
        rentalExpensesExclInterestShare,
        rentalMortgageInterestShare,
        rentalProfitBeforeInterestShare,
        rentalProfitPostInterestShare: Math.max(
          0,
          rentalProfitBeforeInterestShareRecorded - rentalMortgageInterestShare,
        ),

        seIncomeGross,
        seExpenses,
        seProfit,
        tradingAllowanceUsed: trading.allowanceUsed,
        propertyAllowanceUsed: property.propertyAllowanceUsed,
        propertyRoutesTie: false,

        savingsInterestGross,
        isaInterestGross,
        dividendIncomeGross,
        savingsExpenses,
        personalSavingsAllowance,
        dividendAllowance,
        taxableSavingsInterest,
        taxableDividends,
        startingRateForSavingsUsed: lowest.startingRateUsed,
        personalSavingsAllowanceUsed: lowest.psaUsed,
        dividendAllowanceUsed: lowest.dividendAllowanceUsed,

        totalGrossIncome,
        personalAllowance,
        allowanceOnNonSavings: allocation.onNonSavings,
        allowanceOnSavings: allocation.onSavings,
        allowanceOnDividends: allocation.onDividends,
        totalTaxableIncome: totalTaxable,
        payeTaxDue,
        seClass4NIDue,
        class4BeforeAnnualMaximum,
        class1AssumedAtMainRate,
        class4AnnualMaximumApplied: seClass4NIDue < class4BeforeAnnualMaximum,
        class4AnnualMaximum,
        financeCostsBroughtForward,
        financeCostsCarriedForward,
        totalIncomeTaxDue,
        totalNIDue,
        totalTaxDue,
        netAdditionalTaxToPay,
        estimatedRepayment,
        payments: calculateSelfAssessmentPayments({
          taxYear,
          bill: netAdditionalTaxToPay,
          taxDeductedAtSource: payeTaxDue,
        }),
      },
    };
  }

  /** Income Tax on taxable non-savings income, at the year's bands for the person's region. */
  function incomeTaxOn(taxable: number, bandExtension = 0): number {
    return calculateIncomeTaxOnTaxable(taxable, yearRules, region, { bandExtension }).total;
  }

  /**
   * Income Tax on the UK bands at the given UK rates (savings or property), which savings interest
   * uses whatever the region (ITA 2007 s.11A(1A): Scottish rates are for non-savings income only).
   */
  function ukIncomeTaxOn(taxable: number, rates: UkIncomeRates, bandExtension: number): number {
    return calculateIncomeTaxOnTaxable(taxable, yearRules, "ENGLAND_NI_WALES", {
      rates,
      bandExtension,
    }).total;
  }
}

function calculateDividendTaxForStack(
  priorTaxable: number,
  dividends: number,
  allowanceUsed: number,
  rules: UkTaxYearRules,
  bandExtension: number,
): number {
  if (dividends <= 0) {
    return 0;
  }
  const rates = rules.dividends;
  // Both are taxable-income thresholds, the same band edges calculateIncomeTaxOnTaxable uses.
  const basicThreshold = rules.ewni.basicRateBandWidth + bandExtension;
  const higherThreshold = rules.ewni.additionalRateThreshold + bandExtension;

  const basicDividendRate = rates.basicRate;
  const higherDividendRate = rates.higherRate;
  const additionalDividendRate = rates.additionalRate;

  let tax = 0;
  // The dividend allowance (taxed at 0%) still occupies band space, so taxable dividends stack
  // above priorTaxable + allowanceUsed. Source: https://www.gov.uk/tax-on-dividends
  const divStart = priorTaxable + allowanceUsed;
  const divEnd = divStart + dividends;

  // Portion falling in basic rate band (<= basicThreshold)
  if (divStart < basicThreshold) {
    const inBasic = Math.min(divEnd, basicThreshold) - divStart;
    tax += inBasic * basicDividendRate;
  }

  // Portion falling in higher rate band (> basicThreshold and <= higherThreshold)
  if (divEnd > basicThreshold && divStart < higherThreshold) {
    const higherStart = Math.max(divStart, basicThreshold);
    const higherEnd = Math.min(divEnd, higherThreshold);
    tax += (higherEnd - higherStart) * higherDividendRate;
  }

  // Portion falling in additional rate band (> higherThreshold)
  if (divEnd > higherThreshold) {
    const addStart = Math.max(divStart, higherThreshold);
    tax += (divEnd - addStart) * additionalDividendRate;
  }

  return tax;
}

interface IncomeOutsidePaye {
  income: number;
  costs: number;
}

/**
 * Income outside PAYE and its costs, as the estimate taxes them: rent and rental costs at the
 * person's share, self-employed income and costs, taxable savings interest and dividends.
 * Investment fees are not deducted for tax (ITTOIA 2005 s.370), so they are not costs here. ISA
 * interest is tax-free and finance costs brought forward are not a cost of
 * the year, so neither is counted. The one figure for the Self Assessment headline strip and the
 * Dashboard's untaxed income (SA-9).
 */
export function incomeOutsidePaye(
  result: Pick<
    TaxCalculationResult,
    | "rentalIncomeGrossShare"
    | "seIncomeGross"
    | "savingsInterestGross"
    | "dividendIncomeGross"
    | "rentalExpensesExclInterestShare"
    | "rentalMortgageInterestShare"
    | "seExpenses"
  >,
): IncomeOutsidePaye {
  return {
    income:
      result.rentalIncomeGrossShare +
      result.seIncomeGross +
      result.savingsInterestGross +
      result.dividendIncomeGross,
    costs:
      result.rentalExpensesExclInterestShare +
      result.rentalMortgageInterestShare +
      result.seExpenses,
  };
}
