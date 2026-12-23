import { z } from "zod";
import {
  Currency,
  IsoDate,
  IsoDateTime,
  MoneyNonNegative,
  ResponseMoney,
  Uuid,
} from "../primitives.js";
import { AccountOwnership, AccountSubtype, StoredAccountType } from "./accounts.js";

/** A calendar month, "YYYY-MM". Kept here: importing the budget contract for it makes every web page load more script. */
const HouseholdMonth = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "must be YYYY-MM");

/**
 * Households for couples (E34 slice C3, plan docs/audit/plans/E34-shared-finances-research.md).
 *
 * Built and switched off: with the server's household switch off, every route here answers like a
 * route that does not exist (Nest's unknown-route 404). Only the owner turns it on, once the launch
 * conditions in apps/backend/src/config/household-gate.ts are met.
 *
 * Two equal people and no administrator (CD4, G6): there is no route to remove the other person,
 * change their settings or delete their data. Either person leaves at once, alone, and Flump tells
 * the other person nothing (CD6, G5). Nothing is shared until its owner shares it (CD1, G2): single
 * accounts, one by one, into the household view (C4). The first slice's switch that showed every
 * joint account at once, and its summary, were removed before any household was on (owner, 22 December 2026).
 *
 * Invitations are Flump's own links (CD3, I2): the inviter passes the link on themselves and Flump
 * sends no email. Nothing about the invited person is stored before they accept, and nothing about
 * the inviter (not their name, not a figure) is shown to the invited person (G8).
 */

/**
 * How long an unused invitation link works: 48 hours, replacing the plan's seven days (coordinator,
 * 25 November 2026). A link that grants a shared view should not wait long, and the inviter can
 * make a new one at any time.
 */
export const HOUSEHOLD_INVITATION_TTL_HOURS = 48;

/** A raw invitation token: 32 random bytes, base64url without padding (43 characters). */
export const HouseholdInvitationToken = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

/**
 * The caller's own membership. Never the other person's id, settings or activity (G4), and no join
 * date: the screen does not need one (the person's own export says when they joined).
 */
export const HouseholdMembershipDto = z.strictObject({
  /**
   * Retired: always false. The joint summary it switched on is gone; the field stays because a phone
   * app already installed refuses an answer without it.
   */
  sharesJointSummary: z.boolean(),
  /**
   * Who the household is with, so the accepted state says it at once (coordinator, 25 November
   * 2026): the other member's first name from their own profile, else their display name, else
   * null (the screen then says "the other person"). Nothing else about them.
   */
  withName: z.string().nullable(),
  /**
   * Whether the caller shares their own retirement estimate with the household (E34 C6). Off by
   * default; false from a backend that does not send it, which is the true state there.
   */
  sharesRetirementEstimate: z.boolean().default(false),
  /**
   * Whether the caller lets the household compare their income for the Child Benefit charge (E34
   * C6). Off by default; false from a backend that does not send it, which is the true state there.
   */
  sharesIncomeComparison: z.boolean().default(false),
  /**
   * Whether the two people use different currencies. Each then sees shared accounts, the household
   * net worth and the shared budget in their own currency, converted (`HouseholdConversion`). Retirement for two and the
   * Child Benefit comparison work from UK rules, so for these two people they answer 409
   * `household_currencies_differ`. False from a backend that does not send it, which is the true
   * state there: no country outside the UK was open.
   */
  currenciesDiffer: z.boolean().default(false),
  /**
   * The caller's own accounts that they share, so they can always see and stop their own sharing,
   * even while the household figures cannot be worked out. Null from a backend that does not send it:
   * not known, which is never the same as none.
   */
  sharedAccountIds: z.array(Uuid).nullable().default(null),
  /**
   * Those of `sharedAccountIds` whose balances from before the sharing began are shared too. Off for
   * every account until its owner chooses it. Empty from a backend that does not send it.
   */
  pastBalancesAccountIds: z.array(Uuid).default([]),
});
export type HouseholdMembershipDto = z.infer<typeof HouseholdMembershipDto>;

/** The caller's own open invitation link. The token itself is shown only once, when made. */
export const HouseholdOpenInvitationDto = z.strictObject({
  expiresAt: IsoDateTime,
});
export type HouseholdOpenInvitationDto = z.infer<typeof HouseholdOpenInvitationDto>;

