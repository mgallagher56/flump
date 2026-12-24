/**
 * The words of the "Tax pot" card on Self Assessment, read by web (`TaxPotCard`) and the phone
 * (`TaxPotCard`), so one edit here changes both. UK only.
 *
 * Wording ruled by `fable-decider`, 22 December 2026 (docs/audit/plans/decisions/2026-12-22-tax-pot.md):
 * the card is the same for everyone, states figures and never says what to do (R1, R2, R4). The
 * figures come from the engine (`selectTaxPot`); these functions only put them into words.
 */
import type { TaxPot, TaxPotBill, TaxPotPayment } from "@flump/finance-engine/self-assessment";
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
  covers: "What the monthly amount covers",
  coversBills: "Bills only",
  coversPayments: "Bills and payments on account",
  coversHint:
    "Payments on account are two payments towards the next tax year's bill, due on 31 January and 31 July.",
  /** The choice where it is shown as a yes or no: a change kept on the phone. */
  paymentsIncluded: "Payments on account in the tax pot",
  coversSaved: "Tax pot payments saved",
  coversFailed: "We could not save what your tax pot covers. Nothing has changed. Try again.",
  /** The control over `taxPotAbout`, closed until opened. */
  about: "About these figures",
} as const;

/** The words that name what the card counts towards: the bills, or every payment. */
export function taxPotHeadings(pot: TaxPot): { intro: string; monthly: string; rows: string } {
  return pot.payments
    ? {
        intro:
          "An estimate of the monthly amount that would bring one account up to your estimated Self Assessment payments by their due dates.",
        monthly: "Monthly amount to reach the payments",
        rows: "Payments still to come",
      }
    : { intro: TAX_POT.intro, monthly: TAX_POT.monthly, rows: TAX_POT.bills };
}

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
    return `The counted balance of ${pot.account.name} is at or above the estimated ${pot.payments ? "payments" : "bills"} shown here.`;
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
  return [`Due ${longDate(bill.dueDate)}.`, ...countedParts(bill, bill.bill, account)].join(" ");
}

function countedParts(
  row: Pick<TaxPotBill, "counted" | "remaining" | "months">,
  amount: number,
  account: TaxPot["account"],
): Array<string> {
  const parts: Array<string> = [];
  if (account && amount > 0) {
    parts.push(`${formatCurrency(row.counted)} counted from ${account.name}.`);
  }
  if (row.remaining > 0) {
    parts.push(`${formatCurrency(row.remaining)} not yet in the pot, over ${months(row.months)}.`);
  }
  return parts;
}

/** One payment's name: "Payment due 31 January 2028". */
export const taxPotPaymentLabel = (payment: TaxPotPayment) =>
  `Payment due ${longDate(payment.dueDate)}`;

/** Under a payment, a line each: what it is made of, then what is counted and what is left. */
export function taxPotPaymentLines(
  { bill, onAccount, amount, ...row }: TaxPotPayment,
  account: TaxPot["account"],
): Array<string> {
  const lines: Array<string> = [];
  if (bill && bill.amount > 0) {
    lines.push(`${bill.taxYear} estimated bill: ${formatCurrency(bill.amount)}`);
  }
  if (bill && bill.takenOff > 0) {
    lines.push(
      `Less payments on account towards ${bill.taxYear}: ${formatCurrency(bill.takenOff)}`,
    );
  }
  if (onAccount) {
    const name = onAccount.part === "first" ? "First" : "Second";
    lines.push(
      `${name} payment on account towards ${onAccount.towards}: ${formatCurrency(onAccount.amount)}`,
    );
  }
  const counted = countedParts(row, amount, account);
  return counted.length > 0 ? [...lines, counted.join(" ")] : lines;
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
        `There is no estimate for the ${taxYearInWords(taxYear)} tax year yet, so the monthly amount leaves that ${pot.payments ? "year's bill" : "year"} out.`,
      );
    } else if (!notice) {
      notes.push(`There is no estimate for the ${taxYearInWords(taxYear)} tax year yet.`);
    }
  }
  if (pot.payments) {
    return [...notes, ...paymentsNotes(pot.payments)];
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

/** The tax year `by` years after `taxYear`, in words. */
const yearsOn = (taxYear: string, by: number) =>
  taxYearInWords(String(Number.parseInt(taxYear, 10) + by));

function paymentsNotes(payments: NonNullable<TaxPot["payments"]>): Array<string> {
  if (payments.list.length === 0) {
    return [];
  }
  return [
    ...payments.ahead.map(
      (year) =>
        `The monthly amount counts the payments on account towards the ${taxYearInWords(year)} tax year that are still to come. That year's bill has no estimate yet and is not counted.`,
    ),
    ...payments.nothingTakenOff.map(
      (year) =>
        `There is no estimate for the ${yearsOn(year, -1)} tax year, so no payments on account are taken off the ${taxYearInWords(year)} bill.`,
    ),
    ...payments.notExpected.map(
      (year) =>
        `The estimate for the ${taxYearInWords(year)} tax year does not expect payments on account, so none are added towards the ${yearsOn(year, 1)} tax year.`,
    ),
    ...payments.over.map(({ taxYear, amount }) => {
      const over = formatCurrency(amount);
      return `Payments on account towards the ${taxYearInWords(taxYear)} tax year are ${over} more than its estimated bill. The ${over} is not taken off any other payment here.`;
    }),
    ...(payments.list.some((p) => p.onAccount || (p.bill && p.bill.takenOff > 0))
      ? [
          "Each payment on account is half of the estimated bill for the tax year before, to the nearest pound. HMRC works them out from your tax return, so its figures can differ.",
        ]
      : []),
    "Flump does not record payments to HMRC. Payments on account with a date that has passed are counted as paid at the amounts estimated here. Nothing else already paid is taken off.",
  ];
}

/** What else the figures rest on, under "About these figures". */
export function taxPotAbout(pot: TaxPot, currentTaxYear: string): Array<string> {
  const notes: Array<string> = [];
  if (pot.estimateYears.includes(currentTaxYear)) {
    const endYear = Number(currentTaxYear.slice(0, 4)) + 1;
    notes.push(
      `The estimate for the ${taxYearInWords(currentTaxYear)} tax year counts monthly records up to 5 April ${endYear} and other records only once entered. It changes as records are added.`,
    );
  }
  if (pot.payments?.threshold) {
    notes.push(
      `HMRC does not usually ask for payments on account when the bill is under ${formatCurrency(pot.payments.threshold)}, or when more than 80% of the year's tax was taken at source.`,
    );
  }
  if (pot.account) {
    notes.push(
      `Flump counts the whole balance of ${pot.account.name}, at your share if it is joint. It cannot tell tax money from other money there.`,
    );
  }
  return notes;
}
