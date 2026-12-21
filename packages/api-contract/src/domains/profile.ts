import { z } from "zod";
import {
  hasAtMostTwoDecimals,
  IsoDate,
  IsoDateTime,
  Money,
  MoneyNonNegative,
  PensionPercent,
  Percent,
  ResponseMoney,
  Uuid,
} from "../primitives.js";
import { AskQuestionId, AskSavedAnswer } from "./ask.js";
import { EntitlementPlan, EntitlementSource, EntitlementStatus } from "./billing.js";
import { MAX_BUDGET_CATEGORY_NAME_LENGTH, MAX_CUSTOM_BUDGET_CATEGORIES } from "./budget.js";
import { INTRO_KEYS } from "./intro.js";
import { PHONE_TAB_COUNT, PHONE_TAB_KEYS } from "./phone-tabs.js";
import { QUICK_ACTION_KEYS, QUICK_ACTION_MAX } from "./quick-actions.js";
import {
  RetirementGrowthRatesSchema,
  RetirementHousingOverrideSchema,
  RetirementTargetSchema,
} from "./retirement.js";

const AvatarUrl = z
  .string()
  .max(262_144 + 64)
  .refine(
    (v) =>
      /^https:\/\//.test(v) ? v.length <= 2048 : /^data:image\/(png|jpeg|webp);base64,/.test(v),
    "must be an https URL or a png, jpeg or webp data URL",
  );

const ShortText = z.string().trim().max(120);
const PageKeyList = z.array(z.string().min(1).max(64)).max(20);

/**
 * The home sections, in their default order. A saved section order holds only these, each once
 * (empty means the default order). A refinement rather than an enum, so the published request
 * schema keeps its shape; the check runs on every PATCH all the same.
 */
export const DASHBOARD_SECTION_KEYS = [
  "debt",
  "mortgage",
  "savings",
  "pension",
  "tax",
  "budget",
  "accounts",
] as const;

/** Breathing room's chosen ids: account ids and budget row ids, each at most once in practice. */
export const MAX_BREATHING_ROOM_CHOICE_IDS = 200;
const BreathingRoomIdList = z.array(z.string().min(1).max(128)).max(MAX_BREATHING_ROOM_CHOICE_IDS);
const SectionOrder = PageKeyList.refine(
  (keys) =>
    new Set(keys).size === keys.length &&
    keys.every((k) => (DASHBOARD_SECTION_KEYS as ReadonlyArray<string>).includes(k)),
  { message: "Each section may appear once, and only known sections." },
);

/** The three middle tabs of the phone bottom bar: known pages, each once, exactly three. */
const PhoneTabs = z
  .array(z.enum(PHONE_TAB_KEYS))
  .length(PHONE_TAB_COUNT)
  .refine((keys) => new Set(keys).size === keys.length, { message: "Each tab may appear once." });

/** The phone quick actions: known actions, each once, none up to four. */
const QuickActions = z
  .array(z.enum(QUICK_ACTION_KEYS))
  .max(QUICK_ACTION_MAX)
  .refine((keys) => new Set(keys).size === keys.length, {
    message: "Each quick action may appear once.",
  });

/** The intros the person has seen: known intros, each once. */
const IntrosSeen = z
  .array(z.enum(INTRO_KEYS))
  .max(INTRO_KEYS.length)
  .refine((keys) => new Set(keys).size === keys.length, { message: "Each intro may appear once." });

/** How often pay arrives (finance-engine PAY_FREQUENCIES). "four-weekly" is every 4 weeks. */
export const PayFrequency = z.enum(["monthly", "four-weekly", "fortnightly", "weekly"]);
export type PayFrequency = z.infer<typeof PayFrequency>;

/** A set salary, or an hourly rate times the hours worked (finance-engine PAY_BASES). */
export const PayBasis = z.enum(["salary", "hourly"]);
export type PayBasis = z.infer<typeof PayBasis>;

/** An hourly rate in pounds: up to £1,000,000 (finance-engine MAX_HOURLY_RATE). */
export const HourlyRate = MoneyNonNegative.refine((v) => v <= 1_000_000, "at most 1,000,000");

