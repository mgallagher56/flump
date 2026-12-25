/**
 * The tax pot on the Self Assessment page (owner, 22 December 2026, feature plan F8): the estimated
 * bills still to come, set against one account the person picks, and the monthly amount that would
 * bring that account up to them by their due dates. UK only. Web and the phone both read it from
 * here, so neither does any sum.
 *
 * Ruled by `fable-decider`, 22 December 2026 (docs/audit/plans/decisions/2026-12-22-tax-pot.md):
 * - Every tax year with an estimate, up to the current one, whose 31 January has not passed. The
 *   bill is the page's own headline figure, so the two never differ.
 * - The target is each bill alone. A payment on account is part of the next year's bill, so adding
 *   it would count the same tax twice; it is given for the page to state, and is in no total.
 * - The person can choose to include payments on account (docs/audit/plans/decisions/2026-12-24-tax-pot-payments-on-account.md):
 *   each is then added on its two dates and taken off the next year's bill.
 *   https://www.gov.uk/understand-self-assessment-bill/payments-on-account
 * - The pot counts towards the earliest bill first, in whole pounds rounded down, so what is counted
 *   is never overstated and each bill, a whole number of pounds, is what is counted plus what is left.
 */

import { accountCategory } from "./account-category.js";
import { isClosedAccount } from "./closed-accounts.js";
import { COUNTRIES } from "./countries.js";
import { applyAccountShare } from "./joint-share.js";
import type { AccountOwnership } from "./joint-share.js";
import { monthsBetween } from "./month-keys.js";
import { selfAssessmentHeadline, selfAssessmentPaymentPlans } from "./self-assessment-page.js";
import type { RentalShareNotice, SelfAssessmentEstimates } from "./self-assessment-page.js";
import { getNextTaxYear, getPreviousTaxYear } from "./tax-calculator.js";
import { isSupportedUkTaxYear } from "./uk-tax-year-calendar.js";

/** The account fields the tax pot reads, as the apps and the backend hold them. */
export interface TaxPotAccount {
  id?: string | null;
  name?: string | null;
  type?: string | null;
  accountSubtype?: string | null;
  childMoney?: boolean | null;
  balance?: number | string | null;
  currency?: string | null;
  ownership?: AccountOwnership | string | null;
  sharePercent?: number | string | null;
  /** The day it was closed; null while it is open. */
  closedOn?: string | null;
}

/** ISAs whose money is a child's, or has a charge for taking it out: never a tax pot. */
const LEFT_OUT_SUBTYPES: ReadonlySet<string> = new Set(["junior_isa", "lifetime_isa"]);
/** The same two by name, for an account with no subtype. "Lisa" is a person; "LISA" is an ISA. */
const LEFT_OUT_NAMES = /\b(?:junior isa|jisa|lifetime isa)\b/i;
const LISA_NAME = /\bLISA\b/;

/**
 * Whether an account can be the tax pot: a current or savings account in pounds that holds the
 * person's own money. Investments, a child's money, Junior ISAs, Lifetime ISAs and closed accounts
 * cannot. The page offers only these, and the backend refuses any other.
 */
export function canBeTaxPot(account: TaxPotAccount): boolean {
  if (isClosedAccount(account)) {
    return false;
  }
  const category = accountCategory(account);
  if (category !== "cash" && category !== "savings") {
    return false;
  }
  if (account.currency && account.currency !== COUNTRIES.GB.currency) {
    return false;
  }
  if (account.accountSubtype) {
    return !LEFT_OUT_SUBTYPES.has(account.accountSubtype);
  }
  const name = account.name ?? "";
  return !LEFT_OUT_NAMES.test(name) && !LISA_NAME.test(name);
}

