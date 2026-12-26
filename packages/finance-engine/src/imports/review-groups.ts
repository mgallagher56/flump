import { getUkTaxYearForDate } from "../uk-tax-year-calendar.js";
import type { ChangeField, ChangeRow, PreviewAccount, PreviewRow } from "./review.js";
import { keepReadyTicks, usedBy } from "./review.js";

/**
 * How the import review groups its rows, shared by web and the phone. Only plain new records are
 * ever summarised; anything that changes, deletes, matches or feeds another record stays a row of
 * its own (owner, 24 December 2026: decisions/2026-12-24-import-review-groups.md).
 */

/** Fewer rows than this are listed one by one: a summary of three rows hides more than it saves. */
export const MIN_GROUP_ROWS = 4;

/** The kinds whose plain adds can be summarised. Every other kind is always listed row by row. */
const GROUPED_KINDS: ReadonlySet<string> = new Set([
  "work_log",
  "tax_record",
  "budget_entry",
  "balance",
  "pay_hours_entry",
]);

const DATE_FIELDS = ["date", "issueDate", "paidOn", "month", "periodStart", "targetDate"];
const AMOUNT_FIELDS = [
  "total",
  "amount",
  "value",
  "bankBalance",
  "balance",
  "targetAmount",
  "hours",
];

const fieldNamed = (row: ChangeRow, names: ReadonlyArray<string>) => {
  for (const name of names) {
    const found = row.fields.find((f) => f.name === name);
    if (found) {
      return found;
    }
  }
  return null;
};

const PLAIN_FIELDS = new Set(["date", "month", "amount", "value", "balance", "total", "hours"]);

/** A date or amount that needs no name of its own beside it ("Issue date" does). */
export const isPlainField = (name: string) => PLAIN_FIELDS.has(name);

export interface ReviewCells {
  date: ChangeField | null;
  amount: ChangeField | null;
  /** Everything else the change holds, in the order it was sent. */
  details: Array<ChangeField>;
}

const isUnchanged = (f: ChangeField) => (f.before ?? null) === (f.after ?? null);

/**
 * One change as the review table lays it out. An edit leaves out the fields it does not change, and
 * an add the text its title already says, so nothing reads as a change that is not one.
 */
export function reviewCells(row: ChangeRow): ReviewCells {
  const changedOnly = row.action === "edit" && row.fields.some((f) => !isUnchanged(f));
  const date = fieldNamed(row, DATE_FIELDS);
  const amount = fieldNamed(row, AMOUNT_FIELDS);
  const details = row.fields.filter((f) => {
    if (f === date || f === amount || (changedOnly && isUnchanged(f))) {
      return false;
    }
    const shown = row.action === "delete" ? f.before : f.after;
    return row.action === "edit" || shown !== row.title;
  });
  return { date, amount, details };
}

const after = (row: ChangeRow, name: string) => row.fields.find((f) => f.name === name)?.after;
const textAfter = (row: ChangeRow, name: string) => {
  const value = after(row, name);
  return typeof value === "string" ? value : "";
};

/** What a group's rows share. Only the parts its kind is split by are set. */
export interface ReviewGroupOf {
  /** The account of month-end balances. */
  account?: string;
  taxYear?: string;
  source?: string;
  /** `income` or `expense`. */
  type?: string;
  frequency?: string;
  isIncome?: boolean;
}

export interface ReviewGroup {
  key: string;
  kind: string;
  of: ReviewGroupOf;
  rows: Array<ChangeRow>;
  /** The sum of the rows' amounts; null for balances, whose months do not add up to anything. */
  total: number | null;
  amountFormat: ChangeField["format"];
  /** The first and last dated rows; the same row when all share a date. Null with no dates. */
  dates: { first: ChangeField; last: ChangeField } | null;
  largest: ChangeRow | null;
}

const MONTHS = [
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
];

/** Sorts "YYYY-MM-DD" and "November 2026", the two ways a staged date is sent. */
function dateOrder(field: ChangeField | null): string {
  const value = typeof field?.after === "string" ? field.after : "";
  const [name = "", year = ""] = value.split(" ");
  const month = MONTHS.indexOf(name);
  return month < 0 ? value : `${year}-${String(month + 1).padStart(2, "0")}`;
}

const amountOf = (row: ChangeRow): number | null => {
  const value = reviewCells(row).amount?.after;
  return typeof value === "number" ? value : null;
};

function groupOf(row: ChangeRow): ReviewGroupOf | null {
  if (row.kind === "tax_record") {
    const date = textAfter(row, "date");
    // A record that repeats decides a figure for every year it runs into, so each is read alone.
    if (after(row, "frequency") !== "one-off" || !/^\d{4}-\d{2}-\d{2}/.test(date)) {
      return null;
    }
    return {
      taxYear: getUkTaxYearForDate(date),
      source: textAfter(row, "source"),
      type: textAfter(row, "type"),
    };
  }
  if (row.kind === "budget_entry") {
    return { isIncome: after(row, "isIncome") === true, frequency: textAfter(row, "frequency") };
  }
  return row.kind === "balance" ? { account: row.title } : {};
}

function summarise(key: string, kind: string, of: ReviewGroupOf, rows: Array<ChangeRow>) {
  const dated = rows
    .flatMap((row) => reviewCells(row).date ?? [])
    .sort((a, b) => dateOrder(a).localeCompare(dateOrder(b)));
  const first = dated[0];
  const last = dated.at(-1);
  let largest: ChangeRow | null = null;
  let total = 0;
  for (const row of rows) {
    const amount = amountOf(row) ?? 0;
    total += amount;
    if (largest === null || Math.abs(amount) > Math.abs(amountOf(largest) ?? 0)) {
      largest = row;
    }
  }
  const group: ReviewGroup = {
    key,
    kind,
    of,
    rows,
    total: kind === "balance" ? null : Math.round(total * 100) / 100,
    amountFormat: (rows[0] && reviewCells(rows[0]).amount?.format) ?? "money",
    dates: first && last ? { first, last } : null,
    largest,
  };
  return group;
}

