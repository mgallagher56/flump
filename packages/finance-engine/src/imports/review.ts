import { moneyFormat } from "@flump/format";
/**
 * Staged import review (E17 re-plan PR E), shared by web and the phone through
 * `@flump/finance-engine/imports` (E12 Imports PR 2a). Shapes mirror `packages/api-contract`
 * (domains/imports): `ImportBatchResponse` and `ImportPreviewResponse`. They are restated, not
 * inferred, because the engine does not depend on the contract package and web reads zod's nullable
 * keys as optional (`strictNullChecks: false`); the `?:` fields below take a parsed body under
 * either setting. Web's `useImportActions` passes contract-parsed bodies to these types, so its
 * typecheck fails if they drift; the backend contract tests keep the server side honest.
 */

import { getUkCalendarDateNumbers } from "../uk-tax-year-calendar.js";

export type ImportStatus = "staged" | "committed" | "reverted" | "expired";

/** `import`: accounts and month-end balances. `changes`: a change set (adds, edits, deletes). */
type ImportMode = "import" | "changes";
export type ImportPart = "accounts" | "changes";
export type MatchChoice = "file" | "saved" | "both";

export interface ImportMatch {
  id: string;
  area: "accounts" | "budget";
  name: string;
  value: number;
  rows: Array<{ part: ImportPart; ref: string; name: string; value: number }>;
  choices: Array<MatchChoice>;
  suggested: MatchChoice;
  choice: MatchChoice;
  deletes?: string | null;
  version: string;
}

// Nullable fields are optional (`?:`) so a contract-parsed body assigns: with this app's
// `strictNullChecks: false`, zod types a nullable key as optional (BE-10).
export interface ImportBatch {
  batchId: string;
  status: ImportStatus;
  /** Absent from an older backend, which has accounts and balances imports only. */
  mode?: ImportMode;
  parts?: Array<ImportPart>;
  counts: {
    staged: number;
    /** Accounts the commit made. Absent from an older backend. */
    accounts?: number | null;
    new?: number | null;
    overwrite?: number | null;
    unchanged?: number | null;
    skipped?: number | null;
    errors: number;
    /** A change set's counts; saved, skipped and conflicts are null until commit. */
    changes?: {
      add: number;
      edit: number;
      delete: number;
      saved?: number | null;
      skipped?: number | null;
      conflicts?: number | null;
    };
  };
  rows: number;
  stillArriving?: boolean;
  skippedManual: Array<string>;
  revert?: { restored: number; removed: number; kept: number } | null;
  /** The invoices an undo of these saved changes would put back to draft. */
  backToDraft?: Array<string>;
  /** The list only: the accounts and months it is about, while they are known. */
  holds?: { accounts: Array<string>; accountCount: number; from: string; to: string } | null;
  /** The list only: an open change set's kinds, in staged order. Absent from an older backend. */
  changeKinds?: Array<{ kind: string; count: number }>;
  createdAt: string;
  expiresAt: string;
  committedAt?: string | null;
  revertedAt?: string | null;
  /** Set when the person discarded it; its status is then `expired`. */
  discardedAt?: string | null;
}

type RowStatus = "new" | "overwrite" | "unchanged";

export interface PreviewRow {
  key: string;
  ref: string;
  month: string;
  /** Signed as stored: debts are negative. */
  value: number;
  prior?: number | null;
  priorSource?: string | null;
  status: RowStatus;
  /** Commit skips the row unless it is ticked. */
  needsTick: boolean;
}

export interface PreviewAccount {
  ref: string;
  name: string;
  type: string;
  mappedAccountId?: string | null;
  suggestedAccountId?: string | null;
  /** Saved with the account when it is new. */
  details?: NewAccountDetails;
}

export interface NewAccountDetails {
  accountSubtype?: string;
  childMoney?: boolean;
  heldBefore?: boolean;
  ownership?: "sole" | "joint";
  sharePercent?: number;
  studentLoanPlan?: string;
  interestRate?: number;
  monthlyContribution?: number;
  termMonths?: number;
  fixedRateEndDate?: string;
  repaymentType?: "repayment" | "interest-only";
  ratePeriods?: ReadonlyArray<{ startDate: string; endDate: string; ratePct: number }>;
  propertyRef?: string;
  creditLimit?: number;
  promoZeroPercentUntil?: string;
}

