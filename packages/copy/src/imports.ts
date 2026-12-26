/**
 * The Imports words the website and the phone read from one place. The rest of each side's words
 * are in web's `importCopy.ts` and the phone's `copy/imports.ts`, held equal by web's
 * `importCopyParity.test.ts`.
 */
import {
  ACCOUNT_SUBTYPE_LABEL,
  MORTGAGE_REPAYMENT_OPTIONS,
  STUDENT_LOAN_PLAN_OPTIONS,
} from "@flump/finance-engine/account-form";
import { resolveAccountSharePercent } from "@flump/finance-engine/accounts";
import { formatReviewValue } from "@flump/finance-engine/imports";
import type {
  ChangeRow,
  ImportBatch,
  ImportStatus,
  NewAccountDetails,
} from "@flump/finance-engine/imports";
import { paidDateTaxYearLine } from "@flump/finance-engine/invoicing";
import { formatCurrency, formatDate, formatMonthYear } from "@flump/format";

const month = (key: string) => formatMonthYear(`${key}-01`, { month: "long" });

/** "Easy saver", "Easy saver and House ISA", or "Easy saver, House ISA and 3 more". */
function accountsPhrase(names: ReadonlyArray<string>, count: number): string {
  const more = count - names.length;
  const items = more > 0 ? [...names, `${more} more`] : names;
  const last = items.at(-1) ?? "";
  return items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${last}` : last;
}

/**
 * The accounts and months an import in the list is about: "Easy saver, December 2026". Null when
 * they are not known.
 */
export function importHoldsLine(holds: ImportBatch["holds"]): string | null {
  if (!holds) {
    return null;
  }
  const { accounts, accountCount, from, to } = holds;
  const months = from === to ? month(from) : `${month(from)} to ${month(to)}`;
  return `${accountsPhrase(accounts, accountCount)}, ${months}`;
}

const LISTED_AS = new Map([
  ["Current", "a current account"],
  ["Saving", "savings"],
  ["Investment", "an investment"],
  ["Pension", "a pension"],
  ["Property", "a property"],
  ["Owed", "money owed to you"],
  ["Mortgage", "a mortgage"],
  ["Credit Card", "a credit card"],
  ["Loan", "a loan"],
  ["Student Loan", "a student loan"],
]);

/** The type an account had in the file: "Listed as an investment in the file". */
export const listedInFile = (type: string) =>
  `Listed as ${LISTED_AS.get(type) ?? type} in the file`;

const DEBT_TYPES = new Set(["Mortgage", "Credit Card", "Loan", "Student Loan"]);

const optionLabel = (
  options: ReadonlyArray<{ value: string; label: string }>,
  value: string | undefined,
) => options.find((option) => option.value === value)?.label;

const amount = (value: number) =>
  formatCurrency(value, undefined, { fractionDigits: Number.isInteger(value) ? 0 : 2 });

const ratePeriodText = ({
  startDate,
  endDate,
  ratePct,
}: NonNullable<NewAccountDetails["ratePeriods"]>[number]) =>
  `${ratePct}% from ${formatDate(startDate)} to ${formatDate(endDate)}`;

export function newAccountDetailsLine(
  type: string,
  details: NewAccountDetails | undefined,
  propertyName?: string,
): string | null {
  const d = details ?? {};
  const kind = d.accountSubtype && ACCOUNT_SUBTYPE_LABEL[d.accountSubtype];
  const plan = optionLabel(STUDENT_LOAN_PLAN_OPTIONS, d.studentLoanPlan);
  const repaid = optionLabel(MORTGAGE_REPAYMENT_OPTIONS, d.repaymentType);
  const isChilds = d.childMoney || d.accountSubtype === "junior_isa";
  const parts = [
    kind ? `kind ${kind}` : null,
    isChilds ? "a child's money (not in your net worth)" : null,
    d.ownership === "joint"
      ? `held jointly (your share ${resolveAccountSharePercent({ type, ...d })}%)`
      : null,
    d.interestRate === undefined ? null : `interest rate ${d.interestRate}%`,
    d.monthlyContribution === undefined
      ? null
      : `monthly ${DEBT_TYPES.has(type) ? "payment" : "contribution"} ${amount(d.monthlyContribution)}`,
    d.creditLimit === undefined ? null : `credit limit ${amount(d.creditLimit)}`,
    d.promoZeroPercentUntil === undefined
      ? null
      : `0% interest period ends ${formatDate(d.promoZeroPercentUntil)}`,
    plan ? `repayment plan ${plan}` : null,
    d.termMonths === undefined
      ? null
      : `term left ${d.termMonths} ${d.termMonths === 1 ? "month" : "months"}`,
    d.fixedRateEndDate === undefined ? null : `fixed rate ends ${formatDate(d.fixedRateEndDate)}`,
    repaid === undefined ? null : `repayment type ${repaid.toLowerCase()}`,
    d.ratePeriods?.length ? `past rates ${d.ratePeriods.map(ratePeriodText).join(", ")}` : null,
    propertyName ? `on the property ${propertyName}` : null,
    d.heldBefore === undefined
      ? null
      : d.heldBefore
        ? "counted in your earlier months too"
        : "counted as new this month",
  ].filter((part) => part !== null);
  return parts.length === 0 ? null : `Also saved: ${parts.join(", ")}`;
}

/** Discarding a waiting import: the button, its confirmation and the discarded state. */
export const DISCARD_IMPORT = {
  action: "Discard",
  heading: "Discard this import?",
  body: "Nothing from it will be saved, and what it holds is cleared. You cannot get it back, but your assistant can prepare it again.",
  confirm: "Discard import",
  cancel: "Keep it",
  failed: "The import was not discarded. Check your connection, then open it again.",
  status: "Discarded",
  doneTitle: "You discarded this import",
  doneBody: "Nothing from it was saved.",
} as const;

const STATUS_NAME: Readonly<Record<ImportStatus, string>> = {
  staged: "Ready to review",
  committed: "Saved",
  reverted: "Undone",
  expired: "Expired",
};

/** Where an import has got to. A discarded one is stored as expired, and says "Discarded". */
export const importStatusName = ({
  status,
  discardedAt,
}: Pick<ImportBatch, "status" | "discardedAt">): string =>
  discardedAt ? DISCARD_IMPORT.status : STATUS_NAME[status];

/** The list's status filter: each choice is a name `importStatusName` gives. */
export const IMPORT_STATUS_FILTER = {
  label: "Status",
  all: "All statuses",
  options: [...Object.values(STATUS_NAME), DISCARD_IMPORT.status].map((name) => ({
    value: name,
    label: name,
  })),
  empty: "No imports match this filter.",
} as const;

/** The note on a draft invoice that carries, or changes to, a number of its own. Null on others. */
export function ownNumberNote(row: Pick<ChangeRow, "kind" | "action" | "fields">): string | null {
  const number = row.fields.find((field) => field.name === "invoiceNumber");
  if (row.kind !== "invoice" || row.action === "delete" || !number) {
    return null;
  }
  if (row.action === "edit" && number.before === number.after) {
    return null;
  }
  const what =
    row.action === "add"
      ? `This draft keeps its own number, ${number.after}.`
      : `This changes the draft's number from ${number.before} to ${number.after}.`;
  return `${what} Use this only for an invoice you already sent with that number. New invoices carry on with your usual numbering.`;
}

