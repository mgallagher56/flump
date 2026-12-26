import { CHANGE_KINDS, CHANGE_VALIDATION_CODES } from "@flump/api-contract";
import type {
  ImportAccountDetails,
  PayHistoryEntryDto,
  SaveBusinessCostRequest,
  SaveBusinessPaymentRequest,
  StageChangesRequest,
} from "@flump/api-contract";
import type {
  BuildContextPackInput,
  FinancialPicture,
  FlumpAiContextPack,
  NetWorthBasis,
  ProfileFacts,
  RawAccount,
  TaxRecord,
} from "@flump/finance-engine";
import type { ScopeRequirement } from "./auth/scopes.js";
import type { VerifiedToken } from "./auth/token-verifier.js";
import type { McpDataAccess } from "./data-access.js";
import type { McpLogger } from "./logger.js";

/** One stored monthly value (`account_details`), as the ranged reads return it. */
export interface AccountSnapshotRow {
  accountId: string;
  year: number;
  /** 1 to 12. */
  month: number;
  value: number;
  /**
   * How the row got there: `onboarding`, `manual`, `connected`, `backfill` (the balance an account
   * was added with, or filled in from earlier records) or `agent` (a committed import).
   */
  source: string;
}

/** "YYYY-MM" bounds, inclusive. */
export interface MonthRange {
  from: string;
  to: string;
}

/** Per-account recorded-month coverage, computed by the provider without returning the values. */
export interface AccountCoverage {
  accountId: string;
  /** "YYYY-MM". */
  firstMonth: string;
  lastMonth: string;
  recordedMonths: number;
  /** Runs of months with no row between the first and last recorded month, inclusive bounds. */
  gaps: Array<MonthRange>;
  /** Distinct sources of the account's rows, sorted. */
  sources: Array<string>;
}

/** Tax-record fields sent to MCP. Receipt columns are never read (E20-N15, E17-N7). */
export type McpTaxRecord = Pick<
  TaxRecord,
  | "id"
  | "type"
  | "source"
  | "category"
  | "name"
  | "amount"
  | "frequency"
  | "date"
  | "endDate"
  | "accountId"
> & {
  notes?: string | null;
  /** ISO timestamp of the last change; list_tax_records turns it into the version an edit sends. */
  updatedAt?: string;
};

/**
 * One work log entry as the MCP reads it. Notes are never read; `description` and `clientName` are
 * the user's own text, which the tool returns sanitised and only when the user has turned on personal details.
 */
export interface McpWorkLogEntry {
  id: string;
  /** "YYYY-MM-DD". */
  date: string;
  description: string;
  /** The user's own text: returned sanitised, and only when they turned on personal details. */
  clientName: string | null;
  hoursWorked: number;
  hourlyRate: number;
  amount: number;
  /** True when the entry is on an invoice. */
  billed: boolean;
  /** ISO timestamp of the last change; the tool turns it into the version an edit sends back. */
  updatedAt: string;
}

/** The most work log entries one read returns (list_work_log). */
export const MAX_WORK_LOG_ROWS = 500;

/** A page of work log entries: at most `limit` of them, and how many the range holds in all. */
export interface McpWorkLogPage {
  entries: Array<McpWorkLogEntry>;
  total: number;
}

/**
 * One invoice as the MCP reads it. The client's email and address are never read; `clientName` is
 * the user's own text, which the tool returns sanitised and only when the user has turned on personal details.
 * Totals are as the invoices page shows them (a draft's worked out from its entries).
 */
export interface McpInvoice {
  id: string;
  invoiceNumber: string;
  /** True unless the number is the user's prefix and digits: it is then text the user typed. */
  ownNumber: boolean;
  status: "draft" | "issued" | "paid" | "void";
  clientName: string;
  /** "YYYY-MM-DD". */
  issueDate: string;
  dueDate: string;
  paidDate: string | null;
  lineCount: number;
  subtotal: number;
  vatRatePct: number | null;
  vatAmount: number;
  total: number;
  inSelfAssessment: boolean;
  /** The ids of the work log entries on the invoice, in the order it prints them. */
  workLogEntryIds: Array<string>;
  /** ISO timestamp of the last change; the tool turns it into the version an edit sends back. */
  updatedAt: string;
}

/** The most invoices one read returns (list_invoices). */
export const MAX_INVOICE_ROWS = 500;

