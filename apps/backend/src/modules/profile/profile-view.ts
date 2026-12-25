import {
  resolveAppColour,
  GOAL_ORDER_LIMIT,
  GoalOrder,
  DASHBOARD_SECTION_KEYS,
  DefaultHomeChartList,
  HomeChartList,
  HomeLayout,
  isIntroKey,
  isYourYearPart,
  isPhoneTabKey,
  MAX_BREATHING_ROOM_CHOICE_IDS,
  isQuickActionKey,
  MAX_HOME_CHARTS,
  MAX_HOME_LAYOUT,
  PHONE_TAB_COUNT,
  QUICK_ACTION_MAX,
} from "@flump/api-contract";
import type {
  AppColour,
  GoalOrderEntry,
  HomeChart,
  HomeLayoutItem,
  UpdateChecklistRequest,
  UpdateProfileRequest,
} from "@flump/api-contract";
import {
  apiPayFrequency,
  isBreathingRoomTarget,
  MAX_BREATHING_ROOM_TARGET_MONTHS,
  MAX_CHILD_BENEFIT_CHILDREN,
  payFrequencyOrMonthly,
} from "@flump/finance-engine";
import { BadRequestException } from "@nestjs/common";
import { STUDENT_LOAN_PLANS, UserProfile } from "../../entities/user-profile.entity";
import type { StudentLoanPlan } from "../../entities/user-profile.entity";
import type { RemovedCounts } from "../../user-data/user-data";

/** Profile formatting, field validation and update defaults behind UserProfileService. */
const PG_UNIQUE_VIOLATION = "23505";

/** TypeORM wraps the pg error: QueryFailedError.driverError.code. Also accept a bare err.code. */
export function isUniqueViolation(err: unknown): boolean {
  if (typeof err !== "object" || err === null) {
    return false;
  }
  if ("code" in err && err.code === PG_UNIQUE_VIOLATION) {
    return true;
  }
  return (
    "driverError" in err &&
    typeof err.driverError === "object" &&
    err.driverError !== null &&
    "code" in err.driverError &&
    err.driverError.code === PG_UNIQUE_VIOLATION
  );
}

/**
 * Module keys retired from the product. `forecast` was a dashboard module until the growth
 * forecaster became a tab in Savings. Stored rows may still carry it; it is filtered out on read
 * (non-destructive: the row is rewritten the next time the user saves).
 */
const RETIRED_MODULE_KEYS: ReadonlySet<string> = new Set(["forecast"]);

function withoutRetiredModules(keys: Array<string>): Array<string> {
  return keys.filter((k) => !RETIRED_MODULE_KEYS.has(k));
}

// E23 profile facts: validated here so a bad value is a 400, never a CHECK-violation 500.
export function oneOfOrNull<T extends string>(
  value: unknown,
  allowed: ReadonlyArray<T>,
  field: string,
): T | null {
  if (value === null) {
    return null;
  }
  const match = typeof value === "string" ? allowed.find((a) => a === value) : undefined;
  if (match !== undefined) {
    return match;
  }
  throw new BadRequestException(`${field} must be one of ${allowed.join(", ")} or null`);
}

export function birthYearOrNull(value: unknown): number | null {
  if (value === null) {
    return null;
  }
  const thisYear = new Date().getUTCFullYear();
  if (typeof value === "number" && Number.isInteger(value) && value >= 1900 && value <= thisYear) {
    return value;
  }
  throw new BadRequestException(`birthYear must be a whole year from 1900 to ${thisYear} or null`);
}

/** Null clears it: the person has no number saved. "None" is null too, never 0. */
export function childBenefitChildrenOrNull(value: unknown): number | null {
  if (value === null) {
    return null;
  }
  if (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= MAX_CHILD_BENEFIT_CHILDREN
  ) {
    return value;
  }
  throw new BadRequestException(
    `childBenefitChildren must be a whole number from 1 to ${MAX_CHILD_BENEFIT_CHILDREN} or null`,
  );
}

/** Null clears it: no target. There is no 0. */
export function breathingRoomTargetOrNull(value: unknown): number | null {
  if (value === null || isBreathingRoomTarget(value)) {
    return value;
  }
  throw new BadRequestException(
    `breathingRoomTargetMonths must be a whole number from 1 to ${MAX_BREATHING_ROOM_TARGET_MONTHS} or null`,
  );
}

