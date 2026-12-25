import { z } from "zod";
import {
  hasAtMostTwoDecimals,
  IsoDate,
  IsoDateTime,
  Money,
  MoneyNonNegative,
  PositiveMoney,
  PensionPercent,
  Percent,
  ResponseMoney,
  Uuid,
} from "../primitives.js";
import { MAX_BUDGET_CATEGORY_NAME_LENGTH, MAX_CUSTOM_BUDGET_CATEGORIES } from "./budget.js";
import { GoalOrder, SavedGoalOrder } from "./goal-order.js";
import { DefaultHomeChartList, HomeChartList } from "./home-charts.js";
import { INTRO_KEYS } from "./intro.js";
import { PHONE_TAB_COUNT, PHONE_TAB_KEYS } from "./phone-tabs.js";
import { QUICK_ACTION_KEYS, QUICK_ACTION_MAX } from "./quick-actions.js";
import { YOUR_YEAR_PARTS } from "./your-year.js";

/** The longest profile picture the API stores, as a data URL: 256 KiB of base64 and its prefix. */
export const PICTURE_MAX_DATA_URL_LENGTH = 262_144 + 64;

/** The largest image file a person may choose as their profile picture (5 MiB). */
export const PICTURE_MAX_FILE_BYTES = 5 * 1024 * 1024;

/** The longest edge, in pixels, the apps shrink a profile picture to before it is saved. */
export const PICTURE_MAX_EDGE_PX = 512;

/** The JPEG quality a profile picture is saved at. */
export const PICTURE_JPEG_QUALITY = 0.85;

/** The size to draw a profile picture at: its shape kept, never enlarged, never below 1 px. */
export const pictureShrunkSize = (width: number, height: number, maxEdge = PICTURE_MAX_EDGE_PX) => {
  const edge = Math.max(width, height);
  const shrunk = (side: number) =>
    Math.max(1, edge > maxEdge ? Math.round((side * maxEdge) / edge) : side);
  return { width: shrunk(width), height: shrunk(height) };
};

const AvatarUrl = z
  .string()
  .max(PICTURE_MAX_DATA_URL_LENGTH)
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
 * How often pay arrives (finance-engine API_PAY_FREQUENCIES). "four-weekly" is every 4 weeks. Pay
 * twice a month is "monthly" with `paidTwiceAMonth`: an installed app refuses any other value here.
 */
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

/** Pay before tax on one pay day (finance-engine MAX_PAY_DAY_AMOUNT). */
export const PayDayAmount = MoneyNonNegative.refine((v) => v <= 100_000_000, "at most 100,000,000");

/** What an amount in the pay history is: yearly before tax, an hour before tax, or a month's take-home. */
export const PayHistoryKind = z.enum(["salary", "hourly", "take_home"]);
export type PayHistoryKind = z.infer<typeof PayHistoryKind>;

/** The earliest month pay may be said to begin. */
export const PAY_HISTORY_EARLIEST = "1950-01";
export const PayHistoryMonth = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "must be YYYY-MM")
  .refine((month) => month >= PAY_HISTORY_EARLIEST, {
    message: `must be ${PAY_HISTORY_EARLIEST} or later`,
  });

const PayHistoryAmount = PositiveMoney.refine((v) => v <= 100_000_000, "at most 100,000,000");
const hourlyWithinBounds = (v: { kind?: PayHistoryKind; amount?: number }): boolean =>
  v.kind !== "hourly" || v.amount === undefined || v.amount <= 1_000_000;

/** The most changes of pay a person can keep. */
export const PAY_HISTORY_LIMIT = 100;

/** POST /user-profile/pay-history: pay from before the pay held now. */
export const CreatePayHistoryRequest = z
  .strictObject({ startMonth: PayHistoryMonth, kind: PayHistoryKind, amount: PayHistoryAmount })
  .refine(hourlyWithinBounds, { message: "at most 1,000,000", path: ["amount"] });
export type CreatePayHistoryRequest = z.infer<typeof CreatePayHistoryRequest>;

/**
 * PATCH /user-profile/pay-history/:id. The pay held now takes only its month here, or `correction`:
 * it put right the pay before it, so the two become one row with that row's month.
 */
