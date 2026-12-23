import { isClosedAccount } from "../../closed-accounts.js";
import { formatWorkingPounds } from "../../figure-working.js";
import type { FigureWorking } from "../../figure-working.js";
import { FIGURE_WORKINGS_BUILT, OMITTED_FIGURE_WORKING } from "../../figure-workings-switch.js";
import { ISA_ACCOUNT_SUBTYPES } from "../../joint-share.js";
import { getUkCalendarDate, UnsupportedUkTaxYearError } from "../../uk-tax-year-calendar.js";
import { getUkTaxYearRules, resolveUkTaxYear } from "../../uk-tax-year.js";

/** The account fields the ISA estimate reads. */
export interface IsaAllowanceAccount {
  name?: string | null;
  accountSubtype?: string | null;
  /** Savings and investment accounts: marked "This is a child's money". */
  childMoney?: boolean | null;
  monthlyContribution?: number | string | null;
  /** The day it was closed, "YYYY-MM-DD"; null or absent while it is open. */
  closedOn?: string | null;
}

/**
 * True when the account counts towards the ADULT ISA allowance: its subtype is an ISA, or, with
 * no subtype, its name says it is one ("Cash ISA", "Stocks and Shares ISA", "Lifetime ISA",
 * "LISA"). Junior ISAs ("Junior ISA", "JISA") have their own allowance and are left out,
 * and so is any account marked as a child's money.
 *
 * Not the same rule as `isIsaAccount` in joint-share.ts (which also counts Junior ISAs, for the
 * joint-ownership rule); this one is the Savings page's allowance rule, moved here unchanged.
 */
export function isAdultIsaAccount(
  nameOrAccount: string | IsaAllowanceAccount | null | undefined,
): boolean {
  if (nameOrAccount && typeof nameOrAccount === "object") {
    if (nameOrAccount.childMoney === true) {
      return false;
    }
    if (nameOrAccount.accountSubtype) {
      return ISA_ACCOUNT_SUBTYPES.has(nameOrAccount.accountSubtype);
    }
    return isAdultIsaAccount(nameOrAccount.name);
  }
  const text = typeof nameOrAccount === "string" ? nameOrAccount : "";
  if (/\bjunior\s+isa\b|\bjisa\b/i.test(text)) {
    return false;
  }
  return /\b(?:l?isa)\b/i.test(text);
}

/**
 * Months of the current tax year (from 6 April) that have started, counting the current one:
 * 1 on 6 April, 12 on 5 April.
 *
 * Reads the date with local-time getters, as the Savings page always has. On a server running in
 * UTC this can be a day out from the London date around midnight; kept as it is for now.
 */
export function monthsIntoTaxYear(today: Date): number {
  const year = today.getFullYear();
  const month = today.getMonth();
  const day = today.getDate();
  const afterStart = month > 3 || (month === 3 && day >= 6);
  const startYear = afterStart ? year : year - 1;
  const months = (year - startYear) * 12 + (month - 3) + (day >= 6 ? 1 : 0);
  return Math.min(12, Math.max(1, months));
}

/**
 * True when the person closed an adult ISA in the tax year containing `today`. What was paid into
 * it still counts against this year's allowance, and closing it cleared its monthly amount, so the
 * allowance used is not known until the next 6 April.
 */
export function closedAdultIsaThisTaxYear(
  closedAccounts: ReadonlyArray<IsaAllowanceAccount>,
  today: Date = new Date(),
): boolean {
  // Both days are on the London clock, and "YYYY-MM-DD" days sort as text.
  const day = getUkCalendarDate(today);
  const year = Number(day.slice(0, 4));
  const start = `${day.slice(5) >= "04-06" ? year : year - 1}-04-06`;
  return closedAccounts.some(
    (acc) => isClosedAccount(acc) && String(acc.closedOn) >= start && isAdultIsaAccount(acc),
  );
}

/** The adult ISA allowance for the tax year containing `asOf`, from the engine's tax year rules. */
export function isaAllowanceFor(asOf: Date = new Date()): number {
  return getUkTaxYearRules(resolveUkTaxYear(undefined, asOf)).isaAllowance;
}

/**
 * The allowance for `asOf`, or null when the date is in a year with no rules (before the earliest
 * supported year). With no saving there is nothing to cap, so the picture still builds, as it did
 * before the working existed; a saving in such a year still throws, as `estimateIsaUsed` always did.
 */
function knownIsaAllowanceFor(asOf: Date): number | null {
  try {
    return isaAllowanceFor(asOf);
  } catch (error) {
    if (error instanceof UnsupportedUkTaxYearError) {
      return null;
    }
    throw error;
  }
}

const ISA_WORKING_NOTES = ["Lump sums, transfers and Junior ISAs are not counted."];

interface IsaAllowanceDetails {
  used: number | null;
  /** Paid in so far before the cap, in whole pounds; null with `used`. */
  paidIn: number | null;
  working: FigureWorking;
  /** An adult ISA was closed this tax year, so `used` is null: it is not known. */
  closedThisTaxYear: boolean;
}

/**
 * ISA allowance used this tax year together with its working. `used` is null when no adult ISA
 * stores a monthly saving above 0, and when one of `closedAccounts` is an adult ISA closed this tax
 * year: an estimate from the others alone would be too low.
 */
