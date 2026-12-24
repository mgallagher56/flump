/**
 * The Imports words the website and the phone read from one place. The rest of each side's words
 * are in web's `importCopy.ts` and the phone's `copy/imports.ts`, held equal by web's
 * `importCopyParity.test.ts`.
 */
import { MORTGAGE_REPAYMENT_OPTIONS } from "@flump/finance-engine/account-form";
import type {
  ChangeRow,
  ImportBatch,
  ImportStatus,
  NewAccountDetails,
} from "@flump/finance-engine/imports";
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

/** What a new account will be saved with besides its balances, or null when it brings nothing. */
export function newAccountDetailsLine(
  type: string,
  details: NewAccountDetails | undefined,
): string | null {
  const { interestRate, monthlyContribution, termMonths, fixedRateEndDate, repaymentType } =
    details ?? {};
  const repaid = MORTGAGE_REPAYMENT_OPTIONS.find((o) => o.value === repaymentType)?.label;
  const parts = [
    interestRate === undefined ? null : `interest rate ${interestRate}%`,
    monthlyContribution === undefined
      ? null
      : `monthly ${DEBT_TYPES.has(type) ? "payment" : "contribution"} ${formatCurrency(
          monthlyContribution,
          undefined,
          {
            fractionDigits: Number.isInteger(monthlyContribution) ? 0 : 2,
          },
        )}`,
    termMonths === undefined
      ? null
      : `term left ${termMonths} ${termMonths === 1 ? "month" : "months"}`,
    fixedRateEndDate === undefined ? null : `fixed rate ends ${formatDate(fixedRateEndDate)}`,
    repaid === undefined ? null : `repayment type ${repaid.toLowerCase()}`,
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

/** An import whose accounts or changes are not known, such as one cleared without saving. */
export const importListTitle = (mode: ImportBatch["mode"]) =>
  mode === "changes" ? "Changes to your records" : "Accounts and balances";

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