export interface ImportPreview {
  batchId: string;
  status: "staged";
  expiresAt: string;
  /** Sent back with the commit, so only what this preview shows is saved. Null from an older backend. */
  version?: number | null;
  stillArriving?: boolean;
  mode?: ImportMode;
  parts?: Array<ImportPart>;
  matches?: Array<ImportMatch>;
  netWorth?: { now: number; after: number } | null;
  /** A change set's staged changes, in staged order (empty on an import). */
  changes?: Array<ChangeRow>;
  accounts: Array<PreviewAccount>;
  rows: Array<PreviewRow>;
  totals: { new: number; overwrite: number; unchanged: number; needsTick: number; errors: number };
}

export const partsOf = ({
  parts = [],
  mode,
}: Pick<ImportBatch, "parts" | "mode">): Array<ImportPart> =>
  parts.length > 0 ? parts : [mode === "changes" ? "changes" : "accounts"];

/** An existing Flump account the user can map a staged account to. */
export interface ExistingAccount {
  id: string;
  name: string;
  type: string;
}

/** `ref` to an existing account id, or null for a new account. */
export type AccountMap = Record<string, string | null>;

/** Whether an import would add a mortgage: one that no account already saved is chosen for. */
export const addsMortgage = (accounts: ReadonlyArray<PreviewAccount>, map: AccountMap): boolean =>
  accounts.some((a) => a.type === "Mortgage" && !map[a.ref]);

/** The starting map: each staged account goes to its suggested match, or to a new account. */
export function initialAccountMap(accounts: ReadonlyArray<PreviewAccount>): AccountMap {
  const map: AccountMap = {};
  const used = new Set<string>();
  for (const a of accounts) {
    const pick = a.mappedAccountId ?? a.suggestedAccountId;
    // An existing account can take one staged account only.
    if (pick && !used.has(pick)) {
      map[a.ref] = pick;
      used.add(pick);
    } else {
      map[a.ref] = null;
    }
  }
  return map;
}

/** The person's map, with the usual starting choice for each account that arrived since (`map` itself when none did). */
export function mapAfterArrival(
  accounts: ReadonlyArray<PreviewAccount>,
  map: AccountMap,
): AccountMap {
  const arrived = accounts.filter((a) => !Object.hasOwn(map, a.ref));
  if (arrived.length === 0) {
    return map;
  }
  const taken = takenAccountIds(map, "");
  const started = Object.entries(initialAccountMap(arrived)).map(
    ([ref, id]): [string, string | null] => [ref, id !== null && taken.has(id) ? null : id],
  );
  return { ...map, ...Object.fromEntries(started) };
}

/** Existing accounts already chosen for another staged account. */
export function takenAccountIds(map: AccountMap, exceptRef: string): Set<string> {
  const taken = new Set<string>();
  for (const [ref, id] of Object.entries(map)) {
    if (id && ref !== exceptRef) {
      taken.add(id);
    }
  }
  return taken;
}

export interface CommitPlan {
  new: number;
  overwrite: number;
  unchanged: number;
  /** Flagged rows left unticked: commit keeps the existing value. */
  kept: number;
}

/** What the commit will do with the current ticks. Mirrors the server's classification. */
export function commitPlan(
  rows: ReadonlyArray<PreviewRow>,
  ticked: ReadonlySet<string>,
): CommitPlan {
  const plan: CommitPlan = { new: 0, overwrite: 0, unchanged: 0, kept: 0 };
  for (const r of rows) {
    if (r.status === "unchanged") {
      plan.unchanged++;
    } else if (r.needsTick && !ticked.has(r.key)) {
      plan.kept++;
    } else {
      plan[r.status]++;
    }
  }
  return plan;
}

/** Only flagged rows can be ticked; anything else in the set is dropped. */
export function overwriteKeys(
  rows: ReadonlyArray<PreviewRow>,
  ticked: ReadonlySet<string>,
): Array<string> {
  const keys: Array<string> = [];
  for (const r of rows) {
    if (r.needsTick && ticked.has(r.key)) {
      keys.push(r.key);
    }
  }
  return keys;
}

