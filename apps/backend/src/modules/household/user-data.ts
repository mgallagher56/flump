import { HouseholdAccountMatch } from "../../entities/household-account-match.entity";
import { HouseholdInvitation } from "../../entities/household-invitation.entity";
import { HouseholdMember } from "../../entities/household-member.entity";
import { HouseholdSharedAccount } from "../../entities/household-shared-account.entity";
import { HouseholdSharedBudgetEntry } from "../../entities/household-shared-budget-entry.entity";
import { GIVEN_ONCE, table } from "../../user-data/user-data";

export const HOUSEHOLD_MEMBERS = table({
  entity: HouseholdMember,
  userColumn: "userId",
  erasure: "delete-rows",
  export: {
    via: "the export's notes: that the person is in a household, since when, their own sharing choices, the retirement figures kept for the household view, the household's retirement target and its last answer to whose income is higher",
    columns: [
      "joinedAt",
      "sharesRetirementEstimate",
      "sharesIncomeComparison",
      "sharesHousingLine",
      "retirementEstimate",
    ],
    excluded: {
      retirementEstimateAt:
        "when the kept figures were worked out, often the moment the other member opened the household view, so it would show their activity (G4)",
      householdId:
        "an internal id that would only link the person to the other member, never exported",
      userId: GIVEN_ONCE,
      sharesJointSummary:
        "retired with the joint summary (23 December 2026): always false, so it says nothing about the person",
      slot: "which of the two places the person holds, a database cap, not a fact about them; read only to give the household's income comparison answer from the person's side",
    },
  },
  reset: {
    kind: "keep",
    reason:
      "a household is not financial data; a reset leaves the person in it, stops sharing their housing line, and clears the retirement figures kept for the household view but not when they were worked out (stopSharingHousing)",
  },
  valueMap: {
    noUserFacts:
      "who is in which household and whether they share their retirement estimate, an income comparison or their housing line. The kept retirement figures are a copy of what their own saved rows work out to (household-retirement-income in the value map), no new fact about their money",
    columns: [
      "householdId",
      "userId",
      "slot",
      "sharesJointSummary",
      "sharesRetirementEstimate",
      "sharesIncomeComparison",
      "sharesHousingLine",
      "retirementEstimate",
      "retirementEstimateAt",
      "joinedAt",
    ],
  },
});

export const HOUSEHOLD_INVITATIONS = table({
  entity: HouseholdInvitation,
  userColumn: "inviterUserId",
  erasure: "delete-rows",
  export: {
    via: "the export's notes: when the person's open household invitation link stops working",
    columns: ["expiresAt"],
    excluded: {
      id: "the link's own id, meaningless outside Flump",
      tokenHash: "secret: the hash that identifies the link, never exported",
      inviterUserId: GIVEN_ONCE,
      createdAt: "when the link was made, given by its expiry less 48 hours",
    },
  },
  reset: {
    kind: "keep",
    reason: "an open invitation link is not financial data",
  },
  valueMap: {
    noUserFacts: "an open household invitation link, not a fact about the person's money",
    columns: ["id", "tokenHash", "inviterUserId", "createdAt", "expiresAt"],
  },
});

export const HOUSEHOLD_SHARED_ACCOUNTS = table({
  entity: HouseholdSharedAccount,
  userColumn: "userId",
  erasure: "delete-rows",
  export: {
    via: "the export's notes: the ids of the person's own accounts they share with their household, the month each sharing began and whether past balances are shared",
    columns: ["accountId", "sharesFrom", "includesPast"],
    excluded: {
      householdId:
        "an internal id that would only link the person to the other member, never exported",
      userId: GIVEN_ONCE,
      shareRef: "a random reference the other member's match points at, never exported",
    },
  },
  reset: {
    kind: "financial-clear",
    reason:
      "a reset deletes the person's accounts, and each share goes with its account (ON DELETE CASCADE)",
  },
  valueMap: {
    noUserFacts:
      "which of the person's own accounts they share with their household and from when, not a fact about the person's money",
    columns: ["householdId", "accountId", "userId", "sharesFrom", "includesPast", "shareRef"],
  },
});

export const HOUSEHOLD_SHARED_BUDGET_ENTRIES = table({
  entity: HouseholdSharedBudgetEntry,
  userColumn: "userId",
  erasure: "delete-rows",
  export: {
    via: "the export's notes: the ids of the person's own budget lines they share with their household",
    columns: ["budgetEntryId"],
    excluded: {
      householdId:
        "an internal id that would only link the person to the other member, never exported",
      userId: GIVEN_ONCE,
    },
  },
  reset: {
    kind: "financial-clear",
    reason:
      "a reset deletes the person's budget lines, and each share goes with its line (ON DELETE CASCADE)",
  },
  valueMap: {
    noUserFacts:
      "which of the person's own budget lines they share with their household, not a fact about the person's money",
    columns: ["householdId", "budgetEntryId", "userId"],
  },
});

export const HOUSEHOLD_ACCOUNT_MATCHES = table({
  entity: HouseholdAccountMatch,
  userColumn: "userId",
  erasure: "delete-rows",
  export: {
    via: "the export's notes: the ids of the person's own accounts they matched to one shared in their household",
    columns: ["accountId"],
    excluded: {
      shareRef: "a reference to the other member's shared account, never exported",
      userId: GIVEN_ONCE,
    },
  },
  reset: {
    kind: "financial-clear",
    reason:
      "a reset deletes the person's accounts, and each match goes with its account (ON DELETE CASCADE)",
  },
  valueMap: {
    noUserFacts:
      "which of the person's own accounts they say is the same as one shared with them, not a fact about the person's money",
    columns: ["accountId", "userId", "shareRef"],
  },
});