/**
 * A page of invoices: at most `limit` of them, how many match in all, and when the user's
 * invoicing settings last changed (null when none are saved yet).
 */
export interface McpInvoicePage {
  invoices: Array<McpInvoice>;
  total: number;
  settingsUpdatedAt: string | null;
}

/**
 * One budget entry as the MCP reads it. Notes are never read; `name`
 * is the user's own text, which the tool returns sanitised, or a neutral label when anonymised.
 */
export interface McpBudgetEntry {
  id: string;
  category: string;
  name: string;
  /** The stored amount; a linked line stores 0 and reads its figure from the link. */
  amount: number;
  frequency: string;
  isIncome: boolean;
  isEssential: boolean;
  ownership: "sole" | "joint";
  sharePercent: number | null;
  linkKind: "take_home" | "housing" | "savings" | "debt" | null;
  linkAccountId: string | null;
  /** The first and last month it counts, "YYYY-MM"; null for no limit. */
  startMonth: string | null;
  endMonth: string | null;
  /** New amounts from later months on, earliest first. */
  amountChanges: Array<{ month: string; amount: number }>;
  /** The months a yearly line is paid in, 1 to 12; empty when not said. */
  dueMonths: Array<number>;
  /** The line happens once: set aside from `startMonth`, due in `endMonth`. */
  oneOff: boolean;
  /** The day of the month a cost leaves the account, 1 to 31; null when not said. */
  paymentDay: number | null;
  /** ISO timestamp of the last change; the tool turns it into the version an edit sends back. */
  updatedAt: string;
}

/** The most budget entries one read returns (list_budget_entries). */
export const MAX_BUDGET_ENTRY_ROWS = 500;

/** A page of budget entries: at most `limit` of them, and how many the user has in all. */
export interface McpBudgetEntryPage {
  entries: Array<McpBudgetEntry>;
  total: number;
}

/**
 * One month-end balance as the MCP reads it (`account_details`), for list_balances: the id and
 * version stage_changes needs to propose an edit or delete. Signed as stored (liabilities
 * negative).
 */
export interface McpBalance {
  id: string;
  accountId: string;
  year: number;
  month: number;
  value: number;
  source: string;
  /** ISO timestamp of the last change; the tool turns it into the version an edit sends back. */
  updatedAt: string;
}

/** The most month-end balances one read returns (list_balances). */
export const MAX_BALANCE_ROWS = 500;

/** A page of balances: at most `limit` of them, and how many the range holds in all. */
export interface McpBalancePage {
  balances: Array<McpBalance>;
  total: number;
}

/**
 * One savings goal as the MCP reads it (`account_goals`). `label` is the user's own text, which
 * the tool returns sanitised, and never to an anonymised token.
 */
export interface McpSavingsGoal {
  id: string;
  accountId: string;
  targetAmount: number | null;
  targetDate: string | null;
  label: string | null;
  updatedAt: string;
}

/** The most goals one read returns (list_savings_goals): the per-user cap. */
export const MAX_SAVINGS_GOAL_ROWS = 100;

/**
 * One stretch of the hours log for hourly pay (`pay_hours`): the days it covers and the hours
 * worked in them. Holds no text.
 */
export interface McpPayHoursEntry {
  id: string;
  /** "YYYY-MM-DD". */
  periodStart: string;
  periodEnd: string;
  hours: number;
  /** ISO timestamp of the last change; the tool turns it into the version an edit sends back. */
  updatedAt: string;
}

/** The most hours log stretches one read returns (list_hours_log). */
export const MAX_PAY_HOURS_ROWS = 500;

/**
 * A page of the hours log: at most `limit` stretches, how many the range holds in all, and the
 * logged hours average the profile holds (null with no log).
 */
export interface McpPayHoursPage {
  entries: Array<McpPayHoursEntry>;
  total: number;
  loggedHoursAWeek: number | null;
}

interface McpBusinessRecord {
  id: string;
  name: string;
  paidTo: string | null;
  original: { amount: number; currency: string; rate: number | null } | null;
  sharePercent: number | null;
  updatedAt: string;
}

export interface McpBusinessCost extends McpBusinessRecord {
  amount: number | null;
  frequency: SaveBusinessCostRequest["frequency"];
  status: SaveBusinessCostRequest["status"];
  dueDate: string | null;
}

