import { FREQUENCY_OPTIONS as BUDGET_FREQUENCY_OPTIONS, categoryLabel } from "@flump/copy/budget";
import { PAY_FREQUENCY_OPTIONS } from "@flump/copy/pay";
/**
 * The Imports screens' words (E12 Imports PR 2b), restated from web's `importCopy.ts` so the phone
 * and the website say the same. Web's `importCopyParity.test.ts` runs both sides over the same
 * inputs and fails when a word, a label or a sentence differs. The names are web's own, so the
 * test reads as a list of pairs. Words only the phone needs are at the foot, under "Mobile only".
 *
 * Copy guide rules: plain en-GB, sentence case, no exclamation marks, em dashes or ampersands.
 * Facts and estimates, never advice: what a save will do, never whether to save.
 */
import { TYPE_LABEL } from "@flump/copy/accounts";
import {
  categoryShortLabel,
  FREQUENCY_OPTIONS as TAX_FREQUENCY_OPTIONS,
  SOURCE_LABEL,
  TYPE_OPTIONS,
} from "@flump/copy/selfAssessment";
import {
  ACCOUNT_SUBTYPE_LABEL,
  MORTGAGE_REPAYMENT_OPTIONS,
  OWNERSHIP_OPTIONS,
  STUDENT_LOAN_PLAN_OPTIONS,
} from "@flump/finance-engine/account-form";
import { formatImportDate } from "@flump/finance-engine/imports";
import type {
  ChangeAction,
  ChangePlan,
  ChangeRow,
  CommitPlan,
  ImportStatus,
  PreviewRow,
} from "@flump/finance-engine/imports";
import { PLAN_TO_AGE_LABEL } from "@flump/finance-engine/retirement";
import { formatMonthYear } from "@flump/format";

const MONTH_KEY = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** Web's `formatMonth`: "October 2026"; text that is not a month is returned as it is. */
export const formatMonth = (month: string): string =>
  MONTH_KEY.test(month) ? formatMonthYear(`${month}-01`, { month: "long" }) : month;

const formatCount = (n: number) => new Intl.NumberFormat("en-GB").format(n);

const plural = (n: number, one: string, other: string) =>
  `${formatCount(n)} ${n === 1 ? one : other}`;

const balancesLabel = (n: number) => plural(n, "monthly balance", "monthly balances");
const accountsLabel = (n: number) => plural(n, "account", "accounts");

export const STATUS_LABEL: Record<ImportStatus, string> = {
  staged: "Ready to review",
  committed: "Saved",
  reverted: "Undone",
  expired: "Expired",
};

export const STATUS_TONE: Record<ImportStatus, "info" | "positive" | "neutral" | "warning"> = {
  staged: "info",
  committed: "positive",
  reverted: "neutral",
  expired: "warning",
};

export function reviewDescription(
  balances: number,
  accounts: number,
  range: { from: string; to: string } | null,
): string {
  const span = range
    ? range.from === range.to
      ? `, ${formatMonth(range.from)}`
      : `, ${formatMonth(range.from)} to ${formatMonth(range.to)}`
    : "";
  return `${balancesLabel(balances)} for ${accountsLabel(accounts)}${span}. Nothing is saved until you confirm.`;
}

export const expiryLine = (days: number) =>
  days <= 0
    ? "This import expires today."
    : `This import expires in ${plural(days, "day", "days")}.`;

export const NEW_ACCOUNT_OPTION = "Create a new account";

export const MAPPING_HELP =
  "Choose where each account in the import goes. New accounts are created when you confirm.";

/** Where an existing value came from, for the replace tick. */
function sourceLabel(source: string | null | undefined): string {
  switch (source) {
    case "manual":
    case "onboarding":
      return "the value you entered";
    case "connected":
      return "the value from your bank";
    case "agent":
      return "the value from an earlier import";
    default:
      return "the saved value";
  }
}

/** The tick label on a flagged row. `prior` is already formatted. */
export function replaceLabel(row: PreviewRow, prior: string | null): string {
  if (row.prior == null || prior === null) {
    return "Record this value instead of this month's bank balance";
  }
  return `Replace ${sourceLabel(row.priorSource)} (${prior})`;
}

export function rowStatusLabel(row: PreviewRow): string {
  if (row.status === "unchanged") {
    return "No change";
  }
  if (row.status === "new") {
    return "New";
  }
  return "Replaces";
}

export function planSentence(plan: CommitPlan): string {
  const parts = [
    `${plural(plan.new, "new balance", "new balances")}`,
    `${formatCount(plan.overwrite)} replaced`,
    `${formatCount(plan.unchanged)} unchanged`,
  ];
  if (plan.kept > 0) {
    parts.push(`${formatCount(plan.kept)} skipped`);
  }
  return `${parts.join(", ")}.`;
}

export const FLAGGED_HELP =
  "These rows would replace a value already saved in Flump, or this month's balance from your bank. They are skipped unless you tick them.";