/**
 * GET /household: the caller's own state. `household` is null when they are in none, which reads
 * the same whether they never joined, left, or the other person left.
 */
export const HouseholdResponse = z.strictObject({
  household: HouseholdMembershipDto.nullable(),
  invitation: HouseholdOpenInvitationDto.nullable(),
});
export type HouseholdResponse = z.infer<typeof HouseholdResponse>;

/** POST /household/invitations takes nothing: no email, name or label of the invited person (G1). */
export const CreateHouseholdInvitationRequest = z.strictObject({});
export type CreateHouseholdInvitationRequest = z.infer<typeof CreateHouseholdInvitationRequest>;

/** POST /household/invitations: the only response that carries the raw token, shown once. */
export const CreateHouseholdInvitationResponse = z.strictObject({
  token: HouseholdInvitationToken,
  expiresAt: IsoDateTime,
});
export type CreateHouseholdInvitationResponse = z.infer<typeof CreateHouseholdInvitationResponse>;

/** POST /household/invitations/preview and /accept */
export const HouseholdInvitationTokenRequest = z.strictObject({
  token: HouseholdInvitationToken,
});
export type HouseholdInvitationTokenRequest = z.infer<typeof HouseholdInvitationTokenRequest>;

/**
 * POST /household/invitations/preview: what joining shares, which is nothing (G8). No inviter
 * name and no figure. Any unusable link (expired, used, cancelled, unknown, your own) is one 410
 * `invite_unusable` that does not say which.
 */
export const HouseholdInvitationPreviewResponse = z.strictObject({
  shares: z.array(z.never()).length(0),
});
export type HouseholdInvitationPreviewResponse = z.infer<typeof HouseholdInvitationPreviewResponse>;

/**
 * POST /household/invitations/accept. 410 `invite_unusable` for any unusable link; 409
 * `already_in_household` when the caller is already in one (their own state, checked first).
 */
export const AcceptHouseholdInvitationResponse = z.strictObject({
  status: z.literal("joined"),
});
export type AcceptHouseholdInvitationResponse = z.infer<typeof AcceptHouseholdInvitationResponse>;

/** POST /household/leave takes nothing: leaving needs no reason, approval or notice (CD6). */
export const LeaveHouseholdRequest = z.strictObject({});
export type LeaveHouseholdRequest = z.infer<typeof LeaveHouseholdRequest>;

/**
 * DELETE /household/invitations and POST /household/leave: the same answer whether or not there was
 * anything to cancel or leave, so neither says anything about the other person.
 */
export const HouseholdDoneResponse = z.strictObject({
  success: z.literal(true),
});
export type HouseholdDoneResponse = z.infer<typeof HouseholdDoneResponse>;

/** An amount as its owner keeps it, before it was converted. */
export const HouseholdOriginalAmount = z.strictObject({
  amount: ResponseMoney,
  currency: Currency,
});
export type HouseholdOriginalAmount = z.infer<typeof HouseholdOriginalAmount>;

/**
 * How the amounts kept in another currency were converted into the caller's own (owner, 22 December
 * 2026). One day's rates for the whole answer, past months included, so converted amounts are
 * approximate and the screens say so, with the date.
 */
export const HouseholdConversion = z.strictObject({
  /** The caller's own currency: every amount in the answer is in it, except each `original`. */
  currency: Currency,
  /** The day the rates are for. */
  rateDate: IsoDate,
  /** How much of `currency` one unit of each other currency buys. */
  rates: z.array(z.strictObject({ currency: Currency, rate: z.number().finite().positive() })),
});
export type HouseholdConversion = z.infer<typeof HouseholdConversion>;

/**
 * POST /household/shared-accounts (E34 C4): the caller shares one of their own accounts with their
 * household, or stops sharing it. Only the account's owner can share it (G2). Any account that is
 * not the caller's own, and any id that does not exist, is the same 404 `not_found`, so the answer
 * says nothing about another person's accounts. 404 `household_not_found` when the caller is in no
 * household. Off by default for every account; pensions can be shared like any other account.
 * Starting to share needs a recent sign-in (403 `recent_login_required`); stopping never does. Only
 * balances from the month the sharing begins are shared, unless the owner adds the earlier ones
 * (`UpdateHouseholdSharedAccountPastRequest`).
 */
