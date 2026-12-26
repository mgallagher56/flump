import { z } from "zod";
import { IsoDateTime, ResponseMoney, Uuid } from "../primitives.js";
import { RatePeriod } from "./accounts.js";
import { AskQuestionId, AskSavedAnswer } from "./ask.js";
import { EntitlementPlan, EntitlementSource, EntitlementStatus, PlanPeople } from "./billing.js";
import { SavedGoalOrder } from "./goal-order.js";
import { PlanChange } from "./plans.js";
import {
  RetirementFinalSalaryPensionSchema,
  RetirementGrowthRatesSchema,
  RetirementHousingOverrideSchema,
  RetirementSpendingStepSchema,
  RetirementTargetSchema,
} from "./retirement.js";

// The account export document lives apart from the profile schemas so the web app's first load,
// which needs the profile but not the export, does not carry every export table's schema. zod
// schemas are built at module load, so a bundler keeps them unless the whole module goes unused.

/** Version of the export document below. Bump on any breaking change to its shape. */
export const ACCOUNT_EXPORT_SCHEMA_VERSION = 1;

// --- Account export document (BE-04, GET /user-profile/export) ---
//
// One JSON document holding every row Flump stores for the caller, table by table, so a person can
// take a copy of their data (UK GDPR right of access and portability). Field names match the API
// (camelCase); values are as stored: money and percentages are numbers, `date` columns are
// YYYY-MM-DD, timestamps are ISO date-times. Secrets are never included: no MCP token hash and no
// bank access or refresh token. Documented in docs/legal/data-map.md ("Export document").

const ExportTimestamp = IsoDateTime;
const NullableExportTimestamp = IsoDateTime.nullable();
const NullableNumber = z.number().finite().nullable();
const NullableText = z.string().nullable();
const TextList = z.array(z.string()).nullable();

/** `profile`: the settings and facts the person entered (one row, or null if never created). */
export const AccountExportProfile = z.strictObject({
  id: Uuid,
  firstName: NullableText,
  lastName: NullableText,
  avatarUrl: NullableText,
  currency: z.string(),
  country: z.string(),
  employmentType: NullableText,
  annualSalary: NullableNumber,
  // Added with weekly and hourly pay; an older backend's export has none.
  payFrequency: z.string().default("monthly"),
  payBasis: z.string().default("salary"),
  hourlyRate: NullableNumber.default(null),
  usualHoursAWeek: NullableNumber.default(null),
  loggedHoursAWeek: NullableNumber.default(null),
  payDayAmount: NullableNumber.default(null),
  monthlyTakeHome: NullableNumber,
  secondIncomeMonthly: NullableNumber,
  hasRentalIncome: z.boolean(),
  rentalIncomeMonthly: NullableNumber,
  hasMortgage: z.boolean(),
  mortgageType: z.string(),
  propertyOwnershipShare: NullableNumber,
  pensionPercent: NullableNumber,
  pensionEmployerPercent: NullableNumber,
  isSalarySacrifice: z.boolean().nullable(),
  isSalarySacrificeEmployerNi: z.boolean(),
  setupChecklistCompletedSteps: TextList,
  setupChecklistDismissed: z.boolean(),
  customBudgetCategories: TextList,
  enabledPages: TextList,
  dashboardWidgets: TextList,
  dashboardWidgetOrder: TextList,
  hasResetFinancialData: z.boolean(),
  onboardingCompleted: z.boolean(),
  taxRegion: NullableText,
  birthYear: z.number().int().nullable(),
  checkInDay: z.number().int().nullable(),
  childBenefitChildren: z.number().int().nullable().default(null),
  taxPotAccountId: NullableText.default(null),
  taxPotPaymentsOnAccount: z.boolean().default(false),
  phoneTabs: TextList.default(null),
  quickActions: TextList.default(null),
  introsSeen: z.array(z.string()).default([]),
  yourYearHidden: TextList.default(null),
  yearStartMonth: z.number().int().nullable().default(null),
  goalOrder: SavedGoalOrder.nullable().default(null),
  homeDefaultCharts: TextList.default(null),
  homeCharts: z.array(z.record(z.string(), z.unknown())).nullable().default(null),
  homeLayout: z.array(z.record(z.string(), z.unknown())).nullable().default(null),
  clearView: z.boolean().default(false),
  appColour: NullableText.default(null),
  studentLoanPlans: TextList,
  housingStatus: NullableText,
  monthlyHousingCost: NullableNumber,
  monthlyOtherOutgoings: NullableNumber,
  /** Last authenticated request, day precision (BE-06: 24-month inactivity rule). */
  lastActiveAt: ExportTimestamp,
  netWorthCountsProperty: z.boolean(),
  netWorthCountsStudentLoan: z.boolean(),
  /** True when missing: an export from before the choice counted every pension. */
  netWorthCountsPension: z.boolean().default(true),
  /** null when never chosen, or in an export from before the choice. */
  breathingRoomExcludedAccountIds: TextList.default(null),
  breathingRoomKeptIncomeIds: TextList.default(null),
  breathingRoomTargetMonths: z.number().int().nullable().default(null),
  partnerMode: z.boolean().default(false),
  createdAt: ExportTimestamp,
  updatedAt: ExportTimestamp,
});

