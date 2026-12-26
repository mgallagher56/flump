import {
  COUNTRIES,
  isCountryCode,
  MAX_BUDGET_CATEGORY_NAME_LENGTH,
  MAX_CUSTOM_BUDGET_CATEGORIES,
  usesUkRules,
} from "@flump/api-contract";
import type { UpdateProfileRequest } from "@flump/api-contract";
import {
  annualFromPayDay,
  canBeTaxPot,
  MAX_HOURLY_RATE,
  MAX_HOURS_A_WEEK,
  MAX_PAY_DAY_AMOUNT,
  PAY_BASES,
  API_PAY_FREQUENCIES,
  salaryFromHourlyAnswers,
} from "@flump/finance-engine";
import type { PayBasis, PayFrequency } from "@flump/finance-engine";
import { BadRequestException } from "@nestjs/common";
import { IsNull } from "typeorm";
import type { EntityManager } from "typeorm";
import { openCountries } from "../../config/countries.config";
import { claimVersion, preconditionFailed } from "../../contract/etag";
import { Account } from "../../entities/account.entity";
import { HOUSING_STATUSES, TAX_REGIONS, UserProfile } from "../../entities/user-profile.entity";
import { TAX_POT_FOREIGN_KEY } from "../../migrations/AddTaxPotAccount1798474000000";
import { recordPayChangeIn } from "./pay-history-writes";
import type { PayHistoryUndo } from "./pay-history-writes";
import {
  appColourOrNull,
  birthYearOrNull,
  breathingRoomIdsOrNull,
  breathingRoomTargetOrNull,
  checkInDayOrNull,
  childBenefitChildrenOrNull,
  moneyOrNull,
  oneOfOrNull,
  phoneTabsOrNull,
  homeChartsOrNull,
  homeDefaultChartsOrNull,
  homeLayoutOrNull,
  introsSeenList,
  quickActionsOrNull,
  studentLoanPlansOrNull,
  goalOrderOrNull,
  yearStartMonthOrNull,
  yourYearHiddenOrNull,
} from "./profile-view";

/**
 * The profile's versioned write, in the caller's transaction (`em`), so Settings (through
 * UserProfileService.updateProfile with If-Match) and a change set's commit and undo save the
 * profile by exactly the same rules.
 */

/**
 * Applies an update body to a loaded profile row in place. Throws a 400 for an invalid E23 value;
 * returns whether the profile was onboarded before this update.
 */
