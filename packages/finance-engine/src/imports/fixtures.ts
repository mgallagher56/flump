/**
 * Illustrative import fixtures for stories and tests (`@flump/finance-engine/imports-fixtures`),
 * shared by web and the phone. Example figures only; no real data. Never imported by app code.
 */
import type { PreviewAsk } from "./open-review.js";
import type {
  AccountMap,
  ChangeField,
  ChangeRow,
  ExistingAccount,
  ImportBatch,
  ImportPreview,
  PreviewAccount,
  PreviewRow,
} from "./review.js";

const BATCH_ID = "b0000000-0000-4000-8000-000000000001";

export const EXISTING_ACCOUNTS: Array<ExistingAccount> = [
  { id: "a0000000-0000-4000-8000-000000000001", name: "Current account", type: "Current" },
  { id: "a0000000-0000-4000-8000-000000000002", name: "Easy access saver", type: "Saving" },
  { id: "a0000000-0000-4000-8000-000000000003", name: "Mortgage", type: "Mortgage" },
];

export const PREVIEW_ACCOUNTS: Array<PreviewAccount> = [
  {
    ref: "saver",
    name: "Easy access saver",
    type: "Saving",
    mappedAccountId: "a0000000-0000-4000-8000-000000000002",
    suggestedAccountId: "a0000000-0000-4000-8000-000000000002",
  },
  {
    ref: "isa",
    name: "Stocks ISA",
    type: "Investment",
    mappedAccountId: null,
    suggestedAccountId: null,
  },
];

const row = (r: Partial<PreviewRow> & Pick<PreviewRow, "ref" | "month" | "value">): PreviewRow => ({
  key: `${r.ref}:${r.month}`,
  prior: null,
  priorSource: null,
  status: "new",
  needsTick: false,
  ...r,
});

export const PREVIEW_ROWS: Array<PreviewRow> = [
  row({
    ref: "saver",
    month: "2026-08",
    value: 4200,
    prior: 4200,
    priorSource: "manual",
    status: "unchanged",
  }),
  row({
    ref: "saver",
    month: "2026-09",
    value: 4350,
    prior: 4300,
    priorSource: "manual",
    status: "overwrite",
    needsTick: true,
  }),
  row({
    ref: "saver",
    month: "2026-10",
    value: 4500,
    prior: 4480,
    priorSource: "agent",
    status: "overwrite",
  }),
  row({ ref: "isa", month: "2026-08", value: 11_800 }),
  row({ ref: "isa", month: "2026-09", value: 12_150 }),
  row({ ref: "isa", month: "2026-10", value: 12_020 }),
];

export const PREVIEW: ImportPreview = {
  batchId: BATCH_ID,
  status: "staged",
  expiresAt: "2026-11-20T10:00:00.000Z",
  version: 3,
  accounts: PREVIEW_ACCOUNTS,
  rows: PREVIEW_ROWS,
  totals: { new: 3, overwrite: 2, unchanged: 1, needsTick: 1, errors: 0 },
};

/** `preview` as the backend answers it for this account map (the rows stay as they are). */
export const previewFor = (preview: ImportPreview, map: AccountMap | undefined): ImportPreview => ({
  ...preview,
  accounts: preview.accounts.map((a) => ({ ...a, mappedAccountId: map?.[a.ref] ?? null })),
});

/** Twelve months for two accounts: enough rows to put the table in a drawer. */
export const LONG_PREVIEW: ImportPreview = {
  ...PREVIEW,
  rows: Array.from({ length: 12 }, (_, i) => {
    const month = `2025-${String(i + 1).padStart(2, "0")}`;
    return [
      row({ ref: "saver", month, value: 3000 + i * 100 }),
      row({ ref: "isa", month, value: 9000 + i * 250 }),
    ];
  }).flat(),
  totals: { new: 24, overwrite: 0, unchanged: 0, needsTick: 0, errors: 0 },
};

const base: ImportBatch = {
  batchId: BATCH_ID,
  status: "staged",
  counts: { staged: 6, new: null, overwrite: null, unchanged: null, skipped: null, errors: 0 },
  rows: 8,
  skippedManual: [],
  revert: null,
  createdAt: "2026-11-13T10:00:00.000Z",
  expiresAt: "2026-11-20T10:00:00.000Z",
  committedAt: null,
  revertedAt: null,
};

