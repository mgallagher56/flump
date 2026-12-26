import { z } from "zod";
import {
  Currency,
  ENCRYPTED_NAME_LOOKALIKE_MESSAGE,
  IsoDate,
  IsoDateTime,
  looksLikeEncryptedName,
  ResponseMoney,
  Uuid,
} from "../primitives.js";
import { NetWorthLeftOut, ResolvedAccountDto } from "./accounts.js";
import { AiDataSet } from "./ai-data-access.js";
import { BudgetEntryLinkKind, BudgetMonth, BudgetPaymentDay } from "./budget.js";
import { RetirementPlanDto } from "./retirement.js";

/**
 * The net worth choices a figure was computed under. `countPension` reads true when missing: a
 * backend from before the pension choice counted every pension.
 */
const NetWorthBasisDto = z.strictObject({
  countProperty: z.boolean(),
  countStudentLoan: z.boolean(),
  countPension: z.boolean().default(true),
});

/** Expiry choices (E17 D5-A). `null` ("never expires") is rejected. */
export const PAT_EXPIRY_DAYS = [7, 30, 90, 365] as const;

export const CreateMcpTokenRequest = z.strictObject({
  name: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .refine((value) => !looksLikeEncryptedName(value), ENCRYPTED_NAME_LOOKALIKE_MESSAGE),
  expiryDays: z
    .number()
    .refine(
      (v) => (PAT_EXPIRY_DAYS as ReadonlyArray<number>).includes(v),
      "must be 7, 30, 90 or 365",
    )
    .optional(),
  anonymizeInstitutions: z.boolean().optional(),
  /**
   * Opt in to the `write:stage` scope (E17 re-plan PR D): the token may stage an import batch for
   * the user to review, never commit, revert or delete. Default false.
   */
  allowStaging: z.boolean().optional(),
});

/**
 * The opt-in staging scope a token gets when minted with `allowStaging: true`. The source of
 * truth is `WRITE_STAGE_SCOPE` in `@flump/mcp` (packages/mcp does not depend on this package);
 * this copy is for web clients, and a backend test asserts the two are equal.
 */
export const WRITE_STAGE_SCOPE = "write:stage";

// --- Responses (E21) ---
// No response ever carries `tokenHash` or `revokedAt`; strict objects flag either if it leaks.
// The plaintext token (`rawToken`) appears in the create response only.

/** The masked display prefix, e.g. `flump_pat_ab12...cd34`. Never the full token. */
const TokenPrefix = z.string().regex(/^flump_pat_[0-9a-f]{4}\.\.\.[0-9a-f]{4}$/);

/** One row of GET /mcp-tokens (`McpTokenService.listTokens`). */
export const McpTokenDto = z.strictObject({
  id: Uuid,
  name: z.string(),
  tokenPrefix: TokenPrefix,
  scopes: z.array(z.string()),
  anonymizeInstitutions: z.boolean(),
  expiresAt: IsoDateTime.nullable(),
  lastUsedAt: IsoDateTime.nullable(),
  totalToolCalls: z.number().int().min(0),
  createdAt: IsoDateTime,
  isRevoked: z.boolean(),
  isExpired: z.boolean(),
});
export type McpTokenDto = z.infer<typeof McpTokenDto>;

/** GET /mcp-tokens */
export const McpTokenListResponse = z.array(McpTokenDto);
export type McpTokenListResponse = z.infer<typeof McpTokenListResponse>;

/** POST /mcp-tokens: the only response that carries the plaintext token, shown once. */
export const CreateMcpTokenResponse = z.strictObject({
  id: Uuid,
  name: z.string(),
  tokenPrefix: TokenPrefix,
  rawToken: z.string().regex(/^flump_pat_[0-9a-f]{32}$/),
  scopes: z.array(z.string()),
  anonymizeInstitutions: z.boolean(),
  expiresAt: IsoDateTime,
  createdAt: IsoDateTime,
});
export type CreateMcpTokenResponse = z.infer<typeof CreateMcpTokenResponse>;