/** Hours worked in a usual week: 0 to every hour of the week, to the quarter hour or finer. */
export const HoursAWeek = z
  .number()
  .finite()
  .min(0)
  .max(168)
  .refine(hasAtMostTwoDecimals, "at most 2 decimal places");

/**
 * One stretch in the hours log: a week or a month of hours worked, for hourly pay. Both ends are
 * counted; a stretch is at most 31 days, and at most every hour of those days.
 */
export const PAY_HOURS_MAX_DAYS = 31;

const payHoursDays = (start: string, end: string): number =>
  Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000) + 1;

/** The earliest day a logged stretch may start: well before anyone's current pay. */
export const PAY_HOURS_EARLIEST = "2000-01-01";
export const CreatePayHoursRequest = z
  .strictObject({
    /** Not before PAY_HOURS_EARLIEST; the server also refuses a stretch that ends after today. */
    periodStart: IsoDate.refine((day) => day >= PAY_HOURS_EARLIEST, {
      message: `periodStart must be on or after ${PAY_HOURS_EARLIEST}`,
    }),
    periodEnd: IsoDate,
    hours: z
      .number()
      .finite()
      .min(0)
      .max(24 * PAY_HOURS_MAX_DAYS)
      .refine(hasAtMostTwoDecimals, "at most 2 decimal places"),
  })
  .refine((v) => v.periodEnd >= v.periodStart, {
    message: "periodEnd must be on or after periodStart",
    path: ["periodEnd"],
  })
  .refine((v) => payHoursDays(v.periodStart, v.periodEnd) <= PAY_HOURS_MAX_DAYS, {
    message: `a stretch is at most ${PAY_HOURS_MAX_DAYS} days`,
    path: ["periodEnd"],
  })
  .refine((v) => v.hours <= 24 * payHoursDays(v.periodStart, v.periodEnd), {
    message: "hours must fit in the days of the stretch",
    path: ["hours"],
  });
export type CreatePayHoursRequest = z.infer<typeof CreatePayHoursRequest>;

/**
 * `stage_changes` add of a `pay_hours_entry`: one stretch of the hours log, the app's own
 * POST /user-profile/pay-hours body.
 */
export const CreatePayHoursChangeRequest = CreatePayHoursRequest;
export type CreatePayHoursChangeRequest = z.infer<typeof CreatePayHoursChangeRequest>;

/**
 * `stage_changes` edit of a `pay_hours_entry`: any of the stretch's fields. The stretch as it would
 * be saved (the edit's values over the saved ones) keeps the add's rules, checked at staging.
 */
