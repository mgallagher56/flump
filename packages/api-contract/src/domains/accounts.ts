import { ratePeriodsProblem } from "@flump/finance-engine/rate-periods";
import { z } from "zod";
import { pageQueryShape } from "../pagination.js";
import {
  Currency,
  IsoDate,
  IsoDateTime,
  ENCRYPTED_NAME_LOOKALIKE_MESSAGE,
  EncryptedStoreName,
  looksLikeEncryptedName,
  Money,
  MoneyNonNegative,
  Percent,
  ResponseMoney,
  Uuid,
} from "../primitives.js";

export const ACCOUNT_TYPES = [
  "Current",
  "Saving",
  "Mortgage",
  "Loan",
  "Credit Card",
  "Owed",
  "Investment",
  "Pension",
  "Property",
  "Student Loan",
] as const;
/** The type a request may send: one of the ten. "Overdraft" is refused with a 400. */
export const AccountType = z.enum(ACCOUNT_TYPES);
/**
 * The type a response may carry. A backend from before OverdraftToCurrent1796930000000 (owner, 10
 * December 2026) may still send "Overdraft", so a newer app reading an older backend keeps parsing
 * it (section 20); this backend never sends it.
 */
export const StoredAccountType = z.enum([...ACCOUNT_TYPES, "Overdraft"]);

export const ACCOUNT_SUBTYPES = [
  "easy_access",
  "notice",
  "regular_saver",
  "fixed_term",
  "general_savings",
  "cash_isa",
  "lifetime_isa",
  "stocks_and_shares_isa",
  "general_investment",
  /** A child's ISA, on a Saving or an Investment account: always the child's money. */
  "junior_isa",
  "residential_mortgage",
  "btl_mortgage",
  /** Property kinds (system audit slice 4, L71): the home, or a property let out. */
  "home",
  "rental",
  /** Loan kinds (system audit slice 4): labels only, no figure reads them. */
  "car_finance",
  "buy_now_pay_later",
  "other_loan",
] as const;
export const AccountSubtype = z.enum(ACCOUNT_SUBTYPES);

/** The subtypes each account type takes. A subtype on any other type is refused. */
export const ACCOUNT_SUBTYPES_BY_TYPE: Readonly<
  Partial<Record<(typeof ACCOUNT_TYPES)[number], ReadonlyArray<(typeof ACCOUNT_SUBTYPES)[number]>>>
> = {
  Saving: [
    "easy_access",
    "notice",
    "regular_saver",
    "fixed_term",
    "general_savings",
    "cash_isa",
    "lifetime_isa",
    "junior_isa",
  ],
  Investment: ["stocks_and_shares_isa", "general_investment", "junior_isa"],
  Mortgage: ["residential_mortgage", "btl_mortgage"],
  Property: ["home", "rental"],
  Loan: ["car_finance", "buy_now_pay_later", "other_loan"],
};

/** How a mortgage is repaid (system audit slice 4): stored on the Mortgage account. */
export const MORTGAGE_REPAYMENT_TYPES = ["repayment", "interest-only"] as const;
export const MortgageRepaymentType = z.enum(MORTGAGE_REPAYMENT_TYPES);
export type MortgageRepaymentType = z.infer<typeof MortgageRepaymentType>;

/**
 * The account types that take a credit limit: a card's limit, or a current account's arranged
 * overdraft limit. There is no Overdraft type: saved ones became current accounts (owner, 10
 * December 2026, migration OverdraftToCurrent1796930000000).
 */
export const CREDIT_LIMIT_ACCOUNT_TYPES: ReadonlyArray<(typeof ACCOUNT_TYPES)[number]> = [
  "Credit Card",
  "Current",
];

/** The account types that take a 0% promotional interest end date: cards only. */
export const PROMO_RATE_ACCOUNT_TYPES: ReadonlyArray<(typeof ACCOUNT_TYPES)[number]> = [
  "Credit Card",
];

export const TermMonths = z.number().int().min(1).max(600);

export const STUDENT_LOAN_PLANS = ["PLAN_1", "PLAN_2", "PLAN_4", "PLAN_5", "POSTGRAD"] as const;
export const StudentLoanPlan = z.enum(STUDENT_LOAN_PLANS);