export function applyProfileUpdate(profile: UserProfile, body: UpdateProfileRequest): boolean {
  const wasOnboarded = Boolean(profile.onboardingCompleted);
  if (body.firstName !== undefined) {
    profile.firstName = body.firstName ?? null;
  }
  if (body.lastName !== undefined) {
    profile.lastName = body.lastName ?? null;
  }
  if (body.avatarUrl !== undefined) {
    profile.avatarUrl = body.avatarUrl ?? null;
  }
  applyCountry(profile, body);
  if (body.employmentType !== undefined) {
    profile.employmentType = body.employmentType ?? null;
  }
  const salaryBefore = profile.annualSalary;
  const workedOut = applyPayAnswers(profile, body);
  if (body.annualSalary !== undefined && !workedOut) {
    profile.annualSalary = body.annualSalary ?? null;
  }
  // Hourly pay or a pay day amount that moved the salary counts as a saved salary; an unrelated
  // save leaves it be.
  const workedOutSalaryMoved = workedOut && profile.annualSalary !== salaryBefore;
  if (body.monthlyTakeHome !== undefined) {
    profile.monthlyTakeHome = body.monthlyTakeHome ?? null;
  } else if (
    usesUkRules(profile.country) &&
    (body.annualSalary !== undefined || workedOutSalaryMoved)
  ) {
    // Outside the UK nothing is worked out from a salary, so the typed take-home is the only one.
    // In the UK a saved salary always wins (slice 6). Old salary-mode onboarding stored a computed
    // take-home, which would otherwise come back as "the take-home you entered" once the
    // salary is cleared. Onboarding's take-home mode sends both and keeps its typed figure.
    profile.monthlyTakeHome = null;
  }
  if (body.secondIncomeMonthly !== undefined) {
    profile.secondIncomeMonthly = body.secondIncomeMonthly ?? null;
  }
  if (body.hasRentalIncome !== undefined) {
    profile.hasRentalIncome = body.hasRentalIncome;
  }
  if (body.rentalIncomeMonthly !== undefined) {
    profile.rentalIncomeMonthly = body.rentalIncomeMonthly ?? null;
  }
  if (body.hasMortgage !== undefined) {
    profile.hasMortgage = body.hasMortgage;
  }
  if (body.mortgageType !== undefined) {
    profile.mortgageType = body.mortgageType;
  }
  if (body.propertyOwnershipShare !== undefined) {
    profile.propertyOwnershipShare = body.propertyOwnershipShare;
  }
  if (body.pensionPercent !== undefined) {
    profile.pensionPercent = body.pensionPercent;
  }
  if (body.pensionEmployerPercent !== undefined) {
    profile.pensionEmployerPercent = body.pensionEmployerPercent;
  }
  if (body.isSalarySacrifice !== undefined) {
    profile.isSalarySacrifice = body.isSalarySacrifice;
  }
  if (body.isSalarySacrificeEmployerNi !== undefined) {
    profile.isSalarySacrificeEmployerNi = body.isSalarySacrificeEmployerNi;
  }
  if (body.enabledPages !== undefined) {
    profile.enabledPages = body.enabledPages;
  }
  if (body.dashboardWidgets !== undefined) {
    profile.dashboardWidgets = body.dashboardWidgets;
  }
  if (body.dashboardWidgetOrder !== undefined) {
    profile.dashboardWidgetOrder = body.dashboardWidgetOrder;
  }
  if (body.customBudgetCategories !== undefined) {
    const categories = Array.isArray(body.customBudgetCategories)
      ? body.customBudgetCategories
      : [];
    if (categories.length > MAX_CUSTOM_BUDGET_CATEGORIES) {
      throw new BadRequestException(
        `At most ${MAX_CUSTOM_BUDGET_CATEGORIES} custom budget categories are allowed`,
      );
    }
    for (const name of categories) {
      if (typeof name !== "string" || name.length > MAX_BUDGET_CATEGORY_NAME_LENGTH) {
        throw new BadRequestException(
          `Category names must be strings of at most ${MAX_BUDGET_CATEGORY_NAME_LENGTH} characters`,
        );
      }
    }
    profile.customBudgetCategories = categories;
  }
  if (body.onboardingCompleted !== undefined) {
    profile.onboardingCompleted = Boolean(body.onboardingCompleted);
  }
  if (body.netWorthCountsProperty !== undefined) {
    profile.netWorthCountsProperty = body.netWorthCountsProperty;
  }
  if (body.netWorthCountsStudentLoan !== undefined) {
    profile.netWorthCountsStudentLoan = body.netWorthCountsStudentLoan;
  }
  if (body.netWorthCountsPension !== undefined) {
    profile.netWorthCountsPension = body.netWorthCountsPension;
  }
  if (body.partnerMode !== undefined) {
    profile.partnerMode = body.partnerMode;
  }
  if (body.breathingRoomExcludedAccountIds !== undefined) {
    profile.breathingRoomExcludedAccountIds = breathingRoomIdsOrNull(
      body.breathingRoomExcludedAccountIds,
      "breathingRoomExcludedAccountIds",
    );
  }
  if (body.breathingRoomKeptIncomeIds !== undefined) {
    profile.breathingRoomKeptIncomeIds = breathingRoomIdsOrNull(
      body.breathingRoomKeptIncomeIds,
      "breathingRoomKeptIncomeIds",
    );
  }
  if (body.breathingRoomTargetMonths !== undefined) {
    profile.breathingRoomTargetMonths = breathingRoomTargetOrNull(body.breathingRoomTargetMonths);
  }
  if (body.taxRegion !== undefined) {
    profile.taxRegion = oneOfOrNull(body.taxRegion, TAX_REGIONS, "taxRegion");
  }
  if (body.birthYear !== undefined) {
    profile.birthYear = birthYearOrNull(body.birthYear);
  }
  if (body.checkInDay !== undefined) {
    profile.checkInDay = checkInDayOrNull(body.checkInDay);
  }
  if (body.childBenefitChildren !== undefined) {
    profile.childBenefitChildren = childBenefitChildrenOrNull(body.childBenefitChildren);
  }
  if (body.taxPotPaymentsOnAccount !== undefined) {
    profile.taxPotPaymentsOnAccount = body.taxPotPaymentsOnAccount;
  }
  if (body.phoneTabs !== undefined) {
    profile.phoneTabs = phoneTabsOrNull(body.phoneTabs);
  }
  if (body.quickActions !== undefined) {
    profile.quickActions = quickActionsOrNull(body.quickActions);
  }
  if (body.introsSeen !== undefined) {
    profile.introsSeen = introsSeenList(body.introsSeen);
  }
  if (body.homeDefaultCharts !== undefined) {
    profile.homeDefaultCharts = homeDefaultChartsOrNull(body.homeDefaultCharts);
  }
  if (body.homeCharts !== undefined) {
    profile.homeCharts = homeChartsOrNull(body.homeCharts);
  }
  if (body.homeLayout !== undefined) {
    profile.homeLayout = homeLayoutOrNull(body.homeLayout);
  }
  if (body.clearView !== undefined) {
    profile.clearView = body.clearView;
  }
  if (body.appColour !== undefined) {
    profile.appColour = appColourOrNull(body.appColour);
  }
  if (body.yourYearHidden !== undefined) {
    profile.yourYearHidden = yourYearHiddenOrNull(body.yourYearHidden);
  }
  if (body.yearStartMonth !== undefined) {
    profile.yearStartMonth = yearStartMonthOrNull(body.yearStartMonth);
  }
  if (body.goalOrder !== undefined) {
    profile.goalOrder = goalOrderOrNull(body.goalOrder);
  }
  if (body.studentLoanPlans !== undefined) {
    profile.studentLoanPlans = studentLoanPlansOrNull(body.studentLoanPlans);
  }
  if (body.housingStatus !== undefined) {
    profile.housingStatus = oneOfOrNull(body.housingStatus, HOUSING_STATUSES, "housingStatus");
  }
  if (body.monthlyHousingCost !== undefined) {
    profile.monthlyHousingCost = moneyOrNull(body.monthlyHousingCost, "monthlyHousingCost");
  }
  if (body.monthlyOtherOutgoings !== undefined) {
    profile.monthlyOtherOutgoings = moneyOrNull(
      body.monthlyOtherOutgoings,
      "monthlyOtherOutgoings",
    );
  }
  return wasOnboarded;
}