export const UpdateHouseholdSharedAccountRequest = z.strictObject({
  accountId: Uuid,
  shared: z.boolean(),
});
export type UpdateHouseholdSharedAccountRequest = z.infer<
  typeof UpdateHouseholdSharedAccountRequest
>;

export const UpdateHouseholdSharedAccountResponse = z.strictObject({
  accountId: Uuid,
  shared: z.boolean(),
});
export type UpdateHouseholdSharedAccountResponse = z.infer<
  typeof UpdateHouseholdSharedAccountResponse
>;

/**
 * POST /household/shared-accounts/past-balances: whether an account the caller already shares also
 * shows its balances from before the sharing began. Off until its owner turns it on, and off again
 * each time sharing starts. It never starts sharing: an account the caller does not share is the
 * same 404 `not_found` as one that does not exist. Turning it on needs a recent sign-in (403
 * `recent_login_required`); turning it off never does.
 */
export const UpdateHouseholdSharedAccountPastRequest = z.strictObject({
  accountId: Uuid,
  includesPast: z.boolean(),
});
export type UpdateHouseholdSharedAccountPastRequest = z.infer<
  typeof UpdateHouseholdSharedAccountPastRequest
>;

export const UpdateHouseholdSharedAccountPastResponse = z.strictObject({
  accountId: Uuid,
  includesPast: z.boolean(),
});
export type UpdateHouseholdSharedAccountPastResponse = z.infer<
  typeof UpdateHouseholdSharedAccountPastResponse
>;

/** One stored monthly value of a shared account, signed as stored (a liability is negative). */
export const HouseholdViewMonth = z.strictObject({
  year: z.number().int(),
  month: z.number().int().min(1).max(12),
  value: ResponseMoney,
});
export type HouseholdViewMonth = z.infer<typeof HouseholdViewMonth>;

/**
 * One account in the household view: one the caller shares, or one the other member shares. Never
 * anything about an account that is not shared (G3).
 */
export const HouseholdViewAccount = z.strictObject({
  /** The caller's own account id, so their own screens can match it; null for the other member's. */
  accountId: Uuid.nullable().default(null),
  name: z.string(),
  type: StoredAccountType,
  accountSubtype: AccountSubtype.nullable().default(null),
  /** A child's money: listed, but not in the household net worth. */
  childMoney: z.boolean().default(false),
  ownership: AccountOwnership.default("sole"),
  /** The whole balance as its owner saved it, signed as stored. */
  wholeBalance: ResponseMoney,
  /** The caller's share of their own joint account; null for a sole account or the other's. */
  myShare: ResponseMoney.nullable().default(null),
  addedBy: z.enum(["you", "other"]),
  /**
   * The account's saved monthly values, oldest first, from the month its owner began sharing it, or
   * all of them when they chose to include past balances. Months with no value are not filled in.
   */
  history: z.array(HouseholdViewMonth).default([]),
  /** What `wholeBalance` was converted from; null when it was not. */
  original: HouseholdOriginalAmount.nullable().default(null),
});
export type HouseholdViewAccount = z.infer<typeof HouseholdViewAccount>;

/** The household's net worth over the shared accounts only (buildHouseholdPicture). */
export const HouseholdViewNetWorth = z.strictObject({
  netWorth: ResponseMoney,
  totalAssets: ResponseMoney,
  totalLiabilities: ResponseMoney,
});
export type HouseholdViewNetWorth = z.infer<typeof HouseholdViewNetWorth>;

/**
 * The household net worth in one month over the shared accounts' saved values
 * (selectHouseholdNetWorthSeries, worked out as the net worth above is).
 */
export const HouseholdViewNetWorthMonth = z.strictObject({
  /** "YYYY-MM". */
  month: HouseholdMonth,
  netWorth: ResponseMoney,
  totalAssets: ResponseMoney,
  totalLiabilities: ResponseMoney,
  /** No shared account has a saved value this month: every figure is carried forward. */
  allCarried: z.boolean(),
});
export type HouseholdViewNetWorthMonth = z.infer<typeof HouseholdViewNetWorthMonth>;