export interface McpBusinessPayment extends McpBusinessRecord {
  costId: string | null;
  amount: number;
  paidOn: string;
  paidBy: SaveBusinessPaymentRequest["paidBy"];
  repaidOn: string | null;
  hasReceipt: boolean;
}

export const MAX_BUSINESS_PAYMENT_ROWS = 500;

export interface McpBusiness {
  name: string;
  costs: Array<McpBusinessCost>;
  payments: Array<McpBusinessPayment>;
  paymentTotal: number;
}

/**
 * One monthly check-in (`snapshot_checkins`): the month it covered, when it was finished (null
 * while started and not finished) and how many of the user's accounts have a month-end balance
 * for that month. Holds no text.
 */
export interface McpCheckIn {
  /** "YYYY-MM" (Europe/London). */
  month: string;
  completedAt: string | null;
  accountsWithBalance: number;
}

export type McpPayHistoryEntry = Pick<
  PayHistoryEntryDto,
  "startMonth" | "kind" | "amount" | "current"
>;

export interface McpYearPlanChoices {
  startMonth: number | null;
  moneyInOut: boolean;
}

/** The most check-ins one read returns (list_check_ins): ten years of months. */
export const MAX_CHECK_IN_ROWS = 120;

/**
 * The financial details on the user's profile that stage_changes can edit (`profile_finance`),
 * with the profile's version. Never a name, the email, the picture or any preference.
 */
export interface McpProfileDetails {
  birthYear: number | null;
  employmentType: string | null;
  annualSalary: number | null;
  /** monthly, four-weekly, fortnightly or weekly. */
  payFrequency: string;
  /** Pay arrives twice a month, 24 pay days a year (payFrequency is then monthly). */
  paidTwiceAMonth?: boolean;
  /** salary, or hourly (the salary is then worked out from the rate and usual hours). */
  payBasis: string;
  hourlyRate: number | null;
  usualHoursAWeek: number | null;
  /** The average hours a week from the hours log; hourly pay uses it over the usual hours. */
  loggedHoursAWeek?: number | null;
  /** Pay before tax and pension for one pay day, when typed that way; the salary is then worked out from it. */
  payDayAmount?: number | null;
  monthlyTakeHome: number | null;
  secondIncomeMonthly: number | null;
  hasRentalIncome: boolean;
  rentalIncomeMonthly: number | null;
  pensionPercent: number | null;
  pensionEmployerPercent: number | null;
  isSalarySacrifice: boolean | null;
  isSalarySacrificeEmployerNi: boolean;
  taxRegion: string | null;
  /** null: not answered; []: no student loan. */
  studentLoanPlans: Array<string> | null;
  /** renting, mortgage, own_outright or living_with_family; null when not answered. */
  housingStatus: string | null;
  monthlyHousingCost: number | null;
  hasMortgage: boolean;
  /** The share of a property the person owns, 1 to 100. */
  propertyOwnershipShare: number;
  monthlyOtherOutgoings: number | null;
  taxPotAccountId?: string | null;
  taxPotPaymentsOnAccount?: boolean;
  breathingRoomTargetMonths?: number | null;
  goalOrder?: Array<{ kind: "goal" | "debt"; id: string }>;
  /** ISO timestamp of the last change; the tool turns it into the version an edit sends back. */
  updatedAt: string;
}

/**
 * The retirement plan's details that stage_changes can edit (`retirement_plan`), or the default
 * plan when none is saved (`updatedAt` null). Rates are decimals (0.05 is 5%).
 */
export interface McpRetirementPlanDetails {
  retirementAge: number | null;
  planToAge: number | null;
  /** The typed yearly target, or null when none is typed. */
  targetYearlyGbp: number | null;
  /** True when the target comes from budget lines, not a typed figure. */
  targetFromBudget: boolean;
  /**
   * A budget line target's lines that are still saved, by budget entry id (the tool gives the
   * list_budget_entries id), with how each is counted in retirement; null for any other target.
   */
  targetBudgetLines: Array<McpRetirementBudgetLine> | null;
  /** The ids of the user's saved accounts the plan leaves out (the tool gives list_accounts ids). */
  excludedAccountIds: Array<string>;
  statePensionAge: number | null;
  statePensionAnnualForecastGbp: number | null;
  statePensionQualifyingYears: number | null;
  growthRates: { lower: number; middle: number; higher: number };
  inflationRate: number;
  spendingSteps?: Array<{ fromAge: number; yearlyAmount: number }>;
  finalSalaryPensions?: Array<{
    fromAge: number;
    yearlyAmount: number;
    risesWithPrices: boolean;
    paidFromSalary: boolean;
  }>;
  updatedAt: string | null;
}