/**
 * One audited MCP tool call (E17-N17). Identifiers, codes and timings only: never arguments,
 * results, amounts or the argument fingerprint.
 */
export const McpTokenActivityEvent = z.strictObject({
  id: Uuid,
  toolName: z.string(),
  outcome: z.enum(["ok", "error", "denied"]),
  errorCode: z.string().nullable(),
  scopesUsed: z.array(z.string()),
  clientName: z.string().nullable(),
  latencyMs: z.number().int().min(0),
  responseBytes: z.number().int().min(0),
  createdAt: IsoDateTime,
});
export type McpTokenActivityEvent = z.infer<typeof McpTokenActivityEvent>;

/**
 * GET /mcp-tokens/:id/activity: one page, newest first. Like every other list the body is a JSON
 * array and the next page's cursor is in `X-Next-Cursor` (BE-16, audit N10).
 */
export const McpTokenActivityListResponse = z.array(McpTokenActivityEvent);
export type McpTokenActivityListResponse = z.infer<typeof McpTokenActivityListResponse>;

/** DELETE /mcp-tokens/:id */
export const RevokeMcpTokenResponse = z.strictObject({ success: z.literal(true) });
export type RevokeMcpTokenResponse = z.infer<typeof RevokeMcpTokenResponse>;

// --- AI apps connected through Flump sign-in (OAuth, owner 20 Dec 2026) ---

/** Where an AI app connected through Flump sign-in stands. */
export const McpConnectionStatus = z.enum(["pending", "approved", "revoked"]);
export type McpConnectionStatus = z.infer<typeof McpConnectionStatus>;

/**
 * One row of GET /mcp-connections: one AI app authorization. Every new one is `pending` until the
 * person approves it in Flump (security review, 21 Dec 2026); it reads nothing before. `clientName`
 * is the app's name from its client metadata document when its host is allow-listed, else the
 * host of its client metadata URL (for example `claude.ai`), null when the app registered without
 * one. `allowProposals` is true from the approval on (owner, 24 Dec 2026).
 * Never the authorization id or anything
 * that could be used as a credential.
 */
export const McpConnectionDto = z.strictObject({
  id: Uuid,
  clientId: z.string(),
  clientName: z.string().nullable(),
  status: McpConnectionStatus,
  allowProposals: z.boolean(),
  lastUsedAt: IsoDateTime.nullable(),
  totalToolCalls: z.number().int().min(0),
  /** When the connection was first used. */
  createdAt: IsoDateTime,
  approvedAt: IsoDateTime.nullable(),
  revokedAt: IsoDateTime.nullable(),
  updatedAt: IsoDateTime,
});
export type McpConnectionDto = z.infer<typeof McpConnectionDto>;

/** POST /mcp-connections/:id/approve: the connection as it is now. */
export const McpConnectionResponse = McpConnectionDto;
export type McpConnectionResponse = z.infer<typeof McpConnectionResponse>;

/**
 * POST /mcp-connections/:id/approve: no fields, the path names the connection. A strict empty
 * object, so a client cannot slip a setting in with the approval.
 */
export const ApproveMcpConnectionRequest = z.strictObject({});
export type ApproveMcpConnectionRequest = z.infer<typeof ApproveMcpConnectionRequest>;

export const ApproveMcpSignInRequest = z.strictObject({
  externalAuthId: z.string().regex(/^[\w-]{1,128}$/),
  /** Printable ASCII, no spaces: a client metadata URL or a registered client's id. */
  clientId: z.string().regex(/^[!-~]{1,512}$/),
});
export type ApproveMcpSignInRequest = z.infer<typeof ApproveMcpSignInRequest>;

/** Where the person's browser goes on to: always the sign-in service. */
export const ApproveMcpSignInResponse = z.strictObject({ redirectUrl: z.url() });
export type ApproveMcpSignInResponse = z.infer<typeof ApproveMcpSignInResponse>;