/**
 * GET /household/view (E34 C4): the accounts each member shares, the caller's and the other
 * member's, and the household net worth over them. No count, placeholder or total that reveals an
 * account that is not shared (G3), and no view of the other member alone. A joint account both
 * people added may appear twice (no link between the two copies is stored yet). 404
 * `household_not_found` when the caller is in no household. Every amount is in the caller's own
 * currency; 503 `household_rates_unavailable` when one needs converting and there is no recent rate
 * for it, never a total that leaves an account out or adds two currencies.
 */
export const HouseholdViewResponse = z.strictObject({
  accounts: z.array(HouseholdViewAccount),
  netWorth: HouseholdViewNetWorth,
  /**
   * The household net worth for each month with a saved value, oldest first. Empty from a backend
   * that does not send it, so History shows no line rather than a wrong one.
   */
  netWorthHistory: z.array(HouseholdViewNetWorthMonth).default([]),
  /** Null when every amount was already in the caller's currency. */
  conversion: HouseholdConversion.nullable().default(null),
});
export type HouseholdViewResponse = z.infer<typeof HouseholdViewResponse>;

/**
 * POST /household/retirement-sharing (E34 C6): the caller shares their own retirement estimate with
 * the household, or stops. Off by default; only the caller's own choice (G2, G6). Leaving removes
 * it with the membership. A single switch, so no If-Match: POST, not PUT.
 */
export const UpdateHouseholdRetirementSharingRequest = z.strictObject({
  shares: z.boolean(),
});
export type UpdateHouseholdRetirementSharingRequest = z.infer<
  typeof UpdateHouseholdRetirementSharingRequest
>;

export const UpdateHouseholdRetirementSharingResponse = z.strictObject({
  sharesRetirementEstimate: z.boolean(),
});
export type UpdateHouseholdRetirementSharingResponse = z.infer<
  typeof UpdateHouseholdRetirementSharingResponse
>;

/**
 * POST /household/retirement-target (E34 C6): the household's own yearly retirement income target,
 * in today's prices, or null to clear it. Either member sets or clears it: members are equal, and
 * who set it is not stored (G4, G6). One figure the client sends whole, so no If-Match.
 */
export const UpdateHouseholdRetirementTargetRequest = z.strictObject({
  yearlyGbp: MoneyNonNegative.nullable(),
});
export type UpdateHouseholdRetirementTargetRequest = z.infer<
  typeof UpdateHouseholdRetirementTargetRequest
>;

export const UpdateHouseholdRetirementTargetResponse = z.strictObject({
  yearlyGbp: ResponseMoney.nullable(),
});
export type UpdateHouseholdRetirementTargetResponse = z.infer<
  typeof UpdateHouseholdRetirementTargetResponse
>;

/** A yearly figure for each growth case, in today's prices. */
export const HouseholdRetirementBand = z.strictObject({
  lower: ResponseMoney,
  middle: ResponseMoney,
  higher: ResponseMoney,
});
export type HouseholdRetirementBand = z.infer<typeof HouseholdRetirementBand>;

/**
 * One member's own estimate, from their own saved rows: figures only, never an input, an account or
 * a budget line. Their current age is not sent, but their retirement age is (while it is ahead),
 * and the other member may be able to work out roughly how old they are from it: by changing their
 * own retirement age and watching `fromLaterRetirement`. Each person's tax and State Pension stay
 * their own. The income is the one in force when the combined figure starts, so the members'
 * incomes add up to it.
 */