/** One estimated bill still to come. Money in pounds. */
export interface TaxPotBill {
  taxYear: string;
  /** The estimated bill in whole pounds, as the page's headline shows it. */
  bill: number;
  /** YYYY-MM-DD: 31 January after the tax year ends. */
  dueDate: string;
  /** What of the pot counts towards this bill, after any earlier bill. */
  counted: number;
  /** The bill less what is counted. */
  remaining: number;
  /** Calendar months from this month to the due month, at least 1. */
  months: number;
  /** `remaining` spread over `months`, rounded up to the pound; 0 when nothing remains. */
  monthly: number;
  /**
   * The two payments on account HMRC may ask for on top of this bill, `amount` each, to the nearest
   * pound as the payment dates show them, towards the tax year `towards`; null when the estimate
   * does not expect them. For the page to state: no figure here adds them.
   */
  paymentsOnAccount: {
    towards: string;
    amount: number;
    january: string;
    july: string;
  } | null;
}

/** One date HMRC is expected to ask for money, with payments on account included. Money in pounds. */
export interface TaxPotPayment {
  /** YYYY-MM-DD. */
  dueDate: string;
  amount: number;
  /** The year's bill in a January payment, and the payments on account taken off it; null in July. */
  bill: { taxYear: string; amount: number; takenOff: number } | null;
  /** The payment on account in it, towards the tax year `towards`; null when none is expected. */
  onAccount: { towards: string; amount: number; part: "first" | "second" } | null;
  counted: number;
  remaining: number;
  months: number;
  monthly: number;
}

/** The dated payments, and what the page has to say about them. */
export interface TaxPotPayments {
  list: Array<TaxPotPayment>;
  /** Listed bills' years with no estimate for the year before, so nothing is taken off. */
  nothingTakenOff: Array<string>;
  /** Listed bills' years whose estimate does not expect payments on account. */
  notExpected: Array<string>;
  /** Years whose payments on account come to `amount` more than the bill. */
  over: Array<{ taxYear: string; amount: number }>;
  /** Years with a listed payment on account and no estimate of their own bill. */
  ahead: Array<string>;
  /** The bill from which payments on account are asked for; null with no bill estimated. */
  threshold: number | null;
}

/** An amount a month, up to and including the month of `until` (YYYY-MM-DD). */
export interface TaxPotStep {
  monthly: number;
  until: string;
}

export interface TaxPot {
  /** The bills, earliest due first. A £0 bill is listed too. Empty while `payments` is given. */
  bills: Array<TaxPotBill>;
  /** The payments in place of the bills, when the person includes payments on account; else null. */
  payments: TaxPotPayments | null;
  /** The tax years whose estimates the figures rest on, earliest first. */
  estimateYears: Array<string>;
  /** The amount for this month: every row's `monthly` added up. Null when there is no estimate. */
  monthly: number | null;
  /** How the amount steps down as each bill falls due. Empty when nothing remains. */
  steps: Array<TaxPotStep>;
  /** The account chosen and what it counts for (the person's share, never below 0), or null. */
  account: { id: string; name: string; counted: number } | null;
  /** An account is chosen and what it counts for reaches every bill, with a bill to reach. */
  covered: boolean;
  /** Years still to come with no estimate, earliest first; `notice` is the engine's refusal line. */
  withoutEstimate: Array<{ taxYear: string; notice: string | null }>;
  /** The accounts that can be chosen, in the order given. */
  choices: Array<{ id: string; name: string }>;
}

export interface TaxPotInput {
  years: ReadonlyArray<string>;
  estimates: SelfAssessmentEstimates;
  currentTaxYear: string;
  /** Today in London, YYYY-MM-DD. */
  today: string;
  accounts: ReadonlyArray<TaxPotAccount>;
  /** The saved choice. An account that is gone, or can no longer be a tax pot, reads as none. */
  accountId: string | null | undefined;
  /** The saved choice to include payments on account. */
  paymentsOnAccount?: boolean | null;
}

/** What an account counts for: its balance at the person's share, in whole pounds, never below 0. */
function countedPounds(account: TaxPotAccount): number {
  const pence = Math.round(applyAccountShare(Number(account.balance ?? 0), account) * 100);
  return Math.max(0, Math.floor(pence / 100));
}