export const STAGED_BATCH = base;

export const COMMITTED_BATCH: ImportBatch = {
  ...base,
  status: "committed",
  counts: { staged: 6, new: 3, overwrite: 1, unchanged: 1, skipped: 1, errors: 0 },
  skippedManual: ["saver:2026-09"],
  committedAt: "2026-11-13T10:05:00.000Z",
};

export const REVERTED_BATCH: ImportBatch = {
  ...COMMITTED_BATCH,
  status: "reverted",
  revert: { restored: 1, removed: 3, kept: 0 },
  revertedAt: "2026-11-13T10:10:00.000Z",
};

export const EXPIRED_BATCH: ImportBatch = { ...base, status: "expired" };

export const DISCARDED_BATCH: ImportBatch = {
  ...EXPIRED_BATCH,
  discardedAt: "2026-11-13T10:05:00.000Z",
};

export const BATCH_LIST: Array<ImportBatch> = [
  {
    ...STAGED_BATCH,
    batchId: "b0000000-0000-4000-8000-000000000004",
    holds: {
      accounts: ["Easy access saver", "Stocks ISA"],
      accountCount: 2,
      from: "2026-08",
      to: "2026-10",
    },
    createdAt: "2026-11-14T09:00:00.000Z",
  },
  {
    ...COMMITTED_BATCH,
    holds: { accounts: ["Stocks ISA"], accountCount: 1, from: "2026-10", to: "2026-10" },
  },
  { ...REVERTED_BATCH, batchId: "b0000000-0000-4000-8000-000000000002" },
  {
    ...EXPIRED_BATCH,
    batchId: "b0000000-0000-4000-8000-000000000003",
    createdAt: "2026-11-01T09:00:00.000Z",
  },
];

// --- Change sets: illustrative work log changes (example figures only) ---

const CHANGE_BATCH_ID = "b0000000-0000-4000-8000-000000000010";

const workLogFields = (
  before: Partial<Record<string, string | number>>,
  after: Partial<Record<string, string | number>>,
): Array<ChangeField> => {
  const formats = new Map<string, ChangeField["format"]>([
    ["date", "date"],
    ["hoursWorked", "number"],
    ["hourlyRate", "money"],
    ["amount", "money"],
  ]);
  const names = [...new Set([...Object.keys(before), ...Object.keys(after)])];
  return names.map((name) => ({
    name,
    before: before[name] ?? null,
    after: after[name] ?? null,
    format: formats.get(name) ?? "text",
  }));
};

const entry = (description: string, date: string, hours: number, rate: number) => ({
  date,
  description,
  hoursWorked: hours,
  hourlyRate: rate,
  amount: Math.round(hours * rate * 100) / 100,
});

export const CHANGE_ROWS: Array<ChangeRow> = [
  {
    ref: "c1",
    kind: "work_log",
    action: "add",
    status: "ready",
    possibleDuplicate: false,
    title: "Website build, sprint 3",
    fields: workLogFields({}, entry("Website build, sprint 3", "2026-12-08", 6.5, 45)),
  },
  {
    ref: "c2",
    kind: "work_log",
    action: "add",
    status: "ready",
    possibleDuplicate: true,
    title: "Client call",
    fields: workLogFields({}, entry("Client call", "2026-12-07", 1, 45)),
  },
  {
    ref: "c3",
    kind: "work_log",
    action: "edit",
    status: "ready",
    possibleDuplicate: false,
    title: "Logo revisions",
    // 3 hours at £40 = £120.00 before; 4.5 hours at £40 = £180.00 after.
    fields: workLogFields({ hoursWorked: 3, amount: 120 }, { hoursWorked: 4.5, amount: 180 }),
  },
  {
    ref: "c4",
    kind: "work_log",
    action: "edit",
    status: "conflict",
    code: "stale_target",
    possibleDuplicate: false,
    title: "Copywriting",
    fields: workLogFields(
      { description: "Copywriting" },
      { description: "Copywriting, home page" },
    ),
  },
  {
    ref: "c5",
    kind: "work_log",
    action: "delete",
    status: "ready",
    possibleDuplicate: false,
    title: "Test entry",
    fields: workLogFields(entry("Test entry", "2026-12-01", 0.5, 45), {}),
  },
  {
    ref: "c6",
    kind: "work_log",
    action: "delete",
    status: "ready",
    possibleDuplicate: false,
    title: "Duplicate of client call",
    fields: workLogFields(entry("Duplicate of client call", "2026-12-07", 1, 45), {}),
  },
  {
    ref: "c7",
    kind: "work_log",
    action: "delete",
    status: "blocked",
    code: "locked",
    possibleDuplicate: false,
    title: "November retainer",
    fields: workLogFields(entry("November retainer", "2026-11-30", 10, 50), {}),
  },
];