export const commitButtonLabel = (n: number) =>
  n === 0 ? "Nothing to save" : `Save ${balancesLabel(n)}`;

export const COMMIT_ERROR =
  "The import could not be saved. Nothing has changed. Try again in a moment.";
export const IMPORT_ARRIVED =
  "More of this import has arrived. Check the new rows and figures before you save.";
export const IMPORT_CHANGED =
  "More of this import arrived after you opened it, so nothing was saved. Check the new rows and figures, then save again.";
export const IMPORT_STILL_ARRIVING =
  "This import is still arriving, so nothing was saved. Try again in a few minutes.";
/** The import adds a mortgage while the Mortgage area is off for the person. */
export const COMMIT_MORTGAGE_CLOSED =
  "This import adds a mortgage, and mortgages are not open to you in Flump yet. Nothing has changed. To save the rest, match it to a mortgage you already have here.";
export const PREVIEW_ERROR =
  "The changes could not be loaded for this choice of accounts. Choose the account again, or open this import again.";
export const REVERT_ERROR =
  "The import could not be undone. Nothing has changed. Try again in a moment.";

export const UNDO_CONFIRM =
  "Balances this import replaced go back to what they were before, and balances it added are removed. Any that have changed since stay as they are, and new accounts it created are removed if nothing else uses them.";

export const invalidRowsLine = (n: number) =>
  `${formatCount(n)} ${n === 1 ? "row in the import" : "rows in the import"} cannot be saved and will be left out: a future month, a month after an account closed, or one that comes from your bank.`;

const orZero = (v: number | null | undefined) => v ?? 0;

export function savedSentence(counts: {
  new?: number | null;
  overwrite?: number | null;
  unchanged?: number | null;
  skipped?: number | null;
}): string {
  const parts = [
    `${plural(orZero(counts.new), "new balance", "new balances")} saved`,
    `${formatCount(orZero(counts.overwrite))} replaced`,
    `${formatCount(orZero(counts.unchanged))} unchanged`,
  ];
  if (orZero(counts.skipped) > 0) {
    parts.push(`${formatCount(orZero(counts.skipped))} skipped`);
  }
  return `${parts.join(", ")}.`;
}

export function undoneSentence(r: { restored: number; removed: number; kept: number }): string {
  const parts = [`${formatCount(r.restored)} restored`, `${formatCount(r.removed)} removed`];
  if (r.kept > 0) {
    parts.push(`${formatCount(r.kept)} left as they are now`);
  }
  return `Import undone: ${parts.join(", ")}.`;
}

export const EXPIRED_TITLE = "This import has expired";
export const EXPIRED_BODY =
  "Imports wait 7 days for review and are then cleared. Nothing from this one was saved. Ask your assistant to prepare it again if you still want it.";

export const LIST_DESCRIPTION =
  "Balances and other changes prepared for you to review, for example by an AI assistant. Nothing is saved until you review the changes and save them. Anything you do not save is cleared after 7 days.";
export const LIST_EMPTY_TITLE = "No imports yet";
export const LIST_EMPTY_BODY =
  "When an AI assistant you have connected prepares an import or proposes changes, they appear here for you to review.";

/** Web's `formatDate`: the UK calendar date of the moment, "20 Dec 2026". */
export const formatDate = formatImportDate;

// --- Change sets ---

const changesLabel = (n: number) => plural(n, "change", "changes");

/** The section heading for each kind of record a change set can change. */
const KIND_LABEL = new Map([
  ["work_log", "Work log"],
  ["tax_record", "Self Assessment records"],
  ["budget_entry", "Budget"],
  ["invoice", "Draft invoices"],
  ["invoicing_settings", "Invoicing settings"],
  ["account", "Accounts"],
  ["balance", "Month-end balances"],
  ["savings_goal", "Savings goals"],
  ["retirement_plan", "Retirement plan"],
  ["profile_finance", "Your details"],
  ["pay_hours_entry", "Hours you worked"],
  ["debt_payoff_goal", "Paid-off-by months"],
]);
export const kindLabel = (kind: string) => KIND_LABEL.get(kind) ?? "Other records";

/** What one record of each kind is called, for the delete warning. */
const KIND_NOUN = new Map([
  ["work_log", { one: "work log entry", other: "work log entries" }],
  ["tax_record", { one: "Self Assessment record", other: "Self Assessment records" }],
  ["budget_entry", { one: "budget entry", other: "budget entries" }],
  ["invoice", { one: "draft invoice", other: "draft invoices" }],
  ["account", { one: "account", other: "accounts" }],
  ["balance", { one: "month-end balance", other: "month-end balances" }],
  ["savings_goal", { one: "savings goal", other: "savings goals" }],
  ["pay_hours_entry", { one: "logged hours entry", other: "logged hours entries" }],
  ["debt_payoff_goal", { one: "paid-off-by month", other: "paid-off-by months" }],
]);
const RECORD_NOUN = { one: "record", other: "records" };