export const ACCOUNT_OWNERSHIPS = ["sole", "joint"] as const;
export const AccountOwnership = z.enum(ACCOUNT_OWNERSHIPS);
export type AccountOwnership = z.infer<typeof AccountOwnership>;

export const SharePercent = z.number().int().min(1).max(100);

/** The most rate periods one mortgage keeps: enough for decades of two-year deals. */
export const MAX_RATE_PERIODS = 40;

/**
 * One rate a mortgage charged between two dates, both days included (owner, 20 Dec 2026: rate
 * start and end dates for let property interest). Self Assessment's mortgage interest estimate
 * uses it for those days; any other day takes the account's `interestRate`.
 */
export const RatePeriod = z.strictObject({
  startDate: IsoDate,
  endDate: IsoDate,
  ratePct: Percent,
});
export type RatePeriod = z.infer<typeof RatePeriod>;

const RATE_PERIOD_PROBLEMS = {
  date: "each period needs a real start and end date",
  order: "a period's start date must be on or before its end date",
  rate: "a rate must be from 0 to 100",
  overlap: "two periods may not share a day",
} as const;

/** A mortgage's rate periods: none to `MAX_RATE_PERIODS`, no two sharing a day. */
export const RatePeriods = z
  .array(RatePeriod)
  .max(MAX_RATE_PERIODS)
  .superRefine((periods, ctx) => {
    const problem = ratePeriodsProblem(periods);
    if (problem !== null) {
      ctx.addIssue({ code: "custom", message: RATE_PERIOD_PROBLEMS[problem] });
    }
  });

/**
 * POST /accounts. Today's backend accepts any string for `type` and any JSON for `balance`;
 * the contract is the stricter shape the web actually sends.
 */
export const CreateAccountRequest = z.strictObject({
  name: EncryptedStoreName,
  type: AccountType,
  /** Optional subtype (e.g. easy_access, cash_isa, stocks_and_shares_isa, residential_mortgage, btl_mortgage). */
  accountSubtype: AccountSubtype.nullish(),
  /**
   * Saving and Investment accounts only: the money is a child's, so no total of the person's own
   * counts it. Always true for a Junior ISA.
   */
  childMoney: z.boolean().optional(),
  /**
   * Whether the person already had this account (or owed it) before they added it. Yes counts its
   * first recorded balance in the earlier months of every history too, so adding it is no change in
   * net worth; no (new money, such as a bonus) makes its whole balance a change. Yes when left out.
   */
  heldBefore: z.boolean().optional(),
  /**
   * Either sign is accepted. The backend stores a liability (Mortgage, Credit Card, Loan,
   * Student Loan) as minus its absolute value and keeps any other type's sign (BE-05
   * stored-balance rule, E23 C-15).
   */
  balance: Money,
  currency: Currency.nullish(),
  interestRate: Percent.nullish(),
  monthlyContribution: MoneyNonNegative.nullish(),
  /**
   * Credit Card and Current accounts: optional credit or arranged overdraft limit
   * (usable even at a £0 balance). On a Current account `interestRate` is the overdraft's rate.
   */
  creditLimit: MoneyNonNegative.nullish(),
  /** Credit Card accounts: optional 0% promotional interest end date (YYYY-MM-DD). */
  promoZeroPercentUntil: IsoDate.nullish(),
  /** Student Loan accounts only. */
  studentLoanPlan: StudentLoanPlan.nullish(),
  ownership: AccountOwnership.optional(),
  sharePercent: SharePercent.nullish(),
  isCurrent: z.boolean().optional(),
  /** Mortgages and loans: whole months, 1 to 600 (the service enforces the same range). */
  termMonths: TermMonths.nullish(),
  fixedRateEndDate: IsoDate.nullish(),
  /**
   * Mortgage accounts only: the Property account the mortgage is on, one of the caller's own
   * (system audit slice 4). Null means not linked.
   */
  linkedAccountId: Uuid.nullish(),
  /** Mortgage accounts only. */
  repaymentType: MortgageRepaymentType.nullish(),
  connectionId: Uuid.nullish(),
  externalAccountId: z.string().max(255).nullish(),
});

