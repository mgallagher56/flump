import { describe, expect, it } from "vite-plus/test";
import {
  ResetFinancialDataResponse,
  SendPasswordResetResponse,
  UpdateChecklistResponse,
  UpdateProfileResponse,
  UserEmailResponse,
  UserProfileDto,
  UserProfileResponse,
} from "./domains/profile.js";
import { checkAgainst, checkServerResponse } from "./validate.js";

/** `UserProfileService.formatProfile` output for a fresh profile, after JSON serialisation. */
const profile = {
  id: "6f1c2b9e-3d4a-4b5c-8d6e-7f8091a2b3c4",
  userId: "user_01JABCDEF",
  email: "sam@example.com",
  firstName: "Sam",
  lastName: null,
  avatarUrl: null,
  currency: "GBP",
  country: "GB",
  employmentType: "employed",
  annualSalary: 42_000,
  payFrequency: "monthly",
  paidTwiceAMonth: false,
  payBasis: "salary",
  hourlyRate: null,
  usualHoursAWeek: null,
  loggedHoursAWeek: null,
  payDayAmount: null,
  monthlyTakeHome: 2750.5,
  secondIncomeMonthly: null,
  hasRentalIncome: false,
  rentalIncomeMonthly: null,
  hasMortgage: true,
  mortgageType: "repayment",
  propertyOwnershipShare: 50,
  pensionPercent: 5,
  pensionEmployerPercent: 3,
  isSalarySacrifice: false,
  isSalarySacrificeEmployerNi: false,
  setupChecklistCompletedSteps: ["profile"],
  setupChecklistDismissed: false,
  customBudgetCategories: [],
  enabledPages: ["accounts", "budget", "savings", "pension", "mortgage"],
  dashboardWidgets: ["accounts", "budget"],
  dashboardWidgetOrder: ["accounts", "budget"],
  hasResetFinancialData: false,
  onboardingCompleted: true,
  taxRegion: "SCOTLAND",
  birthYear: 1990,
  checkInDay: null,
  childBenefitChildren: null,
  taxPotAccountId: null,
  taxPotPaymentsOnAccount: false,
  studentLoanPlans: [],
  housingStatus: "mortgage",
  monthlyHousingCost: 812.5,
  monthlyOtherOutgoings: null,
  netWorthCountsProperty: true,
  netWorthCountsStudentLoan: false,
  netWorthCountsPension: false,
  breathingRoomExcludedAccountIds: [],
  homeDefaultCharts: null,
  homeCharts: null,
  homeLayout: null,
  clearView: false,
  appColour: null,
  breathingRoomKeptIncomeIds: ["linked:take_home"],
  breathingRoomTargetMonths: 6,
  createdAt: "2026-11-01T09:00:00.000Z",
  updatedAt: "2026-11-13T10:15:00.000Z",
};

