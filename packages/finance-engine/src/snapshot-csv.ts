import { PRODUCT } from "@flump/product";
import { accountCategory } from "./account-category.js";
import type { AccountCategory } from "./account-category.js";
import { hasSavedBalance } from "./check-in.js";
import { sanitizeCsvCell } from "./invoicing/index.js";
import type { NetWorthPoint } from "./snapshots.js";

/**
 * The net worth history as a spreadsheet (E30 v2 CSV export): one row per account and one column
 * per month, the shape of a hand-kept monthly sheet, with a net worth row at the foot.
 *
 * - Built from the same series the history page charts (`selectSavedNetWorthSeries`), so every
 *   figure matches the page: joint accounts at the user's share, the net worth choices applied.
 * - A month with no recorded balance for an account is left blank, never filled with the carried
 *   value (E30 D5: carried values are never presented as recorded). The net worth row carries the
 *   last recorded balance forward, as the chart does, and the closing note says so.
 * - The current month is the exception: there the series holds each unrecorded account's saved
 *   balance (D22), which the page draws as an open dot, so the column shows it and a second
 *   note says so. Pass `currentMonth` to mark that column. An account with no saved balance
 *   carries its last recorded value there, which stays blank like any other carried value.
 * - What is owed is negative, so a column's account rows add up to its net worth row.
 * - Text cells are formula-safe (`sanitizeCsvCell`); amounts are plain numbers to 2 decimal places.
 * - Made in the browser from data the page already holds; nothing is sent anywhere.
 */

export interface SnapshotCsvAccount {
  id?: string | null;
  name?: string | null;
  /** The saved balance ("now"), shown in the current month's column where nothing is recorded. */
  balance?: number | string | null;
  type?: string | null;
  /** Savings and investment accounts: marked "This is a child's money". */
  childMoney?: boolean | null;
}

const CATEGORY_LABEL: Record<AccountCategory, string> = {
  cash: "Cash",
  savings: "Savings",
  investments: "Investments",
  pensions: "Pensions",
  debt: "Debts",
  mortgages: "Mortgages",
  property: "Property",
  studentLoans: "Student loans",
  childSavings: "Children's savings",
  other: "Other",
};

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

/** The closing note: why some cells are blank while the net worth row is not. */
export const SNAPSHOT_CSV_NOTE =
  "A blank cell means no balance was recorded that month. Net worth carries the last recorded balance forward.";

/** Added when an account held before it was added counts in months before its first balance. */
export const SNAPSHOT_CSV_HELD_BEFORE_NOTE =
  "An account you already had when you added it counts at its first recorded balance in the months before.";

/** Added when the current month's column holds saved balances that are not yet recorded. */
export const snapshotCsvSavedNote = (monthName: string): string =>
  `The ${monthName} column shows your saved balances where none is recorded yet.`;

/** "2026-11" to "November 2026". */
function monthHeading(month: string): string {
  const [year, m] = month.split("-").map(Number);
  const name = MONTH_NAMES[(m ?? 0) - 1];
  return name && year ? `${name} ${year}` : month;
}

function amount(value: number): string {
  if (!Number.isFinite(value)) {
    throw new RangeError("CSV amount must be a finite number");
  }
  // Rounded to the penny first: a value just below zero rounds to -0, which prints "0.00".
  return (Math.round(value * 100) / 100).toFixed(2);
}

/**
 * The CSV text, rows joined with CRLF (RFC 4180). An empty series gives the header row only, with
 * no months. Accounts are listed what you own first, then what you owe, each by name, as on the
 * Accounts page.
 */
export function formatSnapshotHistoryCsv(
  series: ReadonlyArray<NetWorthPoint>,
  accounts: ReadonlyArray<SnapshotCsvAccount>,
  currentMonth?: string,
): string {
  const byId = new Map<string, SnapshotCsvAccount>();
  for (const a of accounts) {
    if (a.id) {
      byId.set(String(a.id).toLowerCase(), a);
    }
  }
  const months = series.map((p) => p.month);
  const header = ["Account", "Group", ...months.map(monthHeading)].map((c) => sanitizeCsvCell(c));

  // Every account that appears in any month, with whether it is owed.
  const seen = new Map<string, boolean>();
  for (const point of series) {
    for (const a of point.accounts) {
      if (!seen.has(a.accountId)) {
        seen.set(a.accountId, a.isLiability);
      }
    }
  }
  const hasSaved = (id: string): boolean => hasSavedBalance(byId.get(id)?.balance);
  const nameOf = (id: string): string => {
    const name = byId.get(id)?.name?.trim();
    return name ? name : "Account";
  };
  const rowsInOrder = [...seen.entries()].sort(
    ([idA, owedA], [idB, owedB]) =>
      Number(owedA) - Number(owedB) ||
      nameOf(idA).localeCompare(nameOf(idB), "en-GB") ||
      idA.localeCompare(idB),
  );

  const accountRows = rowsInOrder.map(([id, owed]) => {
    const cells = series.map((point) => {
      const value = point.accounts.find((a) => a.accountId === id);
      if (!value || (value.carried && !(point.month === currentMonth && hasSaved(id)))) {
        return "";
      }
      return amount(owed ? -Math.abs(value.value) : value.value);
    });
    const group = CATEGORY_LABEL[accountCategory(byId.get(id) ?? {})];
    return [sanitizeCsvCell(nameOf(id)), sanitizeCsvCell(group), ...cells];
  });

  const lines = [header, ...accountRows];
  if (series.length > 0) {
    lines.push(
      ["Net worth", "", ...series.map((p) => amount(p.netWorth))],
      [],
      [sanitizeCsvCell(SNAPSHOT_CSV_NOTE)],
    );
    if (series.some((p) => p.accounts.some((a) => a.beforeFirstRecord))) {
      lines.push([sanitizeCsvCell(SNAPSHOT_CSV_HELD_BEFORE_NOTE)]);
    }
    const savedShown = series.some(
      (p) => p.month === currentMonth && p.accounts.some((a) => a.carried && hasSaved(a.accountId)),
    );
    if (savedShown && currentMonth) {
      lines.push([sanitizeCsvCell(snapshotCsvSavedNote(monthHeading(currentMonth)))]);
    }
  }
  return lines.map((cells) => cells.join(",")).join("\r\n");
}

/** "flump-net-worth-history-2026-12-04.csv", from today's Europe/London date. */
export function snapshotCsvFileName(londonDate: string): string {
  return `${PRODUCT.fileSlug}-net-worth-history-${londonDate}.csv`;
}