/**
 * PATCH and PUT /accounts/:id. Absent means "leave alone". `null` is accepted only on nullable
 * columns; `null` on name, type or balance is a contract violation (it hits a NOT NULL column).
 * `currency: null` is tolerated because the service treats it as "not provided".
 */
export const UpdateAccountRequest = z.strictObject({
  name: EncryptedStoreName.optional(),
  type: AccountType.optional(),
  accountSubtype: AccountSubtype.nullish(),
  /** Saving and Investment accounts only; a type change to any other type clears it. */
  childMoney: z.boolean().optional(),
  /** Whether the person already had it before they added it; see `CreateAccountRequest`. */
  heldBefore: z.boolean().optional(),
  /** Either sign is accepted; stored by the same rule as on create (a type change re-signs it). */
  balance: Money.optional(),
  currency: Currency.nullish(),
  interestRate: Percent.nullish(),
  monthlyContribution: MoneyNonNegative.nullish(),
  creditLimit: MoneyNonNegative.nullish(),
  promoZeroPercentUntil: IsoDate.nullish(),
  /** Student Loan accounts only. */
  studentLoanPlan: StudentLoanPlan.nullish(),
  ownership: AccountOwnership.optional(),
  sharePercent: SharePercent.nullish(),
  isCurrent: z.boolean().optional(),
  termMonths: TermMonths.nullish(),
  fixedRateEndDate: IsoDate.nullish(),
  /**
   * Mortgage accounts only: the rates it charged between dates. The whole list replaces the saved
   * one; an empty list or null clears it.
   */
  ratePeriods: RatePeriods.nullish(),
  linkedAccountId: Uuid.nullish(),
  repaymentType: MortgageRepaymentType.nullish(),
  externalAccountId: z.string().max(255).nullish(),
  /**
   * True closes the account: it keeps its recorded months, its balance and monthly amount become
   * £0 from today, and it is left out of today's accounts. False opens a closed one again, at £0
   * unless a balance is sent with it. A closed account takes no other change (409).
   */
  closed: z.boolean().optional(),
});

/**
 * POST /accounts/mortgage-with-property: a mortgage and the property it is on, created and linked
 * in one transaction (system audit slice 4; replaces the browser's two calls from PR 779). The
 * property takes the mortgage's ownership and share unless it is given its own (decision 14
 * option B: a suggestion when the pair is first set up; either can differ afterwards). Its kind
 * follows the mortgage's: a buy-to-let mortgage's property is a rental, any other is the home.
 */
export const CreateMortgageWithPropertyRequest = z.strictObject({
  mortgage: CreateAccountRequest.omit({
    type: true,
    linkedAccountId: true,
    connectionId: true,
    externalAccountId: true,
  }),
  property: z.strictObject({
    name: EncryptedStoreName.optional(),
    /** The whole property's value, above 0. */
    balance: MoneyNonNegative.refine((v) => v > 0, "balance must be above 0"),
    ownership: AccountOwnership.optional(),
    sharePercent: SharePercent.nullish(),
  }),
});

/**
 * One side of `POST /accounts/home-pair`. With `accountId`, the changes to one of the caller's
 * own rows of that side's type, conditional on `expectedUpdatedAt` when given (the row's ETag
 * value). Without it, a new row (its `name` is required). The type is the side's and the link is
 * the route's job, so neither is taken here.
 */
export const HomePairSide = z.strictObject({
  accountId: Uuid.optional(),
  expectedUpdatedAt: IsoDateTime.optional(),
  fields: UpdateAccountRequest.omit({
    type: true,
    linkedAccountId: true,
    externalAccountId: true,
    closed: true,
  }),
});

/**
 * POST /accounts/home-pair: a home and its mortgage saved together from the combined home form
 * (owner, 10 December 2026: "Two rows, one form"), in one transaction. Each side updates a saved
 * row or adds a new one; when both sides are sent the mortgage ends linked to the property.
 * Ownership and share are each side's own (decision 14 option B).
 */