/** `accounts`: each account and its current balance. */
export const AccountExportAccount = z.strictObject({
  id: Uuid,
  name: z.string(),
  type: z.string(),
  balance: z.number().finite(),
  interestRate: NullableNumber,
  monthlyContribution: NullableNumber,
  termMonths: z.number().int().nullable(),
  fixedRateEndDate: NullableText,
  isCurrent: z.boolean(),
  currency: z.string(),
  studentLoanPlan: NullableText,
  ownership: z.string(),
  sharePercent: NullableNumber,
  /** Optional so an export from a backend without these columns still parses. */
  accountSubtype: NullableText.optional(),
  creditLimit: NullableNumber.optional(),
  promoZeroPercentUntil: NullableText.optional(),
  connectionId: Uuid.nullable(),
  externalAccountId: NullableText,
  createdAt: ExportTimestamp,
  /** When the account last changed; the version behind its ETag (BE-09). */
  updatedAt: ExportTimestamp,
  /** Mortgage accounts (system audit slice 4). Optional so an older export still parses. */
  linkedAccountId: Uuid.nullish(),
  repaymentType: NullableText.optional(),
  /** Mortgage accounts: rates between dates. Optional so an older export still parses. */
  ratePeriods: z.array(RatePeriod).nullish(),
  /** Marked as a child's money. Optional so an older export still parses. */
  childMoney: z.boolean().optional(),
  /** The day it was closed, or null while open. Optional so an older export still parses. */
  closedOn: z.string().nullish(),
  /** Already had before it was added. Optional so an older export still parses. */
  heldBefore: z.boolean().optional(),
});

/** `accountDetails`: the month-end balance history of each account. */
export const AccountExportAccountDetail = z.strictObject({
  id: z.number().int(),
  accountId: z.string(),
  year: z.number().int(),
  month: z.number().int(),
  value: z.number().finite(),
  asOfDate: z.string(),
  source: z.string(),
  importBatchId: Uuid.nullable(),
  updatedAt: ExportTimestamp,
});

/** `accountGoals`: optional user-set goals on accounts (E35 Set 2). */
export const AccountExportAccountGoal = z.strictObject({
  id: Uuid,
  accountId: Uuid,
  targetAmount: NullableNumber,
  targetDate: NullableText,
  label: NullableText,
  createdAt: ExportTimestamp,
  updatedAt: ExportTimestamp,
});

/** `transactions`: account movements. */
export const AccountExportTransaction = z.strictObject({
  id: Uuid,
  accountId: z.string(),
  amount: z.number().finite(),
  description: z.string(),
  category: z.string(),
  timestamp: ExportTimestamp,
});

/** `bankConnections`: linked banks. Never the access or refresh token. */
export const AccountExportBankConnection = z.strictObject({
  id: Uuid,
  institutionId: z.string(),
  institutionName: z.string(),
  status: z.string(),
  authType: z.string(),
  expiresAt: NullableExportTimestamp,
  lastSyncedAt: ExportTimestamp,
  createdAt: ExportTimestamp,
  updatedAt: ExportTimestamp,
});

/**
 * `bankOAuthStates`: bank consent redirects started in the last ten minutes. Never the state, its
 * hash or the PKCE verifier.
 */
export const AccountExportBankOAuthState = z.strictObject({
  id: Uuid,
  institutionId: z.string(),
  expiresAt: ExportTimestamp,
  createdAt: ExportTimestamp,
});

/** `budgetEntries`: income and outgoings. */
export const AccountExportBudgetEntry = z.strictObject({
  id: Uuid,
  category: z.string(),
  name: z.string(),
  /** Null on a line linked to a saved fact: it stores no amount of its own (see `linkKind`). */
  amount: z.number().finite().nullable(),
  frequency: z.string(),
  isIncome: z.boolean(),
  isPrimaryIncome: z.boolean(),
  isEssential: z.boolean(),
  notes: NullableText,
  isDefault: z.boolean(),
  /** E34 C1. Optional so an export from a backend without these columns still parses. */
  ownership: z.string().optional(),
  sharePercent: NullableNumber.optional(),
  /**
   * The saved fact the line is linked to ("take_home", "housing", "savings" or "debt"), or null. A
   * linked line's figure is read from the profile, or the account, in this same export. Optional
   * for exports from before it.
   */
  linkKind: NullableText.optional(),
  /** The account a savings or debt line reads (an id in this export's accounts), or null. */
  linkAccountId: NullableText.optional(),
  createdAt: ExportTimestamp,
  updatedAt: ExportTimestamp,
  /** Budget lines with dates: "YYYY-MM" months. Optional so an older export still parses. */
  startMonth: NullableText.optional(),
  endMonth: NullableText.optional(),
  amountChanges: z
    .array(z.strictObject({ month: z.string(), amount: z.number().finite() }))
    .optional(),
  /** Yearly and one-off bills. Optional so an older export still parses. */
  dueMonths: z.array(z.number()).optional(),
  oneOff: z.boolean().optional(),
  /** Optional so an export from before payment days still parses. */
  paymentDay: z.number().nullable().optional(),
});