/** What of `left` counts towards an amount, and the rest spread over the months to its due date. */
function spread(amount: number, dueDate: string, left: number, today: string) {
  const counted = Math.min(left, amount);
  const remaining = amount - counted;
  const months = Math.max(1, monthsBetween(today.slice(0, 7), dueDate.slice(0, 7)));
  return { counted, remaining, months, monthly: Math.ceil(remaining / months) };
}

const plansFor = (estimates: SelfAssessmentEstimates, taxYear: string) => {
  const result = estimates.results[taxYear];
  const { bill } = selfAssessmentHeadline(result, taxYear);
  return result ? selfAssessmentPaymentPlans(bill, taxYear, result.payeTaxDue) : null;
};

/** The two payments on account a year's estimate expects, or null. */
const expectedOnAccount = (estimates: SelfAssessmentEstimates, taxYear: string) => {
  const plans = plansFor(estimates, taxYear);
  return plans?.expected === "paymentsOnAccount" ? plans.paymentsOnAccount : null;
};

function selectPayments(
  { estimates, currentTaxYear, today }: TaxPotInput,
  potPounds: number,
): { payments: TaxPotPayments; estimateYears: Array<string> } {
  const amountOnAccount = (year: string) =>
    Math.round(expectedOnAccount(estimates, year)?.july.amount ?? 0);
  const payments: TaxPotPayments = {
    list: [],
    nothingTakenOff: [],
    notExpected: [],
    over: [],
    ahead: [],
    threshold: null,
  };
  const estimateYears = new Set<string>();
  const dated: Array<Pick<TaxPotPayment, "dueDate" | "amount" | "bill" | "onAccount">> = [];
  const years = Object.keys(estimates.results).filter(
    (year) => estimates.results[year] && year <= currentTaxYear && isSupportedUkTaxYear(year),
  );
  for (const taxYear of years.sort()) {
    const { bill, billDue } = selfAssessmentHeadline(estimates.results[taxYear], taxYear);
    const towards = getNextTaxYear(taxYear);
    const amount = amountOnAccount(taxYear);
    const july = billDue.replace("-01-31", "-07-31");
    payments.threshold = plansFor(estimates, taxYear)?.threshold ?? payments.threshold;
    if (billDue >= today) {
      estimateYears.add(taxYear);
      const before = getPreviousTaxYear(taxYear);
      const paidAhead = 2 * amountOnAccount(before);
      const takenOff = Math.min(bill, paidAhead);
      if (paidAhead > 0) {
        estimateYears.add(before);
      }
      dated.push({
        dueDate: billDue,
        amount: bill - takenOff + amount,
        bill: { taxYear, amount: bill, takenOff },
        onAccount: amount > 0 ? { towards, amount, part: "first" } : null,
      });
      if (bill > 0 && !estimates.results[before]) {
        payments.nothingTakenOff.push(taxYear);
      }
      if (bill > 0 && amount === 0) {
        payments.notExpected.push(taxYear);
      }
      if (paidAhead > takenOff) {
        payments.over.push({ taxYear, amount: paidAhead - takenOff });
      }
    }
    if (amount > 0 && july >= today) {
      estimateYears.add(taxYear);
      dated.push({
        dueDate: july,
        amount,
        bill: null,
        onAccount: { towards, amount, part: "second" },
      });
      if (!estimates.results[towards]) {
        payments.ahead.push(towards);
      }
    }
  }
  let left = potPounds;
  for (const payment of dated.sort((a, b) => a.dueDate.localeCompare(b.dueDate))) {
    const share = spread(payment.amount, payment.dueDate, left, today);
    left -= share.counted;
    payments.list.push({ ...payment, ...share });
  }
  return { payments, estimateYears: [...estimateYears].sort() };
}