/**
 * Applies how the person is paid. For hourly pay it works the yearly salary out from the rate and
 * the usual hours (finance-engine `salaryFromHourlyAnswers`), and for pay typed per pay day from the
 * amount and the pay days in a year (`annualFromPayDay`), so every page keeps reading the one salary
 * figure. Returns whether it worked the salary out (a salary sent with it is then ignored).
 *
 * A typed salary that differs from the saved one, sent without a pay basis (an older app, or a
 * change set), means the person now gives a yearly salary: the basis turns back to "salary". The
 * same salary sent again (a form that re-sends every field) changes nothing. Hourly pay needs both
 * the rate and the usual hours. When an amount for one pay day is kept or cleared is
 * `payDayAmountAfter`'s rule.
 */
function applyPayAnswers(profile: UserProfile, body: UpdateProfileRequest): boolean {
  const before = {
    payFrequency: profile.payFrequency,
    annualSalary: profile.annualSalary,
    payDayAmount: profile.payDayAmount ?? null,
  };
  if (body.payFrequency !== undefined) {
    oneOfOrThrow(body.payFrequency, API_PAY_FREQUENCIES, "payFrequency");
  }
  if (twiceAMonthConflicts(body)) {
    throw new BadRequestException('paidTwiceAMonth needs payFrequency "monthly"');
  }
  profile.payFrequency = payFrequencyAfter(before.payFrequency, body);
  if (body.hourlyRate !== undefined) {
    const rate = moneyOrNull(body.hourlyRate, "hourlyRate");
    if (rate !== null && rate > MAX_HOURLY_RATE) {
      throw new BadRequestException(`hourlyRate must be at most ${MAX_HOURLY_RATE}`);
    }
    profile.hourlyRate = rate;
  }
  if (body.usualHoursAWeek !== undefined) {
    profile.usualHoursAWeek = hoursAWeekOrNull(body.usualHoursAWeek);
  }
  if (body.payBasis !== undefined) {
    profile.payBasis = oneOfOrThrow(body.payBasis, PAY_BASES, "payBasis");
  } else if (endsHourlyPay(profile, body)) {
    profile.payBasis = "salary";
  }
  const sentAmount = moneyOrNull(body.payDayAmount ?? null, "payDayAmount");
  if (sentAmount !== null && sentAmount > MAX_PAY_DAY_AMOUNT) {
    throw new BadRequestException(`payDayAmount must be at most ${MAX_PAY_DAY_AMOUNT}`);
  }
  if (sentAmount !== null && profile.payBasis === "hourly") {
    throw new BadRequestException("Pay is hourly or an amount per pay day, not both");
  }
  profile.payDayAmount = payDayAmountAfter(before, body, profile.payBasis);
  if (profile.payBasis !== "hourly") {
    if (sentAmount === null) {
      return false;
    }
    profile.annualSalary = annualFromPayDay(sentAmount, profile.payFrequency);
    return true;
  }
  const salary = salaryFromHourlyAnswers({
    payBasis: profile.payBasis,
    hourlyRate: profile.hourlyRate,
    usualHoursAWeek: profile.usualHoursAWeek,
    loggedHoursAWeek: profile.loggedHoursAWeek,
  });
  if (salary === null || profile.usualHoursAWeek === null) {
    throw new BadRequestException("Hourly pay needs hourlyRate and usualHoursAWeek");
  }
  // With hourly pay the salary is always the one the rate and hours set here, from the hours log
  // as it stands now. A salary sent alongside an explicit "hourly" (an undo puts back all four pay
  // fields together, and an older client sends the figure it showed) is a copy of that derived
  // value, possibly stale since the log moved, so it is not checked against it.
  profile.annualSalary = salary;
  return true;
}