export function checkInDayOrNull(value: unknown): number | null {
  if (value === null) {
    return null;
  }
  if (typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 31) {
    return value;
  }
  throw new BadRequestException("checkInDay must be a whole day from 1 to 31 or null");
}

/**
 * The phone bar's three middle tabs: known page keys, each once, exactly three. Null clears the
 * pick back to the default three. Anything else is a 400, never a CHECK-violation 500.
 */
export function phoneTabsOrNull(value: unknown): Array<string> | null {
  if (value === null) {
    return null;
  }
  if (
    Array.isArray(value) &&
    value.length === PHONE_TAB_COUNT &&
    value.every(isPhoneTabKey) &&
    new Set(value).size === value.length
  ) {
    return [...value];
  }
  throw new BadRequestException(
    `phoneTabs must be ${PHONE_TAB_COUNT} different known page keys or null`,
  );
}

/**
 * The phone quick actions: known action keys, each once, none up to four. Null clears the pick back
 * to the defaults. Anything else is a 400, never a CHECK-violation 500.
 */
export function quickActionsOrNull(value: unknown): Array<string> | null {
  if (value === null) {
    return null;
  }
  if (
    Array.isArray(value) &&
    value.length <= QUICK_ACTION_MAX &&
    value.every(isQuickActionKey) &&
    new Set(value).size === value.length
  ) {
    return [...value];
  }
  throw new BadRequestException(
    `quickActions must be up to ${QUICK_ACTION_MAX} different known quick action keys or null`,
  );
}

export function yearStartMonthOrNull(value: unknown): number | null {
  if (value === null) {
    return null;
  }
  if (typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 12) {
    return value;
  }
  throw new BadRequestException("yearStartMonth must be a whole month from 1 to 12 or null");
}

export function goalOrderOrNull(value: unknown): Array<GoalOrderEntry> | null {
  if (value === null) {
    return null;
  }
  const order = GoalOrder.safeParse(value);
  if (!order.success) {
    throw new BadRequestException(
      `goalOrder must be null or up to ${GOAL_ORDER_LIMIT} different goals and debts`,
    );
  }
  return order.data.length > 0 ? order.data : null;
}

/**
 * The parts of "Your year" the person hid: known part keys, each once. Null shows every part.
 * Anything else is a 400.
 */
export function yourYearHiddenOrNull(value: unknown): Array<string> | null {
  if (value === null) {
    return null;
  }
  if (Array.isArray(value) && value.every(isYourYearPart) && new Set(value).size === value.length) {
    return [...value];
  }
  throw new BadRequestException("yourYearHidden must be different known part keys or null");
}

/** The app's colour: a known key, "#rrggbb", or null for mint. Anything else is a 400. */
export function appColourOrNull(value: unknown): AppColour | null {
  const colour = typeof value === "string" ? resolveAppColour(value) : null;
  if (colour === null && value !== null) {
    throw new BadRequestException("appColour must be a known colour or null");
  }
  return colour;
}

/** The free charts on Home: default chart keys, each once, or null for all. Else a 400. */
export function homeDefaultChartsOrNull(value: unknown): Array<string> | null {
  const charts = DefaultHomeChartList.nullable().safeParse(value);
  if (charts.success) {
    return charts.data;
  }
  throw new BadRequestException("homeDefaultCharts must be different default chart keys or null");
}

/** The person's own Home charts, or null for none. Anything the contract refuses is a 400. */
export function homeChartsOrNull(value: unknown): Array<HomeChart> | null {
  const charts = HomeChartList.nullable().safeParse(value);
  if (charts.success) {
    return charts.data;
  }
  throw new BadRequestException(`homeCharts must be up to ${MAX_HOME_CHARTS} charts or null`);
}

/** Home's cards and charts in one order, or null for none. What the contract refuses is a 400. */
export function homeLayoutOrNull(value: unknown): Array<HomeLayoutItem> | null {
  const layout = HomeLayout.nullable().safeParse(value);
  if (layout.success) {
    return layout.data;
  }
  throw new BadRequestException(
    `homeLayout must be up to ${MAX_HOME_LAYOUT} different cards and charts, or null`,
  );
}

/**
 * The intros the person has seen: known intro keys, each once. Anything else is a 400. The list
 * replaces the saved one (the request is conditional on If-Match like every profile update).
 */
export function introsSeenList(value: unknown): Array<string> {
  if (Array.isArray(value) && value.every(isIntroKey) && new Set(value).size === value.length) {
    return [...value];
  }
  throw new BadRequestException("introsSeen must be different known intro keys");
}

