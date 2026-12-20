// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { IDEMPOTENCY_EXCLUDED_ROUTES, routes } from "../manifest.js";
import {
  CreateHouseholdInvitationRequest,
  HOUSEHOLD_INVITATION_TTL_HOURS,
  HouseholdInvitationPreviewResponse,
  HouseholdInvitationToken,
  HouseholdJointSummaryItem,
  HouseholdResponse,
  HouseholdViewAccount,
  HouseholdViewResponse,
  LeaveHouseholdRequest,
  UpdateHouseholdSharedAccountRequest,
  UpdateHouseholdSharedAccountResponse,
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

  it("a summary item carries no share or percentage", () => {
    const item = {
      name: "Joint current",
      type: "Current",
      wholeBalance: 1200,
      addedBy: "you",
    };
    expect(HouseholdJointSummaryItem.safeParse(item).success).toBe(true);
    expect(HouseholdJointSummaryItem.safeParse({ ...item, sharePct: 50 }).success).toBe(false);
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
        "POST household/sharing",
        "POST household/leave",
        "GET household/joint-summary",
        "POST household/shared-accounts",
        "GET household/view",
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

  it("the share route carries no flag, like the sharing switch; the view carries the household flag", () => {
    expect(flagOf(routes.household.updateSharedAccount)).toBeUndefined();
    expect(flagOf(routes.household.updateSharing)).toBeUndefined();
    expect(routes.household.view.feature).toBe("household");
    expect(routes.household.view.response).toBe(HouseholdViewResponse);
  });

  const item = {
    accountId: null,
    name: "Car loan",
    type: "Loan",
    accountSubtype: null,
    ownership: "joint",
    wholeBalance: -4000,
    myShare: null,
    addedBy: "other",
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
    expect(HouseholdViewResponse.parse(view)).toEqual(view);
    for (const extra of [{ hiddenCount: 2 }, { unsharedTotal: 10 }, { other: { name: "Sam" } }]) {
      expect(HouseholdViewResponse.safeParse({ ...view, ...extra }).success).toBe(false);
    }
  });

  it("section 20: optional item fields default to the safe values when a response lacks them", () => {
    const {
      accountId: _a,
      accountSubtype: _s,
      ownership: _o,
      myShare: _m,
      history: _h,
      ...bare
    } = item;
    expect(HouseholdViewAccount.parse(bare)).toEqual({
      ...bare,
      accountId: null,
      accountSubtype: null,
      ownership: "sole",
      myShare: null,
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