/** `taxRecords`: income and expense records, with any receipt as a base64 data URL. */
export const AccountExportTaxRecord = z.strictObject({
  id: Uuid,
  type: z.string(),
  source: z.string(),
  category: z.string(),
  name: z.string(),
  amount: z.number().finite(),
  frequency: z.string(),
  date: z.string(),
  endDate: NullableText,
  notes: NullableText,
  receiptFilename: NullableText,
  receiptMimeType: NullableText,
  receiptData: NullableText,
  /**
   * The Google Drive file the receipt was copied from, or null. Optional for exports from before
   * it.
   */
  receiptDriveFileId: NullableText.optional(),
  /**
   * The account the record describes (an id in this export's accounts), or null (slice 7).
   * Optional for exports from before it.
   */
  accountId: NullableText.optional(),
  createdAt: ExportTimestamp,
  updatedAt: ExportTimestamp,
});

/** `snapshotCheckins`: months whose balances the person confirmed. */
export const AccountExportSnapshotCheckin = z.strictObject({
  month: z.string(),
  /** Null while the month's check-in is started but not finished. */
  completedAt: NullableExportTimestamp,
});

/** `importBatches`: spreadsheet imports, staged or committed, with what each changed. */
export const AccountExportImportBatch = z.strictObject({
  id: Uuid,
  status: z.string(),
  payload: z.unknown(),
  counts: z.unknown(),
  validationErrors: z.unknown(),
  revertData: z.unknown().nullable(),
  createdAt: ExportTimestamp,
  updatedAt: ExportTimestamp,
  committedAt: NullableExportTimestamp,
  revertedAt: NullableExportTimestamp,
  expiresAt: ExportTimestamp,
});

/** `mcpTokens`: AI connection tokens, metadata only. Never the token or its hash. */
export const AccountExportMcpToken = z.strictObject({
  id: Uuid,
  name: z.string(),
  tokenPrefix: z.string(),
  scopes: TextList,
  anonymizeInstitutions: z.boolean(),
  expiresAt: NullableExportTimestamp,
  lastUsedAt: NullableExportTimestamp,
  totalToolCalls: z.number().int(),
  revokedAt: NullableExportTimestamp,
  createdAt: ExportTimestamp,
});

/**
 * `aiDataAccess`: the data sets the person lets AI read and whether personal details are shown
 * (owner, 20 Dec 2026). Null when they have never saved a choice (nothing shared, details hidden).
 */
export const AccountExportAiDataAccess = z.strictObject({
  dataSets: z.array(z.string()),
  showPersonalDetails: z.boolean(),
  version: z.number().int(),
  createdAt: ExportTimestamp,
  updatedAt: ExportTimestamp,
});
export type AccountExportAiDataAccess = z.infer<typeof AccountExportAiDataAccess>;

/**
 * `mcpOAuthConnections`: AI apps connected through Flump sign-in (OAuth, owner 20 Dec 2026), one per
 * authorization. Never the authorization key.
 */
export const AccountExportMcpOAuthConnection = z.strictObject({
  id: Uuid,
  clientId: z.string(),
  clientName: NullableText,
  scopes: TextList,
  lastUsedAt: NullableExportTimestamp,
  totalToolCalls: z.number().int(),
  /** When the person approved it in Flump (21 Dec 2026); null while waiting or from an older backend. */
  approvedAt: NullableExportTimestamp.default(null),
  /** Whether it may propose changes for review (21 Dec 2026); off from an older backend. */
  allowProposals: z.boolean().default(false),
  revokedAt: NullableExportTimestamp,
  createdAt: ExportTimestamp,
});

export const AccountExportMcpSignInApproval = z.strictObject({
  id: Uuid,
  clientId: z.string(),
  expiresAt: ExportTimestamp,
  createdAt: ExportTimestamp,
});

/** `agentAuditEvents`: what each AI connection did (tool names and timings, no amounts). */
export const AccountExportAgentAuditEvent = z.strictObject({
  id: Uuid,
  tokenId: Uuid.nullable(),
  /** The OAuth connection that made the call (20 Dec 2026); null for a token's call. */
  connectionId: Uuid.nullable().default(null),
  clientName: NullableText,
  toolName: z.string(),
  scopesUsed: TextList,
  outcome: z.string(),
  errorCode: NullableText,
  latencyMs: z.number().int(),
  responseBytes: z.number().int(),
  createdAt: ExportTimestamp,
});

