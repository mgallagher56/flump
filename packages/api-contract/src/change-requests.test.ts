import { describe, expect, it } from "vite-plus/test";
import type { z } from "zod";
import {
  CreateDebtPayoffGoalChangeRequest,
  CreateSavingsGoalChangeRequest,
  DeleteHomePairRequest,
  SaveHomePairRequest,
  UpdateAccountChangeRequest,
  UpdateDebtPayoffGoalChangeRequest,
  UpdateSavingsGoalChangeRequest,
} from "./domains/accounts.js";
import {
  CreateBudgetEntryChangeRequest,
  UpdateBudgetEntryChangeRequest,
} from "./domains/budget-requests.js";
import { isValidPayHoursStretch, UpdatePayHoursChangeRequest } from "./domains/profile.js";
import { AgentUpdateProfileFinanceRequest } from "./domains/update-profile.js";

const A = "3f0e0c5e-7a55-4c1b-9d8c-0a1b2c3d4e5f";
const B = "b8a7c6d5-1e2f-4a3b-8c4d-5e6f7a8b9c0d";

const takes = (schema: z.ZodType, body: unknown) => schema.safeParse(body).success;

const refusedAlone = (schema: z.ZodType, body: object) =>
  Object.entries(body)
    .filter(([key, value]) => !takes(schema, { [key]: value }))
    .map(([key]) => key);

const share = (propertyOwnershipShare: number) =>
  takes(AgentUpdateProfileFinanceRequest, { propertyOwnershipShare });

describe("what an agent may propose for the profile", () => {
  const answers = {
    birthYear: 1988,
    employmentType: "employed",
    annualSalary: 31_200,
    payFrequency: "weekly",
    paidTwiceAMonth: false,
    payBasis: "hourly",
    hourlyRate: 16,
    usualHoursAWeek: 37.5,
    payDayAmount: 600,
    monthlyTakeHome: 2150.4,
    secondIncomeMonthly: 120,
    hasRentalIncome: true,
    rentalIncomeMonthly: 700,
    pensionPercent: 5,
    pensionEmployerPercent: 3,
    isSalarySacrifice: true,
    isSalarySacrificeEmployerNi: false,
    taxRegion: "SCOTLAND",
    studentLoanPlans: ["PLAN_4"],
    housingStatus: "mortgage",
    monthlyHousingCost: 845.2,
    hasMortgage: true,
    propertyOwnershipShare: 50,
    monthlyOtherOutgoings: 310,
  };

  it("keeps every money answer as it was sent", () => {
    expect(AgentUpdateProfileFinanceRequest.parse(answers)).toEqual(answers);
  });

  it("refuses who the person is and how they set the app up, naming the field", () => {
    const own = { firstName: "Sam", currency: "GBP", partnerMode: true, checkInDay: 28 };
    expect(refusedAlone(AgentUpdateProfileFinanceRequest, own)).toEqual(Object.keys(own));
    const result = AgentUpdateProfileFinanceRequest.safeParse({ firstName: "Sam" });
    expect(result.error?.issues.map((issue) => issue.path)).toEqual([["firstName"]]);
  });

  it("takes a share of a home from 1% to 100%", () => {
    expect([0.99, 1, 100, 100.01].map(share)).toEqual([false, true, true, false]);
  });
});

describe("what an agent may propose for an account", () => {
  it("keeps every financial detail as it was sent", () => {
    const details = {
      type: "Mortgage",
      accountSubtype: "residential_mortgage",
      childMoney: false,
      interestRate: 4.19,
      monthlyContribution: 845.2,
      creditLimit: 1200,
      promoZeroPercentUntil: "2027-04-30",
      studentLoanPlan: "PLAN_2",
      ownership: "joint",
      sharePercent: 50,
      termMonths: 288,
      fixedRateEndDate: "2028-03-31",
      repaymentType: "repayment",
      ratePeriods: [{ startDate: "2026-01-01", endDate: "2026-12-31", ratePct: 4.19 }],
      linkedAccountId: A,
      heldBefore: false,
      name: "Home loan",
      closed: false,
    };
    expect(UpdateAccountChangeRequest.parse(details)).toEqual(details);
  });

  it("refuses the balance, the currency and the bank's own id", () => {
    const own = {
      balance: -1000,
      currency: "GBP",
      externalAccountId: "bank-1",
      isCurrent: true,
    };
    expect(refusedAlone(UpdateAccountChangeRequest, own)).toEqual(Object.keys(own));
  });
});

