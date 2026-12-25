import { selectClearViewFromRows } from "./clear-view.js";
import type { ClearView, ClearViewAccountList, ClearViewList, ClearViewRow } from "./clear-view.js";
import type { HomeCardsRows } from "./home-cards.js";
import { ratesContextOn, ratesNeedNotice } from "./home-strip.js";
import { netWorthBasisFromProfile } from "./net-worth-basis.js";
import { selectPayPage } from "./pay-page.js";
import { selectPensionPageFromRows } from "./pension-page.js";
import type { PensionProfile } from "./pension-page.js";
import { profileFactsFromProfile } from "./picture/input.js";
import {
  availableTaxYears,
  recordGroup,
  SELF_ASSESSMENT_SOURCE_ORDER,
  selfAssessmentEstimates,
  selfAssessmentHeadline,
} from "./self-assessment-page.js";
import type { TaxRecordGroup } from "./self-assessment-page.js";
import {
  getRecordAnnualTotalForTaxYear,
  isFinanceCostsBroughtForwardRecord,
  isRecordActiveInTaxYear,
} from "./tax-calculator.js";
import type { TaxRecordFields } from "./tax-calculator.js";
import type { TaxEstimateMissingFact } from "./tax-estimate-inputs.js";
import {
  getUkCalendarDate,
  getUkTaxYearForDate,
  ratesContextForYear,
} from "./uk-tax-year-calendar.js";
import type { UkTaxYearContext } from "./uk-tax-year-calendar.js";
import { roundPence } from "./uk-tax-year.js";

/**
 * View-only access (Marc, 25 Dec 2026): what an accountant, an adviser or someone else is shown of a
 * person's finances. The backend sends exactly what this returns, so a part left out of it never
 * leaves the server.
 *
 * - Every field is copied by name. A figure added to Clear view does not reach a viewer until it is
 *   added here.
 * - The budget is the budget the person sees, with the lines Flump fills in from their pay, their
 *   housing cost and an account's monthly payment. Without them its totals would be wrong. Where
 *   the budget is ticked, the words beside it must say so.
 * - Pay includes what goes into pensions, also where that is saved on a pension account.
 * - Any other figure worked out from a part that is not ticked is left out: breathing room needs the
 *   savings as well as the budget. A tax estimate needs the pay, and with rent in the year it needs
 *   the accounts, which hold the person's share of the property.
 * - No ids, no notes and no receipts.
 */

export const VIEW_ACCESS_PARTS = ["pay", "accounts", "budget"] as const;
export type ViewAccessPart = (typeof VIEW_ACCESS_PARTS)[number];

/** What the person ticked. Self Assessment records are ticked one tax year at a time ("2026/27"). */
export interface ViewAccessChoice {
  parts: ReadonlyArray<ViewAccessPart>;
  taxYears: ReadonlyArray<string>;
}

export type ViewAccessRow = Omit<ClearViewRow, "id">;

export interface ViewAccessList {
  rows: Array<ViewAccessRow>;
  total: number | null;
}

export interface ViewAccessAccountList extends ViewAccessList {
  notCounted: Array<ViewAccessRow>;
}

export interface ViewAccessAccounts {
  netWorth: number | null;
  /** Whether pensions count in that net worth, which is the person's own choice. */
  countsPensions: boolean;
  homeValueMissing: boolean;
  own: ViewAccessAccountList;
  owe: ViewAccessAccountList;
}

export interface ViewAccessBudget {
  month: ClearView["month"];
  /** Null when it is not known, and when the accounts it is worked out from are not ticked. */
  breathingRoomMonths: number | null;
  moneyIn: ViewAccessList;
  moneyOut: ViewAccessList;
  moneyOutHasSavings: boolean;
}

export interface ViewAccessPay {
  /** The saved salary before tax, a year. */
  salary: number | null;
  /** Take-home pay a month, as saved or as worked out. */
  takeHomeMonthly: number | null;
  /** Taken off each month before take-home, when it is worked out. */
  deductions: {
    incomeTax: number;
    nationalInsurance: number;
    pension: number;
    studentLoan: number;
  } | null;
  /** Going into pensions each month from everyone who pays in, or null when it is not known. */
  pensionMonthly: number | null;
}

/**
 * What a record adds to in its group. Pension payments and finance costs brought forward are no cost
 * of the year (`isNotACostRecord`), so each has a total of its own.
 */