/** The ticks still true of `after`: a tick goes when the row's figures are not the ones ticked. */
export function keepOverwriteTicks(
  before: ReadonlyArray<PreviewRow>,
  after: ReadonlyArray<PreviewRow>,
  ticked: ReadonlySet<string>,
): Set<string> {
  const shown = new Map(before.map((r) => [r.key, r]));
  const same = after.filter((r) => {
    const was = shown.get(r.key);
    return was !== undefined && was.value === r.value && (was.prior ?? null) === (r.prior ?? null);
  });
  return new Set(overwriteKeys(same, ticked));
}

export interface MonthGroup {
  month: string;
  rows: Array<PreviewRow>;
}

/** Rows by month, newest month first; inside a month in staged account order. */
export function groupByMonth(
  rows: ReadonlyArray<PreviewRow>,
  accounts: ReadonlyArray<PreviewAccount>,
): Array<MonthGroup> {
  const order = new Map(accounts.map((a, i) => [a.ref, i]));
  const byMonth = new Map<string, Array<PreviewRow>>();
  for (const r of rows) {
    const list = byMonth.get(r.month) ?? [];
    list.push(r);
    byMonth.set(r.month, list);
  }
  return [...byMonth.entries()]
    .sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0))
    .map(([month, list]) => ({
      month,
      rows: list.sort((x, y) => (order.get(x.ref) ?? 0) - (order.get(y.ref) ?? 0)),
    }));
}

/** First and last staged month, for the page description. */
export function monthRange(rows: ReadonlyArray<PreviewRow>): { from: string; to: string } | null {
  if (rows.length === 0) {
    return null;
  }
  let from = rows[0]?.month ?? "";
  let to = from;
  for (const r of rows) {
    if (r.month < from) {
      from = r.month;
    }
    if (r.month > to) {
      to = r.month;
    }
  }
  return { from, to };
}

const SHORT_MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/**
 * The UK calendar date (Europe/London) of a timestamp, "14 Sep 2026". The months come from a fixed
 * table, never from Intl, so the same words show on every engine ("Sept" on newer ICU) and on web
 * and the phone alike.
 */
export function formatImportDate(timestamp: string): string {
  const [year, month, day] = getUkCalendarDateNumbers(new Date(timestamp));
  return `${day} ${SHORT_MONTH_NAMES[month - 1]} ${year}`;
}

/** Whole days left before a staged import expires (never negative). */
export function daysLeft(expiresAt: string, now: Date = new Date()): number {
  const ms = new Date(expiresAt).getTime() - now.getTime();
  return Math.max(0, Math.ceil(ms / 86_400_000));
}

// --- Change sets (agent change sets, spec section 5) ---

export type ChangeAction = "add" | "edit" | "delete";
type ChangeStatus = "ready" | "conflict" | "blocked";
export type ReviewValue = string | number | boolean | null;
/**
 * `entries`: a draft invoice's work log entries, one per line, each a YYYY-MM-DD date, a space and
 * the start of the entry's description.
 */
export type ReviewFormat = "text" | "money" | "date" | "number" | "entries";

export interface ChangeField {
  name: string;
  before?: ReviewValue;
  after?: ReviewValue;
  format: ReviewFormat;
}

/** One staged change as `ImportPreviewResponse.changes` carries it. */
export interface ChangeRow {
  ref: string;
  kind: string;
  action: ChangeAction;
  /** `ready` can be ticked; `conflict` and `blocked` cannot be saved. */
  status: ChangeStatus;
  code?: string;
  /** An add that matches a record the user already has. Starts unticked. */
  possibleDuplicate: boolean;
  /**
   * Other ready changes whose values this one's figures use (a draft invoice's totals from a work
   * log change): it is saved only with them. Absent from an older backend.
   */
  requires?: Array<string>;
  accountRefs?: Array<string>;
  /**
   * Saving this change needs a warning the user confirms: `business_details` is an edit of the
   * business name, email, address or VAT number, which every invoice prints. Starts unticked.
   * Absent from an older backend. A value this page does not know (from a newer backend) also
   * starts unticked, and the backend refuses it ticked without its own confirmation.
   */
  confirm?: string;
  title: string;
  fields: Array<ChangeField>;
}

const ACTION_ORDER: ReadonlyArray<ChangeAction> = ["add", "edit", "delete"];