/**
 * `idempotencyKeys`: which recent create requests were sent with an `Idempotency-Key` header,
 * and the status each got (BE-09). Never the key, the request hash or the stored response,
 * which repeats rows already in the sections above.
 */
export const AccountExportIdempotencyKey = z.strictObject({
  id: Uuid,
  routeId: z.string(),
  statusCode: z.number().int().nullable(),
  createdAt: ExportTimestamp,
});

/** `auditEvents`: sensitive actions on the account (BE-06): identifiers and counts, no amounts. */
export const AccountExportAuditEvent = z.strictObject({
  id: Uuid,
  action: z.string(),
  actorType: z.string(),
  targetId: Uuid.nullable(),
  requestId: NullableText,
  metadata: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), TextList])),
  createdAt: ExportTimestamp,
});

/** `consents`: what the person agreed to (AI access, bank access) and when it was withdrawn. */
export const AccountExportConsent = z.strictObject({
  id: Uuid,
  kind: z.string(),
  version: z.string(),
  targetId: Uuid.nullable(),
  grantedAt: ExportTimestamp,
  withdrawnAt: NullableExportTimestamp,
});

/**
 * `termsAcceptances`: each time the person agreed to the terms of use, with the privacy notice
 * version they were shown then.
 */
export const AccountExportTermsAcceptance = z.strictObject({
  termsVersionAgreed: z.string(),
  privacyNoticeVersionShown: z.string(),
  acceptedAt: ExportTimestamp,
});

/**
 * `legalNotices`: each email Flump sent, or meant to send, to say the terms of use or the privacy
 * notice changed: which document, which version, when the send took the person, and then when it
 * was sent or why it was not (`no_address`, `address_rejected`). The address is not stored.
 */
export const AccountExportLegalNotice = z.strictObject({
  document: z.string(),
  version: z.string(),
  claimedAt: ExportTimestamp,
  sentAt: ExportTimestamp.nullable(),
  skippedReason: z.string().nullable(),
});

/**
 * `checkInReminderConsent`: the person's choice about monthly check-in reminder emails: whether
 * they are on, when and to which wording version they agreed, and when and where (`settings`,
 * `email_link`) they turned them off. The unsubscribe link's secret is left out.
 */
export const AccountExportCheckInReminderConsent = z.strictObject({
  optedIn: z.boolean(),
  consentedAt: ExportTimestamp.nullable(),
  consentVersion: z.string().nullable(),
  optedOutAt: ExportTimestamp.nullable(),
  optOutSource: z.string().nullable(),
  updatedAt: ExportTimestamp,
});

/**
 * `checkInReminderSends`: each monthly check-in reminder email, one per month at most: when a send
 * took the person, when it was sent, and how it ended (`sent`, `no_address`, `address_rejected`).
 * The address is not stored.
 */
export const AccountExportCheckInReminderSend = z.strictObject({
  month: z.string(),
  claimedAt: ExportTimestamp,
  sentAt: ExportTimestamp.nullable(),
  outcome: z.string().nullable(),
});

/**
 * `plusEmails`: each email about a Flump Plus plan paid for on the website: a reminder before a
 * renewal (`reminder`, `early_reminder`), the notice that a yearly plan renewed (`renewed`) and the
 * notice of a cancellation (`cancelled`). `aboutAt` is the renewal or the cancellation. `outcome` is
 * `sent`, `no_address`, `address_rejected` or `not_needed`. The address is not stored.
 */
export const AccountExportPlusEmail = z.strictObject({
  providerRef: z.string(),
  kind: z.string(),
  aboutAt: ExportTimestamp,
  createdAt: ExportTimestamp,
  sentAt: ExportTimestamp.nullable(),
  outcome: z.string().nullable(),
});

/**
 * `newsEmails`: the person's choice about news and offers by email: whether they are on the list,
 * when, where (`sign_up`, `settings`, `site`) and to which wording version they agreed, and when
 * and where (`settings`, `resend`) they left. The address is held at Resend, not in the database.
 */
export const AccountExportNewsEmails = z.strictObject({
  subscribed: z.boolean(),
  consentedAt: ExportTimestamp,
  consentVersion: z.string(),
  source: z.string(),
  unsubscribedAt: ExportTimestamp.nullable(),
  unsubscribeSource: z.string().nullable(),
  updatedAt: ExportTimestamp,
});

/**
 * `signUpAdvert`: the name of the advert that brought the person to their account, whether they
 * pressed "Accept" when the website asked, and when it was saved. Null when none is saved.
 */
export const AccountExportSignUpAdvert = z.strictObject({
  advert: z.string(),
  accepted: z.boolean(),
  savedAt: ExportTimestamp,
});

