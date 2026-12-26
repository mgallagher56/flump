import { currencySymbol, displayCurrency } from "@flump/format";
import { categorizeAccountType } from "./account-category.js";
import {
  anonymousAccountType,
  createBudgetCategoryAnonymiser,
  createBudgetEntryAnonymiser,
  createTaxCategoryAnonymiser,
  createTaxRecordAnonymiser,
  genericAccountLabel,
} from "./anonymise.js";
import type { BreathingRoomChoices } from "./breathing-room-choices.js";
import { formatBreathingRoomFigure } from "./breathing-room-wording.js";
import type { BudgetBillFields, BudgetLineDates } from "./budget-dates.js";
import { selectSavedNetWorthSeries } from "./check-in.js";
import { withClosedAccounts } from "./closed-accounts.js";
import {
  calculateDebtSchedule,
  compareAvalancheAndSnowball,
  evaluateUkStudentLoanOrRefusal,
  filterConsumerDebts,
} from "./debt-payoff.js";
import { joinNetWorthLeftOut } from "./net-worth-basis.js";
import type { NetWorthBasis, NetWorthLeftOut } from "./net-worth-basis.js";
import { isSelfEmployedType, payeSalaryForTax } from "./paye-salary-for-tax.js";
import { budgetEntryFromRow, buildFinancialPicture } from "./picture/build.js";
import type { FinancialPicture } from "./picture/build.js";
import { isFigureKnown } from "./picture/figure.js";
import { profileFactsFromProfile } from "./picture/input.js";
import type { ProfileFacts } from "./picture/input.js";
import { isaAllowanceFor } from "./picture/selectors/isa-allowance-used.js";
import { listedBudgetEntries } from "./picture/selectors/linked-budget-rows.js";
import type { BudgetLinkOffer } from "./picture/selectors/linked-budget-rows.js";
import { withoutRefusedPlans } from "./picture/selectors/take-home.js";
import { PortfolioSnapshot } from "./portfolio.js";
import type {
  MonthlyPortfolioHistoryPoint,
  RawAccount,
  RawAccountDetail,
  ResolvedAccount,
} from "./portfolio.js";
import { normalizeStudentLoanPlan, pickEnginePlan } from "./profile.js";
import type { SavedFinancialBaseline, UnsavedBaselineField } from "./profile.js";
import type { RetirementSavedPlanInput } from "./retirement-input.js";
import type { NetWorthPoint } from "./snapshots.js";
import type { TaxCalculationResult, TaxRecordFields } from "./tax-calculator.js";
import { calculateEstimatedTax, estimateInputsFor } from "./tax-estimate-inputs.js";
import type { TaxEstimateFacts, TaxEstimateMissingFact } from "./tax-estimate-inputs.js";
import type {
  AvalancheVsSnowballComparison,
  FinancialBaseline,
  NormalizedDebtItem,
  PromoCliffAlert,
  SafeToSpendResult,
  StudentLoanEvaluationResult,
  UkAllowancesStatus,
  UkStudentLoanPlan,
  UkTaxCalculationResult,
} from "./types.js";
import {
  getUkCalendarDate,
  getUkTaxYearRules,
  resolveUkTaxYear,
  scottishRatesRefusal,
} from "./uk-tax-year.js";
import { calculateUkTax as computeUkTax } from "./uk-tax.js";
import { visibleText } from "./visible-text.js";
import type { WorkplacePensionInput } from "./workplace-pension.js";

/**
 * What the context pack's v1 `netWorthLeavesOut` may hold: every leave-out but "pension" and
 * "childSavings". A child's account says so in its name instead (`contextPackAccount`).
 */
export type ContextPackLeftOut = Exclude<NetWorthLeftOut, "pension" | "childSavings">;

function isContextPackLeftOut(item: NetWorthLeftOut): item is ContextPackLeftOut {
  return item !== "pension" && item !== "childSavings";
}

/** What follows a child's account name in the pack, so an AI never counts it as the person's. */
export const CONTEXT_PACK_CHILD_MONEY = "(a child's money, not in any total)";

/**
 * An account as the v1 pack holds it. Installed apps parse the pack's closed list of categories,
 * so a child's account keeps the category of its type and its name says whose money it is.
 */
function contextPackAccount(account: ResolvedAccount): ResolvedAccount {
  return account.category === "childSavings"
    ? {
        ...account,
        name: `${account.name} ${CONTEXT_PACK_CHILD_MONEY}`,
        category: categorizeAccountType(account.rawType),
      }
    : account;
}

export interface AnonymizationOptions {
  /** If true, bank and provider names ("Monzo", "Barclays", etc.) are mapped to generic labels */
  anonymizeInstitutions?: boolean;
  /**
   * The date date-based figures are measured from (debt-free date, ISA allowance used, the last
   * history month). Defaults to now; pass a fixed date in tests.
   */
  asOf?: Date;
}

export interface BudgetEntryItem {
  id: string;
  category: string;
  name: string;
  amount: number;
  frequency: "monthly" | "annual" | "weekly" | string;
  isIncome: boolean;
  isEssential: boolean;
  notes?: string | null;
  /** E34 C1: "joint" counts the entry at `sharePercent` (50 when unset); absent means sole. */
  ownership?: "sole" | "joint" | string | null;
  sharePercent?: number | null;
  /**
   * A linked line only: the share (0-100) its figure was already taken at, set by
   * `withLinkedBudgetRows`. The account's share for a savings or debt line, the shared rent's for
   * a housing line, 100 for take-home pay; null when the housing figure adds mortgages held at
   * different shares. Shown only: the line counts at 100%, so it is never applied again.
   */
  sourceSharePercent?: number | null;
  /**
   * Set only on a line the engine makes from a saved fact (owner items 7 and 33b, audit slice 5):
   * "take_home" from the profile's salary, "housing" from the housing details, "savings" and
   * "debt" from one account's monthly amount. Never stored.
   */
  linked?: "take_home" | "housing" | "savings" | "debt";
  /**
   * Stored on a row the person linked to a saved fact ("Use your take-home pay", "Link this line
   * to your ISA"). Its stored amount is never read: the linked figure stands in for it.
   */
  linkKind?: "take_home" | "housing" | "savings" | "debt" | null;
  /**
   * The account a "savings" or "debt" line reads (`budget_entries.link_account_id`). Null when the
   * account was deleted: the line is then "Not set", never £0.
   */
  linkAccountId?: string | null;
  /** On an engine line standing in for a row the person linked: that row's stored id. */
  linkedRowId?: string;
  /** Budget dates (`budget-dates.ts`): the first and last month the line counts, "YYYY-MM". */
  startMonth?: BudgetLineDates["startMonth"];
  endMonth?: BudgetLineDates["endMonth"];
  /** Amounts from later months on. Saved rows only: a row of one month is at its amount then. */
  amountChanges?: BudgetLineDates["amountChanges"];
  /** The months a yearly line is paid in. Only where the line has some. */
  dueMonths?: BudgetBillFields["dueMonths"];
  /** True on a line that happens once: set aside from `startMonth`, due in `endMonth`. */
  oneOff?: BudgetBillFields["oneOff"];
  /** The day of the month a cost leaves the account. Only where the person set one. */
  paymentDay?: number;
  /**
   * True on a linked line whose saved fact is not set (salary cleared, no rent saved). Its amount
   * is not a figure: it shows "Not set" with an action, and totals that would count it are unknown.
   */
  notSet?: true;
}

/** A linked budget entry whose saved fact is not set: no amount, left out of every total. */
export type ContextPackBudgetLineNotSet = Omit<BudgetEntryItem, "amount" | "notSet"> & {
  notSet: true;
};

interface ContextPackLines {
  entries: Array<BudgetEntryItem>;
  entriesNotSet: Array<ContextPackBudgetLineNotSet>;
}