/**
 * The ticks without any change whose `requires` are not all ticked, so the page never sends a
 * change without the changes its figures use (the backend refuses that commit).
 */
function withRequired(changes: ReadonlyArray<ChangeRow>, ticked: Set<string>): Set<string> {
  let dropped = true;
  while (dropped) {
    dropped = false;
    for (const c of changes) {
      if (ticked.has(c.ref) && (c.requires ?? []).some((ref) => !ticked.has(ref))) {
        ticked.delete(c.ref);
        dropped = true;
      }
    }
  }
  return ticked;
}

/**
 * The starting ticks: every ready change except a possible duplicate and a change that needs a
 * warning confirmed (the business details), which the user ticks themselves.
 */
export function initialChangeSelection(changes: ReadonlyArray<ChangeRow>): Set<string> {
  return withRequired(
    changes,
    new Set(
      changes.flatMap((c) =>
        c.status === "ready" && !c.possibleDuplicate && c.confirm === undefined ? [c.ref] : [],
      ),
    ),
  );
}

/**
 * The ticks after the user ticks or unticks one change. Ticking a change also ticks the ready
 * changes its figures use (`requires`); unticking one of those also unticks the changes that use
 * it. So what the review shows is what is saved.
 */
export function toggleChange(
  changes: ReadonlyArray<ChangeRow>,
  ticked: ReadonlySet<string>,
  ref: string,
  checked: boolean,
): Set<string> {
  const next = new Set(ticked);
  if (!checked) {
    next.delete(ref);
    return withRequired(changes, next);
  }
  const ready = new Set(changes.flatMap((c) => (c.status === "ready" ? [c.ref] : [])));
  const pending = [ref];
  while (pending.length > 0) {
    const current = pending.pop();
    if (current === undefined || next.has(current) || !ready.has(current)) {
      continue;
    }
    next.add(current);
    pending.push(...(changes.find((c) => c.ref === current)?.requires ?? []));
  }
  return next;
}

/** The refs the commit sends: ticked and ready only, in staged order. */
export function tickedRefs(
  changes: ReadonlyArray<ChangeRow>,
  ticked: ReadonlySet<string>,
): Array<string> {
  return changes.flatMap((c) => (c.status === "ready" && ticked.has(c.ref) ? [c.ref] : []));
}

/** Ticked, ready deletes: the ones the delete warning lists. */
export function tickedDeletes(
  changes: ReadonlyArray<ChangeRow>,
  ticked: ReadonlySet<string>,
): Array<ChangeRow> {
  return changes.filter((c) => c.action === "delete" && c.status === "ready" && ticked.has(c.ref));
}

/** Ticked, ready changes to the business details: the ones their warning lists. */
export function tickedBusinessDetails(
  changes: ReadonlyArray<ChangeRow>,
  ticked: ReadonlySet<string>,
): Array<ChangeRow> {
  return changes.filter(
    (c) => c.confirm === "business_details" && c.status === "ready" && ticked.has(c.ref),
  );
}

/** Whether saving also adds or edits a Self Assessment record, which the invoice warning says. */
export const savesTaxRecords = (
  changes: ReadonlyArray<ChangeRow>,
  ticked: ReadonlySet<string>,
): boolean =>
  changes.some(
    (c) =>
      c.kind === "tax_record" && c.action !== "delete" && c.status === "ready" && ticked.has(c.ref),
  );

/** Ticked, ready invoices to issue, mark as paid or add to Self Assessment: the ones their warning lists. */
export function tickedInvoiceStatus(
  changes: ReadonlyArray<ChangeRow>,
  ticked: ReadonlySet<string>,
): Array<ChangeRow> {
  return changes.filter(
    (c) =>
      (c.confirm === "invoice_status" || c.confirm === "invoice_income") &&
      c.status === "ready" &&
      ticked.has(c.ref),
  );
}

/**
 * The invoicing settings fields every invoice prints (the backend's
 * INVOICING_BUSINESS_DETAIL_FIELDS): the business details warning shows these.
 */
const BUSINESS_DETAIL_FIELDS: ReadonlySet<string> = new Set([
  "businessName",
  "businessEmail",
  "businessAddress",
  "vatNumber",
]);