export const HouseholdRetirementMember = z
  .strictObject({
    addedBy: z.enum(["you", "other"]),
    /** The member's retirement age while it is still ahead; null when `alreadyRetired`. */
    retirementAge: z.number().int().nullable(),
    /** True when the member's retirement age is this year or has passed: no age is sent. */
    alreadyRetired: z.boolean(),
    /**
     * Yearly income after the member's own income tax, in force when the combined figure starts;
     * null when that tax cannot be worked out or their plan has ended by then (`incomeUnavailable`).
     */
    yearlyIncomeAfterTaxGbp: HouseholdRetirementBand.nullable(),
    /**
     * Why `yearlyIncomeAfterTaxGbp` is null: `taxNotWorkedOut` when the member's income tax could
     * not be worked out (for example Scottish rates not yet published), `planEnded` when their plan
     * has ended by the time the combined figure starts. Null when an income is given.
     */
    incomeUnavailable: z.enum(["planEnded", "taxNotWorkedOut"]).nullable(),
    /** True when `yearlyIncomeAfterTaxGbp` includes the member's own State Pension. */
    includesStatePension: z.boolean(),
    /** The member's own State Pension a year, before tax; null when it is left out of their plan. */
    statePensionYearlyGbp: ResponseMoney.nullable().default(null),
  })
  .refine((m) => (m.retirementAge === null) === m.alreadyRetired, {
    message: "retirementAge is sent only while it is ahead, and never with alreadyRetired",
    path: ["retirementAge"],
  })
  .refine((m) => (m.yearlyIncomeAfterTaxGbp === null) === (m.incomeUnavailable !== null), {
    message: "incomeUnavailable is sent exactly when yearlyIncomeAfterTaxGbp is null",
    path: ["incomeUnavailable"],
  });
export type HouseholdRetirementMember = z.infer<typeof HouseholdRetirementMember>;

/**
 * The members' after-tax incomes added together, once every sharing member has retired
 * (combineHouseholdRetirement). `fromLaterRetirement` is true when they retire in different years,
 * so the figure starts at the later one and the page says so. It carries no age or date, but it
 * does not hide timing: with the other member's retirement age, a member who changes their own can
 * work out roughly how old the other is.
 */
export const HouseholdRetirementCombined = z.strictObject({
  fromLaterRetirement: z.boolean(),
  yearlyIncomeAfterTaxGbp: HouseholdRetirementBand,
});
export type HouseholdRetirementCombined = z.infer<typeof HouseholdRetirementCombined>;

/** The first to retire's own income until both have. Never an age, a date or a count of years. */
export const HouseholdRetirementBeforeBoth = z.strictObject({
  retiredFirst: z.enum(["you", "other"]),
  yearlyIncomeAfterTaxGbp: HouseholdRetirementBand,
  includesStatePension: z.boolean(),
});
export type HouseholdRetirementBeforeBoth = z.infer<typeof HouseholdRetirementBeforeBoth>;

/** The household target and the combined figure less it, per case (null with no combined figure). */
export const HouseholdRetirementTarget = z.strictObject({
  yearlyGbp: ResponseMoney,
  differenceGbp: HouseholdRetirementBand.nullable().default(null),
});
export type HouseholdRetirementTarget = z.infer<typeof HouseholdRetirementTarget>;

/**
 * GET /household/retirement (E34 C6): the estimate of each member who shares it, the caller
 * included when they share, and the combined figure and the household target. A member who does
 * not share is left out with no placeholder, and nothing says whether they have a plan (G3): a
 * member who shares but has no estimate reads the same. 404 `household_not_found` when the caller
 * is in no household.
 */
export const HouseholdRetirementResponse = z.strictObject({
  members: z.array(HouseholdRetirementMember),
  /** Null when they retire in the same year, one shares, or the figure cannot be worked out. */
  beforeBothRetired: HouseholdRetirementBeforeBoth.nullable().default(null),
  combined: HouseholdRetirementCombined.nullable().default(null),
  target: HouseholdRetirementTarget.nullable().default(null),
});
export type HouseholdRetirementResponse = z.infer<typeof HouseholdRetirementResponse>;

/**
 * POST /household/income-comparison-sharing (E34 C6): the caller lets the household compare their
 * income for the Child Benefit charge, or stops. Off by default; only the caller's own choice (G2,
 * G6). Leaving removes it with the membership. A single switch, so no If-Match: POST, not PUT.
 */
export const UpdateHouseholdIncomeComparisonSharingRequest = z.strictObject({
  shares: z.boolean(),
});
export type UpdateHouseholdIncomeComparisonSharingRequest = z.infer<
  typeof UpdateHouseholdIncomeComparisonSharingRequest
>;

export const UpdateHouseholdIncomeComparisonSharingResponse = z.strictObject({
  sharesIncomeComparison: z.boolean(),
});
export type UpdateHouseholdIncomeComparisonSharingResponse = z.infer<
  typeof UpdateHouseholdIncomeComparisonSharingResponse
>;