/**
 * A draft invoice edit that swaps one work log entry for another: the count stays at 2, so only
 * the entries row shows what changed. By hand: Design work 7.5h x £45 = £337.50, Logo sketches
 * 2h x £40 = £80.00 (subtotal £417.50); Build the API 2.5h x £36.10 = £90.25, so the new
 * subtotal is £337.50 + £90.25 = £427.75. No VAT rate: VAT £0.00 and total = subtotal.
 */
export const INVOICE_ENTRY_SWAP: ChangeRow = {
  ref: "i3",
  kind: "invoice",
  action: "edit",
  status: "ready",
  possibleDuplicate: false,
  title: "INV-0007: Acme Ltd",
  fields: [
    {
      name: "workLogEntries",
      before: "2026-01-20 Design work\n2026-01-21 Logo sketches",
      after: "2026-01-20 Design work\n2026-02-03 Build the API",
      format: "entries",
    },
    { name: "lineCount", before: 2, after: 2, format: "number" },
    { name: "subtotal", before: 417.5, after: 427.75, format: "money" },
    { name: "vatAmount", before: 0, after: 0, format: "money" },
    { name: "total", before: 417.5, after: 427.75, format: "money" },
  ],
};

/** A past invoice proposed under the number it was sent with. Example figures only. */
export const INVOICE_WITH_OWN_NUMBER: ChangeRow = {
  ref: "i5",
  kind: "invoice",
  action: "add",
  status: "ready",
  possibleDuplicate: false,
  title: "STUDIO-17: Acme Ltd",
  fields: [
    { name: "invoiceNumber", before: null, after: "STUDIO-17", format: "text" },
    { name: "clientName", before: null, after: "Acme Ltd", format: "text" },
    { name: "total", before: null, after: 180, format: "money" },
  ],
};

/**
 * An account, month-end balance and savings goal change set, each with an edit, so three kinds
 * each show their own Edit group. Example figures only.
 */
export const ACCOUNT_CHANGE_ROWS: Array<ChangeRow> = [
  {
    ref: "a1",
    kind: "account",
    action: "edit",
    status: "ready",
    possibleDuplicate: false,
    title: "Easy access saver",
    fields: [
      { name: "type", before: "Current", after: "Saving", format: "text" },
      { name: "interestRate", before: null, after: 4.25, format: "number" },
    ],
  },
  {
    ref: "b1",
    kind: "balance",
    action: "edit",
    status: "ready",
    possibleDuplicate: false,
    title: "Current account",
    // A bank-connected account: an agent may change the current month's balance.
    fields: [
      { name: "month", before: "December 2026", after: "December 2026", format: "text" },
      { name: "bankBalance", before: 1820.4, after: 1795.4, format: "money" },
    ],
  },
  {
    ref: "b2",
    kind: "balance",
    action: "add",
    status: "ready",
    possibleDuplicate: false,
    title: "Easy access saver",
    fields: [
      { name: "month", before: null, after: "November 2026", format: "text" },
      { name: "value", before: null, after: 4350, format: "money" },
    ],
  },
  {
    ref: "g1",
    kind: "savings_goal",
    action: "edit",
    status: "ready",
    possibleDuplicate: false,
    title: "Easy access saver",
    fields: [{ name: "targetAmount", before: 5000, after: 6000, format: "money" }],
  },
];