type StatusRow = Pick<ChangeRow, "fields">;

const fieldOf = (row: StatusRow, name: string) => row.fields.find((field) => field.name === name);
const issues = (row: StatusRow) => fieldOf(row, "status")?.before === "draft";
const marksPaid = (row: StatusRow) => fieldOf(row, "status")?.after === "paid";
const addsIncome = (row: StatusRow) => fieldOf(row, "addToSelfAssessment") !== undefined;
const onlyAddsIncome = (row: StatusRow) => addsIncome(row) && fieldOf(row, "status") === undefined;

export const INVOICE_STATUS_WARNING = {
  lead: "An AI connection proposed these changes. Check each one against your own records.",
  issued:
    "An issued invoice cannot be edited unless you restore it to draft. Flump does not send it to your client.",
  notInTax: "Marking an invoice as paid does not add it to Self Assessment.",
  someInTax: "Flump adds an invoice to Self Assessment only where the line under its name says so.",
  addToTax: "To add this income, open the invoice afterwards and choose Add to Self Assessment.",
  taxRecordsToo:
    "This save also changes Self Assessment records. Check that none of them is for these invoices.",
  countedAlready: "If Self Assessment already includes this money, do not add it again.",
  countedTwice:
    "Adding an invoice to Self Assessment counts its income for tax. If you already entered that money there, untick the invoice.",
  undo: "You can undo this for 30 days. An invoice that has changed since is kept as it is.",
  confirm: "Confirm and save",
  limit:
    "Nothing was saved. The drafts you ticked to issue would pass the free plan's limit for this month. Untick some of them. Flump Plus has no limit.",
} as const;

const INVOICE_STATUS_STARTS_UNTICKED =
  "It starts unticked, so it is saved only if you tick it. You confirm a warning before it is saved.";

/** The note on an invoice to issue, mark as paid or add to Self Assessment. Null on others. */
export function invoiceStatusNote(row: Pick<ChangeRow, "confirm" | "fields">): string | null {
  if (row.confirm !== "invoice_status" && row.confirm !== "invoice_income") {
    return null;
  }
  const what = [
    ...(issues(row) ? ["issues the draft"] : []),
    ...(marksPaid(row) ? [issues(row) ? "marks it as paid" : "marks the invoice as paid"] : []),
    ...(addsIncome(row) ? ["adds its income to Self Assessment"] : []),
  ];
  const last = what.pop() ?? "";
  const said = what.length === 0 ? last : `${what.join(", ")} and ${last}`;
  return `This ${said}. ${INVOICE_STATUS_STARTS_UNTICKED}`;
}