/**
 * GET /household/child-benefit-charge (E34 C6): whose adjusted net income is higher this tax year,
 * from the caller's side, worked out from each member's own saved profile
 * (compareHouseholdAdjustedNetIncome). One of three words and nothing else: never an amount, a
 * percentage or an income (minimal reveal). `higherIncome` is null when either member has not
 * switched the comparison on, or either has no usable saved salary; the body is then the same
 * whichever it is, so it does not say which. Children and who claims are never sent:
 * who claims stays in the caller's own session, and a saved number of children is on the caller's
 * own profile only. 404 `household_not_found` when the caller is in no household.
 */
export const HouseholdChildBenefitChargeResponse = z.strictObject({
  higherIncome: z.enum(["you", "other", "equal"]).nullable(),
  /** The tax year the incomes were worked out at, "YYYY/YY". */
  taxYear: z.string().regex(/^\d{4}\/\d{2}$/, "must be YYYY/YY"),
});
export type HouseholdChildBenefitChargeResponse = z.infer<
  typeof HouseholdChildBenefitChargeResponse
>;

/**
 * One of the caller's own budget lines, as the sharing switches name it (E34 C5): the budget
 * entry's id, or "housing" for the housing line Budget adds from a saved rent or mortgage, which
 * has no entry of its own.
 */
export const HouseholdBudgetLineRef = z.union([Uuid, z.literal("housing")]);
export type HouseholdBudgetLineRef = z.infer<typeof HouseholdBudgetLineRef>;

/**
 * POST /household/shared-budget-lines (E34 C5): the caller shares one of their own spending,
 * savings or debt lines with their household, or stops. Off by default (G2). An income line can
 * never be shared: it answers the same 404 `not_found` as another person's line and an id that
 * does not exist. 404 `household_not_found` when the caller is in no household.
 */
export const UpdateHouseholdSharedBudgetLineRequest = z.strictObject({
  line: HouseholdBudgetLineRef,
  shared: z.boolean(),
});
export type UpdateHouseholdSharedBudgetLineRequest = z.infer<
  typeof UpdateHouseholdSharedBudgetLineRequest
>;

export const UpdateHouseholdSharedBudgetLineResponse = z.strictObject({
  line: HouseholdBudgetLineRef,
  shared: z.boolean(),
});
export type UpdateHouseholdSharedBudgetLineResponse = z.infer<
  typeof UpdateHouseholdSharedBudgetLineResponse
>;

/** One shared line that counts this month. Never its notes, dates, frequency, share or link. */
export const HouseholdBudgetLine = z.strictObject({
  /** The caller's own line, so their own screens can match it; null for the other member's. */
  line: HouseholdBudgetLineRef.nullable().default(null),
  name: z.string(),
  category: z.string(),
  /** A joint cost: `monthly` is its owner's share. */
  joint: z.boolean(),
  /** What the line comes to this month in the caller's currency, at its owner's share. */
  monthly: ResponseMoney,
  /**
   * The same in the currency its owner keeps it in, when `monthly` was converted. Null when it was
   * not, and on housing that adds mortgages kept in two currencies.
   */
  original: HouseholdOriginalAmount.nullable().default(null),
  addedBy: z.enum(["you", "other"]),
});
export type HouseholdBudgetLine = z.infer<typeof HouseholdBudgetLine>;

/** One of the caller's own lines and whether they share it. Only ever the caller's. */
export const HouseholdOwnBudgetLine = z.strictObject({
  line: HouseholdBudgetLineRef,
  name: z.string(),
  category: z.string(),
  joint: z.boolean(),
  /** In `currency`. Null when the line does not count this month or its amount is not set. */
  monthly: ResponseMoney.nullable(),
  /**
   * The currency the line is kept in, never converted: the caller's own, or that of the account it
   * is linked to. Null from a backend that does not send it: the caller's own.
   */
  currency: Currency.nullable().default(null),
  /** The line adds amounts kept in different currencies, so `monthly` is null: it has no one figure. */
  severalCurrencies: z.boolean().default(false),
  shared: z.boolean(),
});
export type HouseholdOwnBudgetLine = z.infer<typeof HouseholdOwnBudgetLine>;