/** A retirement plan edit and a profile edit, as the review projects the two singleton kinds. */
export const PLAN_AND_PROFILE_CHANGE_ROWS: Array<ChangeRow> = [
  {
    ref: "r1",
    kind: "retirement_plan",
    action: "edit",
    status: "ready",
    possibleDuplicate: false,
    title: "Retirement plan",
    fields: [
      { name: "retirementAge", before: 65, after: 67, format: "number" },
      { name: "targetFrom", before: "typed", after: "budget", format: "text" },
      { name: "targetYearlyAmount", before: 24_000, after: null, format: "money" },
      { name: "targetStoppingLines", before: null, after: "Commuting\nGym", format: "text" },
      { name: "excludedAccounts", before: "Cash ISA", after: null, format: "text" },
      { name: "growthMiddle", before: 5, after: 4.5625, format: "number" },
    ],
  },
  {
    ref: "p1",
    kind: "profile_finance",
    action: "edit",
    status: "ready",
    possibleDuplicate: false,
    title: "Your details",
    fields: [
      { name: "annualSalary", before: 42_000, after: 48_000, format: "money" },
      { name: "monthlyTakeHome", before: 2700, after: null, format: "money" },
      { name: "hasRentalIncome", before: false, after: true, format: "text" },
      { name: "rentalIncomeMonthly", before: null, after: 650, format: "money" },
      { name: "housingStatus", before: "renting", after: "mortgage", format: "text" },
      { name: "monthlyHousingCost", before: 950, after: 1200, format: "money" },
      { name: "hasMortgage", before: false, after: true, format: "text" },
      { name: "studentLoanPlans", before: "PLAN_2", after: "NONE", format: "text" },
    ],
  },
];

/**
 * An invoicing settings edit of the business details (owner decision, 11 December 2026): it needs
 * the business details warning and starts unticked. The new address carries a sort code and an
 * account number, so the review asks the user to check payment details. Example data only.
 */
export const BUSINESS_DETAILS_ROW: ChangeRow = {
  ref: "s1",
  kind: "invoicing_settings",
  action: "edit",
  status: "ready",
  possibleDuplicate: false,
  confirm: "business_details",
  title: "Invoicing settings",
  fields: [
    { name: "businessName", before: "Studio Ltd", after: "North Studio Ltd", format: "text" },
    {
      name: "businessAddress",
      before: "1 Mill Lane\nLeeds LS1 4AB",
      after: "2 Canal Street\nLeeds LS1 4DL\nPay to sort code 12-34-56, account 12345678",
      format: "text",
    },
    { name: "vatNumber", before: "GB123456789", after: null, format: "text" },
  ],
};

/** A draft invoice add whose notes give an IBAN: a payment details note, but no warning. */
export const INVOICE_NOTES_WITH_IBAN: ChangeRow = {
  ref: "i9",
  kind: "invoice",
  action: "add",
  status: "ready",
  possibleDuplicate: false,
  title: "New draft: Acme Ltd",
  fields: [
    { name: "clientName", before: null, after: "Acme Ltd", format: "text" },
    {
      name: "notes",
      before: null,
      after: "Please pay to IBAN GB29 NWBK 6016 1331 9268 19",
      format: "text",
    },
  ],
};

const added = (
  ref: string,
  kind: string,
  title: string,
  fields: Array<Omit<ChangeField, "before">>,
): ChangeRow => ({
  ref,
  kind,
  action: "add",
  status: "ready",
  possibleDuplicate: false,
  title,
  fields: fields.map((f) => ({ ...f, before: null })),
});

const taxRow = (ref: string, name: string, date: string, amount: number, frequency = "one-off") =>
  added(ref, "tax_record", name, [
    { name: "name", after: name, format: "text" },
    { name: "type", after: "expense", format: "text" },
    { name: "source", after: "rental", format: "text" },
    { name: "category", after: "repairs_maintenance", format: "text" },
    { name: "amount", after: amount, format: "money" },
    { name: "frequency", after: frequency, format: "text" },
    { name: "date", after: date, format: "date" },
  ]);

/**
 * A first load by an AI assistant: enough plain new records to be summarised, beside ones that
 * never are (a repeating record, a possible duplicate, a draft invoice). Example figures only.
 */