describe("what an agent may propose for a goal", () => {
  const goal = { targetAmount: 5000, targetDate: "2027-06-15" };

  it("adds a savings goal to a named account, and edits one without moving it", () => {
    const added = { accountId: A, ...goal };
    expect(CreateSavingsGoalChangeRequest.parse(added)).toEqual(added);
    expect(takes(CreateSavingsGoalChangeRequest, goal)).toBe(false);
    expect(UpdateSavingsGoalChangeRequest.parse(goal)).toEqual(goal);
    expect(takes(UpdateSavingsGoalChangeRequest, added)).toBe(false);
  });

  it("takes what a goal is for, by the form's rules", () => {
    expect(CreateSavingsGoalChangeRequest.parse({ accountId: A, label: " Rainy day " })).toEqual({
      accountId: A,
      label: "Rainy day",
    });
    expect(UpdateSavingsGoalChangeRequest.parse({ label: null })).toEqual({ label: null });
    expect(takes(UpdateSavingsGoalChangeRequest, { label: "a".repeat(121) })).toBe(false);
  });

  it("holds a paid-off-by month as its first day, and no other", () => {
    const added = { accountId: A, targetDate: "2027-03-01" };
    expect(CreateDebtPayoffGoalChangeRequest.parse(added)).toEqual(added);
    expect(takes(CreateDebtPayoffGoalChangeRequest, { targetDate: "2027-03-01" })).toBe(false);
    const edit = (targetDate: string) => takes(UpdateDebtPayoffGoalChangeRequest, { targetDate });
    expect(["2027-03-01", "2027-03-02", "2027-01-31", "2027-02-30"].map(edit)).toEqual([
      true,
      false,
      false,
      false,
    ]);
    expect(takes(UpdateDebtPayoffGoalChangeRequest, {})).toBe(false);
  });
});

describe("what an agent may propose for a budget line", () => {
  const line = { category: "Housing", name: "  Rent  ", amount: 900 };

  it("needs a name of its own, kept without surrounding spaces", () => {
    expect(CreateBudgetEntryChangeRequest.parse(line)).toEqual({
      ...line,
      category: "housing",
      name: "Rent",
    });
    expect(takes(CreateBudgetEntryChangeRequest, { ...line, name: "   " })).toBe(false);
    expect(takes(CreateBudgetEntryChangeRequest, { category: "Housing", amount: 900 })).toBe(false);
    expect(takes(CreateBudgetEntryChangeRequest, { ...line, name: "n".repeat(64) })).toBe(true);
    expect(takes(CreateBudgetEntryChangeRequest, { ...line, name: "n".repeat(65) })).toBe(false);
  });

  it("names the account a savings or debt link reads, and with no other link", () => {
    for (const [schema, body] of [
      [CreateBudgetEntryChangeRequest, line],
      [UpdateBudgetEntryChangeRequest, {}],
    ] as const) {
      const links = (linkKind: string | null | undefined, linkAccountId?: string) =>
        takes(schema, { ...body, linkKind, ...(linkAccountId && { linkAccountId }) });
      const kinds = ["savings", "debt", "take_home", "housing", null, undefined];
      expect(kinds.map((kind) => links(kind, A))).toEqual([true, true, false, false, false, false]);
      expect(kinds.map((kind) => links(kind))).toEqual([false, false, true, true, true, true]);
      expect(takes(schema, { ...body, linkKind: "savings", linkAccountId: "acc_1" })).toBe(false);
      expect(takes(schema, { ...body, title: "Rent" })).toBe(false);
    }
  });

  it("keeps a category in lower case, as the forms do", () => {
    const category = " Dog Walking ";
    expect(CreateBudgetEntryChangeRequest.parse({ ...line, category }).category).toBe(
      "dog walking",
    );
    expect(UpdateBudgetEntryChangeRequest.parse({ category }).category).toBe("dog walking");
    expect(takes(UpdateBudgetEntryChangeRequest, { category: " " })).toBe(false);
  });
});