/** GET /mcp-connections: one page, newest first; the next cursor is in `X-Next-Cursor`. */
export const McpConnectionListResponse = z.array(McpConnectionDto);
export type McpConnectionListResponse = z.infer<typeof McpConnectionListResponse>;

/** DELETE /mcp-connections/:id */
export const RevokeMcpConnectionResponse = z.strictObject({ success: z.literal(true) });
export type RevokeMcpConnectionResponse = z.infer<typeof RevokeMcpConnectionResponse>;

/**
 * GET /.well-known/oauth-protected-resource (RFC 9728): where an AI app signs in for /mcp. Served
 * only while OAuth is on.
 */
export const OAuthProtectedResourceResponse = z.strictObject({
  resource: z.string(),
  authorization_servers: z.array(z.string()),
  bearer_methods_supported: z.array(z.string()),
  scopes_supported: z.array(z.string()),
});
export type OAuthProtectedResourceResponse = z.infer<typeof OAuthProtectedResourceResponse>;

/**
 * A computed finance-engine result inside the context pack (health score, tax calculation, ...).
 * These are engine outputs typed in `@flump/finance-engine`, not stored rows: the contract pins
 * the pack's top two levels and leaves engine internals to the engine's own tests. The record is
 * open, so the contract itself does not stop a key: the pack builder
 * (`buildFlumpAiContextPack`) removes notes, receipt and client contact keys at every depth
 * before the pack leaves it.
 */
const EngineResult = z.record(z.string(), z.unknown());

/**
 * A budget entry as the pack carries it. `notes` is never sent (privacy policy: free-text notes
 * never go to an AI, whatever the settings). The key stays in the schema, typed as before, only so
 * a reader still parses an older backend's response (API contract compatibility law).
 */
const ContextPackBudgetEntry = z.strictObject({
  id: z.string(),
  category: z.string(),
  name: z.string(),
  amount: ResponseMoney,
  frequency: z.string(),
  isIncome: z.boolean(),
  isEssential: z.boolean(),
  notes: z.string().nullable().optional(),
  /** E34 C1: "joint" counts the entry at the user's share (finance-engine `budget-entry-share.ts`). */
  ownership: z.enum(["sole", "joint"]).optional(),
  /** The user's share of a joint entry, 1 to 100; null where none is saved. */
  sharePercent: z.number().int().min(1).max(100).nullable().optional(),
  /**
   * Set on an engine-resolved line standing in for a saved fact ("take_home", "housing", "savings",
   * or "debt"). Never stored.
   */
  linked: BudgetEntryLinkKind.optional(),
  /**
   * A row the person linked to a saved fact. Its stored amount is never read: the engine resolves
   * the line from the profile or housing details.
   */
  linkKind: BudgetEntryLinkKind.nullable().optional(),
  /** The account a savings or debt line reads (an id in the same input's accounts), or null. */
  linkAccountId: z.string().nullable().optional(),
  /** The first and last month the line counts; left out where it has none. */
  startMonth: BudgetMonth.optional(),
  endMonth: BudgetMonth.optional(),
  /** New amounts from later months on. Only in the MCP input: the pack is one month's figures. */
  amountChanges: z.array(z.strictObject({ month: BudgetMonth, amount: ResponseMoney })).optional(),
  dueMonths: z.array(z.number().int().min(1).max(12)).optional(),
  oneOff: z.literal(true).optional(),
  paymentDay: BudgetPaymentDay.optional(),
});

/**
 * A linked budget line whose saved fact is not set (salary cleared, no rent saved). It has no
 * amount, so it is listed apart from `entries` and left out of every total.
 */
const ContextPackBudgetLineNotSet = ContextPackBudgetEntry.omit({ amount: true }).extend({
  notSet: z.literal(true),
});