export const ACTION_HEADING: Record<ChangeAction, string> = {
  add: "Add",
  edit: "Edit",
  delete: "Delete",
};

/** Read before each change's title by assistive technology, so the tick box names the action. */
const ACTION_PREFIX: Record<ChangeAction, string> = {
  add: "Add:",
  edit: "Edit:",
  delete: "Delete:",
};

/**
 * Field labels, matching the work log, Self Assessment record, budget entry, draft invoice and
 * invoicing settings forms.
 */
const FIELD_LABEL = new Map([
  ["date", "Date"],
  ["description", "Work description"],
  ["hoursWorked", "Hours worked"],
  ["hourlyRate", "Hourly rate"],
  ["clientName", "Client name"],
  ["incomeSource", "Income source"],
  ["notes", "Notes"],
  ["amount", "Amount"],
  ["name", "Name"],
  ["type", "Type"],
  ["source", "Income source"],
  ["category", "Category"],
  ["frequency", "How often"],
  ["endDate", "End date"],
  ["isIncome", "Income"],
  ["isEssential", "Essential spending"],
  ["ownership", "Ownership"],
  ["sharePercent", "Your share (%)"],
  ["linkKind", "Linked to"],
  ["clientEmail", "Client email"],
  ["clientAddress", "Client address"],
  ["issueDate", "Issue date"],
  ["dueDate", "Due date"],
  ["vatRatePct", "VAT rate (%)"],
  ["workLogEntries", "Work log entries"],
  ["lineCount", "Number of entries"],
  ["subtotal", "Subtotal"],
  ["vatAmount", "VAT"],
  ["total", "Total"],
  ["defaultHourlyRate", "Default hourly rate"],
  ["businessName", "Business name"],
  ["businessEmail", "Business email"],
  ["businessAddress", "Business address"],
  ["vatNumber", "VAT number"],
  ["invoicePrefix", "Invoice prefix"],
  ["nextInvoiceSequence", "Next invoice number"],
  ["defaultPaymentTermsDays", "Default payment terms (days)"],
  ["accountSubtype", "Kind"],
  ["childMoney", "A child's money"],
  ["interestRate", "Interest rate (%)"],
  ["monthlyContribution", "Monthly contribution"],
  ["creditLimit", "Credit limit"],
  ["promoZeroPercentUntil", "0% interest period ends"],
  ["studentLoanPlan", "Repayment plan"],
  ["termMonths", "Term left (months)"],
  ["fixedRateEndDate", "Fixed rate ends"],
  ["repaymentType", "How it is repaid"],
  ["balance", "Balance"],
  ["historyMonths", "Months of balance history"],
  ["goalCount", "Savings goals"],
  ["month", "Month"],
  ["value", "Month-end balance"],
  ["bankBalance", "Month-end balance (from your bank)"],
  ["targetAmount", "Target amount"],
  ["targetDate", "Target date"],
  ["retirementAge", "Retirement age"],
  ["planToAge", PLAN_TO_AGE_LABEL],
  ["targetFrom", "How the target is set"],
  ["targetYearlyAmount", "Your yearly target: spending after tax (today's prices)"],
  ["statePensionAge", "State Pension age"],
  ["statePensionAnnualForecastGbp", "State Pension forecast (pounds a year)"],
  ["statePensionQualifyingYears", "National Insurance qualifying years"],
  ["growthLower", "Lower case growth (% a year)"],
  ["growthMiddle", "Middle case growth (% a year)"],
  ["growthHigher", "Higher case growth (% a year)"],
  ["inflationRate", "Inflation (% a year)"],
  ["targetStoppingLines", "Budget lines that stop in retirement"],
  ["targetChangingLines", "Budget lines with their own amount in retirement"],
  ["excludedAccounts", "Accounts that do not count towards retirement"],
  ["birthYear", "Year of birth"],
  ["employmentType", "Employment type"],
  ["annualSalary", "Yearly salary before tax"],
  ["payFrequency", "How often you are paid"],
  ["paidTwiceAMonth", "Paid twice a month"],
  ["payBasis", "Your pay is set by"],
  ["usualHoursAWeek", "Usual hours a week"],
  ["payDayAmount", "Pay each pay day, before tax"],
  ["monthlyTakeHome", "Monthly take-home pay"],
  ["secondIncomeMonthly", "Other income each month"],
  ["hasRentalIncome", "Has rental income"],
  ["rentalIncomeMonthly", "Rental income each month"],
  ["pensionPercent", "Your pension contribution (% of salary)"],
  ["pensionEmployerPercent", "Employer contribution (% of salary)"],
  ["isSalarySacrifice", "Paid by salary sacrifice"],
  ["isSalarySacrificeEmployerNi", "Employer adds its National Insurance"],
  ["taxRegion", "Where do you pay tax?"],
  ["studentLoanPlans", "Student loan plan"],
  ["housingStatus", "Your housing"],
  ["monthlyHousingCost", "Housing cost each month"],
  ["hasMortgage", "Has a mortgage"],
  ["propertyOwnershipShare", "Your share of the property (%)"],
  ["monthlyOtherOutgoings", "Other monthly spending (bills, food, travel, subscriptions)"],
  // Logged hours, as the Pay screen's hours log says.
  ["periodStart", "First day"],
  ["periodEnd", "Last day"],
  ["hours", "Hours worked"],
]);