/** The pay answers a write sends, as the profile form or a change set has them. */
type SentPay = Pick<
  UpdateProfileRequest,
  "annualSalary" | "payFrequency" | "paidTwiceAMonth" | "payDayAmount"
>;

/** Pay twice a month sent with a frequency that is not by the month. */
export const twiceAMonthConflicts = (sent: SentPay): boolean =>
  sent.paidTwiceAMonth === true &&
  sent.payFrequency !== undefined &&
  sent.payFrequency !== "monthly";

/**
 * How often pay arrives after a write, from the API's two fields. "monthly" alone does not end pay
 * twice a month: an older app is shown "monthly" for it and sends that back. With an amount for one
 * pay day it does, since that app counted the amount over 12 pay days.
 */
export function payFrequencyAfter(saved: PayFrequency, sent: SentPay): PayFrequency {
  if (sent.paidTwiceAMonth === true) {
    return "twice-monthly";
  }
  const twiceBefore = saved === "twice-monthly";
  if (sent.payFrequency === undefined) {
    return twiceBefore && sent.paidTwiceAMonth === false ? "monthly" : saved;
  }
  const olderAppsCopy =
    sent.payFrequency === "monthly" &&
    sent.paidTwiceAMonth === undefined &&
    (sent.payDayAmount ?? null) === null;
  return twiceBefore && olderAppsCopy ? saved : sent.payFrequency;
}

/**
 * Whether an edit that names no pay basis turns hourly pay back into a salary: it types an amount
 * for a pay day, or a salary other than the saved one.
 */