/**
 * Breathing room's chosen ids (accounts left out, income lines kept): non-empty strings of at most
 * 128 characters, at most MAX_BREATHING_ROOM_CHOICE_IDS, each kept once. Null or [] clears the
 * choice back to the default and is stored as null. Anything else is a 400. An id that names
 * nothing is kept and ignored by the engine, so a later account or row change never fails a save.
 */
export function breathingRoomIdsOrNull(value: unknown, field: string): Array<string> | null {
  if (value === null) {
    return null;
  }
  if (Array.isArray(value) && value.length <= MAX_BREATHING_ROOM_CHOICE_IDS) {
    const strings = value.filter(
      (id): id is string => typeof id === "string" && id.length > 0 && id.length <= 128,
    );
    if (strings.length === value.length) {
      const ids = [...new Set(strings)];
      return ids.length === 0 ? null : ids;
    }
  }
  throw new BadRequestException(
    `${field} must be up to ${MAX_BREATHING_ROOM_CHOICE_IDS} ids of 1 to 128 characters, or null`,
  );
}

export function studentLoanPlansOrNull(value: unknown): Array<StudentLoanPlan> | null {
  if (value === null) {
    return null;
  }
  if (!Array.isArray(value)) {
    throw new BadRequestException("studentLoanPlans must be an array or null");
  }
  const plans = value.map((plan) => oneOfOrNull(plan, STUDENT_LOAN_PLANS, "studentLoanPlans[]"));
  return [...new Set(plans.filter((plan): plan is StudentLoanPlan => plan !== null))];
}

export function moneyOrNull(value: unknown, field: string): number | null {
  if (value === null) {
    return null;
  }
  if (typeof value === "number" && Number.isFinite(value) && value >= 0 && value < 1e10) {
    return Math.round(value * 100) / 100;
  }
  throw new BadRequestException(`${field} must be a non-negative amount or null`);
}

