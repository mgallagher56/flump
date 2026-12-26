import { z } from "zod";
import {
  ENCRYPTED_NAME_LOOKALIKE_MESSAGE,
  looksLikeEncryptedName,
  Money,
  MoneyNonNegative,
  PensionPercent,
  Percent,
  Uuid,
} from "../primitives.js";
import { APP_COLOUR_KEYS } from "./app-colours.js";
import { MAX_BUDGET_CATEGORY_NAME_LENGTH, MAX_CUSTOM_BUDGET_CATEGORIES } from "./budget.js";
import { GoalOrder } from "./goal-order.js";
import { DefaultHomeChartList, HomeChartList } from "./home-charts.js";
import { HomeLayout } from "./home-layout.js";
import { INTRO_KEYS } from "./intro.js";
import { PHONE_TAB_COUNT, PHONE_TAB_KEYS } from "./phone-tabs.js";
import {
  HourlyRate,
  HoursAWeek,
  HousingStatus,
  PICTURE_MAX_DATA_URL_LENGTH,
  PayBasis,
  PayDayAmount,
  PayFrequency,
  PayHistoryMonth,
} from "./profile.js";
import { QUICK_ACTION_KEYS, QUICK_ACTION_MAX } from "./quick-actions.js";
import { YOUR_YEAR_PARTS } from "./your-year.js";

/**
 * What a change to the profile may hold: the rules the backend checks a save with. Kept apart from
 * profile.ts, which every web page loads to read the profile, so that a page does not also download
 * rules it never runs.
 */

/**
 * A profile picture is only ever an uploaded image (owner, 25 December 2026): a png, jpeg or webp
 * data URL, never a web address, so the server stores no link that loads from elsewhere. Only the
 * request narrows (API contract law); a picture already saved as an address is still read back.
 */
const AvatarUrl = z
  .string()
  .max(PICTURE_MAX_DATA_URL_LENGTH)
  .refine(
    (v) => /^data:image\/(png|jpeg|webp);base64,/.test(v),
    "must be a png, jpeg or webp data URL",
  );

const ShortText = z.string().trim().max(120);
/**
 * A first or last name: stored encrypted (E36 H4, owner 25 December 2026), so a typed name in the
 * encrypted format is refused and no stored plaintext can look like ciphertext. Empty still clears.
 */
const PersonName = ShortText.refine(
  (value) => !looksLikeEncryptedName(value),
  ENCRYPTED_NAME_LOOKALIKE_MESSAGE,
);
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

/** The hidden parts of "Your year": known parts, each once. */
const YourYearHidden = z
  .array(z.enum(YOUR_YEAR_PARTS))
  .refine((keys) => new Set(keys).size === keys.length, { message: "Each part may appear once." });

/** The intros the person has seen: known intros, each once. */
const IntrosSeen = z
  .array(z.enum(INTRO_KEYS))
  .max(INTRO_KEYS.length)
  .refine((keys) => new Set(keys).size === keys.length, { message: "Each intro may appear once." });

/**
 * PATCH /user-profile: every field `UserProfileService.updateProfile` reads. Unknown keys are
 * rejected (BE-09). Both `null` and absent are accepted on nullable columns.
 */