/** The business detail fields of a change, for the warning's before and after values. */
export const businessDetailFields = (row: ChangeRow): Array<ChangeField> =>
  row.fields.filter((f) => BUSINESS_DETAIL_FIELDS.has(f.name));

/**
 * Text as the payment details check reads it: compatibility forms folded (NFKC turns full-width
 * digits and letters into plain ones) and hidden characters taken out, so they cannot split a
 * number past the check. The hidden set is the one the contract refuses in an agent's business
 * detail (packages/api-contract, domains/invoicing.ts): format characters (\p{Cf}), line and
 * paragraph separators (\p{Zl}, \p{Zp}), private use characters (\p{Co}) and the blank fillers
 * U+115F, U+1160, U+3164, U+FFA0 and U+2800. Control characters stay: a line break or tab is a
 * real separator between two numbers.
 */
const foldForCheck = (text: string) =>
  text.normalize("NFKC").replaceAll(/[\p{Cf}\p{Zl}\p{Zp}\p{Co}ᅟᅠㅤﾠ⠀]/gu, "");

/**
 * Text that looks like bank payment details: a sort code (12-34-56, 12.34.56, 12 34 56, or six
 * digits after "sort" or "s/c"), an 8 digit account number (12345678, 1234 5678), an IBAN whose
 * check digits hold (GB29 NWBK 6016 1331 9268 19), or the words for them. Staged business details
 * or an invoice note are free text an AI connection wrote, and payment details in them could send
 * a client's money elsewhere, so the review page asks the user to check them. It is advice only:
 * it never blocks a save, and text it misses is not thereby safe.
 */
const PAYMENT_DETAIL_PATTERNS: ReadonlyArray<RegExp> = [
  // A sort code: three pairs with one separator, not part of a longer run of digits.
  /(?<!\d[-. ]?)\d{2}([-. ])\d{2}\1\d{2}(?![-. ]?\d)/,
  // Six digits written together after "sort" or "s/c".
  /(?:\bsort|(?<![a-z])s\/c)\b\D{0,20}(?<!\d)\d{6}(?!\d)/i,
  /\b(?:sort ?code|account (?:number|no)|iban|bic|swift code)\b/i,
  /(?<![a-z])a\/c(?![a-z])/i,
];

/**
 * The shape of an IBAN, written together or in groups of four, in either case. The shape alone
 * matches ordinary words ("LS12 Mill Lane Leeds"), so only a shape whose check digits hold counts.
 */
const IBAN_SHAPE = /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,3})?\b/gi;

/** ISO 13616 check digits: the IBAN, its first four characters moved to the end, is 1 mod 97. */
export function ibanCheckDigitsHold(compact: string): boolean {
  if (compact.length < 15 || compact.length > 34) {
    return false;
  }
  let rest = 0;
  for (const ch of compact.slice(4) + compact.slice(0, 4)) {
    const digits = /\d/.test(ch) ? ch : String(ch.charCodeAt(0) - 55);
    for (const d of digits) {
      rest = (rest * 10 + Number(d)) % 97;
    }
  }
  return rest === 1;
}

/** An IBAN shape whose check digits hold, trying the shape less its trailing groups too. */
const hasIban = (text: string) =>
  [...text.matchAll(IBAN_SHAPE)].some((match) => {
    const groups = match[0].toUpperCase().split(" ");
    return groups.some((_, i) => ibanCheckDigitsHold(groups.slice(0, i + 1).join("")));
  });

/** An account number: eight digits, together or as two fours. */
const ACCOUNT_NUMBER = /(?<!\d[-. ]?)\d{4} ?\d{4}(?![-. ]?\d)/;

/**
 * Words that name an 8 digit company registration number (Companies House numbers are 8 digits),
 * so a bare 8 digits beside them is not read as an account number.
 */
const COMPANY_NUMBER_WORDS = /\b(?:company|reg)\b/i;

/** What to read: the folded text, and whether a bare 8 digit run counts as an account number. */
interface PaymentDetailsCheck {
  readonly folded: string;
  readonly readAccountNumber: boolean;
}

const matchesPaymentDetails = ({ folded, readAccountNumber }: PaymentDetailsCheck): boolean =>
  PAYMENT_DETAIL_PATTERNS.some((pattern) => pattern.test(folded)) ||
  (readAccountNumber && ACCOUNT_NUMBER.test(folded)) ||
  hasIban(folded);