/** The profile row as it goes on the wire (E21 contract): every key present, decimals as numbers. */
export function formatProfileRow(profile: UserProfile) {
  // last_active_at is retention bookkeeping (BE-06), not part of the profile contract.
  const { lastActiveAt: _lastActiveAt, ...rest } = profile;
  return {
    ...rest,
    // Nullable columns with no DB default are absent from a just-inserted entity; pin them to
    // null so every response has the same keys (E21 contract).
    avatarUrl: profile.avatarUrl ?? null,
    employmentType: profile.employmentType ?? null,
    firstName: profile.firstName ?? null,
    lastName: profile.lastName ?? null,
    taxRegion: profile.taxRegion ?? null,
    birthYear: profile.birthYear ?? null,
    checkInDay: profile.checkInDay ?? null,
    childBenefitChildren: profile.childBenefitChildren ?? null,
    taxPotAccountId: profile.taxPotAccountId ?? null,
    taxPotPaymentsOnAccount: profile.taxPotPaymentsOnAccount ?? false,
    phoneTabs: Array.isArray(profile.phoneTabs) ? profile.phoneTabs : null,
    quickActions: Array.isArray(profile.quickActions) ? profile.quickActions : null,
    introsSeen: Array.isArray(profile.introsSeen) ? profile.introsSeen : [],
    yourYearHidden: Array.isArray(profile.yourYearHidden) ? profile.yourYearHidden : null,
    yearStartMonth: profile.yearStartMonth ?? null,
    goalOrder: profile.goalOrder ?? null,
    homeDefaultCharts: Array.isArray(profile.homeDefaultCharts) ? profile.homeDefaultCharts : null,
    homeCharts: Array.isArray(profile.homeCharts) ? profile.homeCharts : null,
    homeLayout: Array.isArray(profile.homeLayout) ? profile.homeLayout : null,
    clearView: profile.clearView ?? false,
    appColour: profile.appColour ?? null,
    studentLoanPlans: profile.studentLoanPlans ?? null,
    housingStatus: profile.housingStatus ?? null,
    monthlyHousingCost: profile.monthlyHousingCost ?? null,
    monthlyOtherOutgoings: profile.monthlyOtherOutgoings ?? null,
    // Net worth choices: the column defaults, so a just-inserted entity shows the same values.
    netWorthCountsProperty: profile.netWorthCountsProperty ?? true,
    netWorthCountsStudentLoan: profile.netWorthCountsStudentLoan ?? false,
    netWorthCountsPension: profile.netWorthCountsPension ?? false,
    // Breathing room choices: null (never chosen) reads as none, the figure as it always was.
    breathingRoomExcludedAccountIds: Array.isArray(profile.breathingRoomExcludedAccountIds)
      ? profile.breathingRoomExcludedAccountIds
      : [],
    breathingRoomKeptIncomeIds: Array.isArray(profile.breathingRoomKeptIncomeIds)
      ? profile.breathingRoomKeptIncomeIds
      : [],
    breathingRoomTargetMonths: profile.breathingRoomTargetMonths ?? null,
    partnerMode: profile.partnerMode ?? false,
    annualSalary:
      profile.annualSalary !== null && profile.annualSalary !== undefined
        ? Number(profile.annualSalary)
        : null,
    ...apiPayFrequency(payFrequencyOrMonthly(profile.payFrequency)),
    payBasis: profile.payBasis === "hourly" ? ("hourly" as const) : ("salary" as const),
    hourlyRate:
      profile.hourlyRate !== null && profile.hourlyRate !== undefined
        ? Number(profile.hourlyRate)
        : null,
    usualHoursAWeek:
      profile.usualHoursAWeek !== null && profile.usualHoursAWeek !== undefined
        ? Number(profile.usualHoursAWeek)
        : null,
    loggedHoursAWeek:
      profile.loggedHoursAWeek !== null && profile.loggedHoursAWeek !== undefined
        ? Number(profile.loggedHoursAWeek)
        : null,
    payDayAmount:
      profile.payDayAmount !== null && profile.payDayAmount !== undefined
        ? Number(profile.payDayAmount)
        : null,
    monthlyTakeHome:
      profile.monthlyTakeHome !== null && profile.monthlyTakeHome !== undefined
        ? Number(profile.monthlyTakeHome)
        : null,
    hasResetFinancialData: Boolean(profile.hasResetFinancialData),
    onboardingCompleted: Boolean(profile.onboardingCompleted),
    propertyOwnershipShare:
      profile.propertyOwnershipShare !== null && profile.propertyOwnershipShare !== undefined
        ? Number(profile.propertyOwnershipShare)
        : 100.0,
    secondIncomeMonthly:
      profile.secondIncomeMonthly !== null && profile.secondIncomeMonthly !== undefined
        ? Number(profile.secondIncomeMonthly)
        : null,
    rentalIncomeMonthly:
      profile.rentalIncomeMonthly !== null && profile.rentalIncomeMonthly !== undefined
        ? Number(profile.rentalIncomeMonthly)
        : null,
    // Null until the person answers (owner decision 3, slice 6): never a stand-in rate.
    pensionPercent:
      profile.pensionPercent !== null && profile.pensionPercent !== undefined
        ? Number(profile.pensionPercent)
        : null,
    pensionEmployerPercent:
      profile.pensionEmployerPercent !== null && profile.pensionEmployerPercent !== undefined
        ? Number(profile.pensionEmployerPercent)
        : null,
    isSalarySacrifice:
      profile.isSalarySacrifice !== null && profile.isSalarySacrifice !== undefined
        ? Boolean(profile.isSalarySacrifice)
        : null,
    isSalarySacrificeEmployerNi: Boolean(profile.isSalarySacrificeEmployerNi),
    setupChecklistCompletedSteps: Array.isArray(profile.setupChecklistCompletedSteps)
      ? profile.setupChecklistCompletedSteps
      : [],
    setupChecklistDismissed: Boolean(profile.setupChecklistDismissed),
    enabledPages: Array.isArray(profile.enabledPages)
      ? withoutRetiredModules(profile.enabledPages)
      : ["accounts", "budget", "savings", "pension", "mortgage"],
    dashboardWidgets: Array.isArray(profile.dashboardWidgets)
      ? withoutRetiredModules(profile.dashboardWidgets)
      : ["accounts", "budget", "savings", "pension", "mortgage"],
    // Empty means the dashboard's default section order; only the user's own moves fill it.
    // Unknown, retired and repeated ids are dropped on read (writes refuse them).
    dashboardWidgetOrder: Array.isArray(profile.dashboardWidgetOrder)
      ? [
          ...new Set(
            profile.dashboardWidgetOrder.filter((k) =>
              (DASHBOARD_SECTION_KEYS as ReadonlyArray<string>).includes(k),
            ),
          ),
        ]
      : [],
    customBudgetCategories: Array.isArray(profile.customBudgetCategories)
      ? profile.customBudgetCategories
      : [],
  };
}