/** A field whose label depends on the kind of record. */
const KIND_FIELD_LABEL = new Map([
  ["account", new Map([["type", "Account type"]])],
  ["profile_finance", new Map([["hourlyRate", "Hourly rate before tax"]])],
  ["debt_payoff_goal", new Map([["targetDate", "Paid off by"]])],
]);

const fieldLabel = (name: string) => FIELD_LABEL.get(name) ?? name;

/** A field's label in one kind's review: the kind's own label, else the shared one. */
export const reviewFieldLabel = (kind: string, name: string) =>
  KIND_FIELD_LABEL.get(kind)?.get(name) ?? fieldLabel(name);

const fromOptions = (options: ReadonlyArray<{ value: string; label: string }>) => {
  const labels = new Map(options.map((o) => [o.value, o.label]));
  return (value: string) => labels.get(value);
};
const fromRecord = (record: Readonly<Record<string, string>>) => {
  const labels = new Map(Object.entries(record));
  return (value: string) => labels.get(value);
};

/** Web's profile choices (Settings and onboarding), named as the review names them. */
const TAX_REGION_OPTIONS = [
  { value: "", label: "Not set (England, Wales and Northern Ireland rates assumed)" },
  { value: "ENGLAND", label: "England" },
  { value: "WALES", label: "Wales" },
  { value: "SCOTLAND", label: "Scotland" },
  { value: "NORTHERN_IRELAND", label: "Northern Ireland" },
] as const;
const STUDENT_LOAN_OPTIONS = [
  { value: "NONE", label: "None" },
  { value: "PLAN_1", label: "Plan 1" },
  { value: "PLAN_2", label: "Plan 2" },
  { value: "PLAN_4", label: "Plan 4 (Scotland)" },
  { value: "PLAN_5", label: "Plan 5" },
  { value: "POSTGRAD", label: "Postgraduate loan" },
] as const;
const EMPLOYMENT_TYPE_OPTIONS = [
  { value: "", label: "Not set" },
  { value: "employed", label: "Employed" },
  { value: "self-employed", label: "Self-employed" },
  { value: "other", label: "Other" },
] as const;
const HOUSING_STATUS_OPTIONS = [
  { value: "renting", label: "Renting" },
  { value: "mortgage", label: "Paying a mortgage" },
  { value: "own_outright", label: "Own with no mortgage" },
  { value: "living_with_family", label: "Living with family or friends" },
] as const;
const PAY_BASIS_ITEMS = [
  { value: "salary", label: "Yearly salary" },
  { value: "hourly", label: "Hourly rate" },
] as const;
const ENTRY_OWNERSHIP_OPTIONS = [
  { value: "sole", label: "Sole (yours only)" },
  { value: "joint", label: "Joint" },
] as const;
const LINK_KIND_LABEL = {
  take_home: "Your take-home pay",
  housing: "Your housing details",
  savings: "An account's monthly saving",
  debt: "An account's monthly payment",
} as const satisfies Readonly<Record<string, string>>;

/** Student loan plans as the review sends them (PLAN_1,POSTGRAD, or NONE), named as Settings does. */
const studentLoanPlansLabel = (value: string) => {
  const label = fromOptions(STUDENT_LOAN_OPTIONS);
  const names = value.split(",").map((plan) => label(plan));
  return names.every((name) => name !== undefined) ? names.join(", ") : undefined;
};