export const AccountExportRetirementPlan = z.strictObject({
  id: Uuid,
  retirementAge: z.number().int().nullable(),
  planToAge: z.number().int().nullable(),
  target: RetirementTargetSchema.nullable(),
  housingOverride: RetirementHousingOverrideSchema.nullable(),
  statePensionAge: z.number().int().nullable(),
  statePensionAnnualForecastGbp: ResponseMoney.nullable(),
  statePensionQualifyingYears: z.number().int().nullable(),
  growthRates: RetirementGrowthRatesSchema,
  inflationRate: z.number().finite(),
  cashSavingsNominalRate: z.number().finite().nullable(),
  realRentGrowthRate: z.number().finite(),
  excludedAccountIds: z.array(Uuid),
  spendingSteps: z.array(RetirementSpendingStepSchema).default([]),
  finalSalaryPensions: z.array(RetirementFinalSalaryPensionSchema).default([]),
  createdAt: ExportTimestamp,
  updatedAt: ExportTimestamp,
});

/** GET /user-profile/export: the whole document (`schemaVersion` first). */
export const AccountExportInvoicingSettings = z.strictObject({
  id: z.string().uuid(),
  defaultHourlyRate: z.number().nullable(),
  businessName: z.string().nullable(),
  businessAddress: z.string().nullable(),
  businessEmail: z.string().nullable(),
  vatNumber: z.string().nullable(),
  invoicePrefix: z.string(),
  nextInvoiceSequence: z.number().int(),
  defaultPaymentTermsDays: z.number().int(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type AccountExportInvoicingSettings = z.infer<typeof AccountExportInvoicingSettings>;

export const AccountExportWorkLogEntry = z.strictObject({
  id: z.string().uuid(),
  date: z.string(),
  description: z.string(),
  hoursWorked: z.number(),
  hourlyRate: z.number(),
  amount: z.number(),
  clientName: z.string().nullable(),
  incomeSource: z.enum(["self-employed"]),
  invoiceId: z.string().uuid().nullable(),
  notes: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type AccountExportWorkLogEntry = z.infer<typeof AccountExportWorkLogEntry>;

export const AccountExportPayHoursEntry = z.strictObject({
  id: z.string().uuid(),
  periodStart: z.string(),
  periodEnd: z.string(),
  hours: z.number(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type AccountExportPayHoursEntry = z.infer<typeof AccountExportPayHoursEntry>;

/** `payHistory`: what the person was paid and from which month (owner, 24 Dec 2026). */
export const AccountExportPayHistoryEntry = z.strictObject({
  id: Uuid,
  /** The first day of the month, or null when nobody has said when it began. */
  startMonth: z.string().nullable(),
  kind: z.string(),
  amount: z.number(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type AccountExportPayHistoryEntry = z.infer<typeof AccountExportPayHistoryEntry>;

/** `workTimers`: the running work timer, if any (owner, 21 Dec 2026: one at a time). */
export const AccountExportWorkTimer = z.strictObject({
  id: Uuid,
  startedAt: IsoDateTime,
  description: z.string(),
  clientName: z.string().nullable(),
  hourlyRate: z.number(),
  workLogEntryId: Uuid.nullable(),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});
export type AccountExportWorkTimer = z.infer<typeof AccountExportWorkTimer>;

/** `businesses`: the company a person keeps costs for in the Business area. */
export const AccountExportBusiness = z.strictObject({
  id: Uuid,
  name: z.string(),
  /** Added 25 Dec 2026 with a business's people; null against an older backend. */
  ownerName: z.string().nullable().default(null),
  /** When the owner joined, for one who was handed the business. */
  joinedAt: IsoDateTime.nullable().default(null),
  balanceAmount: z.number().nullable().default(null),
  balanceDate: z.string().nullable().default(null),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});
export type AccountExportBusiness = z.infer<typeof AccountExportBusiness>;

/** `plans`: the what-if plans a person saved, as typed. They never count in the budget. */
export const AccountExportPlan = z.strictObject({
  id: Uuid,
  name: z.string(),
  changes: z.array(PlanChange),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});
export type AccountExportPlan = z.infer<typeof AccountExportPlan>;

/** `businessCosts`: what that company pays for, as typed. */
export const AccountExportBusinessCost = z.strictObject({
  id: Uuid,
  businessId: Uuid,
  name: z.string(),
  paidTo: z.string().nullable(),
  amount: z.number().nullable(),
  originalAmount: z.number().nullable(),
  originalCurrency: z.string().nullable(),
  rate: z.number().nullable(),
  frequency: z.string(),
  status: z.string(),
  dueDate: z.string().nullable(),
  sharePercent: z.number().nullable(),
  notes: z.string().nullable(),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});
export type AccountExportBusinessCost = z.infer<typeof AccountExportBusinessCost>;

/** `businessPayments`: what was paid for it, as typed, with any receipt as a base64 data URL. */
export const AccountExportBusinessPayment = z.strictObject({
  id: Uuid,
  businessId: Uuid,
  costId: Uuid.nullable(),
  name: z.string(),
  paidTo: z.string().nullable(),
  amount: z.number(),
  originalAmount: z.number().nullable(),
  originalCurrency: z.string().nullable(),
  rate: z.number().nullable(),
  paidOn: z.string(),
  paidBy: z.string(),
  /** Who paid with their own money, as the notes name them; null for the owner. */
  paidByMemberId: Uuid.nullable().default(null),
  sharePercent: z.number().nullable(),
  repaidOn: z.string().nullable(),
  notes: z.string().nullable(),
  receiptFilename: z.string().nullable(),
  receiptMimeType: z.string().nullable(),
  receiptData: z.string().nullable(),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});
export type AccountExportBusinessPayment = z.infer<typeof AccountExportBusinessPayment>;

/** `businessDates`: its deadlines, as typed. */
export const AccountExportBusinessDate = z.strictObject({
  id: Uuid,
  businessId: Uuid,
  name: z.string(),
  dueOn: z.string(),
  repeats: z.string(),
  doneOn: z.string().nullable(),
  notes: z.string().nullable(),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});
export type AccountExportBusinessDate = z.infer<typeof AccountExportBusinessDate>;

/** `businessMoneyIn`: what it received, as typed. */
export const AccountExportBusinessMoneyIn = z.strictObject({
  id: Uuid,
  businessId: Uuid,
  name: z.string(),
  amount: z.number(),
  receivedOn: z.string(),
  kind: z.string(),
  notes: z.string().nullable(),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});
export type AccountExportBusinessMoneyIn = z.infer<typeof AccountExportBusinessMoneyIn>;

export const AccountExportInvoice = z.strictObject({
  id: z.string().uuid(),
  invoiceNumber: z.string(),
  status: z.enum(["draft", "issued", "paid", "void"]),
  clientName: z.string(),
  clientEmail: z.string().nullable(),
  clientAddress: z.string().nullable(),
  issueDate: z.string(),
  dueDate: z.string(),
  paidDate: z.string().nullable(),
  subtotal: z.number(),
  vatRatePct: z.number().nullable(),
  vatAmount: z.number(),
  total: z.number(),
  notes: z.string().nullable(),
  taxRecordId: z.string().uuid().nullable(),
  /** The work log entries a void released, kept so it can be restored to draft; empty otherwise. */
  voidedEntryIds: z.array(z.string().uuid()),
  /** The lines a void invoice had when it was voided; null when they were not kept. */
  voidedLines: z
    .array(
      z.strictObject({
        date: z.string(),
        description: z.string(),
        hoursWorked: z.number(),
        hourlyRate: z.number(),
        amount: z.number(),
        notes: z.string().nullable(),
      }),
    )
    .nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type AccountExportInvoice = z.infer<typeof AccountExportInvoice>;

/**
 * `feedbackReports`: each note the person sent with "Send feedback", with the owner's status and
 * any GitHub issue or Trello card it was linked to.
 */
export const AccountExportFeedbackReport = z.strictObject({
  id: Uuid,
  kind: z.enum(["bug", "problem", "idea"]),
  message: z.string(),
  source: z.string(),
  appVersion: z.string(),
  platform: z.enum(["web", "ios", "android"]),
  status: z.enum(["new", "accepted", "dismissed"]),
  githubIssueUrl: NullableText,
  trelloCardUrl: NullableText,
  createdAt: ExportTimestamp,
  updatedAt: ExportTimestamp,
});
export type AccountExportFeedbackReport = z.infer<typeof AccountExportFeedbackReport>;

/**
 * `askAnswers`: each saved AI answer (in-app AI questions), as the model wrote it: text and slot
 * ids, no figures. `figuresHash` is a SHA-256 of the rounded figures the model was sent.
 */
export const AccountExportAskAnswer = z.strictObject({
  id: Uuid,
  questionId: AskQuestionId,
  figuresHash: z.string(),
  answer: AskSavedAnswer,
  createdAt: ExportTimestamp,
});
export type AccountExportAskAnswer = z.infer<typeof AccountExportAskAnswer>;

/**
 * `askUsage`: one row per AI question sent to the model: which question, the tokens and cost, and
 * how it ended. No figures and no answer text.
 */
export const AccountExportAskUsage = z.strictObject({
  id: Uuid,
  questionId: AskQuestionId,
  month: z.string(),
  inputTokens: z.number().int(),
  outputTokens: z.number().int(),
  cacheReadTokens: z.number().int(),
  costMicroUsd: z.number().int(),
  outcome: z.string(),
  reason: NullableText,
  createdAt: ExportTimestamp,
});
export type AccountExportAskUsage = z.infer<typeof AccountExportAskUsage>;

/**
 * `receiptReads`: one row per receipt sent to be read with AI: the cost and how it ended. Never the
 * file or anything read from it.
 */
export const AccountExportReceiptRead = z.strictObject({
  id: Uuid,
  outcome: z.string(),
  costMicroUsd: z.number().int(),
  createdAt: ExportTimestamp,
});
export type AccountExportReceiptRead = z.infer<typeof AccountExportReceiptRead>;

/** `billingCustomer`: Stripe customer link for Flump Plus billing (if one exists). */
export const AccountExportBillingCustomer = z.strictObject({
  stripeCustomerId: z.string(),
  createdAt: ExportTimestamp,
});
export type AccountExportBillingCustomer = z.infer<typeof AccountExportBillingCustomer>;

/** `entitlementGrants`: Flump Plus entitlement grants for the account. */
export const AccountExportEntitlementGrant = z.strictObject({
  id: Uuid,
  source: EntitlementSource,
  plan: EntitlementPlan,
  providerRef: z.string(),
  status: EntitlementStatus,
  currentPeriodEnd: NullableExportTimestamp,
  endedReason: NullableText,
  /** Added 22 Dec 2026 with Flump Plus for two; one against an older backend, which sold no other. */
  people: PlanPeople.default(1),
  /** Added 22 Dec 2026: when an App Store or Google Play purchase was made, else null. */
  purchasedAt: NullableExportTimestamp.default(null),
  /** Added 23 Dec 2026: when that purchase was last refunded, or a refund of it reversed. */
  refundDecidedAt: NullableExportTimestamp.default(null),
  /** Added 23 Dec 2026: when the store last said whose the purchase is. */
  attributedAt: NullableExportTimestamp.default(null),
  createdAt: ExportTimestamp,
  updatedAt: ExportTimestamp,
});
export type AccountExportEntitlementGrant = z.infer<typeof AccountExportEntitlementGrant>;

export const AccountExportDocument = z.strictObject({
  schemaVersion: z.literal(ACCOUNT_EXPORT_SCHEMA_VERSION),
  exportedAt: IsoDateTime,
  /** The caller's own user id; left out of every row below because it is the same everywhere. */
  userId: z.string().min(1),
  /** Plain-English notes on what is and is not included. */
  notes: z.array(z.string()).optional(),
  profile: AccountExportProfile.nullable(),
  retirementPlan: AccountExportRetirementPlan.nullable(),
  accounts: z.array(AccountExportAccount),
  accountDetails: z.array(AccountExportAccountDetail),
  accountGoals: z.array(AccountExportAccountGoal).optional(),
  transactions: z.array(AccountExportTransaction),
  bankConnections: z.array(AccountExportBankConnection),
  bankOAuthStates: z.array(AccountExportBankOAuthState),
  budgetEntries: z.array(AccountExportBudgetEntry),
  taxRecords: z.array(AccountExportTaxRecord),
  snapshotCheckins: z.array(AccountExportSnapshotCheckin),
  importBatches: z.array(AccountExportImportBatch),
  mcpTokens: z.array(AccountExportMcpToken),
  agentAuditEvents: z.array(AccountExportAgentAuditEvent),
  idempotencyKeys: z.array(AccountExportIdempotencyKey),
  auditEvents: z.array(AccountExportAuditEvent),
  consents: z.array(AccountExportConsent),
  termsAcceptances: z.array(AccountExportTermsAcceptance),
  invoicingSettings: z.array(AccountExportInvoicingSettings),
  workLogEntries: z.array(AccountExportWorkLogEntry),
  invoices: z.array(AccountExportInvoice),
  /** Added 11 Dec 2026; empty against an older backend. */
  feedbackReports: z.array(AccountExportFeedbackReport).default([]),
  /** Added 16 Dec 2026 for Flump Plus billing; null against an older backend. */
  billingCustomer: AccountExportBillingCustomer.nullable().default(null),
  /** Added 16 Dec 2026 for Flump Plus billing; empty against an older backend. */
  entitlementGrants: z.array(AccountExportEntitlementGrant).default([]),
  /** Added 18 Dec 2026 with the hours log; empty against an older backend. */
  payHours: z.array(AccountExportPayHoursEntry).default([]),
  /** Added 24 Dec 2026 with the pay history; empty against an older backend. */
  payHistory: z.array(AccountExportPayHistoryEntry).default([]),
  /** Added 19 Dec 2026 with in-app AI questions; empty against an older backend. */
  askAnswers: z.array(AccountExportAskAnswer).default([]),
  /** Added 19 Dec 2026 with in-app AI questions; empty against an older backend. */
  askUsage: z.array(AccountExportAskUsage).default([]),
  /** Added 20 Dec 2026 with legal change emails; empty against an older backend. */
  legalNotices: z.array(AccountExportLegalNotice).default([]),
  /** Added 20 Dec 2026 with check-in reminder emails; null against an older backend. */
  checkInReminderConsent: AccountExportCheckInReminderConsent.nullable().default(null),
  /** Added 20 Dec 2026 with check-in reminder emails; empty against an older backend. */
  checkInReminderSends: z.array(AccountExportCheckInReminderSend).default([]),
  /** Added 26 Dec 2026 with the emails about Flump Plus plans; empty against an older backend. */
  plusEmails: z.array(AccountExportPlusEmail).default([]),
  /** Added 20 Dec 2026 with AI data access; null (nothing shared) against an older backend. */
  aiDataAccess: AccountExportAiDataAccess.nullable().default(null),
  /** Added 20 Dec 2026 with OAuth sign-in for AI apps; empty against an older backend. */
  mcpOAuthConnections: z.array(AccountExportMcpOAuthConnection).default([]),
  /** Added 26 Dec 2026 with approving during the sign-in; empty against an older backend. */
  mcpSignInApprovals: z.array(AccountExportMcpSignInApproval).default([]),
  /** Added 21 Dec 2026 with the work timer; empty against an older backend. */
  workTimers: z.array(AccountExportWorkTimer).default([]),
  /** Added 22 Dec 2026 with receipt reading; empty against an older backend. */
  receiptReads: z.array(AccountExportReceiptRead).default([]),
  /** Added 22 Dec 2026 with the Business area; empty against an older backend. */
  businesses: z.array(AccountExportBusiness).default([]),
  businessCosts: z.array(AccountExportBusinessCost).default([]),
  /** Added 22 Dec 2026 with news and offers by email; null against an older backend. */
  newsEmails: AccountExportNewsEmails.nullable().default(null),
  /** Added 26 Dec 2026 with adverts; null against an older backend. */
  signUpAdvert: AccountExportSignUpAdvert.nullable().default(null),
  businessPayments: z.array(AccountExportBusinessPayment).default([]),
  /** Added 24 Dec 2026 with saved plans; empty against an older backend. */
  plans: z.array(AccountExportPlan).default([]),
  /** Added 25 Dec 2026 with a business's dates and money in; empty against an older backend. */
  businessDates: z.array(AccountExportBusinessDate).default([]),
  businessMoneyIn: z.array(AccountExportBusinessMoneyIn).default([]),
});
export type AccountExportDocument = z.infer<typeof AccountExportDocument>;

/** Keys of the export document that hold stored data (one per table). */
export type AccountExportKey = Exclude<
  keyof AccountExportDocument,
  "schemaVersion" | "exportedAt" | "userId" | "notes"
>;

/**
 * The row schema for each data key, in document order. The backend writes the sections in this
 * order and checks each table's projection against its schema.
 */
export const ACCOUNT_EXPORT_SECTIONS = {
  profile: AccountExportProfile,
  retirementPlan: AccountExportRetirementPlan,
  accounts: AccountExportAccount,
  accountDetails: AccountExportAccountDetail,
  accountGoals: AccountExportAccountGoal,
  transactions: AccountExportTransaction,
  bankConnections: AccountExportBankConnection,
  bankOAuthStates: AccountExportBankOAuthState,
  budgetEntries: AccountExportBudgetEntry,
  taxRecords: AccountExportTaxRecord,
  snapshotCheckins: AccountExportSnapshotCheckin,
  importBatches: AccountExportImportBatch,
  mcpTokens: AccountExportMcpToken,
  agentAuditEvents: AccountExportAgentAuditEvent,
  idempotencyKeys: AccountExportIdempotencyKey,
  auditEvents: AccountExportAuditEvent,
  consents: AccountExportConsent,
  termsAcceptances: AccountExportTermsAcceptance,
  invoicingSettings: AccountExportInvoicingSettings,
  workLogEntries: AccountExportWorkLogEntry,
  invoices: AccountExportInvoice,
  feedbackReports: AccountExportFeedbackReport,
  billingCustomer: AccountExportBillingCustomer,
  entitlementGrants: AccountExportEntitlementGrant,
  payHours: AccountExportPayHoursEntry,
  payHistory: AccountExportPayHistoryEntry,
  askAnswers: AccountExportAskAnswer,
  askUsage: AccountExportAskUsage,
  legalNotices: AccountExportLegalNotice,
  checkInReminderConsent: AccountExportCheckInReminderConsent,
  checkInReminderSends: AccountExportCheckInReminderSend,
  plusEmails: AccountExportPlusEmail,
  aiDataAccess: AccountExportAiDataAccess,
  mcpOAuthConnections: AccountExportMcpOAuthConnection,
  mcpSignInApprovals: AccountExportMcpSignInApproval,
  workTimers: AccountExportWorkTimer,
  receiptReads: AccountExportReceiptRead,
  businesses: AccountExportBusiness,
  businessCosts: AccountExportBusinessCost,
  newsEmails: AccountExportNewsEmails,
  signUpAdvert: AccountExportSignUpAdvert,
  businessPayments: AccountExportBusinessPayment,
  plans: AccountExportPlan,
  businessDates: AccountExportBusinessDate,
  businessMoneyIn: AccountExportBusinessMoneyIn,
} as const satisfies Record<AccountExportKey, z.ZodType>;