export const SaveHomePairRequest = z
  .strictObject({
    property: HomePairSide.optional(),
    mortgage: HomePairSide.optional(),
    /**
     * The saved property's other mortgages (each already linked to it), given the new kind when
     * the form's kind changes, so every mortgage on the property follows it.
     */
    otherMortgages: z
      .array(HomePairSide.extend({ accountId: Uuid }))
      .max(50)
      .optional(),
  })
  .refine((body) => body.property !== undefined || body.mortgage !== undefined, {
    message: "property or mortgage is required",
  })
  .refine((body) => !body.otherMortgages?.length || body.property?.accountId !== undefined, {
    message: "otherMortgages needs the saved property they are on",
  });

/**
 * POST /accounts/home-pair/delete: a home and its mortgages deleted together, in one transaction.
 * A property is deleted only with every mortgage linked to it named in `mortgageIds`, so no
 * mortgage is unlinked or removed without the person being told.
 */
export const DeleteHomePairRequest = z
  .strictObject({
    propertyId: Uuid.optional(),
    mortgageIds: z.array(Uuid).max(50).optional(),
  })
  .refine((body) => body.propertyId !== undefined || (body.mortgageIds?.length ?? 0) > 0, {
    message: "propertyId or mortgageIds is required",
  });

// ---------------------------------------------------------------------------------------------
// Responses (the 2xx JSON body after JSON.stringify: Date -> ISO string, decimals as numbers).
// ---------------------------------------------------------------------------------------------

/** A computed or stored amount in a response: finite, not held to the 2-dp request rule (D9). */
const Amount = ResponseMoney;
/** A rate in a response (4.5 means 4.5%), not money. */
const Rate = z.number().finite();
const Int = z.number().int();

/** The caller's own user id (an identity-provider id, not always a UUID). */
const OwnerId = z.string().min(1);

export const ACCOUNT_DETAIL_SOURCES = [
  "onboarding",
  "manual",
  "connected",
  "backfill",
  "agent",
  /** R2-5 check-in: "No change" recorded last month's figure again. */
  "confirmed",
  /** R2-5 check-in: a loan balance worked out from its rate and payment, which the user kept. */
  "calculated",
] as const;
export const AccountDetailSource = z.enum(ACCOUNT_DETAIL_SOURCES);

/** One monthly value of an account (the `account_details` row as stored). */
export const AccountDetailDto = z.strictObject({
  id: Int,
  accountId: Uuid,
  userId: OwnerId,
  year: Int,
  month: Int.min(1).max(12),
  /** Signed: a liability's history is stored negative (BE-05 stored-balance rule). */
  value: Amount,
  asOfDate: IsoDate,
  source: AccountDetailSource,
  /** The import batch that wrote the value (E17 PR C), else null. */
  importBatchId: Uuid.nullable(),
  updatedAt: IsoDateTime,
});
export type AccountDetailDto = z.infer<typeof AccountDetailDto>;

// No `userId` or `externalAccountId` (BE-09, audit L3): the caller knows who they are, and the
// provider's account id is an internal sync key.
const accountShape = {
  id: Uuid,
  name: z.string(),
  type: StoredAccountType,
  /** Optional so a response from a backend without the column still parses. */
  accountSubtype: AccountSubtype.nullish(),
  /** A child's money, in none of the person's totals. False from a backend without the column. */
  childMoney: z.boolean().default(false),
  /**
   * The person already had it before they added it, so the months before its first recorded balance
   * count that balance. False for an account added before 25 December 2026, whose history starts in
   * its first recorded month, and from a backend without the column.
   */
  heldBefore: z.boolean().default(false),
  /**
   * Signed: a liability (Mortgage, Credit Card, Loan, Student Loan) is always negative
   * (BE-05 stored-balance rule, enforced by a database check); other types keep their sign.
   */
  balance: Amount,
  interestRate: Rate.nullable(),
  monthlyContribution: Amount.nullable(),
  creditLimit: Amount.nullish(),
  promoZeroPercentUntil: IsoDate.nullish(),
  termMonths: Int.nullable(),
  fixedRateEndDate: IsoDate.nullable(),
  /**
   * Mortgage accounts: the rates it charged between dates, earliest first; null when none are set.
   * Defaults to null, which is true of a response from a backend without the column.
   */
  ratePeriods: z.array(RatePeriod).nullable().default(null),
  isCurrent: z.boolean(),
  currency: Currency,
  studentLoanPlan: StudentLoanPlan.nullable(),
  ownership: AccountOwnership.default("sole"),
  sharePercent: SharePercent.nullable().default(null),
  /** Mortgage accounts: the linked Property account. Optional so an older response still parses. */
  linkedAccountId: Uuid.nullish(),
  /** Mortgage accounts: how it is repaid, or null when not set. */
  repaymentType: MortgageRepaymentType.nullish(),
  /**
   * The day the person closed the account, or null while it is open. Defaults to null, which is
   * true of a response from a backend without the column.
   */
  closedOn: IsoDate.nullable().default(null),
  connectionId: Uuid.nullable(),
  createdAt: IsoDateTime,
  /** The resource version: `If-Match: "<updatedAt>"` makes an update conditional (BE-09). */
  updatedAt: IsoDateTime,
};