/** Each kind's choice fields, named as the record's form names its options. */
const VALUE_LABEL = new Map<string, ReadonlyMap<string, (value: string) => string | undefined>>([
  [
    "tax_record",
    new Map([
      ["type", fromOptions(TYPE_OPTIONS)],
      ["source", fromRecord(SOURCE_LABEL)],
      ["frequency", fromOptions(TAX_FREQUENCY_OPTIONS)],
      ["category", (id: string) => categoryShortLabel({ id, name: id })],
    ]),
  ],
  [
    "budget_entry",
    new Map([
      ["category", categoryLabel],
      ["frequency", fromOptions(BUDGET_FREQUENCY_OPTIONS)],
      ["ownership", fromOptions(ENTRY_OWNERSHIP_OPTIONS)],
      ["linkKind", fromRecord(LINK_KIND_LABEL)],
    ]),
  ],
  [
    "account",
    new Map([
      ["type", fromRecord(TYPE_LABEL)],
      ["accountSubtype", fromRecord(ACCOUNT_SUBTYPE_LABEL)],
      ["studentLoanPlan", fromOptions(STUDENT_LOAN_PLAN_OPTIONS)],
      ["repaymentType", fromOptions(MORTGAGE_REPAYMENT_OPTIONS)],
      ["ownership", fromOptions(OWNERSHIP_OPTIONS)],
    ]),
  ],
  [
    "retirement_plan",
    new Map([["targetFrom", fromRecord({ typed: "Typed figure", budget: "From budget lines" })]]),
  ],
  [
    "profile_finance",
    new Map([
      ["employmentType", fromOptions(EMPLOYMENT_TYPE_OPTIONS)],
      ["payFrequency", fromOptions(PAY_FREQUENCY_OPTIONS)],
      ["payBasis", fromOptions(PAY_BASIS_ITEMS)],
      ["taxRegion", fromOptions(TAX_REGION_OPTIONS)],
      ["studentLoanPlans", studentLoanPlansLabel],
      ["housingStatus", fromOptions(HOUSING_STATUS_OPTIONS)],
    ]),
  ],
]);

/** Rows whose empty value means an empty list, so the page says "None" rather than "Not set". */
const EMPTY_LIST_FIELDS = new Map([
  ["retirement_plan", new Set(["targetStoppingLines", "targetChangingLines", "excludedAccounts"])],
]);

/** The copy for an empty value in one kind's review. */
export const emptyValueLabel = (kind: string, field: string) =>
  EMPTY_LIST_FIELDS.get(kind)?.has(field) ? NONE : NOT_SET;

/**
 * The form's name for a stored choice (`take_home`, `self-employed`, a category id), or undefined
 * for a value that is not a choice, which the review formats as it is.
 */
export function reviewValueLabel(kind: string, field: string, value: unknown): string | undefined {
  return typeof value === "string" ? VALUE_LABEL.get(kind)?.get(field)?.(value) : undefined;
}

export const NOW_COLUMN = "Now";
export const AFTER_COLUMN = "After";
export const VALUE_COLUMN = "Value";
const NOT_SET = "Not set";
const NONE = "None";
export const UNTITLED = "Untitled entry";

const DUPLICATE_MATCH = new Map([
  ["work_log", "An entry with the same date, hours, rate and description is already in Flump."],
  [
    "tax_record",
    "A record with the same date, type, category, amount and name is already in Flump.",
  ],
  ["budget_entry", "An entry with the same name in the same category is already in your budget."],
  ["invoice", "A draft invoice for the same client with the same issue date is already in Flump."],
  ["savings_goal", "A goal with the same target amount and date is already on this account."],
  ["pay_hours_entry", "Hours for the same dates are already in your hours log."],
  ["debt_payoff_goal", "This debt already has the same paid-off-by month."],
]);

/** The note on an add that matches a record the user already has, by what each kind compares. */
export const duplicateNote = (kind: string) =>
  `${DUPLICATE_MATCH.get(kind) ?? "A matching record is already in Flump."} This one is not ticked, so it is skipped unless you tick it.`;

/** The note on a change whose figures use other changes in the list (`requires`). */
export const requiresNote = (kind: string) =>
  kind === "invoice"
    ? "These totals use a work log change in this list, so this draft is saved only with that change."
    : "This change uses another change in this list, so it is saved only with that change.";

/** The note on a change that other changes in the list use (their `requires`). */
export const usedByNote = (kinds: ReadonlyArray<string>) =>
  kinds.includes("invoice")
    ? "A draft invoice in this list uses this change, so unticking it also unticks the draft."
    : "Another change in this list uses this change, so unticking it also unticks that change.";

/**
 * After a commit refused because a ticked draft needed a change that was not ticked
 * (`requires_change`): the drafts are no longer ticked, and the page says so.
 */
function requiresChangeLine(n: number, kinds: ReadonlyArray<string>): string {
  const invoices = kinds.every((kind) => kind === "invoice");
  if (n === 1) {
    return invoices
      ? "A draft invoice could not be saved without the work log change it uses, so it is no longer ticked. Tick it again to save both."
      : "A change could not be saved without another change it uses, so it is no longer ticked. Tick it again to save both.";
  }
  return invoices
    ? `${formatCount(n)} draft invoices could not be saved without the work log changes they use, so they are no longer ticked. Tick them again to save them with those changes.`
    : `${formatCount(n)} changes could not be saved without other changes they use, so they are no longer ticked. Tick them again to save them with those changes.`;
}

const conflictNotice = (n: number) =>
  `Nothing was saved. ${n === 1 ? "1 entry has" : `${formatCount(n)} entries have`} changed since you opened this page and cannot be saved now. The rest are ready to save again.`;