/** The estimated bills still to come, against the account chosen for them. */
export function selectTaxPot(input: TaxPotInput): TaxPot {
  const { estimates, currentTaxYear, today, accounts, accountId } = input;
  const choices = accounts.flatMap((a) =>
    a.id && canBeTaxPot(a) ? [{ id: a.id, name: a.name?.trim() || "Account", account: a }] : [],
  );
  const chosen = choices.find((c) => c.id === accountId);
  const potPounds = chosen ? countedPounds(chosen.account) : 0;

  const bills: Array<TaxPotBill> = [];
  const withoutEstimate: TaxPot["withoutEstimate"] = [];
  let left = potPounds;
  // "2026/27" sorts by its first year, so the earliest bill comes first.
  for (const taxYear of [...input.years].sort()) {
    if (taxYear > currentTaxYear || !isSupportedUkTaxYear(taxYear)) {
      continue;
    }
    const result = estimates.results[taxYear];
    const { bill, billDue: dueDate } = selfAssessmentHeadline(result, taxYear);
    if (dueDate < today) {
      continue;
    }
    if (!result) {
      withoutEstimate.push({ taxYear, notice: estimates.refused[taxYear] ?? null });
      continue;
    }
    const share = spread(bill, dueDate, left, today);
    left -= share.counted;
    const onAccount = expectedOnAccount(estimates, taxYear);
    bills.push({
      taxYear,
      bill,
      dueDate,
      ...share,
      paymentsOnAccount: onAccount
        ? {
            towards: getNextTaxYear(taxYear),
            // July is the second payment on account alone; January's amount has the bill in it.
            amount: Math.round(onAccount.july.amount),
            january: onAccount.january.date,
            july: onAccount.july.date,
          }
        : null,
    });
  }

  const included = input.paymentsOnAccount ? selectPayments(input, potPounds) : null;
  const payments = included?.payments ?? null;
  const rows: ReadonlyArray<{ monthly: number; dueDate: string }> = payments?.list ?? bills;
  const listed = payments ? payments.list.some((p) => p.amount > 0) : bills.some((b) => b.bill > 0);
  const unpaid = rows.filter((row) => row.monthly > 0);
  // Each bill's amount stops once it is due, so a step is what the bills from there on add up to.
  const steps = unpaid.map((b, i) => ({
    monthly: unpaid.slice(i).reduce((sum, later) => sum + later.monthly, 0),
    until: b.dueDate,
  }));
  return {
    bills: payments ? [] : bills,
    payments,
    estimateYears: included?.estimateYears ?? bills.map((b) => b.taxYear),
    monthly: rows.length === 0 ? null : rows.reduce((sum, row) => sum + row.monthly, 0),
    steps,
    account: chosen ? { id: chosen.id, name: chosen.name, counted: potPounds } : null,
    // With no account nothing is counted, so a bill above £0 is then always unpaid.
    covered: unpaid.length === 0 && listed,
    withoutEstimate,
    choices: choices.map(({ id, name }) => ({ id, name })),
  };
}

/** Why the estimates count unlinked rental records in full, for the page's one notice. */
export interface EstimateShareNotice {
  notice: RentalShareNotice;
  /** The listed bills' years it is about, earliest first; empty when it is about the year shown. */
  years: Array<string>;
}

/**
 * The share notice for every estimate the page shows: the shown year's own, else the one for the
 * years of the tax pot's bills, which are named because the person is looking at another year.
 */
export function estimateShareNotice(
  page: {
    shareNotice: RentalShareNotice | null;
    shareNotices: Partial<Record<string, RentalShareNotice>>;
  },
  pot: TaxPot | null,
): EstimateShareNotice | null {
  if (page.shareNotice) {
    return { notice: page.shareNotice, years: [] };
  }
  if (!pot) {
    return null;
  }
  const years = pot.estimateYears.filter((year) => page.shareNotices[year]);
  // Accounts decide which of the two notices it is, so it is the same one for every year.
  const notice = years.map((year) => page.shareNotices[year]).at(0);
  return notice ? { notice, years } : null;
}
