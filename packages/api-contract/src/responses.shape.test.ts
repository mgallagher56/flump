import { describe, expect, it } from "vite-plus/test";
import type { z } from "zod";
import { AccountDetailDto, AccountWithDetailsDto } from "./domains/accounts.js";
import { UserProfileResponse } from "./domains/profile.js";

/**
 * System audit slice 9: a pinned list of the fields the profile and account reads return. Each
 * column the plan drops leaves these lists in its own pull request, so a field disappearing (or a
 * new one appearing) is a reviewed change to this snapshot, never a side effect.
 */
const keys = (schema: { shape: z.ZodRawShape }): Array<string> => Object.keys(schema.shape).sort();

describe("response shapes", () => {
  it("GET /user-profile", () => {
    expect(keys(UserProfileResponse)).toMatchInlineSnapshot(`
      [
        "annualSalary",
        "appColour",
        "avatarUrl",
        "birthYear",
        "breathingRoomExcludedAccountIds",
        "breathingRoomKeptIncomeIds",
        "breathingRoomTargetMonths",
        "checkInDay",
        "childBenefitChildren",
        "clearView",
        "country",
        "createdAt",
        "currency",
        "customBudgetCategories",
        "dashboardWidgetOrder",
        "dashboardWidgets",
        "email",
        "employmentType",
        "enabledPages",
        "firstName",
        "goalOrder",
        "hasMortgage",
        "hasPayLine",
        "hasRentalIncome",
        "hasResetFinancialData",
        "homeCharts",
        "homeDefaultCharts",
        "homeLayout",
        "hourlyRate",
        "housingStatus",
        "id",
        "introsSeen",
        "isSalarySacrifice",
        "isSalarySacrificeEmployerNi",
        "lastName",
        "loggedHoursAWeek",
        "monthlyHousingCost",
        "monthlyOtherOutgoings",
        "monthlyTakeHome",
        "mortgageType",
        "netWorthCountsPension",
        "netWorthCountsProperty",
        "netWorthCountsStudentLoan",
        "onboardingCompleted",
        "paidTwiceAMonth",
        "partnerMode",
        "payBasis",
        "payDayAmount",
        "payFrequency",
        "pensionEmployerPercent",
        "pensionPercent",
        "phoneTabs",
        "plusLook",
        "propertyOwnershipShare",
        "quickActions",
        "rentalIncomeMonthly",
        "secondIncomeMonthly",
        "setupChecklistCompletedSteps",
        "setupChecklistDismissed",
        "studentLoanPlans",
        "taxPotAccountId",
        "taxPotPaymentsOnAccount",
        "taxRegion",
        "updatedAt",
        "userId",
        "usualHoursAWeek",
        "yearStartMonth",
        "yourYearHidden",
      ]
    `);
  });

  it("GET /accounts, one account", () => {
    expect(keys(AccountWithDetailsDto)).toMatchInlineSnapshot(`
      [
        "accountSubtype",
        "balance",
        "childMoney",
        "closedOn",
        "connectionId",
        "createdAt",
        "creditLimit",
        "currency",
        "details",
        "fixedRateEndDate",
        "heldBefore",
        "id",
        "interestRate",
        "isCurrent",
        "linkedAccountId",
        "monthlyContribution",
        "name",
        "ownership",
        "promoZeroPercentUntil",
        "ratePeriods",
        "repaymentType",
        "sharePercent",
        "studentLoanPlan",
        "termMonths",
        "type",
        "updatedAt",
      ]
    `);
  });

  it("GET /accounts, one month of an account's history", () => {
    expect(keys(AccountDetailDto)).toMatchInlineSnapshot(`
      [
        "accountId",
        "asOfDate",
        "id",
        "importBatchId",
        "month",
        "source",
        "updatedAt",
        "userId",
        "value",
        "year",
      ]
    `);
  });
});