export interface ReviewSection {
  kind: string;
  /** Every change of the kind, in staged order. */
  rows: Array<ChangeRow>;
  groups: Array<ReviewGroup>;
  /** The changes listed one by one: edits, deletes and any add that needs a look of its own. */
  single: Array<ChangeRow>;
}

const ACTION_ORDER = ["add", "edit", "delete"];

/** The changes by kind in staged order: the plain adds summarised, every other change on its own. */
export function reviewSections(changes: ReadonlyArray<ChangeRow>): Array<ReviewSection> {
  const users = usedBy(changes);
  const byKind = new Map<string, Array<ChangeRow>>();
  for (const c of changes) {
    byKind.set(c.kind, [...(byKind.get(c.kind) ?? []), c]);
  }
  return [...byKind].map(([kind, rows]) => {
    const plain = new Map<string, { of: ReviewGroupOf; rows: Array<ChangeRow> }>();
    for (const row of rows) {
      const isPlain =
        GROUPED_KINDS.has(kind) &&
        row.action === "add" &&
        row.status === "ready" &&
        !row.possibleDuplicate &&
        row.confirm === undefined &&
        (row.requires ?? []).length === 0 &&
        !users.has(row.ref);
      const of = isPlain ? groupOf(row) : null;
      if (of) {
        const key = `${kind}:${Object.values(of).join(":")}`;
        const group = plain.get(key) ?? { of, rows: [] };
        group.rows.push(row);
        plain.set(key, group);
      }
    }
    const groups = [...plain].flatMap(([key, g]) => {
      // Two accounts of one name would read as one account with a month twice.
      const months = new Set(g.rows.map((row) => dateOrder(reviewCells(row).date)));
      const isClear =
        g.rows.length >= MIN_GROUP_ROWS && (kind !== "balance" || months.size === g.rows.length);
      return isClear ? [summarise(key, kind, g.of, g.rows)] : [];
    });
    const grouped = new Set(groups.flatMap((g) => g.rows.map((r) => r.ref)));
    return {
      kind,
      rows,
      groups,
      single: rows
        .filter((r) => !grouped.has(r.ref))
        .sort((a, b) => ACTION_ORDER.indexOf(a.action) - ACTION_ORDER.indexOf(b.action)),
    };
  });
}

/**
 * Whether "tick all" may tick a change. A possible duplicate and a change with a warning of its own
 * start unticked for a reason, so only their own tick box ticks them.
 */
const inTickAll = (row: ChangeRow) =>
  row.status === "ready" && !row.possibleDuplicate && row.confirm === undefined;

export type TickState = "all" | "some" | "none" | "nothing";

/** Whether every, some or none of the rows are ticked, or `nothing` when "tick all" ticks none of them. */
export function tickState(rows: ReadonlyArray<ChangeRow>, ticked: ReadonlySet<string>): TickState {
  const ready = rows.filter((r) => r.status === "ready");
  const usual = ready.filter(inTickAll);
  if (usual.length === 0) {
    return "nothing";
  }
  if (!ready.some((r) => ticked.has(r.ref))) {
    return "none";
  }
  return usual.every((r) => ticked.has(r.ref)) ? "all" : "some";
}

/** Ticks or unticks all of `rows` at once; what a tick needs or feeds follows as for one tick. */
export function toggleAll(
  changes: ReadonlyArray<ChangeRow>,
  ticked: ReadonlySet<string>,
  rows: ReadonlyArray<ChangeRow>,
  checked: boolean,
): Set<string> {
  const next = new Set(ticked);
  const byRef = new Map(changes.map((c) => [c.ref, c]));
  const pending = rows.filter((r) => !checked || inTickAll(r));
  for (const row of pending) {
    if (!checked) {
      next.delete(row.ref);
      continue;
    }
    next.add(row.ref);
    for (const ref of row.requires ?? []) {
      const needed = byRef.get(ref);
      if (needed && !next.has(ref) && inTickAll(needed)) {
        pending.push(needed);
      }
    }
  }
  return keepReadyTicks(changes, next);
}

export interface AccountRows {
  account: PreviewAccount;
  /** Oldest month first. */
  rows: Array<PreviewRow>;
  /** Null when the import has no balance for the account. */
  first: PreviewRow | null;
  last: PreviewRow | null;
  new: number;
  overwrite: number;
  unchanged: number;
  needsTick: number;
}

/** An import's balances by account, in the import's order, with the accounts that have none. */
export function balancesByAccount(
  accounts: ReadonlyArray<PreviewAccount>,
  rows: ReadonlyArray<PreviewRow>,
): Array<AccountRows> {
  return accounts.map((account) => {
    const own = rows
      .filter((r) => r.ref === account.ref)
      .sort((a, b) => a.month.localeCompare(b.month));
    const count = (status: PreviewRow["status"]) => own.filter((r) => r.status === status).length;
    return {
      account,
      rows: own,
      first: own[0] ?? null,
      last: own.at(-1) ?? null,
      new: count("new"),
      overwrite: count("overwrite"),
      unchanged: count("unchanged"),
      needsTick: own.filter((r) => r.needsTick).length,
    };
  });
}