/**
 * True when the text looks like bank payment details. The bare 8 digit account number is not read
 * beside the words for a company number; the sort code, IBAN and account words still count there.
 */
export const looksLikePaymentDetails = (text: string): boolean => {
  const folded = foldForCheck(text);
  return matchesPaymentDetails({ folded, readAccountNumber: !COMPANY_NUMBER_WORDS.test(folded) });
};

/**
 * The same check for a VAT number, which never reads a bare 8 digits as an account number: a VAT
 * number such as DK12345678 has 8 digits. The sort code, IBAN and account words still count.
 */
export const vatNumberLooksLikePaymentDetails = (text: string): boolean =>
  matchesPaymentDetails({ folded: foldForCheck(text), readAccountNumber: false });

/** The staged free text fields the payment details check reads, by kind. */
const PAYMENT_TEXT_FIELDS: ReadonlyMap<string, ReadonlyArray<string>> = new Map([
  ["invoicing_settings", ["businessName", "businessEmail", "businessAddress", "vatNumber"]],
  ["invoice", ["notes"]],
]);

/** The fields of an add or edit whose staged text looks like bank details, in the row's order. */
export function paymentDetailFields(row: ChangeRow): Array<string> {
  const names = PAYMENT_TEXT_FIELDS.get(row.kind);
  if (names === undefined || row.action === "delete") {
    return [];
  }
  return row.fields.flatMap((f) =>
    names.includes(f.name) &&
    typeof f.after === "string" &&
    (f.name === "vatNumber" ? vatNumberLooksLikePaymentDetails : looksLikePaymentDetails)(f.after)
      ? [f.name]
      : [],
  );
}

export interface ChangePlan {
  add: number;
  edit: number;
  delete: number;
  /** Ready changes left unticked. */
  skipped: number;
  /** Conflict and blocked changes: never saved. */
  unavailable: number;
}

/** What the commit will do with the current ticks. */
export function changePlan(
  changes: ReadonlyArray<ChangeRow>,
  ticked: ReadonlySet<string>,
): ChangePlan {
  const plan: ChangePlan = { add: 0, edit: 0, delete: 0, skipped: 0, unavailable: 0 };
  for (const c of changes) {
    if (c.status !== "ready") {
      plan.unavailable++;
    } else if (ticked.has(c.ref)) {
      plan[c.action]++;
    } else {
      plan.skipped++;
    }
  }
  return plan;
}

export interface ChangeSection {
  kind: string;
  groups: Array<{ action: ChangeAction; rows: Array<ChangeRow> }>;
}

/** Sections by kind in first-staged order, then Add, Edit, Delete; empty groups are left out. */
export function changeSections(changes: ReadonlyArray<ChangeRow>): Array<ChangeSection> {
  const byKind = new Map<string, Array<ChangeRow>>();
  for (const c of changes) {
    const list = byKind.get(c.kind) ?? [];
    list.push(c);
    byKind.set(c.kind, list);
  }
  return [...byKind.entries()].map(([kind, rows]) => ({
    kind,
    groups: ACTION_ORDER.flatMap((action) => {
      const group = rows.filter((r) => r.action === action);
      return group.length > 0 ? [{ action, rows: group }] : [];
    }),
  }));
}

/**
 * After a refused commit and a fresh preview: the changes that were ready before and are not
 * now, which the page marks as changed since it was opened.
 */
export function changedSince(
  before: ReadonlyArray<ChangeRow>,
  after: ReadonlyArray<ChangeRow>,
): Set<string> {
  const wasReady = new Set(before.flatMap((c) => (c.status === "ready" ? [c.ref] : [])));
  return new Set(
    after.flatMap((c) => (c.status !== "ready" && wasReady.has(c.ref) ? [c.ref] : [])),
  );
}

/** Keeps the ticks of changes that are still ready after a fresh preview. */
export function keepReadyTicks(
  changes: ReadonlyArray<ChangeRow>,
  ticked: ReadonlySet<string>,
): Set<string> {
  return withRequired(changes, new Set(tickedRefs(changes, ticked)));
}