/** An account as create, update and the balance check-in return it. */
export const AccountDto = z.strictObject(accountShape);
export type AccountDto = z.infer<typeof AccountDto>;

/** An account with its monthly history, as the reads return it. */
export const AccountWithDetailsDto = z.strictObject({
  ...accountShape,
  details: z.array(AccountDetailDto),
});
export type AccountWithDetailsDto = z.infer<typeof AccountWithDetailsDto>;

/** GET /accounts */
export const AccountListResponse = z.array(AccountWithDetailsDto);
export type AccountListResponse = z.infer<typeof AccountListResponse>;

/**
 * How much monthly history `GET /accounts` returns with each account (system audit slice 9,
 * DB-12): `none` an empty list, `latest` the newest recorded month only, `all` every month oldest
 * first. Leaving it out means `all`, the answer before the option existed, so no caller changes.
 * `details` is always present in the response; only its length changes.
 */
export const ACCOUNT_DETAILS_OPTIONS = ["none", "latest", "all"] as const;
export const AccountDetailsOption = z.enum(ACCOUNT_DETAILS_OPTIONS);
export type AccountDetailsOption = z.infer<typeof AccountDetailsOption>;

/** GET /accounts query: the paging fields and the `details` option. */
export const AccountListQuery = z.strictObject({
  ...pageQueryShape("accounts"),
  details: AccountDetailsOption.optional(),
});
export type AccountListQuery = z.infer<typeof AccountListQuery>;

/** GET /accounts/:id */
export const AccountResponse = AccountWithDetailsDto;
export type AccountResponse = z.infer<typeof AccountResponse>;

/** GET /account-details and GET /accounts/:id/details */
export const AccountDetailListResponse = z.array(AccountDetailDto);
export type AccountDetailListResponse = z.infer<typeof AccountDetailListResponse>;

/** POST /accounts */
export const CreateAccountResponse = AccountDto;
export type CreateAccountResponse = z.infer<typeof CreateAccountResponse>;

/** PATCH and PUT /accounts/:id */
export const UpdateAccountResponse = AccountDto;
export type UpdateAccountResponse = z.infer<typeof UpdateAccountResponse>;

/** POST /accounts/mortgage-with-property */
export const CreateMortgageWithPropertyResponse = z.strictObject({
  mortgage: AccountDto,
  property: AccountDto,
});
export type CreateMortgageWithPropertyResponse = z.infer<typeof CreateMortgageWithPropertyResponse>;

/** POST /accounts/home-pair: both rows as saved, null for a side not sent. */
export const SaveHomePairResponse = z.strictObject({
  property: AccountDto.nullable(),
  mortgage: AccountDto.nullable(),
  /** The other mortgages sent, as saved; absent when none were sent. */
  otherMortgages: z.array(AccountDto).optional(),
});
export type SaveHomePairResponse = z.infer<typeof SaveHomePairResponse>;

/** POST /accounts/home-pair/delete */
export const DeleteHomePairResponse = z.strictObject({ success: z.literal(true) });
export type DeleteHomePairResponse = z.infer<typeof DeleteHomePairResponse>;