/** One line of a budget line target. `changes` (a new monthly amount) is not set by the form. */
export interface McpRetirementBudgetLine {
  budgetEntryId: string;
  status: "continues" | "stops" | "changes";
  /** For `changes` only: the monthly amount in retirement. */
  monthlyAmount?: number;
}

/** What get_profile_and_plan reads: the profile is null when the user has no profile row yet. */
export interface McpEditableDetails {
  profile: McpProfileDetails | null;
  retirementPlan: McpRetirementPlanDetails;
}

/**
 * One user's saved rows for the context pack, plus the financial picture built from those same
 * rows by the engine's one assembler (`loadFinancialPicture`). The read tools report the
 * picture's figures and never rebuild it.
 */
export type McpFinancialData = BuildContextPackInput & {
  picture: FinancialPicture;
  /** The currency every amount is in. Absent from a host that knows only pounds. */
  currency?: string;
};

/**
 * Read-only access to ONE user's data. Every method takes the caller's user id from the verified
 * token and must only ever return that user's rows (the authz harness proves it on real Postgres).
 * The ranged methods filter in the database; they never load the whole history to filter here.
 */
export interface McpUserDataProvider {
  getUserFinancialData(
    userId: string,
    options?: { anonymizeInstitutions?: boolean },
  ): Promise<McpFinancialData>;
  /** The user's open accounts in stored (creation) order, without history rows. */
  getAccounts(userId: string): Promise<Array<RawAccount>>;
  /**
   * The accounts the user has closed, each with `closedOn`, for the tools that look back at past
   * months. No tool of today's figures reads them.
   */
  getClosedAccounts(userId: string): Promise<Array<RawAccount>>;
  /** The user's saved profile facts (salary, employment type, region, ownership share). */
  getProfileFacts(userId: string): Promise<ProfileFacts>;
  /** What the user's net worth counts (their saved choices; the default when none are saved). */
  getNetWorthBasis(userId: string): Promise<NetWorthBasis>;
  /**
   * Monthly rows in `range` (inclusive), plus, for each account, its latest row before
   * `range.from` so a value can be carried forward into the range, plus the first row after
   * `range.to` of an account held before it was added (`heldBefore`) with none by then, because
   * the months before that row count its value. `accountIds` narrows to those
   * of the user's accounts; ids the user does not own match nothing.
   */
  getAccountSnapshots(
    userId: string,
    range: MonthRange & { accountIds?: ReadonlyArray<string> },
  ): Promise<Array<AccountSnapshotRow>>;
  /** Coverage of every account that has at least one row. */
  getDataCoverage(userId: string): Promise<Array<AccountCoverage>>;
  /**
   * Tax records that can contribute to a month between `fromDate` and `toDate` ("YYYY-MM-DD",
   * inclusive): one-off and annual records dated in the range, and monthly records that start on
   * or before `toDate` and have not ended before `fromDate`.
   */
  getTaxRecords(
    userId: string,
    range: { fromDate: string; toDate: string },
  ): Promise<Array<McpTaxRecord>>;
  /**
   * Work log entries dated between `fromDate` and `toDate` ("YYYY-MM-DD", inclusive), oldest
   * first; `billed` narrows to entries on an invoice (true) or not on one (false). Returns at most
   * `limit` entries (never more than MAX_WORK_LOG_ROWS), with `total` counting every match.
   */
  getWorkLogEntries(
    userId: string,
    range: {
      fromDate: string;
      toDate: string;
      billed?: boolean;
      limit: number;
    },
  ): Promise<McpWorkLogPage>;
  /**
   * The user's budget entries in creation order. Returns at most `limit` entries (never more than
   * MAX_BUDGET_ENTRY_ROWS), with `total` counting every entry.
   */
  getBudgetEntries(userId: string, options: { limit: number }): Promise<McpBudgetEntryPage>;
  /**
   * The user's invoices, newest issue date first, optionally of one status. Returns at most
   * `limit` invoices (never more than MAX_INVOICE_ROWS), with `total` counting every match.
   */
  getInvoices(
    userId: string,
    options: { status?: McpInvoice["status"]; limit: number },
  ): Promise<McpInvoicePage>;
  /**
   * Month-end balances of the user's accounts for months between `fromMonth` and `toMonth`
   * ("YYYY-MM", inclusive), oldest first, then by account. `accountIds` narrows to those of the
   * user's accounts; ids the user does not own match nothing. Returns at most `limit` rows (never
   * more than MAX_BALANCE_ROWS), with `total` counting every match.
   */
  getBalances(
    userId: string,
    range: MonthRange & { accountIds?: ReadonlyArray<string>; limit: number },
  ): Promise<McpBalancePage>;
  /** The user's savings goals, oldest first (at most MAX_SAVINGS_GOAL_ROWS, the per-user cap). */
  getSavingsGoals(userId: string): Promise<Array<McpSavingsGoal>>;
  /**
   * Hours log stretches that share a day with `fromDate` to `toDate` ("YYYY-MM-DD", inclusive),
   * oldest first. Returns at most `limit` (never more than MAX_PAY_HOURS_ROWS), with `total`
   * counting every match.
   */
  getPayHours(
    userId: string,
    range: { fromDate: string; toDate: string; limit: number },
  ): Promise<McpPayHoursPage>;
  getBusiness(
    userId: string,
    options: { fromDate?: string; toDate?: string; limit: number },
  ): Promise<McpBusiness | null>;
  /** The user's monthly check-ins, newest month first, at most `limit` (MAX_CHECK_IN_ROWS). */
  getCheckIns(userId: string, options: { limit: number }): Promise<Array<McpCheckIn>>;
  getCheckInDay(userId: string): Promise<number | null>;
  getPayHistory(userId: string): Promise<ReadonlyArray<McpPayHistoryEntry>>;
  getYearPlanChoices(userId: string): Promise<McpYearPlanChoices>;
  /**
   * The profile's financial details and the retirement plan, as stage_changes edits them, each
   * with its version. Reads only the listed columns: never a name, the email or the picture.
   */
  getEditableDetails(userId: string): Promise<McpEditableDetails>;
}