export const UpdatePayHistoryRequest = z
  .strictObject({
    startMonth: PayHistoryMonth.optional(),
    kind: PayHistoryKind.optional(),
    amount: PayHistoryAmount.optional(),
    correction: z.literal(true).optional(),
  })
  .refine(hourlyWithinBounds, { message: "at most 1,000,000", path: ["amount"] })
  .refine((v) => Object.keys(v).length > 0, "send at least one field")
  .refine((v) => v.correction === undefined || Object.keys(v).length === 1, {
    message: "a correction takes no other field",
    path: ["correction"],
  });
export type UpdatePayHistoryRequest = z.infer<typeof UpdatePayHistoryRequest>;

export const PayHistoryEntryDto = z.strictObject({
  id: Uuid,
  /** "YYYY-MM", or null on the oldest entry when nobody has said when it began. */
  startMonth: z.string().nullable(),
  kind: PayHistoryKind,
  amount: z.number().finite(),
  /** The pay the profile holds now: its amount changes with the profile, never here. */
  current: z.boolean(),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});
export type PayHistoryEntryDto = z.infer<typeof PayHistoryEntryDto>;

/** GET, and the answer to every change: the whole history, oldest first. */
export const PayHistoryListResponse = z.strictObject({ entries: z.array(PayHistoryEntryDto) });
export type PayHistoryListResponse = z.infer<typeof PayHistoryListResponse>;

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
  childBenefitChildren: refused,
  taxPotAccountId: refused,
  netWorthCountsProperty: refused,
  netWorthCountsStudentLoan: refused,
  netWorthCountsPension: refused,
  breathingRoomExcludedAccountIds: refused,
  breathingRoomKeptIncomeIds: refused,
  breathingRoomTargetMonths: refused,
  // Unused: the mortgage account holds the repayment type the mortgage page reads and writes.
  mortgageType: refused,
  partnerMode: refused,
  phoneTabs: refused,
  quickActions: refused,
  homeDefaultCharts: refused,
  homeCharts: refused,
  introsSeen: refused,
  yourYearHidden: refused,
  // The pay history is not shown to AI, so an agent cannot date a change of pay in it either.
  payPaidFrom: refused,
  payCorrection: refused,
  yearStartMonth: refused,
  goalOrder: refused,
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
   * Pay arrives twice a month (24 pay days a year), with payFrequency "monthly". An older backend
   * sends none: false, as it could not save it.
   */
  paidTwiceAMonth: z.boolean().default(false),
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
  /**
   * Pay before tax for one pay day, when pay was typed that way: annualSalary is worked out from it.
   * null for a typed yearly salary or hourly pay. An older backend sends none: null, as every salary
   * was typed as a yearly figure then. Not a third payBasis, which an installed app would refuse.
   */
  payDayAmount: NullableAmount.default(null),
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
  childBenefitChildren: z.number().int().nullable().default(null),
  taxPotAccountId: Uuid.nullable().default(null),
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
  /** The person's own Breathing room target, in months of essentials; null when none is set. */
  breathingRoomTargetMonths: z.number().int().nullable().default(null),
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
   * Home's charts: the free ones that show, or null for every default chart, and the person's own,
   * or null for none. Loose, so a reader does not reject a chart added later; `resolveHomeCharts`
   * drops what it does not know. An older backend sends neither, read as the default charts.
   */
  homeDefaultCharts: z.array(z.string()).nullable().default(null),
  homeCharts: z.array(z.record(z.string(), z.unknown())).nullable().default(null),
  /**
   * The intro for new users: the tour (`tour`) and section intros (SECTION_SWITCH_KEYS) the person
   * has seen. Plain strings so a reader does not reject a key added later. An older backend sends
   * none, read as nothing seen: at worst an intro shows once more.
   */
  introsSeen: z.array(z.string()).default([]),
  /**
   * "Your year": the parts the person hid, or null for none. Plain strings so a reader does not
   * reject a key added later; `shownYourYearParts` ignores keys it does not know.
   */
  yourYearHidden: z.array(z.string()).nullable().default(null),
  /**
   * Whether the saved changes of pay draw a line on the Income page, so the phone keeps the right
   * room while they load. Only GET and PATCH /user-profile send it.
   */
  hasPayLine: z.boolean().optional(),
  /** Year plan: the month the year starts, 1 to 12, or null for the next 12 months. */
  yearStartMonth: z.number().int().nullable().default(null),
  goalOrder: SavedGoalOrder.nullable().default(null),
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