/**
 * The budget as the picture counts it (`listedBudgetEntries`: lines the engine added included,
 * shadowed rows left out, linked figures resolved), and apart from them the linked rows
 * whose saved fact is not set (they have no amount): a linked row's stored £0 is never listed.
 */
function contextPackLines(
  entries: ReadonlyArray<BudgetEntryItem>,
  resolved: ReadonlyArray<BudgetEntryItem>,
): ContextPackLines {
  const listed: Array<BudgetEntryItem> = [];
  const notSet: Array<ContextPackBudgetLineNotSet> = [];
  for (const entry of listedBudgetEntries(entries, resolved)) {
    // The pack's amount is already the person's; the display-only source share stays out (E34 C1).
    const { linkedRowId: _id, notSet: isNotSet, sourceSharePercent: _share, ...line } = entry;
    if (isNotSet) {
      const { amount: _amount, ...rest } = line;
      notSet.push({ ...rest, notSet: true });
    } else {
      listed.push(line);
    }
  }
  return { entries: listed, entriesNotSet: notSet };
}

export interface BuildContextPackInput {
  /** Its `notSet` (userProfileToSavedBaseline) names stand-in zeros the pack leaves out (AI-1). */
  baseline: SavedFinancialBaseline;
  accounts?: Array<RawAccount>;
  /** Accounts the user closed: read by the monthly history and the tax records, never listed. */
  closedAccounts?: Array<RawAccount>;
  accountDetails?: Array<RawAccountDetail>;
  budgetEntries?: Array<BudgetEntryItem>;
  taxRecords?: Array<TaxRecordFields>;
  /**
   * The saved profile facts (no defaults). The budget summary's safe to spend needs them for
   * take-home; without them it is null rather than a guess from the defaulted baseline.
   */
  profileFacts?: ProfileFacts;
  /** What net worth counts: the user's choices (netWorthBasisFromProfile). */
  netWorthBasis: NetWorthBasis;
  /**
   * What Breathing room draws on and which income it keeps: the user's choices
   * (breathingRoomChoicesFromProfile). Absent means the default, nothing chosen.
   */
  breathingRoomChoices?: BreathingRoomChoices;
  /**
   * The saved retirement plan (E33), or null when none is saved. Read by the MCP retirement
   * tools only; never part of the context pack text.
   */
  retirementPlan?: RetirementSavedPlanInput | null;
  /**
   * The saved workplace pension (`workplacePensionFromProfile`), or null without a salary. Read by
   * the MCP retirement tools only.
   */
  workplacePension?: WorkplacePensionInput | null;
  /** The saved birth year from the profile, or null. The baseline `age` has a default, so it is not used. */
  birthYear?: number | null;
  /** True while the Lifetime ISA bonus is counted for the person (`retirementLifetimeIsa`). */
  countLifetimeIsaBonus?: boolean;
  /**
   * The financial picture already built from these same rows (the MCP provider sends it). When
   * absent the pack builds it from the rows above, so there is one way the figures are made.
   */
  picture?: FinancialPicture;
}

/** The user id an anonymised pack or input carries in place of the real one. */
// A fixed label, not a credential.
// nosemgrep: ajinabraham.njsscan.generic.hardcoded_secrets.node_username
export const ANONYMOUS_USER_ID = "anonymous-user";

/**
 * Keys never sent to an AI, whatever the user's settings (privacy policy): free-text notes,
 * receipts and a client's email and postal address. The builder drops the notes it reads, and
 * then checks the whole pack, engine results included, at every depth: a pack that still carries
 * one of these keys is refused (fail closed), never sent.
 */
const NEVER_SENT_TO_AI_KEYS: ReadonlySet<string> = new Set([
  "notes",
  "receipt",
  "receiptData",
  "receiptFilename",
  "receiptMimeType",
  "clientEmail",
  "clientAddress",
]);

/**
 * The path of the first `NEVER_SENT_TO_AI_KEYS` key at any depth of `value`, or null when there is
 * none. Only the path is returned, never the value, so a caller can name the fault without
 * repeating the text.
 */
export function findNeverSentField(value: unknown, path = "pack"): string | null {
  if (Array.isArray(value)) {
    for (const [index, item] of value.entries()) {
      const found = findNeverSentField(item, `${path}[${index}]`);
      if (found !== null) {
        return found;
      }
    }
    return null;
  }
  if (typeof value === "object" && value !== null) {
    for (const [key, item] of Object.entries(value)) {
      if (NEVER_SENT_TO_AI_KEYS.has(key)) {
        return `${path}.${key}`;
      }
      const found = findNeverSentField(item, `${path}.${key}`);
      if (found !== null) {
        return found;
      }
    }
  }
  return null;
}

/** Applies `visibleText` to every string inside `value`, in place, at any depth. */
function makeTextVisible(value: unknown): void {
  if (typeof value !== "object" || value === null) {
    return;
  }
  for (const [key, item] of Object.entries(value)) {
    if (typeof item === "string") {
      Reflect.set(value, key, visibleText(item));
    } else {
      makeTextVisible(item);
    }
  }
}

/**
 * Budget entries with every user-typed text replaced (ruling 7): the name becomes a neutral label
 * by group ("Bills 1"), a category the user typed becomes "Custom category 1" (built-in categories
 * stay, so totals are unchanged) and notes are dropped. Amounts, frequencies and flags stay.
 */
export function anonymiseBudgetEntries(
  entries: ReadonlyArray<BudgetEntryItem>,
): Array<BudgetEntryItem> {
  const entryLabel = createBudgetEntryAnonymiser();
  const categoryLabel = createBudgetCategoryAnonymiser();
  return entries.map((entry) => {
    const { notes: _notes, ...rest } = entry;
    return {
      ...rest,
      name: entryLabel(entry),
      category: categoryLabel(typeof entry.category === "string" ? entry.category : ""),
    };
  });
}

/**
 * Tax records with every user-typed text replaced (ruling 7): the name becomes a neutral label by
 * source ("Rental 1"), a category outside the app's fixed list becomes "Custom category 1" and notes
 * are dropped. Amounts, dates, sources and fixed category ids stay, so the tax maths is unchanged.
 */
export function anonymiseTaxRecords<T extends TaxRecordFields>(
  records: ReadonlyArray<T>,
): Array<T> {
  const nameLabel = createTaxRecordAnonymiser();
  const categoryLabel = createTaxCategoryAnonymiser();
  return records.map((record) => ({
    ...record,
    category: categoryLabel(typeof record.category === "string" ? record.category : ""),
    name: nameLabel(record),
    notes: null,
  }));
}

/**
 * The raw input with every free-text or identifying field replaced, by the same rules the
 * anonymised context pack uses: accounts get generic per-type labels, budget entries and tax
 * records the neutral labels above with no notes, and the baseline no user id. Figures, ids, dates and types are unchanged, so every calculation on the
 * result matches the same calculation on the input. Applying it twice changes nothing more.
 */