export function selectIsaAllowanceDetails(
  accounts: ReadonlyArray<IsaAllowanceAccount>,
  today: Date = new Date(),
  closedAccounts: ReadonlyArray<IsaAllowanceAccount> = [],
): IsaAllowanceDetails {
  if (closedAdultIsaThisTaxYear(closedAccounts, today)) {
    return {
      used: null,
      paidIn: null,
      working: OMITTED_FIGURE_WORKING,
      closedThisTaxYear: true,
    };
  }
  const monthly = accounts
    .filter((acc) => isAdultIsaAccount(acc))
    .reduce((sum, acc) => sum + (Number(acc.monthlyContribution) || 0), 0);
  if (!(monthly > 0)) {
    return {
      used: null,
      paidIn: null,
      working: FIGURE_WORKINGS_BUILT ? noIsaSavingWorking(today) : OMITTED_FIGURE_WORKING,
      closedThisTaxYear: false,
    };
  }
  const allowance = isaAllowanceFor(today);
  const months = monthsIntoTaxYear(today);
  const raw = Math.round(monthly * months);
  const used = Math.min(allowance, raw);
  return {
    used,
    paidIn: raw,
    working: FIGURE_WORKINGS_BUILT
      ? isaSavingWorking({ monthly, months, raw, allowance, used })
      : OMITTED_FIGURE_WORKING,
    closedThisTaxYear: false,
  };
}

/** The working with no monthly ISA saving set: nothing is counted against the allowance. */
function noIsaSavingWorking(today: Date): FigureWorking {
  const known = knownIsaAllowanceFor(today);
  const allowanceText =
    known === null ? "annual allowance" : `${formatWorkingPounds(known)} annual allowance`;
  return {
    kind: "formula",
    figureLabel: "paid into ISAs this tax year",
    sentence: `No regular monthly saving is set on your adult ISA accounts, so nothing is counted against the ${allowanceText}.`,
    lines: [{ label: "Saved into adult ISAs each month", amount: "£0" }],
    result: { label: "Paid into ISAs this tax year", amount: "£0" },
    layoutNotes: [`Nothing is counted against the ${allowanceText}.`, ...ISA_WORKING_NOTES],
    total: 0,
    notes: ISA_WORKING_NOTES,
  };
}

/** The working for a monthly ISA saving, from the figures `selectIsaAllowanceDetails` worked out. */
function isaSavingWorking({
  monthly,
  months,
  raw,
  allowance,
  used,
}: {
  monthly: number;
  months: number;
  raw: number;
  allowance: number;
  used: number;
}): FigureWorking {
  const monthLabel = months === 1 ? "1 month" : `${months} months`;
  const wholeMonthly = Math.round(monthly);
  const penceMonthly = Math.round(monthly * 100) / 100;
  const showPence = wholeMonthly * months !== raw;
  const shownProduct = showPence ? Math.round(penceMonthly * months * 100) / 100 : raw;
  const monthlyText = formatWorkingPounds(monthly, { showPence });
  const productText = formatWorkingPounds(shownProduct, { showPence });
  const sentence =
    raw > allowance
      ? `${monthlyText} a month \u00d7 ${monthLabel} since 6 April = ${productText}, capped at the ${formatWorkingPounds(allowance)} annual ISA allowance.`
      : `${monthlyText} a month \u00d7 ${monthLabel} since 6 April = ${productText} paid into adult ISAs.`;
  const capped = raw > allowance;
  return {
    kind: "formula",
    figureLabel: "paid into ISAs this tax year",
    sentence,
    // Capped: the part over the allowance is its own line, so the lines add up to the answer.
    lines: [
      { label: "Saved into adult ISAs each month", amount: monthlyText },
      { op: "\u00d7", label: "Months since 6 April", amount: String(months) },
      ...(capped
        ? [
            {
              op: "-" as const,
              label: "Over the annual ISA allowance",
              amount: formatWorkingPounds(shownProduct - allowance, { showPence }),
            },
          ]
        : []),
    ],
    result: {
      label: "Paid into ISAs this tax year",
      amount: capped ? formatWorkingPounds(allowance, { showPence }) : productText,
    },
    layoutNotes: ISA_WORKING_NOTES,
    total: used,
    showPence,
    notes: ISA_WORKING_NOTES,
  };
}

/**
 * ISA allowance used this tax year, estimated from the monthly amount saved into adult ISA
 * accounts times the months of the tax year that have started, capped at the allowance (SD-3).
 * Null when no adult ISA stores a monthly amount above 0: nothing is assumed. Lump sums and
 * transfers are not stored, so they are not counted.
 */
export function estimateIsaUsed(
  accounts: ReadonlyArray<IsaAllowanceAccount>,
  today: Date = new Date(),
): number | null {
  return selectIsaAllowanceDetails(accounts, today).used;
}

/** The picture's ISA allowance used: the same estimate the Savings page shows. */
export function selectIsaAllowanceUsed(
  accounts: ReadonlyArray<IsaAllowanceAccount>,
  asOf: Date = new Date(),
): number | null {
  return estimateIsaUsed(accounts, asOf);
}