/** How long the shared savings would cover the shared essential costs (combineHouseholdBudget). */
export const HouseholdBreathingRoom = z.strictObject({
  months: z.number().nonnegative(),
  moneyToDrawOn: ResponseMoney,
  monthlyEssentials: ResponseMoney,
  /** A joint item is counted, at its owner's share. */
  countsJointItems: z.boolean(),
  /** A shared debt's minimum payment is counted and is an estimate. */
  usesEstimatedMinimums: z.boolean(),
});
export type HouseholdBreathingRoom = z.infer<typeof HouseholdBreathingRoom>;

/**
 * GET /household/budget (E34 C5): the budget lines each member shares, their total, and the shared
 * breathing room. No income of either member, and so no "left over" (DECISIONS, 25 November 2026).
 * Nothing says that an item which is not shared exists (G3): `breathingRoomMissing` names the kind
 * of item not among those shared, never whose. `yours` is the caller's own lines with their
 * switches. 404 `household_not_found` when the caller is in no household.
 *
 * Amounts kept in another currency are converted into the caller's (`conversion`). When there is no
 * recent rate for one, no figure is given: `totalMonthly` is null and there are no lines,
 * categories or breathing room. `yours` is still given, so sharing can always be stopped.
 */
export const HouseholdBudgetResponse = z.strictObject({
  lines: z.array(HouseholdBudgetLine),
  /** What each category comes to a month, largest first. */
  categories: z.array(z.strictObject({ category: z.string(), monthly: ResponseMoney })),
  /** Null only when there is no recent exchange rate for an amount in it. */
  totalMonthly: ResponseMoney.nullable(),
  /** A joint line is in the total, at its owner's share. */
  countsJointLines: z.boolean(),
  breathingRoom: HouseholdBreathingRoom.nullable(),
  breathingRoomMissing: z.enum(["essentials", "savings", "both"]).nullable(),
  /** How amounts were converted; null when every amount was already in the caller's currency. */
  conversion: HouseholdConversion.nullable().default(null),
  yours: z.array(HouseholdOwnBudgetLine),
});
export type HouseholdBudgetResponse = z.infer<typeof HouseholdBudgetResponse>;

/**
 * One joint account the other member shares, as the caller's check-in may match it (E34 C5):
 * nothing the household view does not already show. `ref` is random, made when the account was
 * shared and gone when sharing stops; the other member's account id is never sent. `balance` is
 * what their record holds for this month (a debt as the positive amount owed), or null. Never a
 * date, a time or where the balance came from (G4).
 */
export const HouseholdCheckInAccount = z.strictObject({
  ref: Uuid,
  name: z.string(),
  type: StoredAccountType,
  balance: ResponseMoney.nullable(),
});
export type HouseholdCheckInAccount = z.infer<typeof HouseholdCheckInAccount>;

/**
 * GET /household/check-in (E34 C5): the joint accounts the other member shares, and which of the
 * caller's own joint accounts the caller has matched to one of them. A match is the caller's alone:
 * the other member is never told of it. 404 `household_not_found` when the caller is in no
 * household.
 */
export const HouseholdCheckInResponse = z.strictObject({
  /** The month the balances are for: the server's current London month, never anyone's activity. */
  month: HouseholdMonth,
  accounts: z.array(HouseholdCheckInAccount),
  matches: z.array(z.strictObject({ accountId: Uuid, ref: Uuid })),
});
export type HouseholdCheckInResponse = z.infer<typeof HouseholdCheckInResponse>;

/**
 * POST /household/account-matches (E34 C5): the caller says one of their own joint accounts is the
 * same as one the other member shares, or, with a null `ref`, that it is not matched. One match an
 * account: a new one takes the old one's place. Every refusal is the same 404 `not_found`: either
 * account not joint, not shared, no longer shared, not of the same kind (money or a debt), in
 * another currency, or unknown (G3). 404 `household_not_found` when the caller is in no household.
 */
export const UpdateHouseholdAccountMatchRequest = z.strictObject({
  accountId: Uuid,
  ref: Uuid.nullable(),
});
export type UpdateHouseholdAccountMatchRequest = z.infer<typeof UpdateHouseholdAccountMatchRequest>;

export const UpdateHouseholdAccountMatchResponse = z.strictObject({
  accountId: Uuid,
  ref: Uuid.nullable(),
});
export type UpdateHouseholdAccountMatchResponse = z.infer<
  typeof UpdateHouseholdAccountMatchResponse
>;