/** The person's ticks, with the usual starting tick for each change that arrived since. */
export function ticksAfterArrival(
  before: ReadonlyArray<ChangeRow>,
  after: ReadonlyArray<ChangeRow>,
  ticked: ReadonlySet<string>,
): Set<string> {
  const shown = new Set(before.map((c) => c.ref));
  const started = [...initialChangeSelection(after)].filter((ref) => !shown.has(ref));
  return keepReadyTicks(after, new Set([...ticked, ...started]));
}

/**
 * After a refused commit and a fresh preview: the changes that were sent, are still ready, and
 * are no longer ticked because a change their figures use now is not (the backend's
 * `requires_change` refusal). The page says so rather than unticking them without a word.
 */
export function untickedForRequired(
  changes: ReadonlyArray<ChangeRow>,
  sent: ReadonlySet<string>,
  kept: ReadonlySet<string>,
): Array<ChangeRow> {
  return changes.filter(
    (c) =>
      c.status === "ready" && sent.has(c.ref) && !kept.has(c.ref) && (c.requires ?? []).length > 0,
  );
}

/** For each change that other ready changes use (`requires`), the kinds of the changes using it. */
export function usedBy(changes: ReadonlyArray<ChangeRow>): Map<string, Array<string>> {
  const users = new Map<string, Array<string>>();
  for (const c of changes) {
    if (c.status !== "ready") {
      continue;
    }
    for (const ref of c.requires ?? []) {
      users.set(ref, [...(users.get(ref) ?? []), c.kind]);
    }
  }
  return users;
}

/** A change set can be undone for 30 days from its commit (owner ruling, 10 December 2026). */
const CHANGE_UNDO_DAYS = 30;

/** Whether a committed change set can still be undone at `now`. */
export function canUndoChanges(committedAt: string | null | undefined, now: Date = new Date()) {
  const deadline = undoDeadline(committedAt);
  return deadline !== null && now.getTime() < deadline.getTime();
}

/** When the undo of a committed change set stops working, or null if it was never committed. */
export function undoDeadline(committedAt: string | null | undefined): Date | null {
  if (!committedAt) {
    return null;
  }
  const t = new Date(committedAt).getTime();
  return Number.isNaN(t) ? null : new Date(t + CHANGE_UNDO_DAYS * 86_400_000);
}

/** The first `limit` items and how many are left over, for a list that ends "and N more". */
export function firstOf<T>(items: ReadonlyArray<T>, limit: number) {
  return { shown: items.slice(0, limit), more: Math.max(0, items.length - limit) };
}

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
];
const CALENDAR_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * A staged value as the review page shows it, en-GB. Money keeps its pence (a person reconciles
 * exact amounts here); a number shows up to 4 places, so a rate reads as saved; a calendar date
 * reads "5 April 2027"; text is returned as it was staged and rendered as plain text. `notSet` is
 * the copy for an empty value.
 */
export function formatReviewValue(
  value: ReviewValue | undefined,
  format: ReviewFormat,
  notSet: string,
): string {
  if (value === null || value === undefined || value === "") {
    return notSet;
  }
  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }
  if (format === "money" && typeof value === "number") {
    return moneyFormat(2).format(value);
  }
  if (format === "number" && typeof value === "number") {
    // Up to 4 places: rates are sent as percentages to 4 places (3.2206), and rounding them to 2
    // would show a change of 3.22 to 3.2206 as "3.22 to 3.22". Ages, hours and shares are unchanged.
    return new Intl.NumberFormat("en-GB", { maximumFractionDigits: 4 }).format(value);
  }
  if (format === "date" && typeof value === "string") {
    return calendarDate(value);
  }
  if (format === "entries" && typeof value === "string") {
    // One entry per line (the cell keeps line breaks): its date in full, then its description.
    return value
      .split("\n")
      .map((line) => {
        const [date = "", ...words] = line.split(" ");
        const description = words.join(" ");
        return CALENDAR_DATE.test(date) ? `${calendarDate(date)}: ${description}` : line;
      })
      .join("\n");
  }
  return String(value);
}

/** A YYYY-MM-DD date in full (5 April 2027), read without a time zone; other text as it is. */
function calendarDate(value: string): string {
  const m = CALENDAR_DATE.exec(value);
  const month = m ? MONTH_NAMES[Number(m[2]) - 1] : undefined;
  return m && month ? `${Number(m[3])} ${month} ${m[1]}` : value;
}