export function endsHourlyPay(
  saved: { payBasis: PayBasis; annualSalary: number | null },
  sent: SentPay,
): boolean {
  return (
    saved.payBasis === "hourly" &&
    ((sent.payDayAmount ?? null) !== null ||
      (sent.annualSalary !== undefined && (sent.annualSalary ?? null) !== saved.annualSalary))
  );
}

/**
 * The amount for one pay day a profile holds after a write, used by the write and by a change set's
 * review of it. A sent amount wins, and hourly pay has none. Not sent, the saved amount stays only
 * while it still gives the saved salary: a different salary, or pay that now arrives at a different
 * frequency, clears it and leaves the salary as it is. An older app sends both without knowing of
 * the amount, and the yearly salary it shows must not move.
 */
export function payDayAmountAfter(
  saved: { payFrequency: PayFrequency; annualSalary: number | null; payDayAmount: number | null },
  sent: SentPay,
  basisAfter: PayBasis,
): number | null {
  if (basisAfter === "hourly") {
    return null;
  }
  if (sent.payDayAmount !== undefined) {
    return sent.payDayAmount;
  }
  const frequencyMoves = payFrequencyAfter(saved.payFrequency, sent) !== saved.payFrequency;
  const salaryMoves =
    sent.annualSalary !== undefined && (sent.annualSalary ?? null) !== saved.annualSalary;
  return frequencyMoves || salaryMoves ? null : saved.payDayAmount;
}

function oneOfOrThrow<T extends string>(
  value: string,
  allowed: ReadonlyArray<T>,
  field: string,
): T {
  const known = allowed.find((option) => option === value);
  if (known === undefined) {
    throw new BadRequestException(`${field} must be one of ${allowed.join(", ")}`);
  }
  return known;
}

function hoursAWeekOrNull(value: number | null): number | null {
  if (value === null) {
    return null;
  }
  if (!Number.isFinite(value) || value < 0 || value > MAX_HOURS_A_WEEK) {
    throw new BadRequestException(`usualHoursAWeek must be 0 to ${MAX_HOURS_A_WEEK}`);
  }
  return value;
}

/** What a versioned profile write saved, and the profile as it was just before it. */
export interface ProfileWrite {
  /** The row the update was applied to (after the write). */
  profile: UserProfile;
  saved: UserProfile;
  /** A copy of the row as it was after the claim and before the update. */
  before: UserProfile;
  wasOnboarded: boolean;
  /** What the write did to the pay history, for an undo. */
  payHistory: PayHistoryUndo | null;
}

/**
 * Applies `body` to the user's profile at `expected` only. The version claim comes first, before
 * the row is read: it moves updated_at and locks the row, so a stale ETag (or no profile row yet)
 * is a 412 and writes nothing, and a row read before it would save its old version back. A 400
 * from a field's rule after the claim rolls back with the caller's transaction. With no `expected`
 * (a caller that sent no version) the row, which must exist, is locked and updated as it stands.
 * An undo passes `undoing: true`: it puts the pay history back itself (`undoPayChangeIn`), and the
 * tax pot account as it was, or none when that account is gone.
 */
export async function updateProfileIn(
  em: EntityManager,
  userId: string,
  body: UpdateProfileRequest,
  expected?: Date,
  { undoing = false }: { undoing?: boolean } = {},
): Promise<ProfileWrite> {
  const repository = em.getRepository(UserProfile);
  if (expected) {
    const claim = await claimVersion(repository, { user_id: userId }, expected);
    if (claim !== "updated") {
      throw preconditionFailed();
    }
  }
  const row = await repository.findOne({
    where: { userId },
    lock: { mode: "for_no_key_update" },
  });
  if (!row) {
    throw preconditionFailed();
  }
  // A shallow copy: the update replaces fields (lists included), never changes one in place.
  const before = Object.assign(new UserProfile(), row);
  const wasOnboarded = applyProfileUpdate(row, body);
  if (body.taxPotAccountId !== undefined) {
    row.taxPotAccountId = await taxPotAccountOrNull(em, userId, body.taxPotAccountId, undoing);
  }
  const saved = await repository.save(row).catch(rethrowTaxPotError);
  if (saved.currency !== before.currency) {
    await moveAccountsToCurrency(em, userId, before.currency, saved.currency);
  }
  const payHistory = undoing
    ? null
    : await recordPayChangeIn(em, userId, { before, after: saved, body });
  return { profile: row, saved, before, wasOnboarded, payHistory };
}