export const VIEW_ACCESS_RECORD_KINDS = ["income", "cost", "broughtForward", "pension"] as const;
export type ViewAccessRecordKind = (typeof VIEW_ACCESS_RECORD_KINDS)[number];

export interface ViewAccessTaxRecord {
  group: TaxRecordGroup;
  kind: ViewAccessRecordKind;
  type: TaxRecordFields["type"];
  category: string;
  name: string;
  /** What the record comes to in this tax year, as entered. */
  amount: number;
}

/** What the records of one group and kind add up to, as entered. */
export interface ViewAccessTaxTotal {
  group: TaxRecordGroup;
  kind: ViewAccessRecordKind;
  total: number;
}

export interface ViewAccessTaxEstimate {
  /** The estimated bill, or null when it cannot be worked out: `missing` or `notice` says why. */
  bill: number | null;
  billDue: string;
  missing: ReadonlyArray<TaxEstimateMissingFact>;
  notice: string | null;
  /** The rates to name beside this year's bill, when they are not its confirmed ones. */
  ratesNotice: UkTaxYearContext | null;
}

export interface ViewAccessTaxYear {
  taxYear: string;
  records: Array<ViewAccessTaxRecord>;
  /** One for each group and kind that has a record, in the order to show them. */
  totals: Array<ViewAccessTaxTotal>;
  /**
   * Null when a part it is worked out from is not ticked, as it would say something about that part,
   * and for a person whose country does not use UK rules.
   */
  estimate: ViewAccessTaxEstimate | null;
}

export interface ViewAccessFigures {
  /** Each part is null when it is not ticked. */
  accounts: ViewAccessAccounts | null;
  budget: ViewAccessBudget | null;
  pay: ViewAccessPay | null;
  /** The ticked tax years that have records, newest first. */
  taxYears: Array<ViewAccessTaxYear>;
  /** The rates to name beside worked-out pay, here or in the budget, when they are not confirmed. */
  ratesNotice: UkTaxYearContext | null;
}

/** The saved rows of the person giving access, as the backend reads them. */
export interface ViewAccessRows extends HomeCardsRows {
  profile?: (NonNullable<HomeCardsRows["profile"]> & PensionProfile) | null;
}

const rowOf = ({ name, amount, sharePercent, belowZero }: ClearViewRow): ViewAccessRow => ({
  name,
  amount,
  sharePercent,
  belowZero,
});

const listOf = ({ rows, total }: ClearViewList): ViewAccessList => ({
  rows: rows.map(rowOf),
  total,
});

const accountListOf = (list: ClearViewAccountList): ViewAccessAccountList => ({
  ...listOf(list),
  notCounted: list.notCounted.map(rowOf),
});

function payOf(rows: ViewAccessRows, taxYear: Parameters<typeof selectPayPage>[0]["taxYear"]) {
  const page = selectPayPage({
    profile: rows.profile,
    annualSalary: profileFactsFromProfile(rows.profile).annualSalary,
    taxYear,
  });
  const { state } = page;
  const parts = state.kind === "workedOut" ? state.takeHome.monthlyParts : null;
  return {
    salary: page.savedSalary > 0 ? page.savedSalary : null,
    takeHomeMonthly: parts?.takeHome ?? (state.kind === "typed" ? state.monthly : null),
    deductions: parts && {
      incomeTax: parts.incomeTax,
      nationalInsurance: parts.nationalInsurance,
      pension: parts.pension,
      studentLoan: parts.studentLoan,
    },
    pensionMonthly: selectPensionPageFromRows({
      accounts: rows.accounts,
      details: rows.accountDetails,
      profile: rows.profile,
      today: rows.today,
    }).monthlyTotal,
  } satisfies ViewAccessPay;
}

const GROUP_ORDER: ReadonlyArray<TaxRecordGroup> = [...SELF_ASSESSMENT_SOURCE_ORDER, "pension"];

function recordKind(record: TaxRecordFields): ViewAccessRecordKind {
  if (recordGroup(record) === "pension") {
    return "pension";
  }
  if (isFinanceCostsBroughtForwardRecord(record)) {
    return "broughtForward";
  }
  return record.type === "income" ? "income" : "cost";
}

const totalsOf = (records: ReadonlyArray<ViewAccessTaxRecord>): Array<ViewAccessTaxTotal> =>
  GROUP_ORDER.flatMap((group) =>
    VIEW_ACCESS_RECORD_KINDS.flatMap((kind) => {
      const added = records.filter((record) => record.group === group && record.kind === kind);
      return added.length === 0
        ? []
        : [{ group, kind, total: roundPence(added.reduce((sum, r) => sum + r.amount, 0)) }];
    }),
  );

