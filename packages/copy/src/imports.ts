/**
 * The Imports words the website and the phone read from one place. The rest of each side's words
 * are in web's `importCopy.ts` and the phone's `copy/imports.ts`, held equal by web's
 * `importCopyParity.test.ts`.
 */
import type { ImportBatch } from "@flump/finance-engine/imports";
import { formatMonthYear } from "@flump/format";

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