/** DELETE /accounts/:id */
export const DeleteAccountResponse = z.strictObject({ success: z.literal(true) });
export type DeleteAccountResponse = z.infer<typeof DeleteAccountResponse>;

/**
 * Account goal (E35 Set 2): an optional user-set target on an account, such as a holiday or a
 * purchase. An account can hold several goals (owner, 10 Dec 2026), up to `MAX_GOALS_PER_ACCOUNT`.
 */
export const AccountGoalDto = z.strictObject({
  id: Uuid,
  accountId: Uuid,
  targetAmount: ResponseMoney.nullable(),
  targetDate: IsoDate.nullable(),
  label: z.string().max(120).nullable(),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});
export type AccountGoalDto = z.infer<typeof AccountGoalDto>;

/** The most goals one account holds; a create past it is refused with a 409. */
export const MAX_GOALS_PER_ACCOUNT = 20;

/**
 * The most goals one user holds across their accounts, so `GET /account-goals` stays a small
 * whole list; a create past it is refused with a 409.
 */
export const MAX_GOALS_PER_USER = 100;

const goalLabel = z
  .string()
  .trim()
  .max(120)
  .refine((value) => !looksLikeEncryptedName(value), ENCRYPTED_NAME_LOOKALIKE_MESSAGE);

/** POST /accounts/:id/goals and PATCH /account-goals/:id: a field left out keeps its value. */
export const AccountGoalRequest = z.strictObject({
  targetAmount: MoneyNonNegative.nullish(),
  targetDate: IsoDate.nullish(),
  label: goalLabel.nullish(),
});
export type AccountGoalRequest = z.infer<typeof AccountGoalRequest>;

/** POST /accounts/:id/goals and PATCH /account-goals/:id */
export const AccountGoalResponse = z.strictObject({
  goal: AccountGoalDto,
});
export type AccountGoalResponse = z.infer<typeof AccountGoalResponse>;

/** GET /account-goals (every goal of the user's) and GET /accounts/:id/goals, oldest first. */
export const AccountGoalListResponse = z.strictObject({
  goals: z.array(AccountGoalDto),
});
export type AccountGoalListResponse = z.infer<typeof AccountGoalListResponse>;

/** DELETE /account-goals/:id */
export const DeleteAccountGoalResponse = z.strictObject({
  deleted: z.boolean(),
});
export type DeleteAccountGoalResponse = z.infer<typeof DeleteAccountGoalResponse>;

export const ACCOUNT_CATEGORIES = [
  "cash",
  "savings",
  "investments",
  "pensions",
  "debt",
  "mortgages",
  "property",
  "studentLoans",
  "other",
] as const;
export const AccountCategory = z.enum(ACCOUNT_CATEGORIES);

/** finance-engine `ResolvedAccount`. */
export const ResolvedAccountDto = z.strictObject({
  id: z.string().min(1),
  name: z.string(),
  rawType: StoredAccountType,
  category: AccountCategory,
  isAsset: z.boolean(),
  isLiability: z.boolean(),
  nominalBalance: Amount,
  /** Contribution to net worth under the user's own choices (0 when left out). */
  netWorthBalance: Amount,
  latestBalance: Amount,
  /** The person's share (0-100) the balances are already taken at: 100 when sole (E34). */
  sharePercent: z.number().min(0).max(100),
  overdrawnAmount: Amount,
  interestRate: Rate,
  interestRateKnown: z.boolean(),
  monthlyContribution: Amount,
  monthlyContributionKnown: z.boolean(),
  currency: Currency,
  /** Absent when the account has no monthly history. */
  latestMonth: Int.min(1).max(12).optional(),
  latestYear: Int.optional(),
  history: z.array(z.strictObject({ year: Int, month: Int.min(1).max(12), value: Amount })),
});
export type ResolvedAccountDto = z.infer<typeof ResolvedAccountDto>;

/**
 * finance-engine `ContextPackLeftOut`: every `NetWorthLeftOut` but "pension" and
 * "childSavings". The list is closed, so a new value would break apps built before it; a left-out
 * pension is read from `netWorthBasis.countPension` instead, and a child's account says so in
 * its name.
 */
