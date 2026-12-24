// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { IDEMPOTENCY_EXCLUDED_ROUTES, routes } from "../manifest.js";
import {
  CreateHouseholdInvitationRequest,
  HOUSEHOLD_INVITATION_TTL_HOURS,
  HouseholdBudgetResponse,
  HouseholdCheckInResponse,
  HouseholdChildBenefitChargeResponse,
  HouseholdInvitationPreviewResponse,
  HouseholdInvitationToken,
  HouseholdResponse,
  HouseholdRetirementMember,
  HouseholdRetirementResponse,
  HouseholdViewAccount,
  HouseholdViewResponse,
  LeaveHouseholdRequest,
  UpdateHouseholdIncomeComparisonSharingRequest,
  UpdateHouseholdRetirementSharingRequest,
  UpdateHouseholdRetirementTargetRequest,
  UpdateHouseholdSharedAccountPastRequest,
  UpdateHouseholdSharedAccountRequest,
  UpdateHouseholdSharedAccountResponse,
  UpdateHouseholdAccountMatchRequest,
  UpdateHouseholdSharedBudgetLineRequest,
} from "./household.js";

const token = () => "a".repeat(43);

/** A route's rollout flag, or undefined when it carries none. */
const flagOf = (route: { readonly id: string }) => ("feature" in route ? route.feature : undefined);

describe("household contract (E34 C3)", () => {
  it("G1: an invitation is made with nothing about the invited person", () => {
    expect(CreateHouseholdInvitationRequest.safeParse({}).success).toBe(true);
    for (const extra of [{ email: "x@example.invalid" }, { name: "Sam" }, { userId: "u" }]) {
      expect(CreateHouseholdInvitationRequest.safeParse(extra).success).toBe(false);
    }
  });

  it("G8: the preview says joining shares nothing and carries no inviter field", () => {
    expect(HouseholdInvitationPreviewResponse.parse({ shares: [] })).toEqual({ shares: [] });
    expect(HouseholdInvitationPreviewResponse.safeParse({ shares: ["accounts"] }).success).toBe(
      false,
    );
    expect(
      HouseholdInvitationPreviewResponse.safeParse({ shares: [], inviterName: "Sam" }).success,
    ).toBe(false);
  });

  it("G4: the household state gives the other person's name and nothing else of theirs", () => {
    const withOther = {
      household: {
        sharesJointSummary: false,
        withName: null,
      },
      invitation: null,
      otherMember: { id: "u" },
    };
    expect(HouseholdResponse.safeParse(withOther).success).toBe(false);
    // No join date either: the screen does not need one, and the export keeps the person's own.
    expect(
      HouseholdResponse.safeParse({
        household: {
          sharesJointSummary: false,
          withName: null,
          joinedAt: "2026-11-25T10:00:00.000Z",
        },
        invitation: null,
      }).success,
    ).toBe(false);
    expect(
      HouseholdResponse.safeParse({
        household: {
          sharesJointSummary: false,
          withName: "Sam",
          lastSeen: 1,
        },
        invitation: null,
      }).success,
    ).toBe(false);
  });

  it("leaving takes no reason or approval", () => {
    expect(LeaveHouseholdRequest.safeParse({}).success).toBe(true);
    expect(LeaveHouseholdRequest.safeParse({ reason: "x" }).success).toBe(false);
  });

  it("tokens are 43 base64url characters and the link lasts 48 hours", () => {
    expect(HouseholdInvitationToken.safeParse(token()).success).toBe(true);
    expect(HouseholdInvitationToken.safeParse(`${token()}=`).success).toBe(false);
    expect(HouseholdInvitationToken.safeParse("a".repeat(42)).success).toBe(false);
    expect(HOUSEHOLD_INVITATION_TTL_HOURS).toBe(48);
  });

  it("G6: no route removes a member, renames, or sets a role", () => {
    const paths = Object.values(routes.household).map((r) => `${r.method} ${r.path}`);
    expect(paths.sort()).toEqual(
      [
        "GET household",
        "POST household/invitations",
        "DELETE household/invitations",
        "POST household/invitations/preview",
        "POST household/invitations/accept",
        "POST household/leave",
        "POST household/shared-accounts",
        "POST household/shared-accounts/past-balances",
        "GET household/view",
        "POST household/retirement-sharing",
        "POST household/retirement-target",
        "GET household/retirement",
        "POST household/income-comparison-sharing",
        "GET household/child-benefit-charge",
        "POST household/shared-budget-lines",
        "GET household/budget",
        "GET household/check-in",
        "POST household/account-matches",
      ].sort(),
    );
  });

  it("the invitation create is not replayable by key: the token is a secret", () => {
    expect(IDEMPOTENCY_EXCLUDED_ROUTES).toContain("household.createInvitation");
  });
});