/** The longest address a mailbox can have (RFC 5321). */
const EMAIL_MAX_LENGTH = 254;

/**
 * POST /user-profile/email-change: the address to change to. The sign-in provider emails it a code;
 * nothing changes until `POST /user-profile/email-change/confirm`.
 */
export const StartEmailChangeRequest = z.strictObject({
  newEmail: z.string().trim().max(EMAIL_MAX_LENGTH).pipe(z.email()),
});
export type StartEmailChangeRequest = z.infer<typeof StartEmailChangeRequest>;

/** POST /user-profile/email-change: when the code stops working, or null when it is not known. */
export const StartEmailChangeResponse = z.strictObject({ expiresAt: z.string().nullable() });
export type StartEmailChangeResponse = z.infer<typeof StartEmailChangeResponse>;

/** POST /user-profile/email-change/confirm: the code sent to the new address. */
export const ConfirmEmailChangeRequest = z.strictObject({
  code: z.string().trim().min(1).max(64),
});
export type ConfirmEmailChangeRequest = z.infer<typeof ConfirmEmailChangeRequest>;

/** POST /user-profile/email-change/confirm: the address the person signs in with now. */
export const ConfirmEmailChangeResponse = z.strictObject({ email: z.string() });
export type ConfirmEmailChangeResponse = z.infer<typeof ConfirmEmailChangeResponse>;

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
 * One legal page in GET /user-profile/terms-acceptance: the version to show and to record. The
 * newest, which the legal pages carry, except the terms of a caller who must only read a new privacy
 * notice: the ones they agreed to.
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
 * Required: the newest versions, agreed early if not yet in force. A caller whose terms still stand
 * and who must only read a new privacy notice keeps those terms, so the notice does not bring
 * forward a terms change.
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

/** The documents a person reads before they agree: the terms of use and the privacy notice. */
export const LegalDocumentKey = z.enum(["terms", "privacy"]);
export type LegalDocumentKey = z.infer<typeof LegalDocumentKey>;
export const LegalDocumentParams = z.strictObject({ document: LegalDocumentKey });

/** A stretch of a legal document's text drawn one way. */
export const LegalTextRun = z.strictObject({
  text: z.string(),
  strong: z.literal(true).optional(),
  /** Where the words lead: a page of the website (`/privacy#rights`), `https:` or `mailto:`. */
  link: z.string().optional(),
});
export type LegalTextRun = z.infer<typeof LegalTextRun>;

/**
 * GET /user-profile/legal-documents/:document: the words of one legal page, for the phone app to
 * show in the app. Always the newest version, as the website's page: `version` says which.
 */
export const LegalDocumentResponse = z.strictObject({
  title: z.string(),
  version: LegalPageVersionNumber,
  /** The day the version was written, en-GB long form: "25 November 2026". */
  updated: z.string(),
  /** Who has reviewed the page, shown with its version. */
  reviewNote: z.string(),
  intro: z.string(),
  sections: z.array(
    z.strictObject({
      /** The anchor a link names after its `#`. */
      id: z.string(),
      title: z.string(),
      blocks: z.array(
        z.strictObject({
          /** `history` is the list of versions. A heading or a paragraph has one line. */
          kind: z.enum(["heading", "paragraph", "list", "history"]),
          lines: z.array(z.array(LegalTextRun)),
        }),
      ),
    }),
  ),
});
export type LegalDocumentResponse = z.infer<typeof LegalDocumentResponse>;

/**
 * GET /user-profile/export/summary: whether the caller has anything to export beyond the bare
 * account record (the terms screen offers "Download your data" only then).
 * A bare boolean: no counts and no section names.
 */
export const AccountExportSummaryResponse = z.strictObject({
  hasData: z.boolean(),
});
export type AccountExportSummaryResponse = z.infer<typeof AccountExportSummaryResponse>;