/** "Issue 2 invoices?", "Mark 1 invoice as paid?", or both. */
export function invoiceStatusTitle(rows: ReadonlyArray<StatusRow>): string {
  const count = `${rows.length} ${rows.length === 1 ? "invoice" : "invoices"}`;
  if (rows.every(onlyAddsIncome)) {
    return `Add ${count} to Self Assessment?`;
  }
  if (rows.some(onlyAddsIncome)) {
    return `Save changes to ${count}?`;
  }
  if (!rows.some(marksPaid)) {
    return `Issue ${count}?`;
  }
  if (rows.every((row) => issues(row) && marksPaid(row))) {
    return `Issue ${count} and mark ${rows.length === 1 ? "it" : "them"} as paid?`;
  }
  return rows.some(issues) ? `Issue or mark ${count} as paid?` : `Mark ${count} as paid?`;
}

/** What saving one invoice does, from the invoice's own date and total. The tax year is for UK rules only. */
export function invoiceStatusLine(row: StatusRow, ukRules: boolean): string {
  const total = fieldOf(row, "total")?.after ?? null;
  const issueDate = String(fieldOf(row, "issueDate")?.after ?? "");
  const what = `${formatReviewValue(total, "money", "")}, dated ${formatDate(issueDate)}`;
  const paidDate = String(fieldOf(row, "paidDate")?.after ?? "");
  const taxYear = ukRules ? paidDateTaxYearLine(paidDate) : null;
  const added = formatReviewValue(fieldOf(row, "addToSelfAssessment")?.after ?? null, "money", "");
  if (onlyAddsIncome(row)) {
    return [
      `This invoice for ${what}, was paid on ${formatDate(paidDate)}.`,
      `Its income of ${added} will be added to Self Assessment.`,
      taxYear,
    ]
      .filter((sentence) => sentence !== null)
      .join(" ");
  }
  const paid = marksPaid(row)
    ? [
        `marked as paid on ${formatDate(paidDate)}.`,
        taxYear,
        addsIncome(row) ? `Its income of ${added} will be added to Self Assessment.` : null,
      ]
        .filter((sentence) => sentence !== null)
        .join(" ")
    : null;
  if (!issues(row)) {
    return `This invoice for ${what}, will be ${paid ?? "issued."}`;
  }
  return `This draft for ${what}, will be issued${paid === null ? "." : ` and ${paid}`}`;
}

/** The general lines of the warning, only those that apply to the ticked invoices. */
export const invoiceStatusFootnotes = (
  rows: ReadonlyArray<StatusRow>,
  tax: { selfAssessmentOn: boolean; taxRecordsToo: boolean },
): Array<string> => {
  const adds = rows.some(addsIncome);
  const leavesOut = rows.some((row) => marksPaid(row) && !addsIncome(row));
  const speaksOfTax = adds || (leavesOut && (tax.selfAssessmentOn || tax.taxRecordsToo));
  return [
    ...(rows.some(issues) ? [INVOICE_STATUS_WARNING.issued] : []),
    ...(speaksOfTax && leavesOut
      ? [adds ? INVOICE_STATUS_WARNING.someInTax : INVOICE_STATUS_WARNING.notInTax]
      : []),
    ...(speaksOfTax && tax.taxRecordsToo ? [INVOICE_STATUS_WARNING.taxRecordsToo] : []),
    ...(speaksOfTax && leavesOut && !tax.taxRecordsToo ? [INVOICE_STATUS_WARNING.addToTax] : []),
    ...(speaksOfTax && leavesOut && !adds ? [INVOICE_STATUS_WARNING.countedAlready] : []),
    ...(adds ? [INVOICE_STATUS_WARNING.countedTwice] : []),
    INVOICE_STATUS_WARNING.undo,
  ];
};

/** How many invoices the warning shows before "Show all". */
export const INVOICE_STATUS_SHOWN = 8;

export const invoiceStatusToggle = (count: number, all: boolean): string =>
  all ? "Show fewer" : `Show all ${count} invoices`;

/** The undo's warning about invoices that go back to draft, a paragraph each. Empty when none does. */
export function backToDraftLines(numbers: ReadonlyArray<string>): Array<string> {
  if (numbers.length === 0) {
    return [];
  }
  return numbers.length === 1
    ? [
        `${numbers.join("")} will go back to draft. If you have sent it to a client, keep it issued instead.`,
      ]
    : [
        `${numbers.length} invoices will go back to draft. If you have sent any of them to a client, keep them issued instead.`,
        numbers.join(", "),
      ];
}