export function anonymiseContextPackInput(input: BuildContextPackInput): BuildContextPackInput {
  const counters: Record<string, number> = {};
  const anonymiseAccount = (acc: RawAccount): RawAccount => {
    const typeKey = genericAccountLabel(acc.type, 0).replace(/ Account #0$/, "");
    counters[typeKey] = (counters[typeKey] ?? 0) + 1;
    return {
      ...acc,
      name: genericAccountLabel(acc.type, counters[typeKey]),
      type: anonymousAccountType(acc.type),
    };
  };
  const accounts = input.accounts?.map(anonymiseAccount);
  // After the open ones, so closing an account renumbers none of the labels an assistant has seen.
  const closedAccounts = (input.closedAccounts ?? []).map(anonymiseAccount);
  const budgetEntries = input.budgetEntries
    ? anonymiseBudgetEntries(input.budgetEntries)
    : undefined;
  const taxRecords = input.taxRecords ? anonymiseTaxRecords(input.taxRecords) : undefined;
  return {
    ...input,
    baseline: { ...input.baseline, userId: ANONYMOUS_USER_ID },
    ...(accounts ? { accounts } : {}),
    closedAccounts,
    ...(budgetEntries ? { budgetEntries } : {}),
    ...(taxRecords ? { taxRecords } : {}),
  };
}

/**
 * The saved baseline as the pack carries it: figures only, so no computed stage. Salary and
 * pension rates are absent when never saved, never a stand-in 0 (AI-1).
 */
export type ContextPackBaseline = Omit<
  FinancialBaseline,
  "financialStage" | UnsavedBaselineField | UkBaselineField
> &
  Partial<Pick<FinancialBaseline, UnsavedBaselineField | UkBaselineField>>;

/** The baseline answers only Flump's UK rules read. */
const UK_BASELINE_FIELDS = [
  "taxYear",
  "ukRegion",
  "ukRegionAssumed",
  "annualGrossSalary",
  "pensionContributionPct",
  "employerPensionMatchPct",
  "isSalarySacrifice",
  "studentLoanPlan",
] as const satisfies ReadonlyArray<keyof FinancialBaseline>;
type UkBaselineField = (typeof UK_BASELINE_FIELDS)[number];

/** The baseline without the answers only the UK rules read: they stay saved, and are not sent. */
function withoutUkFields(baseline: ContextPackBaseline): ContextPackBaseline {
  const kept = { ...baseline };
  for (const field of UK_BASELINE_FIELDS) {
    delete kept[field];
  }
  return kept;
}

/** The salary tax calculation when no salary is saved: nothing worked out, only what is missing. */
export interface UkTaxCalculationNotSet {
  notSet: ["annualSalary"];
}

/**
 * The salary tax calculation for a self-employed person: none. The salary field is pay from an
 * employer only (owner decision 15, option A); their income is in the Self Assessment records.
 * `outsideUk`: the UK tax rules do not apply where the person lives, so nothing is worked out.
 */
export interface UkTaxCalculationNotApplicable {
  notApplicable: "selfEmployed" | "outsideUk";
}

/** The salary tax calculation, with any assumption it makes in plain words. */
export type UkTaxCalculationWithAssumptions = UkTaxCalculationResult & {
  assumptions?: Array<string>;
};

/**
 * A figure refused because the year's rate or threshold for this person is not published
 * (Scottish rates or a student loan plan in 2027/28): not available, with the line that says why.
 * Never a zero and never a carried-forward figure.
 */
export interface PackFigureNotAvailable {
  notAvailable: "rates-not-published";
  notice: string;
}

export type PackUkTaxCalculation =
  | ContextPackUkTaxResult
  | UkTaxCalculationNotSet
  | UkTaxCalculationNotApplicable
  | PackFigureNotAvailable;

/** Stated when a salary is saved but no pension rate: the calculation assumes no contribution. */
export const PENSION_NOT_SET_ASSUMPTION =
  "Pension contribution not set; this estimate assumes none.";

/** How the pension is paid is not set (slice 6): the estimate states the method it uses. */
export const PENSION_METHOD_NOT_SET_ASSUMPTION =
  "How the pension is paid is not set; this estimate assumes net pay.";

/** True when the pack's salary tax calculation holds worked-out figures. */
export function isUkTaxCalculated(tx: PackUkTaxCalculation): tx is ContextPackUkTaxResult {
  return !("notSet" in tx) && !("notApplicable" in tx) && !("notAvailable" in tx);
}

/** True when the pack holds a refusal in place of the figure. */
export function isPackFigureNotAvailable(value: unknown): value is PackFigureNotAvailable {
  return typeof value === "object" && value !== null && "notAvailable" in value;
}

/** The Self Assessment estimate when a fact it depends on is not set (estimateInputsFor). */
export interface SelfAssessmentNotSet {
  notSet: Array<TaxEstimateMissingFact>;
}

/** True when the pack's Self Assessment ledger holds worked-out figures. */
export function isSelfAssessmentEstimated(
  ledger: TaxCalculationResult | SelfAssessmentNotSet | PackFigureNotAvailable,
): ledger is TaxCalculationResult {
  return !("notSet" in ledger) && !("notAvailable" in ledger);
}

export interface FlumpAiContextPack {
  metadata: {
    generatedAt: string;
    schemaVersion: "1.0.0";
    isAnonymized: boolean;
    currency: string;
  };
  baseline: ContextPackBaseline;
  /**
   * Neutral sentences that each state one of the person's figures, in a fixed order. The pack
   * carries figures only: no score, grade, stage or priority (copy audit ruling 2, 2026-11-14).
   */
  observations: Array<string>;
  portfolio: {
    netWorth: number;
    totalAssets: number;
    /** The user's own home estimate counted in net worth, "Home (your estimate)"; 0 if none. */
    homeEstimate: number;
    totalLiabilities: number;
    totalLiquidCash: number;
    totalInvestments: number;
    totalPensions: number;
    totalConsumerDebt: number;
    totalMortgageBalance: number;
    /** Saved Student Loan account balances, whether or not net worth counts them. */
    totalStudentLoans: number;
    /** Saving and Investment account balances at the user's share (picture.savings). */
    totalSavings: number;
    /** Monthly amounts saved into those accounts, at the user's share. */
    monthlySavingsContributions: number;
    /** Balance-weighted rate on those accounts, or null with no savings balance (never a default). */
    weightedSavingsRate: number | null;
    /** Net worth by month from the engine's saved-balance series, ending this month. */
    monthlyHistory: Array<MonthlyPortfolioHistoryPoint>;
    accounts: Array<ResolvedAccount>;
    /** The basis net worth, totals and history were computed under. */
    netWorthBasis: NetWorthBasis;
    /**
     * What net worth leaves out under that basis, in display order. Never "pension": the v1
     * contract's list predates the pension choice, so an app built before it would reject the
     * value. A left-out pension is read from `netWorthBasis.countPension` and the pension accounts.
     */
    netWorthLeavesOut: Array<ContextPackLeftOut>;
  };
  /** From picture.debtSummary: consumer debt on minimum payments only (no assumed extra). */
  debtSummary: {
    consumerDebts: Array<NormalizedDebtItem>;
    /** All consumer debt, overdrawn current accounts included (picture.debt.consumerDebt). */
    totalStartingDebtGbp: number;
    /** Minimum payments a month, or null with no consumer debt. */
    monthlyMinimumsGbp: number | null;
    /** True when any minimum payment is an estimate rather than a saved figure. */
    monthlyMinimumsEstimated: boolean;
    /** Month and year the debts clear on minimum payments, or null (see the reason). */
    debtFreeDate: string | null;
    /** Why there is no date: an APR is not saved, or minimums do not clear the debts. */
    debtFreeDateUnknownReason: DebtFreeDateUnknownReason | null;
    /** Interest on the same minimum-only schedule, or null whenever the date is null. */
    totalInterestGbp: number | null;
    /** Highest rate first against smallest balance first, on minimum payments; null with no date. */
    avalancheVsSnowballComparison: AvalancheVsSnowballComparison | null;
    promoCliffAlerts: Array<PromoCliffAlert>;
    /**
     * Run only when a plan and a saved Student Loan account balance exist. Not available, with
     * the reason, when the plan's threshold for the year is not published.
     */
    studentLoanEvaluation?: StudentLoanEvaluationResult | PackFigureNotAvailable;
  };
  /**
   * From the financial picture (E23): the same figures the web pages show. null means not
   * known (no budget rows, no essentials, or no take-home), never a guessed amount.
   */
  budgetSummary: {
    /** Budgeted income rows, monthly. */
    monthlyIncome: number | null;
    essentialBillsMonthly: number | null;
    discretionarySpendMonthly: number | null;
    plannedSavingsMonthly: number | null;
    monthlySurplus: number | null;
    safeToSpend: SafeToSpendResult | null;
    /** Months of cover: current, savings and investment balances over essential commitments. */
    emergencyRunwayMonths: number | null;
    /**
     * The saved entries. A row the person linked to a saved fact carries the resolved figure a
     * month; one whose fact is not set is in `entriesNotSet` instead, never at its stored £0.
     */
    entries: Array<BudgetEntryItem>;
    /** Linked entries whose saved fact is not set: listed apart, with no amount. */
    entriesNotSet: Array<ContextPackBudgetLineNotSet>;
    /**
     * Saved facts (take-home pay, the housing payment) that are not in this budget: the budget has
     * rows of that kind of its own and the user has not added the fact or picked a row for it to
     * replace. Not counted in any figure above. `rowIds` are left out.
     */
    savedFactsNotInBudget: Array<Omit<BudgetLinkOffer, "rowIds">>;
  };
  taxSummary: {
    currentTaxYear: string;
    /**
     * `{ notSet: ["annualSalary"] }` when no salary is saved (AI-1), and
     * `{ notApplicable: "selfEmployed" }` for a self-employed person (decision 15 option A),
     * `{ notApplicable: "outsideUk" }` where the UK rules do not apply, and
     * `{ notAvailable, notice }` when the year's Scottish rates are not published. A student loan
     * plan with no published threshold is left out, with its notice in `assumptions`.
     */
    ukTaxCalculation: PackUkTaxCalculation;
    /**
     * Absent with no tax records. `{ notSet: [...] }` names the missing fact when the estimate
     * cannot be worked out (estimateInputsFor), never a figure from a stand-in £0, and
     * `{ notAvailable, notice }` when the year's rates for this person are not published.
     */
    selfAssessmentLedgerSummary?:
      | TaxCalculationResult
      | SelfAssessmentNotSet
      | PackFigureNotAvailable;
  };
  /**
   * The ISA allowance used and remaining, present whether or not a salary is saved. Outside the UK
   * the allowance is 0 with the rest null: nobody there has one. (Kept in the pack, because an app
   * already installed refuses a pack without it.)
   */
  isaAllowance: ContextPackIsaAllowance;
}

export type DebtFreeDateUnknownReason = "aprUnknown" | "notClearedOnMinimums";

/**
 * The salary tax calculation as the pack carries it: the ISA allowance used is the picture's
 * estimate (SD-3), and used and remaining are null when no monthly ISA saving is saved, never 0
 * used. `{ notSet: ["annualSalary"] }` when no salary is saved (AI-1).
 */
export type ContextPackUkTaxResult = Omit<UkTaxCalculationWithAssumptions, "allowances"> & {
  allowances: Omit<UkAllowancesStatus, "isaAllowanceUsedGbp" | "isaAllowanceRemainingGbp"> & {
    isaAllowanceUsedGbp: number | null;
    isaAllowanceRemainingGbp: number | null;
  };
};

/** The ISA allowance this tax year, known whether or not a salary is saved (SD-3). */
export interface ContextPackIsaAllowance {
  allowanceGbp: number;
  /** The picture's estimate from the monthly ISA saving, or null when none is saved. */
  usedGbp: number | null;
  remainingGbp: number | null;
}

/**
 * Builds a deterministic, PII-scrubbed FlumpAiContextPack for MCP and offline AI export.
 */
export function buildFlumpAiContextPack(
  input: BuildContextPackInput,
  options: AnonymizationOptions = {},
): FlumpAiContextPack {
  const isAnonymized = options.anonymizeInstitutions ?? true;
  const currency = displayCurrency();

  // 1. Scrub baseline of any direct PII identifier. The stage is dropped: figures only.
  // Figures never saved (`notSet`) are left out, not passed on as 0 (AI-1). A salary of 0 is the
  // baseline's "no salary known", so it is left out too.
  const { financialStage: _stage, notSet = [], ...baselineFigures } = input.baseline;
  const salaryKnown =
    !notSet.includes("annualGrossSalary") && baselineFigures.annualGrossSalary > 0;
  const {
    annualGrossSalary: annualSalary,
    pensionContributionPct,
    employerPensionMatchPct,
    isSalarySacrifice,
    ...knownFigures
  } = baselineFigures;
  const methodKnown = !notSet.includes("isSalarySacrifice");
  // Outside the UK every UK figure and the answers behind it are left out. Facts that were never
  // sent count as the UK, as an unknown country does everywhere.
  const ukRules = input.profileFacts?.ukRules !== false;
  const safeBaseline: ContextPackBaseline = {
    ...knownFigures,
    ...(salaryKnown ? { annualGrossSalary: annualSalary } : {}),
    ...(notSet.includes("pensionContributionPct") ? {} : { pensionContributionPct }),
    ...(notSet.includes("employerPensionMatchPct") ? {} : { employerPensionMatchPct }),
    ...(methodKnown ? { isSalarySacrifice } : {}),
    userId: isAnonymized ? ANONYMOUS_USER_ID : input.baseline.userId,
  };

  // 2. Anonymize Institution / Account names if requested
  const rawAccounts = input.accounts ?? [];
  const rawDetails = input.accountDetails ?? [];

  const categoryCounters: Record<string, number> = {};
  const accountNameMap = new Map<string, string>();

  const sanitizedRawAccounts: Array<RawAccount> = rawAccounts.map((acc, idx) => {
    const typeKey = genericAccountLabel(acc.type, 0).replace(/ Account #0$/, "");

    if (isAnonymized) {
      categoryCounters[typeKey] = (categoryCounters[typeKey] ?? 0) + 1;
      const genericName = genericAccountLabel(acc.type, categoryCounters[typeKey]);
      accountNameMap.set(acc.id || `acc_${idx}`, genericName);
      // The stored type is free text; only a word from the fixed list (or "Other") reaches rawType.
      return {
        ...acc,
        name: genericName,
        type: anonymousAccountType(acc.type),
      };
    }
    return { ...acc };
  });

  // 3. Resolve Portfolio Snapshot
  const snapshot = new PortfolioSnapshot(sanitizedRawAccounts, rawDetails);
  // Each account's netWorthBalance is its contribution under the user's basis (0 when left out).
  const resolvedAccounts = snapshot
    .getResolvedAccounts()
    .map((a) => ({ ...a, netWorthBalance: snapshot.netWorthBalanceOf(a, input.netWorthBasis) }));

  // 4. Budget & Runway Evaluation
  // M-PRIV4 and ruling 7: anonymised, no user-typed entry or category name leaves. Entries become
  // neutral labels by group ("Bills 1", "Income 2") and typed categories "Custom category 1", as
  // the MCP budget tool does. Built-in categories stay, so totals match. Notes never leave, with
  // or without anonymising (privacy policy: free-text notes are never sent to an AI).
  const rawBudgetEntries = input.budgetEntries ?? [];
  const budgetEntries = (
    isAnonymized ? anonymiseBudgetEntries(rawBudgetEntries) : rawBudgetEntries
  ).map((entry, idx) => {
    const { notes: _notes, ...rest } = entry;
    return { ...rest, id: entry.id || `b_${idx}` };
  });
  // Notes are read by no tax figure, so they are dropped here whatever the anonymising.
  const taxRecords = (
    isAnonymized && input.taxRecords ? anonymiseTaxRecords(input.taxRecords) : input.taxRecords
  )?.map((record) => ({ ...record, notes: null }));

  // Every shared figure comes from the one financial picture, so the pack equals the pages (E23,
  // audit slice 3). The provider's picture is used when it sent one; otherwise it is built here
  // from the saved rows as given (names intact, so the home estimate label and ISA names count;
  // only figures are read from it).
  const asOf = options.asOf ?? new Date();
  const picture =
    input.picture ??
    buildFinancialPicture(
      {
        profile: input.profileFacts ?? profileFactsFromProfile(null),
        netWorthBasis: input.netWorthBasis,
        breathingRoomChoices: input.breathingRoomChoices,
        accounts: rawAccounts,
        closedAccounts: input.closedAccounts,
        details: rawDetails,
        budget: rawBudgetEntries.map(budgetEntryFromRow),
      },
      { asOf },
    );
  const pictureBudget = isFigureKnown(picture.budget) ? picture.budget.value : null;
  const pictureSafeToSpend = isFigureKnown(picture.safeToSpend) ? picture.safeToSpend.value : null;
  const pictureCover = isFigureKnown(picture.monthsOfCover) ? picture.monthsOfCover.value : null;

  // 5. Debts: the picture's minimum-only schedule (SD-6, AI-5), never an assumed extra payment.
  const debt = picture.debtSummary;
  const debtItems = snapshot.toDebtItems();
  const { consumerDebts } = filterConsumerDebts(debtItems);
  const debtFreeDateUnknownReason: DebtFreeDateUnknownReason | null =
    debt?.debtFreeDate !== null
      ? null
      : debt.debts.some((d) => d.aprKnown === false)
        ? "aprUnknown"
        : "notClearedOnMinimums";
  // The order comparison runs on minimum payments too, and only when the date is known, so it
  // can never show a date the picture leaves out.
  const comparison = debt?.debtFreeDate != null ? compareAvalancheAndSnowball(debtItems, 0) : null;
  const promoCliffAlerts =
    consumerDebts.length > 0
      ? calculateDebtSchedule(consumerDebts, 0, "AVALANCHE", { referenceDate: asOf })
          .promoCliffAlerts
      : [];

  // Student loan: needs a saved salary and the saved Student Loan account balance (AI-1, AI-7),
  // never an assumed salary or balance.
  // The tax year that applies on asOf (AI-3, SA-8), as the ISA allowance reads it, never a
  // stored or default baseline year.
  const currentTaxYear = resolveUkTaxYear(undefined, asOf);
  const currentRules = getUkTaxYearRules(currentTaxYear);
  // Saved plans less those with no published threshold for the year, taken out before the one
  // plan is picked, so a published plan saved beside a refused one is still charged.
  const savedPlans =
    input.profileFacts?.studentLoanPlans ??
    (safeBaseline.studentLoanPlan && safeBaseline.studentLoanPlan !== "NONE"
      ? [safeBaseline.studentLoanPlan]
      : []);
  const { kept: keptPlans, refusal: loanRefusal } = withoutRefusedPlans(savedPlans, currentRules);
  const chargedPlan: UkStudentLoanPlan =
    keptPlans.length > 0 ? normalizeStudentLoanPlan(pickEnginePlan(keptPlans)) : "NONE";
  const studentLoanBalance = picture.netWorth.studentLoans;
  let studentLoanEvaluation: StudentLoanEvaluationResult | PackFigureNotAvailable | undefined;
  if (
    ukRules &&
    salaryKnown &&
    safeBaseline.studentLoanPlan &&
    safeBaseline.studentLoanPlan !== "NONE" &&
    studentLoanBalance > 0
  ) {
    // Refused, never carried forward: a plan with no published threshold has no estimate.
    const outcome = evaluateUkStudentLoanOrRefusal(
      chargedPlan !== "NONE" ? chargedPlan : safeBaseline.studentLoanPlan,
      annualSalary,
      studentLoanBalance,
      currentTaxYear,
    );
    // A refused plan saved beside the charged one is left out, and the estimate says so.
    studentLoanEvaluation =
      outcome.status !== "known"
        ? { notAvailable: "rates-not-published", notice: outcome.refusal.notice }
        : loanRefusal
          ? {
              ...outcome.evaluation,
              reasoning: `${outcome.evaluation.reasoning} ${loanRefusal.notice}`,
            }
          : outcome.evaluation;
  }

  const observations = buildObservations({
    consumerDebtGbp: picture.debt.consumerDebt,
    monthsOfCover: pictureCover?.months ?? null,
    leftOverMonthly: pictureBudget?.hasIncome ? pictureBudget.surplus : null,
  });

  // History: the engine's saved-balance series (AI-6), as History and get_balance_history read
  // it, through the current month so the last point is the picture's net worth.
  const monthlyHistory = selectSavedNetWorthSeries(
    withClosedAccounts({ accounts: rawAccounts, closedAccounts: input.closedAccounts }),
    rawDetails,
    getUkCalendarDate(asOf).slice(0, 7),
    input.netWorthBasis,
  )
    .slice(-HISTORY_MONTHS)
    .map(toHistoryPoint);

  // ISA allowance used (SD-3): the picture's estimate, or null when no monthly ISA saving is set or
  // an ISA was closed this tax year.
  const isaAllowanceGbp = isaAllowanceFor(asOf);
  const isaAllowanceUsedGbp = picture.isaAllowanceUsed;
  const isaAllowance: ContextPackIsaAllowance = {
    allowanceGbp: isaAllowanceGbp,
    usedGbp: isaAllowanceUsedGbp,
    remainingGbp:
      isaAllowanceUsedGbp === null ? null : Math.max(0, isaAllowanceGbp - isaAllowanceUsedGbp),
  };

  // 7. UK Tax Calculation & Self-Assessment Ledger, for currentTaxYear (above).
  // The facts the tax figures depend on: the saved profile when the caller has it, else the
  // saved baseline (a salary of 0 there is "not saved").
  const facts = input.profileFacts;
  // The rental share comes from each property's account (decision 6), the region from the
  // saved facts (decision 7), as on the Self Assessment page, and the pension method from the
  // saved facts (salary sacrifice lowers the Class 1 pay the Class 4 annual maximum assumes).
  // A rental property sold since still sets the share of the records linked to it.
  const taxAccounts = withClosedAccounts(input);
  const taxFacts: TaxEstimateFacts = facts
    ? {
        employmentType: facts.employmentType,
        annualSalary: facts.annualSalary,
        taxRegion: facts.taxRegion,
        accounts: taxAccounts,
        isSalarySacrifice: facts.isSalarySacrifice,
      }
    : {
        employmentType: baselineFigures.employmentStatus,
        annualSalary: salaryKnown ? annualSalary : null,
        taxRegion: baselineFigures.ukRegionAssumed ? null : baselineFigures.ukRegion,
        accounts: taxAccounts,
        isSalarySacrifice: methodKnown ? isSalarySacrifice : null,
      };
  // A self-employed person's salary is not PAYE pay (SA-1, decision 15 option A), so no salary
  // tax is worked out for them. No salary saved: none is worked out from a stand-in £0 (AI-1).
  const payeSalary = payeSalaryForTax({
    employmentType: taxFacts.employmentType,
    annualSalary: salaryKnown ? annualSalary : null,
  });
  const pensionAssumed = notSet.includes("pensionContributionPct");
  // Refused, never carried forward (owner decision): no Scottish rates for the year means no
  // salary tax figure; a plan with no published threshold is left out and the result says so.
  const scottishRefusal = scottishRatesRefusal(currentRules, baselineFigures.ukRegion);
  const salaryTaxAssumptions = [
    // Item 4: the assumption is stated, not left silent.
    ...(pensionAssumed
      ? [PENSION_NOT_SET_ASSUMPTION]
      : !methodKnown && pensionContributionPct > 0
        ? [PENSION_METHOD_NOT_SET_ASSUMPTION]
        : []),
    ...(loanRefusal ? [loanRefusal.notice] : []),
  ];
  const salaryTax = (): PackUkTaxCalculation => {
    if (!ukRules) {
      return { notApplicable: "outsideUk" };
    }
    if (isSelfEmployedType(taxFacts.employmentType)) {
      return { notApplicable: "selfEmployed" };
    }
    if (payeSalary <= 0) {
      return { notSet: ["annualSalary"] };
    }
    if (scottishRefusal) {
      return { notAvailable: "rates-not-published", notice: scottishRefusal.notice };
    }
    return withPictureIsa(
      computeUkTax({
        grossSalary: payeSalary,
        pensionContributionPct,
        isSalarySacrifice: methodKnown ? isSalarySacrifice : false,
        studentLoanPlan: chargedPlan,
        region: baselineFigures.ukRegion,
        taxYear: currentTaxYear,
      }),
      isaAllowance,
      salaryTaxAssumptions.length > 0 ? salaryTaxAssumptions : undefined,
    );
  };
  const ukTaxCalculation = salaryTax();

  // The Self Assessment estimate follows the one rule every surface uses (estimateInputsFor).
  let selfAssessmentLedgerSummary:
    | TaxCalculationResult
    | SelfAssessmentNotSet
    | PackFigureNotAvailable
    | undefined;
  if (ukRules && taxRecords && taxRecords.length > 0) {
    const inputs = estimateInputsFor(taxFacts, taxRecords, currentTaxYear);
    selfAssessmentLedgerSummary =
      inputs.status === "known"
        ? calculateEstimatedTax(inputs)
        : inputs.status === "refused"
          ? { notAvailable: "rates-not-published", notice: inputs.refusal.notice }
          : { notSet: inputs.missing };
  }

  const pack: FlumpAiContextPack = {
    metadata: {
      generatedAt: new Date().toISOString(),
      schemaVersion: "1.0.0",
      isAnonymized,
      currency,
    },
    baseline: ukRules ? safeBaseline : withoutUkFields(safeBaseline),
    observations,
    portfolio: {
      // From the picture, so the home estimate (D3) counts here exactly as on the web.
      netWorth: picture.netWorth.netWorth,
      totalAssets: picture.netWorth.totalAssets,
      homeEstimate: picture.netWorth.homeEstimate,
      totalLiabilities: picture.netWorth.totalLiabilities,
      totalLiquidCash: picture.netWorth.liquidCash,
      totalInvestments: picture.netWorth.investments,
      totalPensions: picture.netWorth.pensions,
      totalConsumerDebt: picture.debt.consumerDebt,
      totalMortgageBalance: picture.debt.mortgage,
      totalStudentLoans: picture.netWorth.studentLoans,
      totalSavings: picture.savings.balance,
      monthlySavingsContributions: picture.savings.monthlyContributions,
      weightedSavingsRate: picture.savings.weightedRate,
      monthlyHistory,
      accounts: resolvedAccounts.map(contextPackAccount),
      netWorthBasis: picture.netWorth.basis,
      netWorthLeavesOut: picture.netWorth.leftOut.filter(isContextPackLeftOut),
    },
    debtSummary: {
      consumerDebts,
      // All consumer debt, overdrawn current accounts included, as portfolio.totalConsumerDebt
      // and get_debt_overview give it. The schedule fields below come from debt accounts only.
      totalStartingDebtGbp: round2(picture.debt.consumerDebt),
      monthlyMinimumsGbp: debt === null ? null : round2(debt.monthlyMinimumTotal),
      monthlyMinimumsEstimated: debt?.monthlyMinimumEstimated ?? false,
      debtFreeDate: debt?.debtFreeDate ?? null,
      debtFreeDateUnknownReason,
      totalInterestGbp: debt?.totalInterest == null ? null : round2(debt.totalInterest),
      avalancheVsSnowballComparison: comparison,
      promoCliffAlerts,
      studentLoanEvaluation,
    },
    budgetSummary: {
      monthlyIncome: pictureBudget?.hasIncome ? pictureBudget.income : null,
      essentialBillsMonthly: pictureBudget?.essentials ?? null,
      discretionarySpendMonthly: pictureBudget?.discretionary ?? null,
      plannedSavingsMonthly: pictureBudget?.savings ?? null,
      monthlySurplus: pictureBudget?.hasIncome ? pictureBudget.surplus : null,
      safeToSpend: pictureSafeToSpend
        ? {
            weeklyAllowance: pictureSafeToSpend.weekly,
            dailyAllowance: pictureSafeToSpend.daily,
            monthlyDiscretionary: pictureSafeToSpend.monthly,
            fixedCommitments: pictureSafeToSpend.commitments.total,
          }
        : null,
      emergencyRunwayMonths: pictureCover?.months ?? null,
      ...contextPackLines(budgetEntries, picture.budgetRows),
      savedFactsNotInBudget: picture.budgetLinkOffers.map(({ rowIds: _ids, ...fact }) => fact),
    },
    taxSummary: {
      currentTaxYear,
      ukTaxCalculation,
      selfAssessmentLedgerSummary,
    },
    isaAllowance: ukRules ? isaAllowance : { allowanceGbp: 0, usedGbp: null, remainingGbp: null },
  };
  const neverSent = findNeverSentField(pack);
  if (neverSent !== null) {
    throw new Error(`The context pack carries a field never sent to AI, at ${neverSent}.`);
  }
  // Last, so a name is clean wherever the pack repeats it (accounts, debts, budget lines, tax).
  // On a copy, because parts of the pack are the caller's own rows and picture.
  const readable = structuredClone(pack);
  makeTextVisible(readable);
  return readable;
}

/** How many months of net worth history the pack carries. */
const HISTORY_MONTHS = 12;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

const MONTH_LABELS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

/** A "YYYY-MM" series point in the pack's history shape. */
function toHistoryPoint(p: NetWorthPoint): MonthlyPortfolioHistoryPoint {
  const year = Number(p.month.slice(0, 4));
  const month = Number(p.month.slice(5, 7));
  return {
    year,
    month,
    label: `${MONTH_LABELS[month - 1]} ${year}`,
    netWorth: p.netWorth,
    totalAssets: p.totalAssets,
    totalLiabilities: p.totalLiabilities,
  };
}

/** Whole pounds, en-GB. */
function gbp(value: number): string {
  return `${currencySymbol()}${Math.round(value).toLocaleString("en-GB")}`;
}

/**
 * One neutral sentence per known figure, always in this order. Unknown figures are left out
 * rather than guessed; nothing here ranks, grades or suggests.
 */
function buildObservations(args: {
  consumerDebtGbp: number;
  monthsOfCover: number | null;
  leftOverMonthly: number | null;
}): Array<string> {
  const out: Array<string> = [];
  if (args.consumerDebtGbp > 0) {
    out.push(`Debts total ${gbp(args.consumerDebtGbp)}, not counting mortgages and student loans.`);
  }
  if (args.monthsOfCover !== null) {
    // Breathing room draws on current, savings and investment accounts, so not "cash" alone.
    out.push(
      `Savings cover ${formatBreathingRoomFigure(args.monthsOfCover)} of essential spending.`,
    );
  }
  if (args.leftOverMonthly !== null) {
    out.push(
      args.leftOverMonthly >= 0
        ? `${gbp(args.leftOverMonthly)} a month is left over after the spending and saving in the budget.`
        : `Spending and saving in the budget are ${gbp(Math.abs(args.leftOverMonthly))} a month more than income.`,
    );
  }
  return out;
}

function gbpOrNotSet(value: number | null): string {
  return value === null ? "Not set" : formatSignedGbp(value);
}

/** A limit UK law sets: always in pounds, whatever the person's own currency. */
const ukLimit = (amount: number): string => `£${amount.toLocaleString("en-GB")}`;

/** en-GB currency with the sign before the symbol: -£120, never £-120. */
function formatSignedGbp(value: number): string {
  const abs = Math.abs(value).toLocaleString("en-GB");
  return value < 0 ? `-${currencySymbol()}${abs}` : `${currencySymbol()}${abs}`;
}

/** The debt lines while balances are not shared: payoff dates and estimated minimums need one. */
function formatDebtsWithoutBalances(d: FlumpAiContextPack["debtSummary"]): string {
  const minimums =
    d.monthlyMinimumsGbp === null
      ? "Not shared"
      : `${currencySymbol()}${d.monthlyMinimumsGbp.toLocaleString("en-GB")}`;
  return `\n- **Minimum payments, a month:** ${minimums}\n- **Debt-free date on minimum payments:** Not shared`;
}

/** The debt lines from the picture's minimum-only schedule; nothing when there is no debt. */
function formatDebtSchedule(d: FlumpAiContextPack["debtSummary"]): string {
  if (d.monthlyMinimumsGbp === null) {
    return "";
  }
  const lines = [
    `\n- **Minimum payments, a month:** ${currencySymbol()}${d.monthlyMinimumsGbp.toLocaleString("en-GB")}${d.monthlyMinimumsEstimated ? " (some are estimates)" : ""}`,
  ];
  if (d.debtFreeDate !== null) {
    lines.push(
      `\n- **Debt-free date on minimum payments (highest rate first):** ${d.debtFreeDate}, total interest ${currencySymbol()}${(d.totalInterestGbp ?? 0).toLocaleString("en-GB")}`,
    );
  } else if (d.debtFreeDateUnknownReason === "aprUnknown") {
    lines.push(
      "\n- **Debt-free date on minimum payments:** not shown, because an interest rate (APR) is not saved for every debt",
    );
  } else {
    lines.push(
      "\n- **Debt-free date on minimum payments:** not shown, because minimum payments do not clear the debts within the 30 years the estimate covers",
    );
  }
  const snowball = d.avalancheVsSnowballComparison?.snowball;
  if (snowball) {
    lines.push(
      `\n- **Smallest balance first, on minimum payments:** debt-free date ${snowball.debtFreeDate}, total interest ${currencySymbol()}${snowball.totalInterest.toLocaleString("en-GB")}`,
    );
  }
  return lines.join("");
}

/**
 * Formats a FlumpAiContextPack into human-readable Markdown suitable for clipboard export.
 */
function formatLeavesOut(pack: FlumpAiContextPack["portfolio"]): string {
  const pensionLeftOut =
    !pack.netWorthBasis.countPension && pack.accounts.some((a) => a.category === "pensions");
  const leftOut: ReadonlyArray<NetWorthLeftOut> = pensionLeftOut
    ? [...pack.netWorthLeavesOut, "pension"]
    : pack.netWorthLeavesOut;
  const lines: Array<string> = [];
  const joined = joinNetWorthLeftOut(leftOut);
  if (joined !== "") {
    lines.push(`\n- **Not counted in net worth (the user's choice):** ${joined}`);
  }
  if (leftOut.includes("homeValueMissing")) {
    lines.push("\n- **Home value:** not saved, so the mortgage counts without it");
  }
  return lines.join("");
}

/** A part of the context pack Markdown that can be left out (AI data access, 20 Dec 2026). */
export type ContextPackMarkdownPart =
  | "observations"
  | "netWorth"
  | "debts"
  | "budget"
  | "salaryTax"
  | "isa"
  | "selfAssessment";

/** What a left-out part says instead of its figures. */
export const CONTEXT_PACK_NOT_SHARED_LINE =
  '- Not shared with AI. You can turn this on in Flump, in Connect AI under "What AI can use".\n';

export interface ContextPackMarkdownOptions {
  /** Parts the person has not shared: each says so instead of showing its figures. */
  leaveOut?: ReadonlyArray<ContextPackMarkdownPart>;
  /** Budget figures left out because they count something not shared: "Not shared", not "Not set". */
  budgetNotShared?: ReadonlyArray<ContextPackBudgetFigure>;
}

/** The budget figures in the pack that can count another data set. */
export type ContextPackBudgetFigure =
  | "monthlyIncome"
  | "essentialBillsMonthly"
  | "discretionarySpendMonthly"
  | "plannedSavingsMonthly"
  | "monthlySurplus"
  | "safeToSpend"
  | "emergencyRunwayMonths";

export function formatAiContextPackMarkdown(
  pack: FlumpAiContextPack,
  options: ContextPackMarkdownOptions = {},
): string {
  const left = new Set(options.leaveOut ?? []);
  const budgetNotShared = new Set(options.budgetNotShared ?? []);
  const budgetFigure = (key: ContextPackBudgetFigure, text: string): string =>
    budgetNotShared.has(key) ? "Not shared" : text;
  // A left-out part says so instead; a whole section keeps the blank line before the next one.
  const part = (key: ContextPackMarkdownPart, text: () => string, gap = ""): string =>
    left.has(key) ? CONTEXT_PACK_NOT_SHARED_LINE + gap : text();
  const p = pack.portfolio;
  const b = pack.baseline;
  const d = pack.debtSummary;
  const bg = pack.budgetSummary;
  const tx = pack.taxSummary.ukTaxCalculation;
  // The breakdown shows only the parts the totals include under the user's choices.
  const { countProperty, countStudentLoan, countPension } = p.netWorthBasis;
  const studentLoans = p.totalStudentLoans;
  const isa = pack.isaAllowance;

  const title = `# Flump context pack
Generated: ${pack.metadata.generatedAt} | Anonymised: ${pack.metadata.isAnonymized ? "yes" : "no"} | Currency: ${pack.metadata.currency}

`;
  const summary = `## 1. Summary
${part(
  "observations",
  () => `- **Observations:**
${pack.observations.map((o) => `  * ${o}`).join("\n") || "  * None."}

`,
  "\n",
)}`;
  const netWorth = `## 2. Net worth
${part(
  "netWorth",
  () => `- **Net worth:** ${formatSignedGbp(p.netWorth)}${formatLeavesOut(p)}
- **What you own:** ${currencySymbol()}${p.totalAssets.toLocaleString("en-GB")} (cash you can get at quickly: ${currencySymbol()}${p.totalLiquidCash.toLocaleString("en-GB")}, investments: ${currencySymbol()}${p.totalInvestments.toLocaleString("en-GB")}${countPension ? `, pensions: ${currencySymbol()}${p.totalPensions.toLocaleString("en-GB")}` : ""}${countProperty && p.homeEstimate > 0 ? `, Home (your estimate): ${currencySymbol()}${p.homeEstimate.toLocaleString("en-GB")}` : ""})
- **What you owe:** ${currencySymbol()}${p.totalLiabilities.toLocaleString("en-GB")} (debts: ${currencySymbol()}${p.totalConsumerDebt.toLocaleString("en-GB")}${countProperty ? `, mortgages: ${currencySymbol()}${p.totalMortgageBalance.toLocaleString("en-GB")}` : ""}${countStudentLoan ? `, student loans: ${currencySymbol()}${studentLoans.toLocaleString("en-GB")}` : ""})
- **Savings and investments:** ${currencySymbol()}${p.totalSavings.toLocaleString("en-GB")}, with ${currencySymbol()}${p.monthlySavingsContributions.toLocaleString("en-GB")} a month going in\n- **Average savings rate:** ${p.weightedSavingsRate === null ? "not set" : `${p.weightedSavingsRate}% AER`}

### Accounts:
${p.accounts
  .map(
    (a) =>
      `- ${a.name} (${a.category.toUpperCase()}): ${formatSignedGbp(a.nominalBalance)}${
        a.nominalBalance < 0 && a.category === "cash" ? " (overdrawn)" : ""
      }${
        a.interestRate
          ? a.category === "cash"
            ? ` (overdraft rate ${a.interestRate}%)`
            : ` @ ${a.interestRate}%`
          : ""
      }`,
  )
  .join("\n")}

`,
  "\n",
)}`;
  const debts = `## 3. Debts
${part(
  "debts",
  () => `- **Debt balance:** ${left.has("netWorth") ? `Not shared${formatDebtsWithoutBalances(d)}` : `${currencySymbol()}${d.totalStartingDebtGbp.toLocaleString("en-GB")}${formatDebtSchedule(d)}`}
${
  d.promoCliffAlerts.length > 0
    ? `\n### When the 0% deal ends:\n${d.promoCliffAlerts
        .map(
          (c) =>
            `- ${c.debtName}: the 0% deal ends ${c.promoExpiryDate}, then ${c.revertApr}% APR${c.revertAprAssumed ? " (assumed: no rate for after the deal is saved)" : ""}. Monthly payment that pays it off before then: ${currencySymbol()}${c.requiredMonthlyToClearBeforeCliff}`,
        )
        .join("\n")}`
    : ""
}
${
  isPackFigureNotAvailable(d.studentLoanEvaluation)
    ? `\n### Student loan:\n- Balance saved: ${currencySymbol()}${studentLoans.toLocaleString("en-GB")}\n- Plan: ${String(b.studentLoanPlan).toUpperCase()} | ${d.studentLoanEvaluation.notice}`
    : d.studentLoanEvaluation
      ? `\n### Student loan:\n- Balance saved: ${currencySymbol()}${studentLoans.toLocaleString("en-GB")}\n- Plan: ${d.studentLoanEvaluation.plan.toUpperCase()} | Projected outcome: ${d.studentLoanEvaluation.projectedOutcome}\n- Detail: ${d.studentLoanEvaluation.reasoning}`
      : b.studentLoanPlan && b.studentLoanPlan !== "NONE"
        ? `\n### Student loan:\n- Plan: ${String(b.studentLoanPlan).toUpperCase()} | ${left.has("netWorth") ? "Balance: Not shared." : "No student loan balance is saved, so no repayment estimate is shown."}`
        : ""
}

`,
  "\n",
)}`;
  const budget = `## 4. Budget
${part(
  "budget",
  () => `- **Income in your budget, a month:** ${budgetFigure("monthlyIncome", gbpOrNotSet(bg.monthlyIncome))}
- **Essential spending, a month:** ${budgetFigure("essentialBillsMonthly", gbpOrNotSet(bg.essentialBillsMonthly))}
- **Breathing room:** ${budgetFigure("emergencyRunwayMonths", formatBreathingRoomFigure(bg.emergencyRunwayMonths))}
- **Safe to spend:** ${budgetFigure("safeToSpend", bg.safeToSpend ? `${formatSignedGbp(bg.safeToSpend.weeklyAllowance)} a week` : "Not set")}
- **Income minus spending, a month:** ${budgetFigure("monthlySurplus", gbpOrNotSet(bg.monthlySurplus))}

`,
  "\n",
)}`;
  // An ISA allowance of 0 means the UK rules do not apply: there is no tax part, and no line saying one
  // is not shared. (The salary tax marker is not read here: it goes when the profile is not shared.)
  if (isa.allowanceGbp === 0) {
    return title + summary + netWorth + debts + budget;
  }
  const tax = `## 5. Tax, ${pack.taxSummary.currentTaxYear}
${part(
  "salaryTax",
  () =>
    `${
      b.annualGrossSalary !== undefined && isUkTaxCalculated(tx)
        ? formatSalaryTax(b.annualGrossSalary, b, tx)
        : isPackFigureNotAvailable(tx)
          ? `- **Salary before tax:** ${b.annualGrossSalary === undefined ? "Not set" : `${currencySymbol()}${b.annualGrossSalary.toLocaleString("en-GB")}`}\n- **Tax region:** ${b.ukRegion}\n- **Income tax and take-home pay:** ${tx.notice}\n`
          : "notApplicable" in tx
            ? `- **Salary before tax:** Not used. Self-employed income comes from the Self Assessment records.\n- **Tax region:** ${b.ukRegion}\n`
            : `- **Salary before tax:** Not set\n- **Tax region:** ${b.ukRegion}\n`
    }`,
)}${part(
    "isa",
    () => `- **ISA allowance used this tax year:** ${
      isa.usedGbp === null
        ? "Not known (no monthly amount is saved into an ISA, or an ISA was closed this tax year)"
        : `${currencySymbol()}${isa.usedGbp.toLocaleString("en-GB")} of ${ukLimit(isa.allowanceGbp)} (an estimate from the monthly amount saved; lump sums are not counted)`
    }
`,
  )}${part("selfAssessment", () => formatSelfAssessment(pack.taxSummary.selfAssessmentLedgerSummary))}`;
  return title + summary + netWorth + debts + budget + tax;
}

/** What to add for each fact a Self Assessment estimate can be missing. */
const SELF_ASSESSMENT_MISSING_LINE: Record<TaxEstimateMissingFact, string> = {
  selfEmploymentRecords: "Not set. Add self-employed income records for this tax year.",
  annualSalary: "Not set. Add a salary.",
  untaxedIncomeRecords: "None to work out. No income outside PAYE is recorded for this tax year.",
};

/** The Self Assessment estimate line, or nothing when there are no tax records. */
function formatSelfAssessment(
  ledger: TaxCalculationResult | SelfAssessmentNotSet | PackFigureNotAvailable | undefined,
): string {
  if (!ledger) {
    return "";
  }
  if (isPackFigureNotAvailable(ledger)) {
    return `- **Self Assessment estimate:** ${ledger.notice}\n`;
  }
  if (!isSelfAssessmentEstimated(ledger)) {
    const missing = ledger.notSet[0] ?? "untaxedIncomeRecords";
    return `- **Self Assessment estimate:** ${SELF_ASSESSMENT_MISSING_LINE[missing]}\n`;
  }
  return `- **Self Assessment estimate:** ${gbp(Math.max(0, ledger.netAdditionalTaxToPay))}\n`;
}

/**
 * The salary tax calculation with the picture's ISA figures (SD-3) in place of the calculator's
 * "nothing used" assumption, and any assumption it makes in plain words.
 */
function withPictureIsa(
  base: UkTaxCalculationResult,
  isa: ContextPackIsaAllowance,
  assumptions: Array<string> | undefined,
): ContextPackUkTaxResult {
  return {
    ...base,
    allowances: {
      ...base.allowances,
      isaAllowanceGbp: isa.allowanceGbp,
      isaAllowanceUsedGbp: isa.usedGbp,
      isaAllowanceRemainingGbp: isa.remainingGbp,
    },
    ...(assumptions ? { assumptions } : {}),
  };
}

/** The salary-based tax lines, shown only when a salary is saved (AI-1). */
function formatSalaryTax(
  salary: number,
  b: ContextPackBaseline,
  tx: ContextPackUkTaxResult,
): string {
  const allowances = tx.allowances;
  return `- **Salary before tax:** ${currencySymbol()}${salary.toLocaleString("en-GB")}
- **Tax region:** ${b.ukRegion}
${(tx.assumptions ?? []).map((a) => `- **Assumption:** ${a}\n`).join("")}- **Adjusted net income:** ${currencySymbol()}${tx.adjustedNetIncomeGbp.toLocaleString("en-GB")}
- **Adjusted net income in the £100,000 to £125,140 band:** ${tx.taxTrap.isInTaxTrap ? "Yes (the Personal Allowance reduces in this band)" : "No"}
${
  tx.taxTrap.isInTaxTrap
    ? `- **Contribution that brings adjusted net income to £100,000:** ${currencySymbol()}${tx.taxTrap.contributionRequiredToEscapeGbp.toLocaleString("en-GB")}\n- **Estimated tax difference at that contribution:** ${currencySymbol()}${tx.taxTrap.estimatedTaxSavedByEscapingGbp.toLocaleString("en-GB")}`
    : ""
}
- **Pension annual allowance unused this tax year:** ${ukLimit(allowances.pensionAllowanceRemainingGbp)} of ${ukLimit(allowances.pensionAnnualAllowanceGbp)}
- **Personal Savings Allowance:** ${ukLimit(allowances.personalSavingsAllowanceGbp)} (${allowances.marginalIncomeTaxBand} band)
`;
}