/** One account row of a staged import. `ref` is the caller's own id; `name` is never echoed back. */
export interface McpImportAccount {
  ref: string;
  name: string;
  type: string;
  details?: ImportAccountDetails;
}

/** One month-end value of a staged import. */
export interface McpImportBalance {
  accountRef: string;
  /** "YYYY-MM". */
  month: string;
  value: number;
}

export interface McpStageImportInput {
  batchId?: string;
  idempotencyKey: string;
  more?: boolean;
  accounts: Array<McpImportAccount>;
  balances: Array<McpImportBalance>;
}

/** The kinds of record a change set can hold today, as the backend lists them. */
export const MCP_CHANGE_KINDS = CHANGE_KINDS;
export const MCP_CHANGE_ACTIONS = ["add", "edit", "delete"] as const;
/** Why the server refused one staged change. Each is a fixed code, never a value. */
export const MCP_CHANGE_VALIDATION_CODES = CHANGE_VALIDATION_CODES;

/**
 * One proposed change. `id` is the short id and `version` the version a list tool returned for
 * the record; `fields` is passed to the server as data and never echoed back.
 */
export interface McpStagedChange {
  ref: string;
  kind: (typeof MCP_CHANGE_KINDS)[number];
  action: (typeof MCP_CHANGE_ACTIONS)[number];
  id?: string;
  /** Null when the read tool said nothing is saved yet (invoicing settings, retirement plan). */
  version?: string | null;
  /** The kind's form fields, unchecked here: the server parses them with the kind's schema. */
  fields?: StageChangesRequest["changes"][number]["fields"];
}

export interface McpStageChangesInput {
  batchId?: string;
  idempotencyKey: string;
  more?: boolean;
  changes: Array<McpStagedChange>;
}

export const MCP_IMPORT_STATUSES = ["staged", "committed", "reverted", "expired"] as const;
export const MCP_IMPORT_VALIDATION_CODES = [
  "future_month",
  "too_early",
  "bad_month",
  "bad_value",
  "unknown_account_ref",
] as const;