/** A saved fact that is not in the budget yet (finance-engine `BudgetLinkOffer`, less its row ids). */
const ContextPackSavedFactNotInBudget = z.strictObject({
  link: BudgetEntryLinkKind,
  /** The saved figure the line would read, pounds a month. */
  monthly: z.number(),
  /** For housing: rent, mortgage payment or household contribution. Null for take-home pay. */
  kind: z.enum(["rent", "mortgage", "household"]).nullable(),
  /** True when the figure is the mortgage accounts' estimate. */
  paymentEstimated: z.boolean(),
});

/** `FlumpAiContextPack` from `@flump/finance-engine`, after JSON serialisation. */
export const AiContextPackDto = z.strictObject({
  metadata: z.strictObject({
    generatedAt: IsoDateTime,
    schemaVersion: z.literal("1.0.0"),
    isAnonymized: z.boolean(),
    currency: z.string(),
  }),
  baseline: EngineResult,
  /** Neutral sentences that each state a figure. The pack carries no score, grade or stage. */
  observations: z.array(z.string()),
  portfolio: z.strictObject({
    netWorth: z.number(),
    totalAssets: z.number(),
    /** The "Home (your estimate)" property account, already inside totalAssets (D3a). */
    homeEstimate: z.number(),
    totalLiabilities: z.number(),
    totalLiquidCash: z.number(),
    totalInvestments: z.number(),
    totalPensions: z.number(),
    totalConsumerDebt: z.number(),
    totalMortgageBalance: z.number(),
    /** Saved Student Loan account balances, whether or not net worth counts them. */
    totalStudentLoans: z.number(),
    /** Saving and Investment balances at the user's share (the picture's savings totals). */
    totalSavings: z.number(),
    monthlySavingsContributions: z.number(),
    /** Balance-weighted savings rate; null with no savings balance or when any savings account has no saved rate, never a default. */
    weightedSavingsRate: z.number().nullable(),
    /** The engine's saved-balance net worth series, ending in the current month. */
    monthlyHistory: z.array(EngineResult),
    /** Strict: this is the account data AI clients receive, so a leaked field must be flagged. */
    accounts: z.array(ResolvedAccountDto),
    /** The user's net worth choices the figures above were computed under. */
    netWorthBasis: NetWorthBasisDto,
    /** What net worth leaves out under those choices, in display order. */
    netWorthLeavesOut: z.array(NetWorthLeftOut),
  }),
  debtSummary: z.strictObject({
    consumerDebts: z.array(EngineResult),
    totalStartingDebtGbp: z.number(),
    /** From the picture's minimum-only schedule: no assumed extra payment. */
    monthlyMinimumsGbp: z.number().nullable(),
    monthlyMinimumsEstimated: z.boolean(),
    debtFreeDate: z.string().nullable(),
    debtFreeDateUnknownReason: z.enum(["aprUnknown", "notClearedOnMinimums"]).nullable(),
    totalInterestGbp: z.number().nullable(),
    /** On minimum payments; null whenever there is no debt-free date. */
    avalancheVsSnowballComparison: EngineResult.nullable(),
    promoCliffAlerts: z.array(EngineResult),
    studentLoanEvaluation: EngineResult.optional(),
  }),
  /** From the financial picture: null where the user has not entered the figure (never a fake 0). */
  budgetSummary: z.strictObject({
    monthlyIncome: z.number().nullable(),
    essentialBillsMonthly: z.number().nullable(),
    discretionarySpendMonthly: z.number().nullable(),
    plannedSavingsMonthly: z.number().nullable(),
    monthlySurplus: z.number().nullable(),
    safeToSpend: z
      .strictObject({
        weeklyAllowance: z.number(),
        dailyAllowance: z.number(),
        monthlyDiscretionary: z.number(),
        fixedCommitments: z.number(),
      })
      .nullable(),
    emergencyRunwayMonths: z.number().nullable(),
    /** Saved entries; a linked one carries the figure it reads from the saved fact. */
    entries: z.array(ContextPackBudgetEntry),
    /** Linked entries whose saved fact is not set. Absent from packs built before it. */
    entriesNotSet: z.array(ContextPackBudgetLineNotSet).optional(),
    /** Saved facts not counted in the budget yet. Absent from packs built before it. */
    savedFactsNotInBudget: z.array(ContextPackSavedFactNotInBudget).optional(),
  }),
  taxSummary: z.strictObject({
    currentTaxYear: z.string(),
    ukTaxCalculation: EngineResult,
    selfAssessmentLedgerSummary: EngineResult.optional(),
  }),
  /** The ISA allowance this tax year, present whether or not a salary is saved. */
  isaAllowance: z.strictObject({
    allowanceGbp: z.number(),
    /** The picture's estimate from the monthly ISA saving; null when none is saved. */
    usedGbp: z.number().nullable(),
    remainingGbp: z.number().nullable(),
  }),
});
export type AiContextPackDto = z.infer<typeof AiContextPackDto>;