describe("profile response schemas", () => {
  it.each([
    ["UserProfileResponse", UserProfileResponse],
    ["UpdateProfileResponse", UpdateProfileResponse],
    ["UpdateChecklistResponse", UpdateChecklistResponse],
  ])("%s accepts the formatted profile", (_name, schema) => {
    expect(checkAgainst(schema, profile)).toEqual({ ok: true });
  });

  it("carries none of the retired profile fields (system audit slice 9 part two)", () => {
    const retired = [
      "hasBuyToLet",
      "buyToLetCount",
      "buyToLetPropertyValue",
      "buyToLetMonthlyRental",
      "buyToLetMortgageBalance",
      "buyToLetMortgageRate",
      "buyToLetMortgageType",
      "monthlySavingsTarget",
      "savingsAllocationMode",
      "savingsDefaultInterestRate",
      "dashboardWidgetSizes",
      "dashboardWidgetConfig",
    ];
    const shapeKeys = Object.keys(UserProfileDto.shape);
    expect(retired.filter((key) => shapeKeys.includes(key))).toEqual([]);
    expect(checkAgainst(UserProfileResponse, { ...profile, monthlySavingsTarget: 300 }).ok).toBe(
      false,
    );
  });

  it("carries neither displayName nor hasSecondIncome (system audit slice 9 part three)", () => {
    // Their only reader was the deleted apps/mobile-companion. PATCH still accepts them for one
    // release and stores nothing (profile.test.ts, user-profile.service.spec.ts).
    const shapeKeys = Object.keys(UserProfileDto.shape);
    expect(["displayName", "hasSecondIncome"].filter((key) => shapeKeys.includes(key))).toEqual([]);
    expect(shapeKeys).toContain("secondIncomeMonthly");
    for (const extra of [{ displayName: null }, { hasSecondIncome: false }]) {
      expect(checkAgainst(UserProfileResponse, { ...profile, ...extra }).ok).toBe(false);
      expect(checkAgainst(UpdateProfileResponse, { ...profile, ...extra }).ok).toBe(false);
      expect(checkAgainst(UpdateChecklistResponse, { ...profile, ...extra }).ok).toBe(false);
    }
  });

  it("phoneTabs: the server sends the pick or null; an older backend without it reads as null", () => {
    // The fixture predates partnerMode and quickActions, other defaulted keys, so the server checks
    // add them.
    const sent = {
      ...profile,
      partnerMode: false,
      quickActions: null,
      introsSeen: [],
      yourYearHidden: null,
      yearStartMonth: null,
      goalOrder: null,
    };
    const picked = { ...sent, phoneTabs: ["tax", "accounts", "mortgage"] };
    expect(checkServerResponse(UserProfileResponse, picked)).toEqual({ ok: true });
    expect(checkServerResponse(UserProfileResponse, { ...sent, phoneTabs: null })).toEqual({
      ok: true,
    });
    // A key added by a newer backend is still a string, so a reader does not reject the profile.
    expect(checkAgainst(UserProfileResponse, { ...profile, phoneTabs: ["a", "b", "c"] }).ok).toBe(
      true,
    );
    expect(UserProfileResponse.parse(profile).phoneTabs).toBeNull();
    expect(checkServerResponse(UserProfileResponse, sent)).toEqual({
      ok: false,
      issues: [
        {
          path: "phoneTabs",
          code: "missing_field",
          message: "Sent without a field the contract gives a reader default",
        },
      ],
    });
    expect(checkAgainst(UserProfileResponse, { ...profile, phoneTabs: "tax" }).ok).toBe(false);
  });

  it("introsSeen: the server sends the list; an older backend without it reads as nothing seen", () => {
    // The fixture predates the other defaulted keys, so the checks add them.
    const sent = {
      ...profile,
      partnerMode: false,
      phoneTabs: null,
      quickActions: null,
      yourYearHidden: null,
      yearStartMonth: null,
      goalOrder: null,
    };
    expect(
      checkServerResponse(UserProfileResponse, { ...sent, introsSeen: ["tour", "tax"] }),
    ).toEqual({ ok: true });
    // A key added by a newer backend is still a string, so a reader does not reject the profile.
    expect(checkAgainst(UserProfileResponse, { ...profile, introsSeen: ["later"] }).ok).toBe(true);
    expect(UserProfileResponse.parse(profile).introsSeen).toEqual([]);
    expect(checkServerResponse(UserProfileResponse, sent)).toEqual({
      ok: false,
      issues: [
        {
          path: "introsSeen",
          code: "missing_field",
          message: "Sent without a field the contract gives a reader default",
        },
      ],
    });
    expect(checkAgainst(UserProfileResponse, { ...profile, introsSeen: null }).ok).toBe(false);
  });

  it("yearStartMonth: the server sends a month or null; an older one's silence is null", () => {
    const { yearStartMonth: _sent, ...older } = UserProfileResponse.parse(profile);
    expect(UserProfileResponse.parse({ ...older, yearStartMonth: 4 }).yearStartMonth).toBe(4);
    expect(UserProfileResponse.parse(older).yearStartMonth).toBeNull();
    expect(checkServerResponse(UserProfileResponse, { ...older, yearStartMonth: 4 }).ok).toBe(true);
    expect(checkServerResponse(UserProfileResponse, older).ok).toBe(false);
  });

  it("goalOrder: an order, null, or a later kind is read; an older server's silence is null", () => {
    const { goalOrder: _sent, ...older } = UserProfileResponse.parse(profile);
    expect(UserProfileResponse.parse(older).goalOrder).toBeNull();
    const goalOrder = [{ kind: "later", id: "x" }];
    expect(UserProfileResponse.parse({ ...older, goalOrder }).goalOrder).toEqual(goalOrder);
  });

  it("yourYearHidden: the server sends the list or null; a later key is still read", () => {
    const sent = {
      ...profile,
      partnerMode: false,
      phoneTabs: null,
      quickActions: null,
      introsSeen: [],
      yearStartMonth: null,
      goalOrder: null,
    };
    for (const yourYearHidden of [null, [], ["own", "years"]]) {
      expect(checkServerResponse(UserProfileResponse, { ...sent, yourYearHidden })).toEqual({
        ok: true,
      });
    }
    expect(checkServerResponse(UserProfileResponse, sent).ok).toBe(false);
    expect(UserProfileResponse.parse(profile).yourYearHidden).toBeNull();
    expect(checkAgainst(UserProfileResponse, { ...profile, yourYearHidden: ["later"] }).ok).toBe(
      true,
    );
  });

  it("quickActions: the server sends the pick or null; an older backend without it reads as null", () => {
    // The fixture predates partnerMode and phoneTabs, other defaulted keys, so the checks add them.
    const sent = {
      ...profile,
      partnerMode: false,
      phoneTabs: null,
      introsSeen: [],
      yourYearHidden: null,
      yearStartMonth: null,
      goalOrder: null,
    };
    const picked = { ...sent, quickActions: ["logWork", "addDebt"] };
    expect(checkServerResponse(UserProfileResponse, picked)).toEqual({ ok: true });
    expect(checkServerResponse(UserProfileResponse, { ...sent, quickActions: [] })).toEqual({
      ok: true,
    });
    expect(checkServerResponse(UserProfileResponse, { ...sent, quickActions: null })).toEqual({
      ok: true,
    });
    // A key added by a newer backend is still a string, so a reader does not reject the profile.
    expect(checkAgainst(UserProfileResponse, { ...profile, quickActions: ["addHouse"] }).ok).toBe(
      true,
    );
    expect(UserProfileResponse.parse(profile).quickActions).toBeNull();
    expect(checkServerResponse(UserProfileResponse, sent)).toEqual({
      ok: false,
      issues: [
        {
          path: "quickActions",
          code: "missing_field",
          message: "Sent without a field the contract gives a reader default",
        },
      ],
    });
    expect(checkAgainst(UserProfileResponse, { ...profile, quickActions: "logWork" }).ok).toBe(
      false,
    );
  });

  it("rejects a decimal column that arrives as a string (B-05)", () => {
    expect(checkAgainst(UserProfileResponse, { ...profile, annualSalary: "42000.00" }).ok).toBe(
      false,
    );
  });

  it("rejects an absent nullable key and an extra key", () => {
    const { avatarUrl: _avatarUrl, ...missing } = profile;
    expect(checkAgainst(UserProfileResponse, missing).ok).toBe(false);
    expect(checkAgainst(UpdateChecklistResponse, { ...profile, internal: 1 }).ok).toBe(false);
  });

  it("SendPasswordResetResponse accepts success only", () => {
    expect(checkAgainst(SendPasswordResetResponse, { success: true })).toEqual({ ok: true });
    expect(checkAgainst(SendPasswordResetResponse, { success: true, email: "x" }).ok).toBe(false);
  });

  it("UserEmailResponse accepts email or null, defaults missing key for readers, and requires it from server", () => {
    const sampleEmail = ["person", "example.com"].join("@");
    expect(checkAgainst(UserEmailResponse, { email: sampleEmail })).toEqual({ ok: true });
    expect(checkAgainst(UserEmailResponse, { email: null })).toEqual({ ok: true });
    expect(checkServerResponse(UserEmailResponse, { email: sampleEmail })).toEqual({ ok: true });
    expect(checkServerResponse(UserEmailResponse, { email: null })).toEqual({ ok: true });

    // Older backend without the `email` key: reader defaults to null, server check flags missing_field.
    const readerParsed = UserEmailResponse.safeParse({});
    expect(readerParsed.success).toBe(true);
    expect(readerParsed.data).toEqual({ email: null });
    expect(checkServerResponse(UserEmailResponse, {})).toEqual({
      ok: false,
      issues: [
        {
          path: "email",
          code: "missing_field",
          message: "Sent without a field the contract gives a reader default",
        },
      ],
    });

    expect(checkAgainst(UserEmailResponse, { email: 123 }).ok).toBe(false);
    expect(checkAgainst(UserEmailResponse, { email: sampleEmail, extra: 1 }).ok).toBe(false);
  });

  it("ResetFinancialDataResponse nests the profile strictly", () => {
    const body = {
      success: true,
      message: "All financial data has been reset",
      profile: { ...profile, hasResetFinancialData: true, pensionPercent: 0 },
    };
    expect(checkAgainst(ResetFinancialDataResponse, body)).toEqual({ ok: true });
    expect(
      checkAgainst(ResetFinancialDataResponse, {
        ...body,
        profile: { ...body.profile, monthlyHousingCost: "812.50" },
      }).ok,
    ).toBe(false);
  });
});