export const FIRST_LOAD_ROWS: Array<ChangeRow> = [
  taxRow("t1", "Boiler service", "2025-05-02", 90),
  taxRow("t2", "Fence repair", "2025-06-14", 240.5),
  taxRow("t3", "Kitchen tap", "2025-09-03", 65),
  taxRow("t4", "Roof tiles", "2026-01-20", 410),
  taxRow("t5", "Letting agent fee", "2025-04-06", 85, "monthly"),
  ...["2026-08", "2026-09", "2026-10", "2026-11"].map((month, i) =>
    added(`b${i + 1}`, "balance", "Easy access saver", [
      {
        name: "month",
        after: `${["August", "September", "October", "November"][i]} ${month.slice(0, 4)}`,
        format: "text",
      },
      { name: "value", after: 4200 + i * 150, format: "money" },
    ]),
  ),
  { ...taxRow("t6", "Boiler service", "2025-05-02", 90), possibleDuplicate: true },
  added("i1", "invoice", "Acme Ltd", [
    { name: "clientName", after: "Acme Ltd", format: "text" },
    { name: "issueDate", after: "2026-11-30", format: "date" },
    { name: "lineCount", after: 3, format: "number" },
    { name: "total", after: 1350, format: "money" },
  ]),
];

export const changePreview = (changes: Array<ChangeRow>): ImportPreview => ({
  batchId: CHANGE_BATCH_ID,
  status: "staged",
  expiresAt: "2026-12-17T10:00:00.000Z",
  version: 3,
  mode: "changes",
  changes,
  accounts: [],
  rows: [],
  totals: { new: 0, overwrite: 0, unchanged: 0, needsTick: 0, errors: 0 },
});

export const CHANGE_PREVIEW = changePreview(CHANGE_ROWS);

export const FIRST_LOAD_PREVIEW = changePreview(FIRST_LOAD_ROWS);

const invoiceStatusRow = (
  ref: string,
  title: string,
  before: "draft" | "issued",
  paidDate: string | null,
): ChangeRow => ({
  ref,
  kind: "invoice",
  action: "edit",
  status: "ready",
  possibleDuplicate: false,
  confirm: "invoice_status",
  title,
  fields: [
    { name: "status", before, after: paidDate === null ? "issued" : "paid", format: "text" },
    ...(paidDate === null
      ? []
      : [{ name: "paidDate", before: null, after: paidDate, format: "date" as const }]),
    { name: "issueDate", before: "2026-03-01", after: "2026-03-01", format: "date" },
    { name: "total", before: 144, after: 144, format: "money" },
  ],
});

/** An AI app's proposals: one to issue, one to mark as paid, and a draft to do both to. */
export const INVOICE_STATUS_ROWS: ReadonlyArray<ChangeRow> = [
  invoiceStatusRow("p1", "INV-0007: Harbour Ltd", "draft", null),
  invoiceStatusRow("p2", "INV-0005: Quayside Ltd", "issued", "2026-04-05"),
  invoiceStatusRow("p3", "INV-0006: Slipway Ltd", "draft", "2026-04-06"),
];
const incomeRow = (row: ChangeRow, keep: (name: string) => boolean): ChangeRow => ({
  ...row,
  confirm: "invoice_income",
  fields: [
    ...row.fields.filter((field) => keep(field.name)),
    { name: "addToSelfAssessment", before: null, after: 120, format: "money" },
  ],
});

/** One to mark as paid and add to Self Assessment, and one already paid to add. */
export const INVOICE_INCOME_ROWS: ReadonlyArray<ChangeRow> = [
  incomeRow(invoiceStatusRow("s1", "INV-0008: Harbour Ltd", "issued", "2026-04-05"), () => true),
  incomeRow(
    invoiceStatusRow("s2", "INV-0009: Quayside Ltd", "issued", "2026-04-06"),
    (name) => name !== "status",
  ),
];
/** A Self Assessment record added in the same set: the invoice warning then says to check it. */
export const TAX_RECORD_ROW: ChangeRow = {
  ref: "t1",
  kind: "tax_record",
  action: "add",
  status: "ready",
  possibleDuplicate: false,
  title: "Design work",
  fields: [{ name: "amount", before: null, after: 144, format: "money" }],
};
/** Twelve invoices to mark as paid: the warning shows eight, then the rest behind "Show all". */
export const MANY_INVOICE_STATUS_ROWS: ReadonlyArray<ChangeRow> = Array.from(
  { length: 12 },
  (_, i) => invoiceStatusRow(`q${i + 1}`, `INV-${101 + i}: Harbour Ltd`, "issued", "2026-04-05"),
);
export const INVOICE_STATUS_PREVIEW = changePreview([...CHANGE_ROWS, ...INVOICE_STATUS_ROWS]);