/** The notice after a refused commit: what changed since the page opened, and what was unticked. */
export function refusedCommitNotice(changed: number, unticked: ReadonlyArray<string>): string {
  const lines = [
    changed > 0 ? conflictNotice(changed) : "Nothing was saved.",
    unticked.length > 0 ? requiresChangeLine(unticked.length, unticked) : null,
  ];
  return lines.filter((line) => line !== null).join(" ");
}

/** Why a conflict or blocked change cannot be saved, in plain words. */
export function changeReason(row: Pick<ChangeRow, "code" | "status"> & { kind?: string }): string {
  if (row.code === "locked" && row.kind === "invoice") {
    return "This invoice is no longer a draft, so it cannot be changed here.";
  }
  if (row.code === "locked" && row.kind === "invoicing_settings") {
    return "These invoice number settings would give a number an invoice already has.";
  }
  if (row.code === "locked" && row.kind === "savings_goal") {
    return "This account, or Flump overall, already has as many savings goals as it can hold.";
  }
  if (row.code === "locked" && row.kind === "pay_hours_entry") {
    return "These dates overlap hours already in your hours log.";
  }
  if (row.code === "locked" && row.kind === "debt_payoff_goal") {
    return "This debt already has a paid-off-by month, or Flump already has as many goals as it can hold.";
  }
  if (row.code === "retyped_in_set" && row.kind === "debt_payoff_goal") {
    return "Another change in this list makes this account a type that takes no paid-off-by month.";
  }
  if (row.code === "bank_connected" && row.kind === "balance") {
    return "This account is connected to your bank, so its balances cannot be deleted here.";
  }
  if (row.code === "bank_connected" && row.kind === "account" && row.status === "conflict") {
    return "This account is connected to your bank, which sets its type, so this change cannot be saved.";
  }
  if (row.code === "stale_target" && row.kind === "retirement_plan") {
    return "Your retirement plan has changed since the change was prepared, so this change cannot be saved.";
  }
  if (row.code === "stale_target" && row.kind === "profile_finance") {
    return "Your details have changed since the change was prepared, so this change cannot be saved.";
  }
  switch (row.code) {
    case "bank_connected":
      return "This account is connected to your bank, so it cannot be deleted here.";
    case "has_mortgage":
      return "A mortgage is linked to this property. Delete the mortgage first.";
    case "home_pair_type":
      return "A property or mortgage keeps its account type, so this change cannot be saved.";
    case "bank_month_locked":
      return "The balance for that month comes from your bank, so it cannot be changed here.";
    case "too_large_to_undo":
      return "This account has too many balances or linked records for a delete to be undone, so it cannot be deleted here.";
    case "account_not_countable":
      return "This change leaves out an account that never counts towards retirement, so it cannot be saved.";
    case "retyped_in_set":
      return "Another change in this list makes this account a type that takes no savings goals.";
    case "month_recorded":
      return "This month already has a balance. Edit that balance instead.";
    case "deleted_in_set":
      return "Another change in this list deletes the account this change is on.";
    case "stale_target":
      return "This entry has changed since the change was prepared, so it cannot be saved.";
    case "target_not_found":
      return "This entry is no longer in Flump, so it cannot be saved.";
    case "locked":
      return "This entry is on an invoice, so it cannot be changed here.";
    case "has_receipt":
      return "This record has a receipt attached, so it cannot be deleted here.";
    case "entry_linked":
      return "A work log entry on this invoice is now on another invoice, so this change cannot be saved.";
    case "no_change":
      return "This change matches what is already saved.";
    case "kind_not_available":
      return "Flump cannot save this kind of change yet.";
    default:
      return "This change cannot be saved.";
  }
}

export const CHANGED_BADGE = "Changed since you opened this page";

export const CHANGES_TITLE = "Review changes";

const KIND_PLACE = new Map([
  ["work_log", "your work log"],
  ["tax_record", "your Self Assessment records"],
  ["budget_entry", "your budget"],
  ["invoice", "your invoices"],
  ["invoicing_settings", "your invoicing settings"],
  ["account", "your accounts"],
  ["balance", "your balance history"],
  ["savings_goal", "your savings goals"],
  ["retirement_plan", "your retirement plan"],
  ["profile_finance", "your details"],
  ["pay_hours_entry", "your hours log"],
  ["debt_payoff_goal", "your debts"],
]);

export function changesDescription(n: number, kinds: ReadonlyArray<string>): string {
  const where = (kinds.length === 1 && KIND_PLACE.get(kinds[0] ?? "")) || "your records";
  return `${changesLabel(n)} prepared for ${where}. Nothing is saved until you confirm.`;
}

export const changesExpiryLine = (days: number) =>
  days <= 0
    ? "These changes expire today."
    : `These changes expire in ${plural(days, "day", "days")}.`;

export const invalidChangesLine = (n: number) =>
  `${n === 1 ? "1 change was" : `${formatCount(n)} changes were`} not valid and will not be saved.`;