/**
 * The account chosen as the tax pot: the person's own, and one the page offers (`canBeTaxPot`).
 * Another person's account and one that does not exist get the same answer, so the refusal says
 * nothing about anyone else's accounts. Null clears the choice. Whether the area is open for the
 * person is the route's check.
 */
async function taxPotAccountOrNull(
  em: EntityManager,
  userId: string,
  accountId: string | null,
  undoing: boolean,
): Promise<string | null> {
  if (accountId === null) {
    return null;
  }
  const account = await em.getRepository(Account).findOne({ where: { id: accountId, userId } });
  if (undoing) {
    return account?.id ?? null;
  }
  if (!account || !canBeTaxPot(account)) {
    throw taxPotRefusal();
  }
  return account.id;
}

const taxPotRefusal = () =>
  new BadRequestException(
    "taxPotAccountId must be one of your current or savings accounts, or null",
  );

/**
 * A save that raced past the check above: the account was deleted in between, so the foreign key
 * refused it. The same 400, never a 500. The account is not locked instead: a delete locks the
 * account and then the profile, which is locked here already, so the two could deadlock.
 */
const rethrowTaxPotError = (err: unknown): never => {
  const e: { driverError?: { code?: string; constraint?: string } } =
    err && typeof err === "object" ? err : {};
  if (e.driverError?.code === "23503" && e.driverError.constraint === TAX_POT_FOREIGN_KEY) {
    throw taxPotRefusal();
  }
  throw err;
};

/**
 * One currency per person: the accounts they keep themselves move with them, the amounts as typed,
 * never converted. A connected account keeps the currency its bank reports. The rows are locked in
 * id order first, as a check-in locks them (balance-rule.ts), so the two never wait on each other.
 */
async function moveAccountsToCurrency(
  em: EntityManager,
  userId: string,
  from: string,
  to: string,
): Promise<void> {
  const accounts = em.getRepository(Account);
  const where = { userId, currency: from, connectionId: IsNull() };
  await accounts.find({
    where,
    select: { id: true },
    order: { id: "ASC" },
    lock: { mode: "for_no_key_update" },
  });
  await accounts.update(where, { currency: to });
}

/**
 * The country, and the currency that follows from it (one currency per person, plan "Opening Flump
 * beyond the UK", 21 Dec 2026). A person may move to a country that is open (OPEN_COUNTRIES) or
 * keep the one they have; the currency is always the country's, never the caller's, so a currency
 * that is not the country's is refused rather than saved beside it. The areas a country leaves out
 * are closed by the rollout flags (FeatureStatesService); their data is kept.
 */
function applyCountry(profile: UserProfile, body: UpdateProfileRequest): void {
  const country = body.country ?? profile.country;
  if (body.country !== undefined && body.country !== profile.country) {
    const open = openCountries(process.env);
    if (!(open as ReadonlyArray<string>).includes(body.country)) {
      throw new BadRequestException(`country must be one of ${open.join(", ")}`);
    }
  }
  if (!isCountryCode(country)) {
    // A stored country from before the list (only ever "GB" in practice): leave both as they are.
    if (body.currency !== undefined && body.currency !== profile.currency) {
      throw new BadRequestException(`currency must be ${profile.currency}`);
    }
    return;
  }
  const currency = COUNTRIES[country].currency;
  if (body.currency !== undefined && body.currency !== currency) {
    throw new BadRequestException(`currency must be ${currency}, the currency of ${country}`);
  }
  profile.country = country;
  profile.currency = currency;
}