/** The work log changes with a change to the business details after them. */
export const BUSINESS_DETAILS_PREVIEW = changePreview([...CHANGE_ROWS, BUSINESS_DETAILS_ROW]);

/** The same changes after the edit c3 and the delete c5 changed underneath the page. */
export const CHANGE_PREVIEW_AFTER_CONFLICT = changePreview(
  CHANGE_ROWS.map((c) =>
    c.ref === "c3" || c.ref === "c5" ? { ...c, status: "conflict", code: "stale_target" } : c,
  ),
);

/** Twelve deletes: the warning lists ten, then a count. */
export const MANY_DELETES_PREVIEW = changePreview(
  Array.from({ length: 12 }, (_, i) => ({
    ref: `d${i + 1}`,
    kind: "work_log",
    action: "delete" as const,
    status: "ready" as const,
    possibleDuplicate: false,
    title: `Old entry ${i + 1}`,
    fields: workLogFields(entry(`Old entry ${i + 1}`, "2026-10-01", 1, 30), {}),
  })),
);

const changeCounts = { add: 2, edit: 2, delete: 3, saved: null, skipped: null, conflicts: null };

export const CHANGE_STAGED_BATCH: ImportBatch = {
  ...base,
  batchId: CHANGE_BATCH_ID,
  mode: "changes",
  counts: { ...base.counts, staged: 0, changes: changeCounts },
  rows: 7,
  createdAt: "2026-12-10T10:00:00.000Z",
  expiresAt: "2026-12-17T10:00:00.000Z",
};

export const CHANGE_COMMITTED_BATCH: ImportBatch = {
  ...CHANGE_STAGED_BATCH,
  status: "committed",
  counts: {
    ...CHANGE_STAGED_BATCH.counts,
    changes: { ...changeCounts, saved: 4, skipped: 1, conflicts: 0 },
  },
  committedAt: "2026-12-10T10:05:00.000Z",
};

export const CHANGE_REVERTED_BATCH: ImportBatch = {
  ...CHANGE_COMMITTED_BATCH,
  status: "reverted",
  revert: { restored: 3, removed: 1, kept: 0 },
  revertedAt: "2026-12-10T10:10:00.000Z",
};

export const CHANGE_EXPIRED_BATCH: ImportBatch = { ...CHANGE_STAGED_BATCH, status: "expired" };

const goalOnSaver: ChangeRow = {
  ref: "goal",
  kind: "savings_goal",
  action: "add",
  status: "ready",
  possibleDuplicate: false,
  requires: [],
  accountRefs: ["cash-isa"],
  title: "Cash ISA",
  fields: [{ name: "targetAmount", before: null, after: 9000, format: "money" }],
};
const budgetLine = (ref: string, title: string, amount: number, isIncome = false): ChangeRow => ({
  ref,
  kind: "budget_entry",
  action: "add",
  status: "ready",
  possibleDuplicate: false,
  requires: [],
  accountRefs: [],
  title,
  fields: [
    { name: "name", before: null, after: title, format: "text" },
    { name: "amount", before: null, after: amount, format: "money" },
    { name: "frequency", before: null, after: "monthly", format: "text" },
    { name: "isIncome", before: null, after: isIncome, format: "text" },
  ],
});
const LIVING: ReadonlyArray<readonly [ref: string, title: string, amount: number]> = [
  ["food", "Groceries", 340],
  ["energy", "Energy", 145],
  ["car", "Car", 210],
  ["phone", "Phone and broadband", 60],
];
const joinedAccount = (ref: string, name: string, type: string): PreviewAccount => ({
  ref,
  name,
  type,
  mappedAccountId: null,
  suggestedAccountId: null,
  details: {},
});