export const NetWorthLeftOut = z.enum(["property", "mortgage", "studentLoan", "homeValueMissing"]);
export type NetWorthLeftOut = z.infer<typeof NetWorthLeftOut>;

/** finance-engine `MonthlyPortfolioHistoryPoint`. */
export const PortfolioHistoryPointDto = z.strictObject({
  year: Int,
  month: Int.min(1).max(12),
  /** "Jan 2026" */
  label: z.string(),
  netWorth: Amount,
  totalAssets: Amount,
  totalLiabilities: Amount,
});
export type PortfolioHistoryPointDto = z.infer<typeof PortfolioHistoryPointDto>;

// Parsed request types (z.output: what a handler receives in enforce mode).
export type CreateAccountRequest = z.infer<typeof CreateAccountRequest>;
export type UpdateAccountRequest = z.infer<typeof UpdateAccountRequest>;
export type CreateMortgageWithPropertyRequest = z.infer<typeof CreateMortgageWithPropertyRequest>;
export type SaveHomePairRequest = z.infer<typeof SaveHomePairRequest>;
export type DeleteHomePairRequest = z.infer<typeof DeleteHomePairRequest>;

/**
 * `stage_changes` edit of an `account` (agent change sets PR G): UpdateAccountRequest narrowed to
 * the account's name and financial details. Never the balance (a month's balance is the `balance`
 * kind), the currency, or any bank connection field. `closed` is sent with no other field.
 */
export const UpdateAccountChangeRequest = UpdateAccountRequest.pick({
  name: true,
  type: true,
  accountSubtype: true,
  childMoney: true,
  interestRate: true,
  monthlyContribution: true,
  creditLimit: true,
  promoZeroPercentUntil: true,
  studentLoanPlan: true,
  ownership: true,
  sharePercent: true,
  termMonths: true,
  fixedRateEndDate: true,
  repaymentType: true,
  ratePeriods: true,
  linkedAccountId: true,
  heldBefore: true,
  closed: true,
});
export type UpdateAccountChangeRequest = z.infer<typeof UpdateAccountChangeRequest>;

/**
 * `stage_changes` add of a `savings_goal` on one of the user's accounts: AccountGoalRequest without
 * the label (an encrypted name column, so never staged as plain text), with the account's id.
 */
export const CreateSavingsGoalChangeRequest = AccountGoalRequest.omit({ label: true }).extend({
  accountId: Uuid,
});
export type CreateSavingsGoalChangeRequest = z.infer<typeof CreateSavingsGoalChangeRequest>;

/** `stage_changes` edit of a `savings_goal`: AccountGoalRequest without the label. */
export const UpdateSavingsGoalChangeRequest = AccountGoalRequest.omit({ label: true });
export type UpdateSavingsGoalChangeRequest = z.infer<typeof UpdateSavingsGoalChangeRequest>;

/**
 * A debt's paid-off-by month (owner, 18 Dec 2026), as the Debt page saves it: the first day of the
 * month, YYYY-MM-01.
 */
const PayoffMonthDate = IsoDate.refine((day) => day.endsWith("-01"), {
  message: "must be the first day of a month (YYYY-MM-01)",
});

/**
 * `stage_changes` add of a `debt_payoff_goal`: the paid-off-by month of one of the user's credit
 * cards, loans or mortgages (never a student loan), stored as that account's goal with this date
 * and no amount. A debt holds one.
 */
export const CreateDebtPayoffGoalChangeRequest = z.strictObject({
  accountId: Uuid,
  targetDate: PayoffMonthDate,
});
export type CreateDebtPayoffGoalChangeRequest = z.infer<typeof CreateDebtPayoffGoalChangeRequest>;

/** `stage_changes` edit of a `debt_payoff_goal`: a new month. */
export const UpdateDebtPayoffGoalChangeRequest = z.strictObject({
  targetDate: PayoffMonthDate,
});
export type UpdateDebtPayoffGoalChangeRequest = z.infer<typeof UpdateDebtPayoffGoalChangeRequest>;