export function changePlanSentence(plan: ChangePlan): string {
  const parts = [
    `${formatCount(plan.add)} to add`,
    `${formatCount(plan.edit)} to edit`,
    `${formatCount(plan.delete)} to delete`,
  ];
  if (plan.skipped > 0) {
    parts.push(`${formatCount(plan.skipped)} skipped`);
  }
  if (plan.unavailable > 0) {
    parts.push(`${formatCount(plan.unavailable)} cannot be saved`);
  }
  return `${parts.join(", ")}.`;
}

export const changesCommitLabel = (n: number) =>
  n === 0 ? "Nothing to save" : `Save ${changesLabel(n)}`;

export const CHANGES_COMMIT_ERROR =
  "The changes could not be saved, so your records are as they were. Try again in a moment.";
export const CHANGES_ARRIVED =
  "More changes arrived after you opened this page, so nothing was saved. Check them, then save again.";
/** Follows CHANGES_ARRIVED when a ticked draft lost its tick. */
export const DRAFTS_UNTICKED =
  "A draft you had ticked needs another change that is not ticked, so it is no longer ticked.";
export const CHANGES_STILL_ARRIVING =
  "These changes are still arriving, so nothing was saved. Try again in a few minutes.";
export const CHANGES_PREVIEW_ERROR =
  "The changes could not be checked again. Nothing was saved. Reload the page to see them.";
export const CHANGES_REVERT_ERROR =
  "The changes could not be undone, so your records are as they are now. Try again in a moment.";

export function deleteDialogTitle(n: number, kinds: ReadonlyArray<string>): string {
  const noun = kinds.length === 1 ? (KIND_NOUN.get(kinds[0] ?? "") ?? RECORD_NOUN) : RECORD_NOUN;
  return `Delete ${formatCount(n)} ${n === 1 ? noun.one : noun.other}?`;
}

export const deleteDialogLead = (n: number) =>
  `This deletes ${n === 1 ? "this entry" : "these entries"} from Flump:`;

export const DELETE_DIALOG_UNDO = "You can undo the whole change for 30 days after you save it.";

/** Added to the delete warning when it deletes an account. */
export const deleteDialogAccountsLine = (n: number) =>
  `Deleting ${n === 1 ? "an account also deletes its" : "accounts also deletes their"} balance history and savings goals. Undo brings them back.`;

export const andMore = (n: number) => `and ${formatCount(n)} more`;

export const DELETE_CONFIRM_LABEL = "Delete and save";

/** The note on a change to the business details (owner decision, 11 December 2026). */
export const BUSINESS_DETAILS_NOTE =
  "This changes the business details on every invoice. It starts unticked, so it is saved only if you tick it. You confirm a warning before it is saved.";

/** The staged text fields the payment details check reads, as a sentence names them. */
const PAYMENT_FIELD_PHRASE: ReadonlyMap<string, string> = new Map([
  ["businessName", "business name"],
  ["businessEmail", "business email"],
  ["businessAddress", "business address"],
  ["vatNumber", "VAT number"],
  ["notes", "invoice note"],
]);

/**
 * The note on staged business details or an invoice note that look like bank details, naming the
 * fields. Advice only: it never blocks a save.
 */
export function paymentDetailsNote(names: ReadonlyArray<string>): string {
  const phrases = names.map((name) => PAYMENT_FIELD_PHRASE.get(name) ?? fieldLabel(name));
  const list =
    phrases.length > 1
      ? `${phrases.slice(0, -1).join(", ")} and ${phrases.at(-1) ?? ""}`
      : (phrases[0] ?? "text");
  return phrases.length > 1
    ? `The ${list} look like they have bank details in them. Check any payment details carefully before you save.`
    : `The ${list} looks like it has bank details in it. Check any payment details carefully before you save.`;
}

export const BUSINESS_DIALOG_TITLE = "Change your business details?";

export const BUSINESS_DIALOG_LEAD =
  "An AI connection proposed new business details. Once saved, every invoice, including ones already issued or sent, prints the new business name, email, address or VAT number.";

export const BUSINESS_DIALOG_CHECK = "Check each value before you save:";

export const BUSINESS_TABLE_CAPTION = "Business details, now and after";

export const BUSINESS_CONFIRM_LABEL = "Change and save";

/** The business details warning's undo line: undo puts the details back, not printed copies. */
export const BUSINESS_DIALOG_UNDO =
  "You can undo this for 30 days. Undo cannot recall invoices already printed or sent.";

export const CHANGES_SAVED_TITLE = "Changes saved";
export const CHANGES_UNDONE_TITLE = "Changes undone";

export function changesSavedSentence(saved: number, skipped: number): string {
  const head = `${changesLabel(saved)} saved`;
  return skipped > 0 ? `${head}, ${formatCount(skipped)} skipped.` : `${head}.`;
}

export const undoUntilLine = (date: string) => `You can undo these changes until ${date}.`;
export const UNDO_EXPIRED_LINE = "Changes can be undone for 30 days after they are saved.";