/** GET /mcp-tokens/context-pack: the pack as JSON plus its Markdown rendering. */
export const ContextPackResponse = z.strictObject({
  pack: AiContextPackDto,
  markdown: z.string(),
  /**
   * The data sets the person has not shared with AI (AI data access, 20 Dec 2026). Their parts of
   * the pack are empty or zero, and the Markdown says they are not shared. Empty against an older
   * backend, which shared every part.
   */
  notShared: z.array(AiDataSet).default([]),
});
export type ContextPackResponse = z.infer<typeof ContextPackResponse>;

// Parsed request types (z.output: what a handler receives in enforce mode).
export type CreateMcpTokenRequest = z.infer<typeof CreateMcpTokenRequest>;

// --- GET /mcp/input: the raw finance-engine input, for a personal access token ----------------

/** The engine's supported tax years, held here as literals so the contract needs no engine import. */
export const McpTaxYear = z.enum([
  "2020/21",
  "2021/22",
  "2022/23",
  "2023/24",
  "2024/25",
  "2025/26",
  "2026/27",
  "2027/28",
]);

/** finance-engine `FinancialBaseline`. Strict: a field the engine gains must be listed here. */
const McpInputBaseline = z.strictObject({
  /** `anonymous-user` for an anonymised token, never the real id. */
  userId: z.string(),
  age: z.number().optional(),
  /** finance-engine SUPPORTED_UK_TAX_YEARS (checked by mcp-tokens.test.ts). */
  taxYear: McpTaxYear,
  ukRegion: z.enum(["ENGLAND_NI_WALES", "SCOTLAND"]),
  ukRegionAssumed: z.boolean().optional(),
  employmentStatus: z.enum(["PAYE", "SELF_EMPLOYED", "MIXED", "OTHER"]),
  annualGrossSalary: ResponseMoney,
  monthlyTakeHomeOverride: ResponseMoney.optional(),
  annualBonusOrSideIncome: ResponseMoney,
  housingStatus: z.enum(["RENTING", "MORTGAGE", "OWN_OUTRIGHT", "LIVING_WITH_FAMILY"]).optional(),
  monthlyHousingCost: ResponseMoney.optional(),
  propertyValue: ResponseMoney.optional(),
  mortgageBalance: ResponseMoney.optional(),
  monthlyOtherOutgoings: ResponseMoney.optional(),
  totalCashSavings: ResponseMoney.optional(),
  totalPensionPot: ResponseMoney.optional(),
  totalUnsecuredDebt: ResponseMoney.optional(),
  pensionContributionPct: z.number(),
  employerPensionMatchPct: z.number(),
  isSalarySacrifice: z.boolean(),
  studentLoanPlan: z.enum(["NONE", "PLAN_1", "PLAN_2", "PLAN_4", "PLAN_5", "POSTGRAD"]),
  propertyOwnershipSharePct: z.number(),
  financialStage: z.enum([
    "STAGE_1_DEBT_RECOVERY",
    "STAGE_2_BUFFER_BUILD",
    "STAGE_3_WEALTH_OPTIMIZE",
  ]),
  enabledModules: z.array(
    z.enum(["accounts", "debt", "budget", "pension", "mortgage", "forecast", "tax"]),
  ),
  /** finance-engine `SavedFinancialBaseline.notSet`: figures that are a stand-in 0, not saved. */
  notSet: z
    .array(
      z.enum([
        "annualGrossSalary",
        "pensionContributionPct",
        "employerPensionMatchPct",
        "isSalarySacrifice",
      ]),
    )
    .optional(),
});