export const UpdatePayHoursChangeRequest = z
  .strictObject({
    periodStart: IsoDate.refine((day) => day >= PAY_HOURS_EARLIEST, {
      message: `periodStart must be on or after ${PAY_HOURS_EARLIEST}`,
    }),
    periodEnd: IsoDate,
    hours: z
      .number()
      .finite()
      .min(0)
      .max(24 * PAY_HOURS_MAX_DAYS)
      .refine(hasAtMostTwoDecimals, "at most 2 decimal places"),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "send at least one field");
export type UpdatePayHoursChangeRequest = z.infer<typeof UpdatePayHoursChangeRequest>;

/** Whether a whole stretch keeps the add's rules (the checks CreatePayHoursRequest makes). */
export function isValidPayHoursStretch(stretch: {
  periodStart: string;
  periodEnd: string;
  hours: number;
}): boolean {
  return CreatePayHoursRequest.safeParse(stretch).success;
}

export const PayHoursEntryDto = z.strictObject({
  id: Uuid,
  periodStart: IsoDate,
  periodEnd: IsoDate,
  hours: z.number().finite(),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});
export type PayHoursEntryDto = z.infer<typeof PayHoursEntryDto>;

/** GET /user-profile/pay-hours: the newest stretches first, at most PAY_HOURS_LIST_LIMIT. */
export const PAY_HOURS_LIST_LIMIT = 60;
export const PayHoursListResponse = z.strictObject({
  entries: z.array(PayHoursEntryDto),
  /** The average the salary uses (finance-engine averageLoggedHoursAWeek); null with no log. */
  loggedHoursAWeek: z.number().finite().nullable(),
});
export type PayHoursListResponse = z.infer<typeof PayHoursListResponse>;

/** POST and DELETE answer with the list as it now stands, so a screen redraws from one reply. */
export const PayHoursChangeResponse = PayHoursListResponse;
export type PayHoursChangeResponse = PayHoursListResponse;

/** Where the person lives. Null (not answered) is never read as renting. */
export const HousingStatus = z.enum(["renting", "mortgage", "own_outright", "living_with_family"]);

/**
 * PATCH /user-profile: every field `UserProfileService.updateProfile` reads. Unknown keys are
 * rejected (BE-09). Both `null` and absent are accepted on nullable columns.
 */
export const UpdateProfileRequest = z.strictObject({
  firstName: ShortText.nullish(),
  lastName: ShortText.nullish(),
  avatarUrl: AvatarUrl.nullish(),
  currency: z.string().length(3).optional(),
  country: z.string().min(2).max(2).optional(),
  employmentType: z.enum(["employed", "self-employed", "other"]).nullish(),
  annualSalary: Money.nullish(),
  /** How often pay arrives; the salary stays a yearly figure. */
  payFrequency: PayFrequency.optional(),
  /** "hourly": the salary is worked out from the hourly rate and hours, never typed. */
  payBasis: PayBasis.optional(),
  hourlyRate: HourlyRate.nullish(),
  usualHoursAWeek: HoursAWeek.nullish(),
  monthlyTakeHome: Money.nullish(),
  secondIncomeMonthly: Money.nullish(),
  hasRentalIncome: z.boolean().optional(),
  rentalIncomeMonthly: Money.nullish(),
  hasMortgage: z.boolean().optional(),
  mortgageType: z.enum(["repayment", "interest-only"]).optional(),
  propertyOwnershipShare: Percent.optional(),
  // null clears an answer back to "not set" (owner decision 3; the columns have no default).
  pensionPercent: PensionPercent.nullish(),
  pensionEmployerPercent: PensionPercent.nullish(),
  isSalarySacrifice: z.boolean().nullish(),
  isSalarySacrificeEmployerNi: z.boolean().optional(),
  enabledPages: PageKeyList.optional(),
  dashboardWidgets: PageKeyList.optional(),
  dashboardWidgetOrder: SectionOrder.optional(),
  customBudgetCategories: z
    .array(z.string().min(1).max(MAX_BUDGET_CATEGORY_NAME_LENGTH))
    .max(MAX_CUSTOM_BUDGET_CATEGORIES)
    .optional(),
  onboardingCompleted: z.boolean().optional(),
  // E23 D06/D07 profile facts (null clears a fact back to "not set").
  taxRegion: z.enum(["ENGLAND", "WALES", "SCOTLAND", "NORTHERN_IRELAND"]).nullish(),
  birthYear: z.number().int().min(1900).max(2100).nullish(),
  /** UX Batch E: day of the month the check-in falls on (null = the 1st). */
  checkInDay: z.number().int().min(1).max(31).nullish(),
  studentLoanPlans: z
    .array(z.enum(["PLAN_1", "PLAN_2", "PLAN_4", "PLAN_5", "POSTGRAD"]))
    .max(5)
    .nullish(),
  housingStatus: HousingStatus.nullish(),
  monthlyHousingCost: Money.nullish(),
  monthlyOtherOutgoings: Money.nullish(),
  /**
   * Net worth choices: count property less its mortgage; count student loans as a debt; count
   * pensions as an asset.
   */
  netWorthCountsProperty: z.boolean().optional(),
  netWorthCountsStudentLoan: z.boolean().optional(),
  netWorthCountsPension: z.boolean().optional(),
  /**
   * Breathing room choices (owner, 20 Dec 2026): the accounts it does not draw on and the budget
   * income lines that keep coming in. Ids, not UUIDs: a linked income line has a made-up id. null
   * or [] clears the choice back to the default (every account drawn on, no income kept).
   */
  breathingRoomExcludedAccountIds: BreathingRoomIdList.nullish(),
  breathingRoomKeptIncomeIds: BreathingRoomIdList.nullish(),
  /** Preference: show sole/joint ownership and share controls across accounts, debts and budget. */
  partnerMode: z.boolean().optional(),
  /** Phone bottom bar: the three middle tabs (null = the default three). */
  phoneTabs: PhoneTabs.nullish(),
  /** Phone quick actions: the picked actions, in order (null = the default ones). */
  quickActions: QuickActions.nullish(),
  /** The intro for new users: the tour and the section intros the person has seen. */
  introsSeen: IntrosSeen.optional(),
});
export type UpdateProfileRequest = z.infer<typeof UpdateProfileRequest>;

/**
 * The profile fields an agent may propose changes to in a change set (`profile_finance`): the
 * financial inputs Flump's own calculations read that the user sets in the app (owner ruling,
 * 10 December: an agent may add or edit pretty much any financial data). Each, and why:
 * - birthYear: the current age the pension, retirement and State Pension figures start from.
 * - employmentType: whether pay is taxed through PAYE or Self Assessment, and the pension pages.
 * - annualSalary: take-home pay, Income Tax, National Insurance and workplace pension figures.
 * - payFrequency, payBasis, hourlyRate, usualHoursAWeek: how the person is paid, which sets the
 *   salary for hourly pay and the pay day figures.
 * - monthlyTakeHome: the take-home pay the budget uses when no salary is saved.
 * - secondIncomeMonthly: other income each month, counted in the financial picture.
 * - hasRentalIncome, rentalIncomeMonthly: rental income each month, counted the same way.
 * - pensionPercent, pensionEmployerPercent: workplace pension contributions.
 * - isSalarySacrifice, isSalarySacrificeEmployerNi: how the contribution is paid, which changes
 *   Income Tax, National Insurance and take-home pay.
 * - taxRegion: Scottish or the rest of the UK's Income Tax bands.
 * - studentLoanPlans: the student loan repayments taken from pay.
 * - housingStatus, monthlyHousingCost: where the person lives and what they pay for it, which the
 *   budget's housing line, breathing room and the retirement housing figures read.
 * - hasMortgage, propertyOwnershipShare: the mortgage answer and the share of a property the
 *   person owns, which the property tax figures read.
 * - monthlyOtherOutgoings: other spending each month, before it is split into budget lines.
 * Never names, the email, the picture, the currency or country, page and phone preferences,
 * custom budget categories, the check-in day, onboarding, partner mode or the net worth choices
 * (display settings: what the net worth figure counts, not financial data), never the profile's
 * mortgage type (unused: the mortgage account holds the repayment type the mortgage page reads
 * and writes), and nothing about sign-in, security, the household or consent.
 */
export const PROFILE_FINANCE_FIELDS = [
  "birthYear",
  "employmentType",
  "annualSalary",
  "payFrequency",
  "payBasis",
  "hourlyRate",
  "usualHoursAWeek",
  "monthlyTakeHome",
  "secondIncomeMonthly",
  "hasRentalIncome",
  "rentalIncomeMonthly",
  "pensionPercent",
  "pensionEmployerPercent",
  "isSalarySacrifice",
  "isSalarySacrificeEmployerNi",
  "taxRegion",
  "studentLoanPlans",
  "housingStatus",
  "monthlyHousingCost",
  "hasMortgage",
  "propertyOwnershipShare",
  "monthlyOtherOutgoings",
] as const satisfies ReadonlyArray<keyof typeof UpdateProfileRequest.shape>;
export type ProfileFinanceField = (typeof PROFILE_FINANCE_FIELDS)[number];

type RefusedProfileField = Exclude<keyof typeof UpdateProfileRequest.shape, ProfileFinanceField>;

const refused = z.never().optional();

/**
 * Every other profile field, refused on its own key (`invalid_fields` naming it). Listed one by
 * one: a field added to UpdateProfileRequest fails to compile here until it is put in this list
 * or in PROFILE_FINANCE_FIELDS.
 */
const REFUSED_PROFILE_FIELDS = {
  firstName: refused,
  lastName: refused,
  avatarUrl: refused,
  currency: refused,
  country: refused,
  enabledPages: refused,
  dashboardWidgets: refused,
  dashboardWidgetOrder: refused,
  customBudgetCategories: refused,
  onboardingCompleted: refused,
  checkInDay: refused,
  netWorthCountsProperty: refused,
  netWorthCountsStudentLoan: refused,
  netWorthCountsPension: refused,
  breathingRoomExcludedAccountIds: refused,
  breathingRoomKeptIncomeIds: refused,
  // Unused: the mortgage account holds the repayment type the mortgage page reads and writes.
  mortgageType: refused,
  partnerMode: refused,
  phoneTabs: refused,
  quickActions: refused,
  introsSeen: refused,
} satisfies Record<RefusedProfileField, typeof refused>;

/**
 * The profile edit an agent may propose: a strict pick of PROFILE_FINANCE_FIELDS from the form's
 * own schema, so each keeps the form's rules. The share of a property is 1% to 100%, as every
 * other share in Flump (SharePercent): a share of nothing is not an answer the app ever saves.
 * Any other profile field fails on its own key, never as an unknown key. A field added to
 * UpdateProfileRequest later does not compile until it is put in one of the two lists above.
 * The rules across fields (housing, rental income, the mortgage) read the saved profile, so the
 * change handler checks them.
 */
export const AgentUpdateProfileFinanceRequest = UpdateProfileRequest.pick({
  birthYear: true,
  employmentType: true,
  annualSalary: true,
  payFrequency: true,
  payBasis: true,
  hourlyRate: true,
  usualHoursAWeek: true,
  monthlyTakeHome: true,
  secondIncomeMonthly: true,
  hasRentalIncome: true,
  rentalIncomeMonthly: true,
  pensionPercent: true,
  pensionEmployerPercent: true,
  isSalarySacrifice: true,
  isSalarySacrificeEmployerNi: true,
  taxRegion: true,
  studentLoanPlans: true,
  housingStatus: true,
  monthlyHousingCost: true,
  hasMortgage: true,
  propertyOwnershipShare: true,
  monthlyOtherOutgoings: true,
} satisfies Record<ProfileFinanceField, true>)
  .extend({
    // Every amount on the profile is never negative: the forms take 0 and up, and the profile's
    // own write refuses a negative housing or other spending figure.
    annualSalary: MoneyNonNegative.nullish(),
    monthlyTakeHome: MoneyNonNegative.nullish(),
    secondIncomeMonthly: MoneyNonNegative.nullish(),
    rentalIncomeMonthly: MoneyNonNegative.nullish(),
    monthlyHousingCost: MoneyNonNegative.nullish(),
    monthlyOtherOutgoings: MoneyNonNegative.nullish(),
    propertyOwnershipShare: Percent.refine((v) => v >= 1, "must be at least 1").optional(),
  })
  .extend(REFUSED_PROFILE_FIELDS);
export type AgentUpdateProfileFinanceRequest = z.infer<typeof AgentUpdateProfileFinanceRequest>;

/**
 * PATCH /user-profile/checklist: set one named step done or not done, or record that the person
 * closed the checklist (decision 13: stored on the profile, not in the browser).
 */
export const UpdateChecklistRequest = z
  .strictObject({
    step: z.string().min(1).max(64).optional(),
    completed: z.boolean().optional(),
    dismissed: z.boolean().optional(),
  })
  .refine(
    (body) =>
      body.dismissed !== undefined
        ? body.step === undefined && body.completed === undefined
        : body.step !== undefined && body.completed !== undefined,
    { message: "Send a step and whether it is done, or whether the checklist is dismissed." },
  );
export type UpdateChecklistRequest = z.infer<typeof UpdateChecklistRequest>;

// --- Responses (E21) ---

const RepaymentType = z.enum(["repayment", "interest-only"]);
const NullableAmount = ResponseMoney.nullable();

/**
 * The profile as `UserProfileService.formatProfile` puts it on the wire, plus `email` (the
 * caller's own address from the auth token, or null). The server always sends every key: nullable
 * columns are null, never absent. Keys added after the v1 baseline carry a `.default()`, so a
 * reader also accepts an older backend's answer without them. Decimal columns arrive as numbers
 * (B-05). `userId` is the caller's own id, so it is harmless.
 */
export const UserProfileDto = z.strictObject({
  id: Uuid,
  userId: z.string().min(1),
  email: z.string().nullable(),
  firstName: z.string().nullable(),
  lastName: z.string().nullable(),
  avatarUrl: z.string().nullable(),
  currency: z.string(),
  country: z.string(),
  employmentType: z.enum(["employed", "self-employed", "other"]).nullable(),
  annualSalary: NullableAmount,
  /** How often pay arrives. An older backend sends none: monthly, as every salary was then. */
  payFrequency: PayFrequency.default("monthly"),
  /**
   * "hourly": annualSalary is worked out by the server from the hourly rate and hours. An older
   * backend sends none: a salary, as every salary was then.
   */
  payBasis: PayBasis.default("salary"),
  hourlyRate: NullableAmount.default(null),
  usualHoursAWeek: z.number().finite().nullable().default(null),
  /**
   * The average hours a week from the hours log (worked out by the server when a log is saved or
   * removed); hourly pay uses it over usualHoursAWeek. An older backend has no log: null.
   */
  loggedHoursAWeek: z.number().finite().nullable().default(null),
  monthlyTakeHome: NullableAmount,
  secondIncomeMonthly: NullableAmount,
  hasRentalIncome: z.boolean(),
  rentalIncomeMonthly: NullableAmount,
  hasMortgage: z.boolean(),
  mortgageType: RepaymentType,
  propertyOwnershipShare: z.number().finite(),
  // null: not answered (owner decision 3). A stored value, including 5 and 3, is the user's answer.
  pensionPercent: z.number().finite().nullable(),
  pensionEmployerPercent: z.number().finite().nullable(),
  isSalarySacrifice: z.boolean().nullable(),
  isSalarySacrificeEmployerNi: z.boolean(),
  setupChecklistCompletedSteps: z.array(z.string()),
  /** The person closed the setup checklist (decision 13); a reset clears it. */
  setupChecklistDismissed: z.boolean(),
  customBudgetCategories: z.array(z.string()),
  enabledPages: z.array(z.string()),
  dashboardWidgets: z.array(z.string()),
  dashboardWidgetOrder: z.array(z.string()),
  hasResetFinancialData: z.boolean(),
  onboardingCompleted: z.boolean(),
  taxRegion: z.enum(["ENGLAND", "WALES", "SCOTLAND", "NORTHERN_IRELAND"]).nullable(),
  birthYear: z.number().int().nullable(),
  checkInDay: z.number().int().nullable(),
  studentLoanPlans: z
    .array(z.enum(["PLAN_1", "PLAN_2", "PLAN_4", "PLAN_5", "POSTGRAD"]))
    .nullable(),
  housingStatus: HousingStatus.nullable(),
  monthlyHousingCost: NullableAmount,
  monthlyOtherOutgoings: NullableAmount,
  /** Net worth choice: Property values and Mortgage balances count (default true). */
  netWorthCountsProperty: z.boolean(),
  /** Net worth choice: student loans count as a debt (default false, D-5-B). */
  netWorthCountsStudentLoan: z.boolean(),
  /**
   * Net worth choice: pension accounts count as an asset (saved default false, owner 19 Dec
   * 2026). The reader's default is true: a backend from before the choice counted every pension.
   */
  netWorthCountsPension: z.boolean().default(true),
  /**
   * Breathing room choices: accounts it does not draw on, and income lines kept. The reader's
   * default is []: a backend from before the choice drew on every account and kept no income.
   */
  breathingRoomExcludedAccountIds: z.array(z.string()).default([]),
  breathingRoomKeptIncomeIds: z.array(z.string()).default([]),
  /** Preference: show sole/joint ownership and share controls across accounts, debts and budget. */
  partnerMode: z.boolean().default(false),
  /**
   * Phone bottom bar: the three middle tabs, or null for the default three. Plain strings so a
   * reader does not reject a key added later; `resolvePhoneTabs` drops keys it does not know.
   */
  phoneTabs: z.array(z.string()).nullable().default(null),
  /**
   * Phone quick actions: the picked actions, or null for the default ones. Plain strings so a
   * reader does not reject a key added later; `resolveQuickActions` drops keys it does not know.
   */
  quickActions: z.array(z.string()).nullable().default(null),
  /**
   * The intro for new users: the tour (`tour`) and section intros (SECTION_SWITCH_KEYS) the person
   * has seen. Plain strings so a reader does not reject a key added later. An older backend sends
   * none, read as nothing seen: at worst an intro shows once more.
   */
  introsSeen: z.array(z.string()).default([]),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});
export type UserProfileDto = z.infer<typeof UserProfileDto>;

/** GET /user-profile */
export const UserProfileResponse = UserProfileDto;
export type UserProfileResponse = z.infer<typeof UserProfileResponse>;

/**
 * GET /user-profile/email: the caller's sign-in email from the auth token or identity provider,
 * or null when it cannot be resolved. Reader default is null so a newer reader copes with a
 * body lacking the key; the server always sends `{ email }`.
 */
export const UserEmailResponse = z.strictObject({
  email: z.string().nullable().default(null),
});
export type UserEmailResponse = z.infer<typeof UserEmailResponse>;

/** PATCH /user-profile */
export const UpdateProfileResponse = UserProfileDto;
export type UpdateProfileResponse = z.infer<typeof UpdateProfileResponse>;

/** PATCH /user-profile/checklist: the same profile shape as GET (email included). */
export const UpdateChecklistResponse = UserProfileDto;
export type UpdateChecklistResponse = z.infer<typeof UpdateChecklistResponse>;

/** POST /user-profile/send-password-reset (failures are a 503 error, never `success: false`). */
export const SendPasswordResetResponse = z.strictObject({ success: z.literal(true) });
export type SendPasswordResetResponse = z.infer<typeof SendPasswordResetResponse>;

/**
 * The phrase the person types to confirm the destructive reset. The backend requires it in the
 * request body too, so the confirmation is not only a browser check.
 */
export const RESET_FINANCIAL_DATA_CONFIRMATION = "RESET";

/** POST /user-profile/reset-financial-data request body. */
export const ResetFinancialDataRequest = z.strictObject({
  confirmation: z.literal(RESET_FINANCIAL_DATA_CONFIRMATION),
});
export type ResetFinancialDataRequest = z.infer<typeof ResetFinancialDataRequest>;

/** POST /user-profile/reset-financial-data */
export const ResetFinancialDataResponse = z.strictObject({
  success: z.literal(true),
  message: z.string(),
  profile: UserProfileDto,
});
export type ResetFinancialDataResponse = z.infer<typeof ResetFinancialDataResponse>;

/**
 * The phrase the person types to confirm account deletion (BE-04). The backend requires it in
 * the request body too, so the confirmation is not only a browser check.
 */
// the word the person types to confirm deletion, not a credential
// nosemgrep: ajinabraham.njsscan.generic.hardcoded_secrets.node_username
export const DELETE_USER_CONFIRMATION = "DELETE";

/** DELETE /user-profile request body. */
export const DeleteUserRequest = z.strictObject({
  confirmation: z.literal(DELETE_USER_CONFIRMATION),
});
export type DeleteUserRequest = z.infer<typeof DeleteUserRequest>;

/**
 * DELETE /user-profile. `deleted`: every stored row and the login are gone. `identity_pending`:
 * every stored row is gone, but removing the login failed; repeating the same request is safe and
 * finishes the job.
 */
export const DeleteUserResponse = z.strictObject({
  status: z.enum(["deleted", "identity_pending"]),
});
export type DeleteUserResponse = z.infer<typeof DeleteUserResponse>;

/** A legal page version, as `LEGAL_PAGES` (`@flump/business-details`) numbers them: `0.1`. */
export const LegalPageVersionNumber = z.string().regex(/^\d{1,4}\.\d{1,4}$/);

/**
 * POST /user-profile/terms-acceptance request body. The two versions the person was shown: the
 * terms of use they agree to and the privacy notice they were shown (information, not consent).
 * They must be the pair GET /user-profile/terms-acceptance answers for this person now (by the
 * server's date), or the request is refused with `terms_version_mismatch` and nothing is recorded.
 */
export const AcceptTermsRequest = z.strictObject({
  termsVersion: LegalPageVersionNumber,
  privacyNoticeVersion: LegalPageVersionNumber,
});
export type AcceptTermsRequest = z.infer<typeof AcceptTermsRequest>;

/**
 * POST /user-profile/terms-acceptance. `recorded` is false when this pair was already recorded
 * (the call is idempotent per pair); a new pair records a new row.
 */
export const AcceptTermsResponse = z.strictObject({
  termsVersion: LegalPageVersionNumber,
  privacyNoticeVersion: LegalPageVersionNumber,
  recorded: z.boolean(),
});
export type AcceptTermsResponse = z.infer<typeof AcceptTermsResponse>;

/**
 * One legal page in GET /user-profile/terms-acceptance: the version to show and to record. While
 * a caller who agreed before must agree again, the version in force (or a newer one they already
 * agreed to); otherwise, and for a first-time caller, the newest, which the legal pages carry.
 */
export const LegalDocumentStatus = z.strictObject({
  version: LegalPageVersionNumber,
  /** The day the version was written, en-GB long form: "25 November 2026". */
  updated: z.string(),
  /** The UK date it applies from, `YYYY-MM-DD`. Later than today while it is not yet in force. */
  effectiveFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  /** Path of the page on the marketing site, such as `/terms`. */
  path: z.string(),
  /** The person agreed to (or was shown) an earlier version and this one is new to them. */
  changed: z.boolean(),
});
export type LegalDocumentStatus = z.infer<typeof LegalDocumentStatus>;

/**
 * GET /user-profile/terms-acceptance: whether the caller must agree before using Flump.
 * - `required`: no agreement covers the versions in force; every other call answers 403
 *   `terms_not_accepted` until one is recorded.
 * - `agreed`: the newest versions are already recorded (nothing to show).
 * - `firstTime`: the caller has never agreed to any version.
 * Required, having agreed before: `terms` and `privacyNotice` are the versions in force, never
 * terms not yet in force, so a privacy notice that applies at once does not bring forward a terms
 * change. Required for the first time: the newest versions, agreed early if not yet in force.
 * Not required and not agreed means a newer version is published but not yet in force: show it,
 * and let the person agree early or carry on.
 */
export const TermsStatusResponse = z.strictObject({
  required: z.boolean(),
  agreed: z.boolean(),
  firstTime: z.boolean(),
  terms: LegalDocumentStatus,
  privacyNotice: LegalDocumentStatus,
});
export type TermsStatusResponse = z.infer<typeof TermsStatusResponse>;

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
  displayName: NullableText,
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
  monthlyTakeHome: NullableNumber,
  hasSecondIncome: z.boolean(),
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
  phoneTabs: TextList.default(null),
  quickActions: TextList.default(null),
  introsSeen: z.array(z.string()).default([]),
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
  /** Added 20 Dec 2026 with AI data access; null (nothing shared) against an older backend. */
  aiDataAccess: AccountExportAiDataAccess.nullable().default(null),
  /** Added 20 Dec 2026 with OAuth sign-in for AI apps; empty against an older backend. */
  mcpOAuthConnections: z.array(AccountExportMcpOAuthConnection).default([]),
});
export type AccountExportDocument = z.infer<typeof AccountExportDocument>;

/**
 * GET /user-profile/export/summary: whether the caller has anything to export beyond the bare
 * account record (the not-invited page and the terms screen offer "Download your data" only then).
 * A bare boolean: no counts and no section names.
 */
export const AccountExportSummaryResponse = z.strictObject({
  hasData: z.boolean(),
});
export type AccountExportSummaryResponse = z.infer<typeof AccountExportSummaryResponse>;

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
  askAnswers: AccountExportAskAnswer,
  askUsage: AccountExportAskUsage,
  legalNotices: AccountExportLegalNotice,
  checkInReminderConsent: AccountExportCheckInReminderConsent,
  checkInReminderSends: AccountExportCheckInReminderSend,
  aiDataAccess: AccountExportAiDataAccess,
  mcpOAuthConnections: AccountExportMcpOAuthConnection,
} as const satisfies Record<AccountExportKey, z.ZodType>;