/** Accounts, balances and other records in one import, over the figures set-up saved. */
export const JOINED_PREVIEW: ImportPreview = {
  batchId: BATCH_ID,
  status: "staged",
  expiresAt: "2026-11-20T10:00:00.000Z",
  version: 4,
  mode: "import",
  parts: ["accounts", "changes"],
  // By hand: set-up has 5,000 - 1,200 = 3,800. The file has 1,420 + 6,250 + 3,000 - 1,140 = 9,530.
  netWorth: { now: 3800, after: 9530 },
  matches: [
    {
      id: "cash",
      area: "accounts",
      name: "Cash and emergency savings",
      value: 5000,
      rows: [
        { part: "accounts", ref: "easy", name: "Easy access saver", value: 6250 },
        { part: "accounts", ref: "cash-isa", name: "Cash ISA", value: 3000 },
      ],
      choices: ["file", "saved", "both"],
      suggested: "file",
      choice: "file",
      deletes: "account",
      version: "v-cash",
    },
    {
      id: "debts",
      area: "accounts",
      name: "Cards and loans",
      value: -1200,
      rows: [{ part: "accounts", ref: "card", name: "Credit card", value: -1140 }],
      choices: ["file", "saved", "both"],
      suggested: "file",
      choice: "file",
      deletes: "account",
      version: "v-debts",
    },
    {
      id: "housing",
      area: "budget",
      name: "Rent Payment",
      value: 850,
      rows: [{ part: "changes", ref: "rent", name: "Rent", value: 850 }],
      choices: ["file", "saved", "both"],
      suggested: "saved",
      choice: "saved",
      deletes: null,
      version: "v-housing",
    },
    {
      id: "living",
      area: "budget",
      name: "General living and outgoings",
      value: 900,
      rows: LIVING.map(([ref, name, value]) => ({ part: "changes", ref, name, value })),
      choices: ["file", "saved", "both"],
      suggested: "file",
      choice: "file",
      deletes: "budget_entry",
      version: "v-living",
    },
  ],
  accounts: [
    joinedAccount("current", "Current account", "Current"),
    joinedAccount("easy", "Easy access saver", "Saving"),
    joinedAccount("cash-isa", "Cash ISA", "Saving"),
    joinedAccount("card", "Credit card", "Credit Card"),
  ],
  rows: [
    row({ ref: "current", month: "2026-10", value: 1420 }),
    row({ ref: "easy", month: "2026-09", value: 6000 }),
    row({ ref: "easy", month: "2026-10", value: 6250 }),
    row({ ref: "cash-isa", month: "2026-10", value: 3000 }),
    row({ ref: "card", month: "2026-10", value: -1140 }),
  ],
  changes: [
    budgetLine("rent", "Rent", 850),
    ...LIVING.map(([ref, title, amount]) => budgetLine(ref, title, amount)),
    goalOnSaver,
  ],
  totals: { new: 5, overwrite: 0, unchanged: 0, needsTick: 0, errors: 0 },
};

/** `preview` as the backend answers it for these choices. */
export const joinedPreviewFor = (preview: ImportPreview, ask: PreviewAsk): ImportPreview => ({
  ...previewFor(preview, ask.accountMap),
  matches: (preview.matches ?? []).map((match) => ({
    ...match,
    choice: ask.matches?.[match.id] ?? "both",
  })),
});

export const JOINED_BATCH: ImportBatch = {
  ...base,
  mode: "import",
  parts: ["accounts", "changes"],
  rows: 15,
  counts: {
    ...base.counts,
    staged: 5,
    changes: { add: 6, edit: 0, delete: 0, saved: null, skipped: null, conflicts: null },
  },
};

export const JOINED_COMMITTED_BATCH: ImportBatch = {
  ...JOINED_BATCH,
  status: "committed",
  committedAt: "2026-11-13T10:05:00.000Z",
  counts: {
    staged: 5,
    accounts: 4,
    new: 5,
    overwrite: 0,
    unchanged: 0,
    skipped: 0,
    errors: 0,
    changes: { add: 6, edit: 0, delete: 0, saved: 5, skipped: 1, conflicts: 0 },
  },
};