export const CHANGES_UNDO_LABEL = "Undo changes";
export const CHANGES_UNDO_TITLE = "Undo these changes?";
export const CHANGES_UNDO_CONFIRM =
  "Entries these changes edited or deleted go back to how they were, and entries they added are deleted. Any that have changed since stay as they are. For business details, each detail you have changed since stays and the others go back.";

export function changesUndoneSentence(r: {
  restored: number;
  removed: number;
  kept: number;
}): string {
  const parts = [`${formatCount(r.restored)} restored`, `${formatCount(r.removed)} deleted`];
  if (r.kept > 0) {
    parts.push(`${formatCount(r.kept)} left as they are now`);
  }
  return `Changes undone: ${parts.join(", ")}.`;
}

export const CHANGES_EXPIRED_TITLE = "These changes have expired";
export const CHANGES_EXPIRED_BODY =
  "Changes wait 7 days for review and are then cleared. None of these were saved. Ask your assistant to prepare them again if you still want them.";

const changesToReview = (n: number) => `${changesLabel(n)} to review`;

// --- The words web's components say inline (its pages, not `importCopy.ts`) ---

/** Web's `ImportsListPage`: what each row says about its outcome. */
export function outcomeLine(batch: {
  status: ImportStatus;
  mode?: "import" | "changes";
  counts: {
    staged: number;
    new?: number | null;
    overwrite?: number | null;
    changes?: { add: number; edit: number; delete: number; saved?: number | null };
  };
}): string {
  const changes = batch.mode === "changes" ? batch.counts.changes : undefined;
  if (batch.status === "staged") {
    return changes
      ? changesToReview(changes.add + changes.edit + changes.delete)
      : `${balancesLabel(batch.counts.staged)} to review`;
  }
  const saved = changes
    ? (changes.saved ?? 0)
    : (batch.counts.new ?? 0) + (batch.counts.overwrite ?? 0);
  if (batch.status === "committed") {
    return `${saved} saved`;
  }
  if (batch.status === "reverted") {
    // The status beside it already says "Undone": this says how much had been saved.
    return changes ? changesLabel(saved) : balancesLabel(saved);
  }
  return "Cleared without saving";
}

/** Web's `ImportsListPage`: the title and the way into each row. */
export const LIST = {
  title: "Imports",
  review: "Review",
  view: "View",
  received: "Received",
} as const;

/** Web's `ImportReviewPage`: titles, the saved and undone lines and the figures' names. */
export const REVIEW = {
  title: "Review import",
  saved: "Import saved",
  undone: "Import undone",
  undo: "Undo import",
  undoTitle: "Undo this import?",
  cancel: "Cancel",
  savedOn: (date: string) => `Saved on ${date}.`,
  undoneOn: (date: string) => `Undone on ${date}.`,
  updating: "Updating changes…",
  saving: "Saving…",
  undoing: "Undoing…",
} as const;

/** Web's `AccountMappingPanel`. */
export const MAPPING = {
  heading: "Match accounts",
  matched: "Matched by name and type",
} as const;

/** Web's `ImportDiffTable`. */
export const DIFF = {
  heading: "Review changes",
  allChanges: "All changes",
  note: "Newest month first. Debts show as negative.",
  inTheImport: "In the import",
  savedNow: "Saved now",
  none: "None",
  willBeSaved: "Will be saved",
  skippedUnlessTicked: "Skipped unless ticked",
  inTheImportHint: (month: string, account: string, value: string) =>
    `${month}, ${account}: ${value} in the import`,
} as const;

// --- Mobile only ---
// Not on web, so the parity test lists them apart from the pairs above.

/** The words only the phone's screens need. */
export const PHONE = {
  loading: "Loading your imports",
  loadErrorHeading: "We could not load your imports",
  loadErrorBody: "Nothing has changed. Check your connection and try again.",
  reviewLoadErrorHeading: "We could not load this import",
  notFoundHeading: "This import was not found",
  notFoundBody: "It may have been cleared. Go back to your imports to see what is there.",
  backToImports: "Back to imports",
  tryAgain: "Try again",
  chooseAccount: "Choose an account",
  /** The tick box's name for a flagged balance: what it would do, then which balance. */
  flaggedTickName: (label: string, month: string, account: string) =>
    `${label}, ${month}, ${account}`,
  /** The tick box's name for a change: its action, then its title, as web reads it. */
  changeTickName: (action: ChangeAction, title: string) => `${ACTION_PREFIX[action]} ${title}`,
  listRowName: (status: string, date: string, outcome: string) =>
    `${status}, received ${date}, ${outcome}`,
  reviewButton: (date: string) => `Review import received ${date}`,
  viewButton: (date: string) => `View import received ${date}`,
  cancel: "Cancel",
  close: "Close",
  viewHistory: "View net worth history",
} as const;