describe("what an agent may propose for the hours log", () => {
  it("edits any one part of a stretch", () => {
    for (const edit of [
      { periodStart: "2000-01-01" },
      { periodEnd: "2026-12-13" },
      { hours: 0 },
      { hours: 37.25 },
      // 31 days of 24 hours.
      { hours: 744 },
    ]) {
      expect(UpdatePayHoursChangeRequest.parse(edit)).toEqual(edit);
    }
    expect(takes(UpdatePayHoursChangeRequest, { hours: 744.01 })).toBe(false);
    expect(takes(UpdatePayHoursChangeRequest, { hours: -0.01 })).toBe(false);
  });

  it("checks the stretch the edit would leave by the rules of an add", () => {
    // 1 to 31 December is 31 days, the longest; one day more is refused.
    const month = { periodStart: "2026-12-01", periodEnd: "2026-12-31", hours: 160 };
    expect(isValidPayHoursStretch(month)).toBe(true);
    expect(isValidPayHoursStretch({ ...month, periodEnd: "2027-01-01" })).toBe(false);
    // One day holds 24 hours.
    const day = { periodStart: "2026-12-01", periodEnd: "2026-12-01", hours: 24 };
    expect(isValidPayHoursStretch(day)).toBe(true);
    expect(isValidPayHoursStretch({ ...day, hours: 24.25 })).toBe(false);
    expect(isValidPayHoursStretch({ ...day, periodEnd: "2026-11-30", hours: 0 })).toBe(false);
    expect(
      isValidPayHoursStretch({ ...day, periodStart: "2000-01-01", periodEnd: "2000-01-01" }),
    ).toBe(true);
  });
});

describe("saving a home and its mortgage together", () => {
  const side = { fields: {} };
  const saved = { accountId: A, expectedUpdatedAt: "2026-12-20T09:30:00.000Z", fields: {} };
  const other = { accountId: B, fields: { accountSubtype: "btl_mortgage" } };

  it("takes either side or both", () => {
    for (const body of [
      { property: side },
      { mortgage: side },
      { property: saved, mortgage: side },
    ]) {
      expect(SaveHomePairRequest.parse(body)).toEqual(body);
    }
  });

  it("takes other mortgages only beside the saved property they are on", () => {
    const body = { property: saved, otherMortgages: [other] };
    expect(SaveHomePairRequest.parse(body)).toEqual(body);
    expect(takes(SaveHomePairRequest, { mortgage: saved, otherMortgages: [other] })).toBe(false);
    expect(takes(SaveHomePairRequest, { mortgage: side, otherMortgages: [] })).toBe(true);
    expect(takes(SaveHomePairRequest, { property: saved, otherMortgages: [side] })).toBe(false);
  });

  it("leaves each side's type, link, bank id and closing to the route", () => {
    const own = { type: "Property", linkedAccountId: B, externalAccountId: "bank-1", closed: true };
    const refused = Object.entries(own).filter(
      ([key, value]) => !takes(SaveHomePairRequest, { property: { fields: { [key]: value } } }),
    );
    expect(Object.fromEntries(refused)).toEqual(own);
  });

  it("deletes a home, its mortgages or both, but never nothing", () => {
    for (const body of [
      { propertyId: A },
      { mortgageIds: [B] },
      { propertyId: A, mortgageIds: [B] },
      { propertyId: A, mortgageIds: [] },
    ]) {
      expect(DeleteHomePairRequest.parse(body)).toEqual(body);
    }
    expect(takes(DeleteHomePairRequest, { mortgageIds: [] })).toBe(false);
  });
});