/** finance-engine `ProfileFacts`: the saved answers, null where not answered. */
const McpInputProfileFacts = z.strictObject({
  annualSalary: ResponseMoney.nullable(),
  employmentType: z.enum(["employed", "self-employed", "other"]).nullable(),
  taxRegion: z.enum(["ENGLAND", "WALES", "SCOTLAND", "NORTHERN_IRELAND"]).nullable(),
  studentLoanPlans: z.array(z.string()).nullable(),
  pensionPercent: z.number().nullable(),
  isSalarySacrifice: z.boolean().nullable(),
  /** Monthly take-home typed as net pay (onboarding), or null; optional for older callers. */
  monthlyTakeHome: ResponseMoney.nullable().optional(),
  housingStatus: z.enum(["renting", "mortgage", "own_outright", "living_with_family"]).nullable(),
  monthlyHousingCost: ResponseMoney.nullable(),
  mortgageType: z.enum(["repayment", "interest-only"]).nullable(),
  propertyOwnershipShare: z.number().nullable(),
  /** False when the person's country does not use UK rules (take-home is then the typed one). */
  ukRules: z.literal(false).optional(),
});

/** One account as the engine reads it. No connection, provider or external id. */
const McpInputAccount = z.strictObject({
  id: z.string().min(1),
  /** A generic label ("Current Account #1") for an anonymised token. */
  name: z.string(),
  type: z.string(),
  balance: ResponseMoney,
  interestRate: z.number().nullable(),
  monthlyContribution: ResponseMoney.nullable(),
  termMonths: z.number().int().nullable(),
  fixedRateEndDate: z.string().nullable(),
  currency: z.string(),
  isCurrent: z.boolean(),
  /** "joint" counts the account at the user's share (finance-engine `joint-share.ts`). */
  ownership: z.enum(["sole", "joint"]).optional(),
  /** The user's share of a joint account, 0 to 100; null where none is saved. */
  sharePercent: z.number().nullable().optional(),
  /** The day a 0% deal ends ("YYYY-MM-DD"); null or left out where none is saved. */
  promoZeroPercentUntil: IsoDate.nullable().optional(),
  /** A mortgage's repayment type; null or left out where none is saved (read as repayment). */
  repaymentType: z.enum(["repayment", "interest-only"]).nullable().optional(),
  /** Sent only on an account marked as a child's money, which no total counts. */
  childMoney: z.literal(true).optional(),
  accountSubtype: z.literal("lifetime_isa").optional(),
  /** Sent only on an account the person already had before they added it (`AccountDto`). */
  heldBefore: z.literal(true).optional(),
});

/** An account the user closed: read only for the months up to the one it closed in. */
const McpInputClosedAccount = McpInputAccount.extend({ closedOn: IsoDate });

/**
 * The saved retirement plan as the engine reads it (`savedPlanInputFromRow`): the plan response
 * without its row id, user id or timestamps. Figures, ids and fixed kinds only, no free text.
 */
const McpInputRetirementPlan = RetirementPlanDto.omit({
  id: true,
  userId: true,
  createdAt: true,
  updatedAt: true,
});

/** One stored month-end value. */
const McpInputAccountDetail = z.strictObject({
  accountId: z.string().min(1),
  year: z.number().int(),
  month: z.number().int().min(1).max(12),
  value: ResponseMoney,
  source: z.string(),
});

