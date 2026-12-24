/**
 * The words of the "Tax pot" card on Self Assessment, read by web (`TaxPotCard`) and the phone
 * (`TaxPotCard`), so one edit here changes both. UK only.
 *
 * Wording ruled by `fable-decider`, 22 December 2026 (docs/audit/plans/decisions/2026-12-22-tax-pot.md):
 * the card is the same for everyone, states figures and never says what to do (R1, R2, R4). The
 * figures come from the engine (`selectTaxPot`); these functions only put them into words.
 */
import type { TaxPot, TaxPotBill } from "@flump/finance-engine/self-assessment";
import { formatCurrency } from "@flump/format";
import { taxYearInWords } from "./mtdNotice.js";
import { longDate } from "./selfAssessment.js";

const months = (n: number) => `${n} ${n === 1 ? "month" : "months"}`;

export const TAX_POT = {
  title: "Tax pot",
  intro:
    "An estimate of the monthly amount that would bring one account up to your estimated Self Assessment bills by their due dates.",
  monthly: "Monthly amount to reach the bills",
  estimate: "Estimate",
  bills: "Bills still to come",
  account: "Account to count as your tax pot",
  noAccountOption: "No account chosen",
  noAccount: "No account is chosen, so nothing is counted towards the bills.",
  noChoices:
    "No current or savings account in Accounts can be chosen. Closed accounts, accounts in another currency, a child's money, Junior ISAs and Lifetime ISAs are left out.",
  save: "Save account",
  /** The same button while "No account chosen" waits to be saved. */
  remove: "Remove as tax pot",
  saved: "Tax pot account saved",
  removed: "Tax pot account removed",
  saveFailed: "We could not save your tax pot account. Nothing has changed. Try again.",
  payments:
    "Flump does not record payments to HMRC, so anything already paid, including payments on account, is not taken off.",
  /** The control over `taxPotAbout`, closed until opened. */
  about: "About these figures",
} as const;

/** The picker's options: no account first, then each account that can be a tax pot. */
export function taxPotOptions(pot: TaxPot): Array<{ value: string; label: string }> {
  return [
    { value: "", label: TAX_POT.noAccountOption },
    ...pot.choices.map(({ id, name }) => ({ value: id, label: name })),
  ];
}

/**
 * Under the monthly amount: how it steps down as each bill falls due, or that the account is at or
 * above the bills. Null when there is nothing to say.
 */
export function taxPotCaption(pot: TaxPot): string | null {
  if (pot.covered && pot.account) {
    return `The counted balance of ${pot.account.name} is at or above the estimated bills shown here.`;
  }
  if (pot.steps.length === 0) {
    return null;
  }
  const steps = pot.steps.map(
    (s) => `${formatCurrency(s.monthly)} a month until ${longDate(s.until)}`,
  );
  return `${steps.join(", then ")}.`;
}

/** One bill's name: "2025/26 estimated bill". */
export const taxPotBillLabel = (bill: TaxPotBill) => `${bill.taxYear} estimated bill`;

/** Under a bill: when it is due, what is counted towards it, and what is left over how long. */
export function taxPotBillNote(bill: TaxPotBill, account: TaxPot["account"]): string {
  const parts = [`Due ${longDate(bill.dueDate)}.`];
  if (account && bill.bill > 0) {
    parts.push(`${formatCurrency(bill.counted)} counted from ${account.name}.`);
  }
  if (bill.remaining > 0) {
    parts.push(
      `${formatCurrency(bill.remaining)} not yet in the pot, over ${months(bill.months)}.`,
    );
  }
  return parts.join(" ");
}

/**
 * The sentences about a bill's payments on account, or null when none are expected. They are
 * paid towards the next year's bill: where the card lists that bill (`listedYears`) they are the
 * same money asked for sooner, not more of it, so the words differ.
 */
export function taxPotPaymentsLine(
  { paymentsOnAccount: p }: TaxPotBill,
  listedYears: ReadonlyArray<string>,
): string | null {
  if (!p) {
    return null;
  }
  const amount = formatCurrency(p.amount);
  const dates = `${amount} on ${longDate(p.january)} and ${amount} on ${longDate(p.july)}`;
  const towards = taxYearInWords(p.towards);
  return listedYears.includes(p.towards)
    ? `HMRC may ask for ${dates}. These are payments on account towards the ${towards} bill, before the due date shown for it. The monthly amount does not allow for these earlier dates.`
    : `HMRC may also ask for ${dates}. These are payments on account towards the ${towards} tax year. The monthly amount does not include them.`;
}

/** What changes what the monthly amount means, a line each: always in view (COPY-GUIDE 5.15). */
export function taxPotNotes(pot: TaxPot): Array<string> {
  const notes: Array<string> = [];
  for (const { taxYear, notice } of pot.withoutEstimate) {
    if (notice) {
      notes.push(notice);
    }
    if (pot.monthly !== null) {
      notes.push(
        `There is no estimate for the ${taxYearInWords(taxYear)} tax year yet, so the monthly amount leaves that year out.`,
      );
    } else if (!notice) {
      notes.push(`There is no estimate for the ${taxYearInWords(taxYear)} tax year yet.`);
    }
  }
  const listedYears = pot.bills.map((b) => b.taxYear);
  for (const bill of pot.bills) {
    const line = taxPotPaymentsLine(bill, listedYears);
    if (line) {
      notes.push(line);
    }
  }
  if (pot.bills.length > 0) {
    notes.push(TAX_POT.payments);
  }
  return notes;
}

/** What else the figures rest on, under "About these figures". */
export function taxPotAbout(pot: TaxPot, currentTaxYear: string): Array<string> {
  const notes: Array<string> = [];
  if (pot.bills.some((b) => b.taxYear === currentTaxYear)) {
    const endYear = Number(currentTaxYear.slice(0, 4)) + 1;
    notes.push(
      `The estimate for the ${taxYearInWords(currentTaxYear)} tax year counts monthly records up to 5 April ${endYear} and other records only once entered. It changes as records are added.`,
    );
  }
  if (pot.account) {
    notes.push(
      `Flump counts the whole balance of ${pot.account.name}, at your share if it is joint. It cannot tell tax money from other money there.`,
    );
  }
  return notes;
}