export const UpdateProfileRequest = z.strictObject({
  firstName: PersonName.nullish(),
  lastName: PersonName.nullish(),
  avatarUrl: AvatarUrl.nullish(),
  /**
   * Follows the country (one currency per person): the server sets it from `country`, and refuses a
   * currency that is not that country's. Kept so an older app that sends "GBP" is not refused.
   */
  currency: z.string().length(3).optional(),
  /**
   * One of COUNTRY_CODES. Kept a two-letter string on the wire (an additive /v1 change); the server
   * refuses a country that is not open (OPEN_COUNTRIES).
   */
  country: z.string().min(2).max(2).optional(),
  employmentType: z.enum(["employed", "self-employed", "other"]).nullish(),
  annualSalary: Money.nullish(),
  /** How often pay arrives; the salary stays a yearly figure. */
  payFrequency: PayFrequency.optional(),
  /**
   * True: pay arrives twice a month, 24 pay days a year (payFrequency is then "monthly", sent or
   * not). false ends it. Not sent, "monthly" on its own leaves pay twice a month as it is, since an
   * older app is shown "monthly" and sends it back; with a payDayAmount it means 12 pay days.
   */
  paidTwiceAMonth: z.boolean().optional(),
  /** "hourly": the salary is worked out from the hourly rate and hours, never typed. */
  payBasis: PayBasis.optional(),
  hourlyRate: HourlyRate.nullish(),
  usualHoursAWeek: HoursAWeek.nullish(),
  /**
   * Pay before tax typed as the amount for one pay day: the server works the salary out from it and
   * payFrequency, whatever salary is sent. null goes back to a typed yearly salary. Not sent, a
   * different salary, a different payFrequency or hourly pay clears it (an older app knows no such
   * amount, and the salary it shows must stay).
   */
  payDayAmount: PayDayAmount.nullish(),
  /**
   * The month a different pay sent here was paid from, for the pay history. Not sent, it is this
   * month (UK). It says nothing on its own: pay that does not change adds no history.
   */
  payPaidFrom: PayHistoryMonth.optional(),
  /** True: the pay sent here puts right what was saved, so the history has no rise or cut from it. Never with payPaidFrom. */
  payCorrection: z.boolean().optional(),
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
  /**
   * How many children Child Benefit is paid for (UK), up to finance-engine
   * MAX_CHILD_BENEFIT_CHILDREN. Null clears it; there is no 0.
   */
  childBenefitChildren: z.number().int().min(1).max(12).nullish(),
  /**
   * The account the person keeps for their Self Assessment bill (UK). The server refuses one that
   * is not theirs or cannot be a tax pot (finance-engine `canBeTaxPot`). Null clears it.
   */
  taxPotAccountId: Uuid.nullish(),
  taxPotPaymentsOnAccount: z.boolean().optional(),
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
  /**
   * The person's own Breathing room target in whole months of essentials, up to finance-engine
   * MAX_BREATHING_ROOM_TARGET_MONTHS. Null clears it; there is no 0.
   */
  breathingRoomTargetMonths: z.number().int().min(1).max(120).nullish(),
  /** Preference: show sole/joint ownership and share controls across accounts, debts and budget. */
  partnerMode: z.boolean().optional(),
  /** Phone bottom bar: the three middle tabs (null = the default three). */
  phoneTabs: PhoneTabs.nullish(),
  /** Phone quick actions: the picked actions, in order (null = the default ones). */
  quickActions: QuickActions.nullish(),
  /** Home: the free charts that show, in order (null = every default chart, [] = none). */
  homeDefaultCharts: DefaultHomeChartList.nullish(),
  /** Home: the person's own charts, in order (null = the default ones). Part of Flump Plus. */
  homeCharts: HomeChartList.nullish(),
  /** Home: its cards and charts in one order (null = cards, then charts, in their own orders). */
  homeLayout: HomeLayout.nullish(),
  /** Show Clear view, plain lists on one page, in place of Home. False is Full view. */
  clearView: z.boolean().optional(),
  /** The app's colour (Flump Plus). Null goes back to mint, with or without Plus. */
  appColour: z
    // The second is the person's own, "#rrggbb": the rule of `isOwnColour`.
    .union([z.enum(APP_COLOUR_KEYS), z.string().regex(/^#[0-9a-f]{6}$/)])
    .nullish(),
  /** The intro for new users: the tour and the section intros the person has seen. */
  introsSeen: IntrosSeen.optional(),
  /** "Your year": the parts the person hid (null or [] = none). */
  yourYearHidden: YourYearHidden.nullish(),
  /** Year plan: the month the year starts, 1 to 12. Null shows the next 12 months. */
  yearStartMonth: z.number().int().min(1).max(12).nullish(),
  goalOrder: GoalOrder.nullish(),
});
export type UpdateProfileRequest = z.infer<typeof UpdateProfileRequest>;

/**
 * The profile fields an agent may propose changes to in a change set (`profile_finance`): the
 * financial inputs Flump's own calculations read that the user sets in the app (owner ruling,
 * 10 December: an agent may add or edit pretty much any financial data). Each, and why:
 * - birthYear: the current age the pension, retirement and State Pension figures start from.
 * - employmentType: whether pay is taxed through PAYE or Self Assessment, and the pension pages.
 * - annualSalary: take-home pay, Income Tax, National Insurance and workplace pension figures.
 * - payFrequency, paidTwiceAMonth, payBasis, hourlyRate, usualHoursAWeek, payDayAmount: how the
 *   person is paid, which sets the salary for hourly pay and pay typed per pay day, and the pay day figures.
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
 * - taxPotAccountId, taxPotPaymentsOnAccount: the account the tax pot counts and what it covers.
 * - breathingRoomTargetMonths: the person's own Breathing room target.
 * - goalOrder: the person's own order of their goals and debts, which Flump never suggests.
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
  "paidTwiceAMonth",
  "payBasis",
  "hourlyRate",
  "usualHoursAWeek",
  "payDayAmount",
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
  "taxPotAccountId",
  "taxPotPaymentsOnAccount",
  "breathingRoomTargetMonths",
  "goalOrder",
] as const satisfies ReadonlyArray<keyof typeof UpdateProfileRequest.shape>;
export type ProfileFinanceField = (typeof PROFILE_FINANCE_FIELDS)[number];

type RefusedProfileField = Exclude<
  keyof typeof UpdateProfileRequest.shape,
  ProfileFinanceField | "payPaidFrom"
>;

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
  childBenefitChildren: refused,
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
  homeDefaultCharts: refused,
  homeCharts: refused,
  homeLayout: refused,
  clearView: refused,
  appColour: refused,
  introsSeen: refused,
  yourYearHidden: refused,
  // A correction removes past pay, which an agent is never shown.
  payCorrection: refused,
  yearStartMonth: refused,
} satisfies Record<RefusedProfileField, typeof refused>;

/**
 * The profile edit an agent may propose: a strict pick of PROFILE_FINANCE_FIELDS from the form's
 * own schema, so each keeps the form's rules. The share of a property is 1% to 100%, as every
 * other share in Flump (SharePercent): a share of nothing is not an answer the app ever saves.
 * It may also date the change of pay it makes (`payPaidFrom`).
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
  paidTwiceAMonth: true,
  payBasis: true,
  hourlyRate: true,
  usualHoursAWeek: true,
  payDayAmount: true,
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
  taxPotAccountId: true,
  taxPotPaymentsOnAccount: true,
  breathingRoomTargetMonths: true,
  goalOrder: true,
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
    payPaidFrom: PayHistoryMonth.optional(),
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