export type FormattedProfile = ReturnType<typeof formatProfileRow>;

/** GET /user-profile and every write that returns the profile: the row plus the caller's email. */
export type ProfileView = FormattedProfile & { email: string | null };

export interface ResetFinancialDataResult {
  success: true;
  message: string;
  profile: ProfileView;
}

export interface ProfileLifecycle {
  getProfile(userId: string, email?: string): Promise<ProfileView>;
  updateProfile(userId: string, body: UpdateProfileRequest, email?: string): Promise<ProfileView>;
  resetFinancialData(userId: string, email?: string): Promise<ResetFinancialDataResult>;
  sendPasswordReset(userId: string): Promise<{ success: true }>;
  updateChecklist(
    userId: string,
    change: UpdateChecklistRequest,
    email?: string,
  ): Promise<ProfileView>;
}

/** Rows removed by a financial data reset, per registry table (counts only, for the audit event). */
export type FinancialDataResetCounts = RemovedCounts;

/**
 * Sets every financial field of the profile back to its default (M-PRIV1). Kept: identity (names,
 * avatar), locale (currency, country), layout preferences (pages, widgets) and the net worth
 * choices (what net worth counts is a preference, not financial data).
 */
export function clearFinancialProfileFields(profile: UserProfile): void {
  profile.employmentType = null;
  profile.annualSalary = null;
  profile.payFrequency = "monthly";
  profile.payBasis = "salary";
  profile.hourlyRate = null;
  profile.usualHoursAWeek = null;
  profile.payDayAmount = null;
  // The reset deletes every pay_hours row (USER_DATA_REGISTRY), so the average goes with them.
  profile.loggedHoursAWeek = null;
  profile.monthlyTakeHome = null;
  profile.secondIncomeMonthly = null;
  profile.hasRentalIncome = false;
  profile.rentalIncomeMonthly = null;
  profile.hasMortgage = false;
  profile.mortgageType = "repayment";
  profile.propertyOwnershipShare = 100.0;
  // Not answered, not 0% (finding AI-12, owner decision 3).
  profile.pensionPercent = null;
  profile.pensionEmployerPercent = null;
  profile.isSalarySacrifice = null;
  profile.isSalarySacrificeEmployerNi = false;
  profile.customBudgetCategories = [];
  // The reset deletes the accounts and budget rows these name, so the choices go with them.
  profile.breathingRoomExcludedAccountIds = null;
  profile.breathingRoomKeptIncomeIds = null;
  profile.breathingRoomTargetMonths = null;
  profile.homeCharts = null;
  profile.homeLayout = null;
  profile.taxRegion = null;
  profile.birthYear = null;
  profile.childBenefitChildren = null;
  profile.taxPotAccountId = null;
  profile.goalOrder = null;
  profile.taxPotPaymentsOnAccount = false;
  profile.studentLoanPlans = null;
  profile.housingStatus = null;
  profile.monthlyHousingCost = null;
  profile.monthlyOtherOutgoings = null;
  profile.setupChecklistCompletedSteps = [];
  profile.setupChecklistDismissed = false;
  profile.hasResetFinancialData = true;
  profile.onboardingCompleted = false;
  // Set-up starts over, so having left it once no longer counts.
  profile.introsSeen = (profile.introsSeen ?? []).filter((key) => key !== "setup");
}

/** The empty defaults a profile row is created with when an update arrives before any read. */
export const PROFILE_UPDATE_DEFAULTS = (userId: string): Partial<UserProfile> => ({
  userId,
  firstName: null,
  lastName: null,
  avatarUrl: null,
  currency: "GBP",
  country: "GB",
  employmentType: null,
  annualSalary: null,
  payFrequency: "monthly",
  payBasis: "salary",
  hourlyRate: null,
  usualHoursAWeek: null,
  loggedHoursAWeek: null,
  monthlyTakeHome: null,
  secondIncomeMonthly: null,
  hasRentalIncome: false,
  rentalIncomeMonthly: null,
  hasMortgage: false,
  propertyOwnershipShare: 100.0,
  pensionPercent: null,
  pensionEmployerPercent: null,
  isSalarySacrifice: null,
  isSalarySacrificeEmployerNi: false,
  setupChecklistCompletedSteps: [],
  setupChecklistDismissed: false,
  onboardingCompleted: false,
  netWorthCountsProperty: true,
  netWorthCountsStudentLoan: false,
  netWorthCountsPension: false,
  clearView: false,
  partnerMode: false,
});