/** An import batch as the staging tools see it: refs, row keys and counts, never names or values. */
export interface McpImportBatch {
  batchId: string;
  status: (typeof MCP_IMPORT_STATUSES)[number];
  /** "changes" for a batch of changes alone, else "import", which may hold changes too. */
  mode: "import" | "changes";
  /** Where the user reviews and commits the batch in Flump. */
  reviewUrl: string;
  /** Rows in the batch (accounts plus balances, across chunks). */
  rows: number;
  stillArriving: boolean;
  /** The user discarded the batch in Flump; its status is then `expired`. */
  discarded: boolean;
  counts: {
    staged: number;
    new: number | null;
    overwrite: number | null;
    unchanged: number | null;
    skipped: number | null;
    errors: number;
    /** Change sets: proposed adds, edits and deletes, then what the user saved, skipped or hit. */
    changes: {
      add: number;
      edit: number;
      delete: number;
      saved: number | null;
      skipped: number | null;
      conflicts: number | null;
    };
  };
  validationErrors: Array<{
    ref: string;
    month?: string;
    code: (typeof MCP_IMPORT_VALIDATION_CODES)[number];
  }>;
  /** Change sets: refused rows by ref, code and a schema key path (never a value). */
  changeErrors: Array<{
    ref: string;
    code: (typeof MCP_CHANGE_VALIDATION_CODES)[number];
    field?: string;
  }>;
  createdAt: string;
  expiresAt: string;
  committedAt: string | null;
  revertedAt: string | null;
}

/**
 * Staging access for ONE user (E17 re-plan PR D). Deliberately has no commit, revert or delete:
 * committing needs a web session. Implementations take the verified token so they can enforce
 * `write:stage` themselves (server-side), not only trust the tool's own check. Throw
 * `FlumpToolError` for an expected refusal (cap, conflict, rate limit, not found).
 */
export interface McpImportProvider {
  stageImport(token: VerifiedToken, input: McpStageImportInput): Promise<McpImportBatch>;
  /** Stages proposed adds, edits and deletes for the user to review; it never applies them. */
  stageChanges(token: VerifiedToken, input: McpStageChangesInput): Promise<McpImportBatch>;
  getImportStatus(token: VerifiedToken, batchId: string): Promise<McpImportBatch>;
}

/**
 * One tool call, for audit (E17-N17). Never carries arguments or results (E17-N8): only an
 * optional keyed fingerprint of the arguments, made by the context's `fingerprintArgs`.
 */
export interface McpAuditEvent {
  /**
   * The tool name, or for a prompt or resource read a fixed identifier such as `prompt_get_...`
   * or `resource_read_...` (always matches `/^[a-z][a-z0-9_]{0,63}$/`, never user data).
   */
  tool: string;
  outcome: "ok" | "error" | "denied";
  errorCode?: string;
  durationMs: number;
  /** UTF-8 bytes of the text sent back to the client. */
  responseBytes: number;
  /** The scopes the call needed that the token held. */
  scopesUsed: Array<string>;
  /** HMAC of the validated arguments, or absent when no fingerprint function or key is set. */
  argsFingerprint?: string;
}

export interface McpServerContext {
  /** The verified token, with `anonymizeInstitutions` set from the user's AI data access. */
  token: VerifiedToken;
  dataProvider: McpUserDataProvider;
  /** The currency every amount of the user is in. Absent: pounds. */
  currency?: string;
  /**
   * What the user lets AI read, for tools that null figures from a set that is off. Absent only in
   * unit tests that call a handler directly: read it through `dataSetOn`, which then answers off.
   */
  dataAccess?: McpDataAccess;
  /** Staging access (PR D). Absent on transports that cannot stage, such as stdio. */
  imports?: McpImportProvider;
  contextPack?: FlumpAiContextPack;
  /** Scope hook used by `defineFlumpTool`. Falls back to the token's scopes when absent. */
  authorize?: (requirement: ScopeRequirement) => boolean;
  /**
   * Keyed fingerprint of a call's validated arguments for the audit row (the key stays in the
   * host). Return null when no key is configured. Failures are swallowed.
   */
  fingerprintArgs?: (args: unknown) => string | null;
  /** Optional audit sink; failures are swallowed. */
  audit?: (event: McpAuditEvent) => void | Promise<void>;
  /** Where tool failures are logged (L6). Default: stderr. */
  logger?: McpLogger;
  /**
   * The tool filter for this caller: the user's data sets and the host's own filter
   * (CreateMcpServerOptions.isToolAvailable) combined. stage_changes
   * refuses a kind whose read tool it hides. Absent: every tool is available.
   */
  isToolAvailable?: (toolName: string) => boolean;
  /** Whether Flump's UK rules apply to the user (CreateMcpServerOptions.ukRules). Absent: they do. */
  ukRules?: boolean;
}
