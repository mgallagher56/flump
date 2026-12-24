/**
 * The words for payments a person makes into their own pension (a personal pension or SIPP), on
 * Self Assessment. Read by web and the phone, so one edit here changes both.
 *
 * Wording and sums ruled by `fable-decider`, 24 December 2026
 * (docs/audit/plans/decisions/2026-12-24-pension-payments.md): figures only, never whether to pay
 * more or how much could be paid (R1, R2). The figures come from the engine
 * (`pensionPaymentsSummary`); these functions only put them into words.
 */
import type { PensionPaymentsNote } from "@flump/finance-engine/self-assessment";
import { formatCurrency } from "@flump/format";

/** Whole pounds: "£2,000". */
const pounds = (value: number) => formatCurrency(value);

/** Pounds, with pence only when there are some: "£20", "£31.25". */
const exact = (value: number) =>
  Number.isInteger(value) ? pounds(value) : formatCurrency(value, undefined, { fractionDigits: 2 });

/** The year's payments on Self Assessment. */
export const PENSION_PAYMENTS = {
  title: "Pension payments",
  description: "What you pay into your own pension or SIPP in this tax year.",
  paid: "You paid",
  topUp: "Basic rate top-up",
  total: "With the top-up",
  extraRelief: "Extra tax relief in this estimate",
  /** In place of the relief while the year has no estimate. */
  noEstimate:
    "Extra tax relief shows here once the year has an estimate. An estimate needs income outside PAYE.",
  add: "Add a pension payment",
} as const;

/** The form for one payment. Its other labels are the record form's (`RECORD_FORM`). */
export const PENSION_PAYMENT_FORM = {
  addTitle: "Add a pension payment",
  editTitle: "Edit pension payment",
  description:
    "Money you pay into a personal pension or SIPP from your own bank account. The provider adds basic rate tax relief until you are 75.",
  /** What a new payment is called until the person names it. */
  defaultName: "Pension payment",
  amount: "Amount you paid",
  amountHint: "Enter what left your bank account. Leave out the provider's top-up.",
  /** For a payment that repeats: the amount is one payment, not the year's. */
  amountHintEach: "Enter what leaves your bank account each time. Leave out the provider's top-up.",
  account: "Pension account",
  accountHint: "The account this payment went into. Its balance does not change.",
  add: "Add payment",
} as const;

/** Under the amount, as it is typed. */
export const pensionTopUpLine = (paid: number, withTopUp: number) =>
  `If this payment gets tax relief, your provider adds ${exact(withTopUp - paid)}, so ${exact(withTopUp)} goes into your pension.`;

/**
 * What the year's payments do to the estimate. The workings say what was paid and added too; the
 * page (`"page"`) has those as figures already.
 */
export function pensionPaymentLines(
  note: PensionPaymentsNote,
  on: "workings" | "page" = "workings",
): Array<string> {
  const lines: Array<string> = [];
  if (note.overLimit) {
    lines.push(
      `Tax relief is given on pension payments up to your earnings for the year, or ${pounds(note.basicAmount)} if that is more. Your payments come to ${pounds(note.withTopUp)} with the top-up, and this estimate counts ${pounds(note.relieved)}. Earnings are pay and self-employed profit, not rent, interest or dividends.`,
    );
  } else if (on === "workings") {
    lines.push(
      `You paid ${pounds(note.paid)} into your pension and the provider added ${pounds(note.topUp)} in tax relief.`,
    );
  }
  if (note.allowanceAfter !== null) {
    lines.push(
      `After this relief the Personal Allowance is ${pounds(note.allowanceAfter)} rather than ${pounds(note.allowanceWithout)}.`,
    );
  }
  if (note.relieved > 0 && note.extraRelief === 0) {
    lines.push(
      "This estimate has no extra relief, because none of your income is taxed at the higher rate or above.",
    );
  }
  if (note.annualAllowance !== null) {
    lines.push(
      `Pension payments in this estimate come to ${pounds(note.towardsAllowance)} with the top-up. The standard annual allowance is ${pounds(note.annualAllowance)}. This estimate does not work out an annual allowance charge.`,
    );
  }
  return lines;
}