describe("household contract, per-item sharing and the view (E34 C4)", () => {
  const accountId = "22222222-2222-4222-8222-222222222222";

  it("G2, G6: a share names one account and a choice, never a person", () => {
    expect(UpdateHouseholdSharedAccountRequest.parse({ accountId, shared: true })).toEqual({
      accountId,
      shared: true,
    });
    for (const body of [
      { accountId, shared: true, userId: "u" },
      { accountId, shared: true, householdId: accountId },
      { accountId, shared: "true" },
      { accountId: "not-an-id", shared: true },
      { shared: true },
      { accountId },
    ]) {
      expect(
        UpdateHouseholdSharedAccountRequest.safeParse(body).success,
        JSON.stringify(body),
      ).toBe(false);
    }
    expect(
      UpdateHouseholdSharedAccountResponse.safeParse({ accountId, shared: false }).success,
    ).toBe(true);
  });

  it("past balances are a choice of their own, for one account", () => {
    const body = { accountId, includesPast: true };
    expect(UpdateHouseholdSharedAccountPastRequest.parse(body)).toEqual(body);
    for (const wrong of [
      { accountId },
      { accountId, includesPast: "true" },
      { accountId, includesPast: true, shared: true },
      { accountId, includesPast: true, userId: "u" },
    ]) {
      expect(UpdateHouseholdSharedAccountPastRequest.safeParse(wrong).success).toBe(false);
    }
    expect(flagOf(routes.household.updateSharedAccountPast)).toBeUndefined();
  });

  it("the share route carries no flag; the view carries the household flag", () => {
    expect(flagOf(routes.household.updateSharedAccount)).toBeUndefined();
    expect(routes.household.view.feature).toBe("household");
    expect(routes.household.view.response).toBe(HouseholdViewResponse);
  });

  const item = {
    accountId: null,
    name: "Car loan",
    type: "Loan",
    accountSubtype: null,
    childMoney: false,
    ownership: "joint",
    wholeBalance: -4000,
    myShare: null,
    addedBy: "other",
    original: null,
    history: [{ year: 2026, month: 11, value: -4100 }],
  };

  it("an item carries no owner id, no count and no placeholder", () => {
    expect(HouseholdViewAccount.parse(item)).toEqual(item);
    for (const extra of [{ userId: "u" }, { hidden: true }, { ownerName: "Sam" }, { id: "x" }]) {
      expect(HouseholdViewAccount.safeParse({ ...item, ...extra }).success).toBe(false);
    }
    const view = {
      accounts: [item],
      netWorth: { netWorth: 1, totalAssets: 1, totalLiabilities: 0 },
      netWorthHistory: [
        { month: "2026-11", netWorth: 1, totalAssets: 1, totalLiabilities: 0, allCarried: false },
      ],
    };
    expect(HouseholdViewResponse.parse(view)).toEqual({ ...view, conversion: null });
    for (const extra of [{ hiddenCount: 2 }, { unsharedTotal: 10 }, { other: { name: "Sam" } }]) {
      expect(HouseholdViewResponse.safeParse({ ...view, ...extra }).success).toBe(false);
    }
  });

  it("section 20: optional item fields default to the safe values when a response lacks them", () => {
    const {
      accountId: _a,
      accountSubtype: _s,
      childMoney: _c,
      ownership: _o,
      myShare: _m,
      history: _h,
      ...bare
    } = item;
    expect(HouseholdViewAccount.parse(bare)).toEqual({
      ...bare,
      accountId: null,
      accountSubtype: null,
      childMoney: false,
      ownership: "sole",
      myShare: null,
      original: null,
      history: [],
    });
  });

  it("a month is a calendar month", () => {
    const months = [0, 1, 12, 13].map(
      (month) =>
        HouseholdViewAccount.safeParse({ ...item, history: [{ year: 2026, month, value: 1 }] })
          .success,
    );
    expect(months).toEqual([false, true, true, false]);
  });

  it("section 20: a view without a net worth history reads as none; a history month is YYYY-MM", () => {
    const netWorth = { netWorth: 1, totalAssets: 1, totalLiabilities: 0 };
    expect(HouseholdViewResponse.parse({ accounts: [], netWorth })).toEqual({
      accounts: [],
      netWorth,
      netWorthHistory: [],
      conversion: null,
    });
    const valid = (month: string) =>
      HouseholdViewResponse.safeParse({
        accounts: [],
        netWorth,
        netWorthHistory: [{ month, ...netWorth, allCarried: true }],
      }).success;
    expect(["2026-01", "2026-12", "2026-00", "2026-13", "2026-1"].map(valid)).toEqual([
      true,
      true,
      false,
      false,
      false,
    ]);
  });
});