const noticeOf = (rates: UkTaxYearContext): UkTaxYearContext | null =>
  ratesNeedNotice(rates) ? rates : null;

function taxYearsOf(
  rows: ViewAccessRows,
  tickedYears: ReadonlyArray<string>,
  ticked: (part: ViewAccessPart) => boolean,
  todaysRates: UkTaxYearContext | null,
): Array<ViewAccessTaxYear> {
  const records = rows.taxRecords ?? [];
  const years = [...new Set(tickedYears)].sort().reverse();
  const facts = profileFactsFromProfile(rows.profile);
  // UK tax is never worked out for somebody whose country has its own rules, as in the picture.
  const paysUkTax = ticked("pay") && facts.ukRules !== false;
  const estimates = selfAssessmentEstimates(
    {
      ...facts,
      accounts: rows.accounts ?? [],
    },
    records,
    paysUkTax ? years : [],
  );
  return years.flatMap((taxYear) => {
    const active = records.filter((record) => isRecordActiveInTaxYear(record, taxYear));
    if (active.length === 0) {
      return [];
    }
    // Whatever the share is, so that leaving the estimate out says nothing about it.
    const withEstimate =
      paysUkTax && (ticked("accounts") || !active.some((record) => record.source === "rental"));
    const headline = selfAssessmentHeadline(estimates.results[taxYear], taxYear);
    const bill = headline.hasIncome ? headline.bill : null;
    const sent = active
      .map((record) => ({
        group: recordGroup(record),
        kind: recordKind(record),
        type: record.type,
        category: record.category,
        name: record.name,
        amount: getRecordAnnualTotalForTaxYear(record, taxYear),
      }))
      .sort((a, b) => GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group));
    return [
      {
        taxYear,
        records: sent,
        totals: totalsOf(sent),
        estimate: withEstimate
          ? {
              bill,
              billDue: headline.billDue,
              missing: estimates.missing[taxYear] ?? [],
              notice: estimates.refused[taxYear] ?? null,
              // Each year is worked out at its own rates, so it names its own.
              ratesNotice:
                bill === null || todaysRates === null
                  ? null
                  : noticeOf(ratesContextForYear(taxYear, todaysRates)),
            }
          : null,
      },
    ];
  });
}

/** The tax years with records, newest first: the ones a person can tick. */
export function viewAccessTaxYears(rows: Pick<ViewAccessRows, "taxRecords" | "today">) {
  const records = rows.taxRecords ?? [];
  return availableTaxYears(records, getUkTaxYearForDate(getUkCalendarDate(rows.today)))
    .filter((year) => records.some((record) => isRecordActiveInTaxYear(record, year)))
    .reverse();
}

/** Exactly what a viewer is sent for a choice, from the saved rows of the person giving access. */
export function selectViewAccessFigures(
  rows: ViewAccessRows,
  choice: ViewAccessChoice,
): ViewAccessFigures {
  const ticked = (part: ViewAccessPart) => choice.parts.includes(part);
  // Without the tax records: nothing read from this view is about them, its rates notice included.
  const view = selectClearViewFromRows({ ...rows, taxRecords: [] });
  const rates = ratesContextOn(rows.today);
  const pay = ticked("pay") && rates !== null ? payOf(rows, rates.ratesYear) : null;
  // A budget that counts worked-out pay brings its own notice.
  const budgetNotice = ticked("budget") ? view.ratesNotice : null;
  return {
    accounts: ticked("accounts")
      ? {
          netWorth: view.netWorth,
          countsPensions: netWorthBasisFromProfile(rows.profile).countPension,
          homeValueMissing: view.homeValueMissing,
          own: accountListOf(view.own),
          owe: accountListOf(view.owe),
        }
      : null,
    budget: ticked("budget")
      ? {
          month: view.month,
          breathingRoomMonths: ticked("accounts") ? view.breathingRoomMonths : null,
          moneyIn: listOf(view.moneyIn),
          moneyOut: listOf(view.moneyOut),
          moneyOutHasSavings: view.moneyOutHasSavings,
        }
      : null,
    pay,
    taxYears: taxYearsOf(rows, choice.taxYears, ticked, rates),
    ratesNotice: (pay?.deductions && rates !== null ? noticeOf(rates) : null) ?? budgetNotice,
  };
}
