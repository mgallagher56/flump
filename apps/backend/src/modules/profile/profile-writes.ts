import { MAX_BUDGET_CATEGORY_NAME_LENGTH, MAX_CUSTOM_BUDGET_CATEGORIES } from "@flump/api-contract";
import type { UpdateProfileRequest } from "@flump/api-contract";
import { BadRequestException } from "@nestjs/common";
import type { EntityManager } from "typeorm";
import { claimVersion, preconditionFailed } from "../../contract/etag";
import { HOUSING_STATUSES, TAX_REGIONS, UserProfile } from "../../entities/user-profile.entity";
import {
  birthYearOrNull,
  checkInDayOrNull,
  moneyOrNull,
  oneOfOrNull,
  phoneTabsOrNull,
  introsSeenList,
  quickActionsOrNull,
  studentLoanPlansOrNull,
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
  if (body.currency !== undefined) {
    profile.currency = body.currency;
  }
  if (body.country !== undefined) {
    profile.country = body.country;
  }
  if (body.employmentType !== undefined) {
    profile.employmentType = body.employmentType ?? null;
  }
  if (body.annualSalary !== undefined) {
    profile.annualSalary = body.annualSalary ?? null;
  }
  if (body.monthlyTakeHome !== undefined) {
    profile.monthlyTakeHome = body.monthlyTakeHome ?? null;
  } else if (body.annualSalary !== undefined) {
    // A saved salary always wins (slice 6). Old salary-mode onboarding stored a computed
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
  if (body.partnerMode !== undefined) {
    profile.partnerMode = body.partnerMode;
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
  if (body.phoneTabs !== undefined) {
    profile.phoneTabs = phoneTabsOrNull(body.phoneTabs);
  }
  if (body.quickActions !== undefined) {
    profile.quickActions = quickActionsOrNull(body.quickActions);
  }
  if (body.introsSeen !== undefined) {
    profile.introsSeen = introsSeenList(body.introsSeen);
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

/** What a versioned profile write saved, and the profile as it was just before it. */
export interface ProfileWrite {
  /** The row the update was applied to (after the write). */
  profile: UserProfile;
  saved: UserProfile;
  /** A copy of the row as it was after the claim and before the update. */
  before: UserProfile;
  wasOnboarded: boolean;
}

/**
 * Applies `body` to the user's profile at `expected` only. The version claim comes first, before
 * the row is read: it moves updated_at and locks the row, so a stale ETag (or no profile row yet)
 * is a 412 and writes nothing, and a row read before it would save its old version back. A 400
 * from a field's rule after the claim rolls back with the caller's transaction.
 */
export async function updateProfileIn(
  em: EntityManager,
  userId: string,
  body: UpdateProfileRequest,
  expected: Date,
): Promise<ProfileWrite> {
  const repository = em.getRepository(UserProfile);
  const claim = await claimVersion(repository, { user_id: userId }, expected);
  if (claim !== "updated") {
    throw preconditionFailed();
  }
  const row = await repository.findOne({ where: { userId } });
  if (!row) {
    throw preconditionFailed();
  }
  // A shallow copy: the update replaces fields (lists included), never changes one in place.
  const before = Object.assign(new UserProfile(), row);
  const wasOnboarded = applyProfileUpdate(row, body);
  const saved = await repository.save(row);
  return { profile: row, saved, before, wasOnboarded };
}