describe("household contract, retirement for two (E34 C6)", () => {
  const band = { lower: 18_000, middle: 22_500.5, higher: 27_000.25 };
  const member = {
    addedBy: "other",
    retirementAge: 67,
    alreadyRetired: false,
    yearlyIncomeAfterTaxGbp: band,
    incomeUnavailable: null,
    includesStatePension: true,
    statePensionYearlyGbp: 11_973,
  };

  it("G2, G6: the sharing switch is the caller's own choice and names no person", () => {
    expect(UpdateHouseholdRetirementSharingRequest.parse({ shares: true })).toEqual({
      shares: true,
    });
    for (const body of [{}, { shares: "true" }, { shares: true, userId: "u" }, { shares: null }]) {
      expect(
        UpdateHouseholdRetirementSharingRequest.safeParse(body).success,
        JSON.stringify(body),
      ).toBe(false);
    }
  });

  it("the target is a whole household figure or null, never negative, and names no person", () => {
    for (const yearlyGbp of [null, 0, 40_000, 12_345.67]) {
      expect(UpdateHouseholdRetirementTargetRequest.parse({ yearlyGbp })).toEqual({ yearlyGbp });
    }
    for (const body of [
      {},
      { yearlyGbp: -1 },
      { yearlyGbp: 1.234 },
      { yearlyGbp: "40000" },
      { yearlyGbp: 1e10 },
      { yearlyGbp: 40_000, setBy: "u" },
    ]) {
      expect(
        UpdateHouseholdRetirementTargetRequest.safeParse(body).success,
        JSON.stringify(body),
      ).toBe(false);
    }
  });

  it("the sharing switch carries no flag; the target and the read carry the household flag", () => {
    expect(flagOf(routes.household.updateRetirementSharing)).toBeUndefined();
    expect(routes.household.updateRetirementTarget.feature).toBe("household");
    expect(routes.household.retirement.feature).toBe("household");
    expect(routes.household.retirement.response).toBe(HouseholdRetirementResponse);
  });

  it("G3: a member is figures only, with no input, account, budget line, id or placeholder", () => {
    expect(HouseholdRetirementMember.parse(member)).toEqual(member);
    for (const extra of [
      { userId: "u" },
      { accounts: [] },
      { budgetLines: [] },
      { birthYear: 1980 },
      { hasPlan: false },
      { sharing: false },
    ]) {
      expect(HouseholdRetirementMember.safeParse({ ...member, ...extra }).success).toBe(false);
    }
    const response = { members: [member], beforeBothRetired: null, combined: null, target: null };
    expect(HouseholdRetirementResponse.parse(response)).toEqual(response);
    for (const extra of [{ hiddenCount: 1 }, { otherShares: false }, { otherHasPlan: true }]) {
      expect(HouseholdRetirementResponse.safeParse({ ...response, ...extra }).success).toBe(false);
    }
  });

  it("no current age: a retirement age only while ahead, and none in the combined block", () => {
    const retired = { ...member, retirementAge: null, alreadyRetired: true };
    expect(HouseholdRetirementMember.parse(retired)).toEqual(retired);
    for (const bad of [
      { ...member, alreadyRetired: true },
      { ...member, retirementAge: null },
      { ...member, currentAge: 46 },
      { ...member, fromAge: 67 },
    ]) {
      expect(HouseholdRetirementMember.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    }
    const combined = { fromLaterRetirement: true, yearlyIncomeAfterTaxGbp: band };
    expect(
      HouseholdRetirementResponse.parse({ members: [member], combined, target: null }).combined,
    ).toEqual(combined);
    for (const extra of [{ yearsFromNow: 21 }, { ages: [{ addedBy: "you", age: 71 }] }]) {
      expect(
        HouseholdRetirementResponse.safeParse({
          members: [member],
          combined: { ...combined, ...extra },
          target: null,
        }).success,
        JSON.stringify(extra),
      ).toBe(false);
    }
  });

  it("the years before both have retired: who, their income and State Pension, nothing else", () => {
    const beforeBothRetired = {
      retiredFirst: "other",
      yearlyIncomeAfterTaxGbp: band,
      includesStatePension: false,
    };
    expect(
      HouseholdRetirementResponse.parse({ members: [member], beforeBothRetired }).beforeBothRetired,
    ).toEqual(beforeBothRetired);
    for (const extra of [{ years: 6 }, { age: 60 }, { payGbp: 30_000 }]) {
      const block = { ...beforeBothRetired, ...extra };
      expect(
        HouseholdRetirementResponse.safeParse({ members: [member], beforeBothRetired: block })
          .success,
        JSON.stringify(extra),
      ).toBe(false);
    }
  });

  it("a missing income says why: tax not worked out or plan ended, and only when missing", () => {
    for (const incomeUnavailable of ["planEnded", "taxNotWorkedOut"] as const) {
      const missing = {
        ...member,
        yearlyIncomeAfterTaxGbp: null,
        incomeUnavailable,
        includesStatePension: false,
      };
      expect(HouseholdRetirementMember.parse(missing)).toEqual(missing);
    }
    for (const bad of [
      { ...member, yearlyIncomeAfterTaxGbp: null },
      { ...member, incomeUnavailable: "planEnded" },
      { ...member, yearlyIncomeAfterTaxGbp: null, incomeUnavailable: "noPlan" },
    ]) {
      expect(HouseholdRetirementMember.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    }
  });

  it("section 20: fields an older backend lacks read as their safe values", () => {
    const { statePensionYearlyGbp: _s, ...bare } = member;
    expect(HouseholdRetirementResponse.parse({ members: [bare] })).toEqual({
      members: [{ ...bare, statePensionYearlyGbp: null }],
      beforeBothRetired: null,
      combined: null,
      target: null,
    });
    expect(
      HouseholdRetirementResponse.parse({ members: [], target: { yearlyGbp: 30_000 } }).target,
    ).toEqual({ yearlyGbp: 30_000, differenceGbp: null });
    // A household state from before C6 reads as not sharing the retirement estimate.
    expect(
      HouseholdResponse.parse({
        household: { sharesJointSummary: true, withName: null },
        invitation: null,
      }).household?.sharesRetirementEstimate,
    ).toBe(false);
  });
});

describe("household contract, the Child Benefit charge for two (E34 C6)", () => {
  it("G2, G6: the comparison switch is the caller's own choice and names no person", () => {
    expect(UpdateHouseholdIncomeComparisonSharingRequest.parse({ shares: false })).toEqual({
      shares: false,
    });
    for (const body of [{}, { shares: "true" }, { shares: true, userId: "u" }, { shares: null }]) {
      expect(
        UpdateHouseholdIncomeComparisonSharingRequest.safeParse(body).success,
        JSON.stringify(body),
      ).toBe(false);
    }
  });

  it("a membership from a backend without the switch reads as not shared", () => {
    const parsed = HouseholdResponse.parse({
      household: { sharesJointSummary: false, withName: null },
      invitation: null,
    });
    expect(parsed.household?.sharesIncomeComparison).toBe(false);
  });

  it("minimal reveal: the answer is one of three words or null, and never a figure", () => {
    for (const higherIncome of ["you", "other", "equal", null] as const) {
      expect(
        HouseholdChildBenefitChargeResponse.parse({ higherIncome, taxYear: "2026/27" }),
      ).toEqual({ higherIncome, taxYear: "2026/27" });
    }
    for (const body of [
      { higherIncome: "higher", taxYear: "2026/27" },
      { higherIncome: "you", taxYear: "2026" },
      { higherIncome: "you", taxYear: "2026/27", adjustedNetIncome: 70_000 },
      { higherIncome: "you", taxYear: "2026/27", chargePercent: 50 },
      { higherIncome: "you", taxYear: "2026/27", children: 2 },
      { higherIncome: "you", taxYear: "2026/27", claimant: "you" },
      { higherIncome: null, taxYear: "2026/27", reason: "notShared" },
    ]) {
      expect(
        HouseholdChildBenefitChargeResponse.safeParse(body).success,
        JSON.stringify(body),
      ).toBe(false);
    }
  });

  it("the switch carries no flag; the read carries the household flag", () => {
    expect(flagOf(routes.household.updateIncomeComparisonSharing)).toBeUndefined();
    expect(routes.household.updateIncomeComparisonSharing.path).toBe(
      "household/income-comparison-sharing",
    );
    expect(routes.household.childBenefitCharge.feature).toBe("household");
    expect(routes.household.childBenefitCharge.path).toBe("household/child-benefit-charge");
    expect(routes.household.childBenefitCharge.response).toBe(HouseholdChildBenefitChargeResponse);
  });
});

describe("household contract, the shared budget (E34 C5)", () => {
  const entry = "22222222-2222-4222-8222-222222222222";
  const body = {
    lines: [
      {
        line: null,
        name: "Rent",
        category: "housing",
        joint: true,
        monthly: 600,
        original: null,
        addedBy: "other",
      },
    ],
    categories: [{ category: "housing", monthly: 600 }],
    totalMonthly: 600,
    countsJointLines: true,
    breathingRoom: null,
    breathingRoomMissing: "savings",
    conversion: null,
    yours: [],
  };

  it("gives no total, not £0, when there is no exchange rate, and reads an answer from before", () => {
    const none = { ...body, lines: [], categories: [], totalMonthly: null };
    expect(HouseholdBudgetResponse.parse(none).totalMonthly).toBeNull();
    const { conversion: _conversion, ...before } = body;
    expect(HouseholdBudgetResponse.parse(before).conversion).toBeNull();
  });

  it("G2, G6: a share names one line and a choice, never a person", () => {
    for (const line of [entry, "housing"]) {
      expect(UpdateHouseholdSharedBudgetLineRequest.parse({ line, shared: true })).toEqual({
        line,
        shared: true,
      });
    }
    for (const refused of [
      { line: entry, shared: true, userId: "u" },
      { line: entry, shared: "true" },
      { line: "income", shared: true },
      { line: entry },
      { shared: true },
    ]) {
      expect(
        UpdateHouseholdSharedBudgetLineRequest.safeParse(refused).success,
        JSON.stringify(refused),
      ).toBe(false);
    }
  });

  it("the share route carries no flag; the budget read carries the household flag", () => {
    expect(flagOf(routes.household.updateSharedBudgetLine)).toBeUndefined();
    expect(routes.household.budget.feature).toBe("household");
  });

  it("has no place for an income, a figure left over, or anything about an unshared line (G3)", () => {
    expect(HouseholdBudgetResponse.parse(body)).toEqual(body);
    for (const extra of [
      { income: 1 },
      { takeHome: 1 },
      { leftOver: 1 },
      { hiddenCount: 2 },
      { totalFromYou: 1 },
    ]) {
      expect(HouseholdBudgetResponse.safeParse({ ...body, ...extra }).success).toBe(false);
    }
    for (const extra of [
      { isIncome: true },
      { sharePercent: 50 },
      { notes: "x" },
      { isEssential: true },
      { endMonth: "2027-01" },
      { userId: "u" },
    ]) {
      const lines = [{ ...body.lines[0], ...extra }];
      expect(HouseholdBudgetResponse.safeParse({ ...body, lines }).success).toBe(false);
    }
  });
});

describe("household contract, the shared check-in (E34 C5)", () => {
  const id = "22222222-2222-4222-8222-222222222222";
  const ref = "33333333-3333-4333-8333-333333333333";
  const account = { ref, name: "Joint current", type: "Current", balance: 2120 };

  it("a match names the caller's account and a reference, or null to remove it, never a person", () => {
    for (const body of [
      { accountId: id, ref },
      { accountId: id, ref: null },
    ]) {
      expect(UpdateHouseholdAccountMatchRequest.parse(body)).toEqual(body);
    }
    for (const refused of [
      { accountId: id },
      { ref },
      { accountId: id, ref: "" },
      { accountId: id, ref, userId: "u" },
    ]) {
      expect(
        UpdateHouseholdAccountMatchRequest.safeParse(refused).success,
        JSON.stringify(refused),
      ).toBe(false);
    }
  });

  it("has no place for the other member's account id, a date, or who has checked in (G3, G4)", () => {
    const body = { month: "2026-12", accounts: [account], matches: [{ accountId: id, ref }] };
    expect(HouseholdCheckInResponse.parse(body)).toEqual(body);
    for (const extra of [{ checkedIn: true }, { hiddenCount: 1 }, { matchedByOther: true }]) {
      expect(HouseholdCheckInResponse.safeParse({ ...body, ...extra }).success).toBe(false);
    }
    for (const extra of [
      { accountId: id },
      { updatedAt: "2026-12-01T10:00:00.000Z" },
      { source: "manual" },
      { month: "2026-12" },
    ]) {
      const accounts = [{ ...account, ...extra }];
      expect(HouseholdCheckInResponse.safeParse({ ...body, accounts }).success).toBe(false);
    }
  });

  it("the match route carries no flag; the read carries the household flag", () => {
    expect(flagOf(routes.household.updateAccountMatch)).toBeUndefined();
    expect(routes.household.checkIn.feature).toBe("household");
  });
});