/**
 * One tax record. Never a receipt field, and `notes` is always null (notes never go to an AI,
 * whatever the settings; typed as before for older backends). `name` is a neutral label when
 * anonymised.
 */
const McpInputTaxRecord = z.strictObject({
  id: z.string().min(1),
  type: z.enum(["income", "expense"]),
  source: z.enum(["paye", "self-employed", "rental", "savings"]),
  category: z.string(),
  name: z.string(),
  amount: ResponseMoney,
  frequency: z.enum(["one-off", "monthly", "annual"]),
  date: z.string(),
  endDate: z.string().nullable(),
  notes: z.string().nullable(),
});

/**
 * GET /mcp/input: what the MCP tools compute from (finance-engine `BuildContextPackInput`), for
 * the owner of the personal access token in the Authorization header. `token` says what that
 * token may do, so a local MCP server applies the same scopes and anonymisation as the remote one.
 */
/**
 * The saved workplace pension from salary (E33 RD6). A plain object, not strict: unknown keys are
 * dropped, so a payload from a backend older than slice 6 (which sent `ratesAssumed`) still
 * parses in a newer MCP reader.
 */
export const McpInputWorkplacePension = z.object({
  annualSalary: z.number().nonnegative(),
  employeePercent: z.number().nonnegative(),
  employerPercent: z.number().nonnegative(),
  isSalarySacrifice: z.boolean().optional(),
  passEmployerNi: z.boolean().optional(),
  /** The rates the person has not set (slice 6); each counts as no contribution. */
  notSet: z.array(z.enum(["pensionPercent", "pensionEmployerPercent"])).optional(),
});

export const McpInputResponse = z.strictObject({
  token: z.strictObject({
    /** The token's own id: the key its short ids are derived from. Null for a dev token. */
    id: Uuid.nullable(),
    scopes: z.array(z.string()),
    anonymizeInstitutions: z.boolean(),
  }),
  /**
   * Legacy: always true. Retirement is open to everyone (owner, 20 Nov 2026,
   * superseding RD9), and the local server ignores it; a local MCP server released before then
   * hides the retirement tools unless this is true, so the backend still sends it.
   */
  retirementAvailable: z.boolean().optional(),
  /** The currency every amount is in. A backend released before it was sent knew only pounds. */
  currency: Currency.default("GBP"),
  input: z.strictObject({
    baseline: McpInputBaseline,
    profileFacts: McpInputProfileFacts,
    netWorthBasis: NetWorthBasisDto,
    /**
     * The person's Breathing room choices: ids of accounts it may not draw on and of the budget
     * income lines that keep coming in. Sent only when something is chosen; left out means the
     * default, nothing chosen. A backend from before 23 December 2026 never sent them.
     */
    breathingRoomChoices: z
      .strictObject({
        excludedAccountIds: z.array(z.string()),
        keptIncomeIds: z.array(z.string()),
      })
      .optional(),
    accounts: z.array(McpInputAccount),
    /** Sent only when the user has closed an account. */
    closedAccounts: z.array(McpInputClosedAccount).optional(),
    accountDetails: z.array(McpInputAccountDetail),
    budgetEntries: z.array(ContextPackBudgetEntry),
    taxRecords: z.array(McpInputTaxRecord),
    /** The saved retirement plan, or null when none is saved. */
    retirementPlan: McpInputRetirementPlan.nullable().optional(),
    /** The saved workplace pension from salary, or null when no salary is saved (E33 RD6). */
    workplacePension: McpInputWorkplacePension.nullable().optional(),
    /** The saved birth year; left out when none is saved. */
    birthYear: z.number().int().optional(),
    /** Sent only while the Lifetime ISA bonus is counted for the person. */
    countLifetimeIsaBonus: z.literal(true).optional(),
  }),
});
export type McpInputResponse = z.infer<typeof McpInputResponse>;
