import { PlusInvitation } from "../../entities/plus-invitation.entity";
import { PlusMember } from "../../entities/plus-member.entity";
import { GIVEN_ONCE, OWNER, WRITTEN_AT, table } from "../../user-data/user-data";

// Erasing the payer takes the row, so the second person's Plus ends with it. Their account and
// figures are untouched.
export const PLUS_MEMBERS = table({
  entity: PlusMember,
  userColumn: "memberUserId",
  secondUserColumn: "payerUserId",
  erasure: "delete-rows",
  export: {
    via: "the export's notes: that somebody else pays for the person's Flump Plus, or that they pay for a second person, since when and until when",
    columns: ["joinedAt", "endsAt"],
    excluded: {
      memberUserId: GIVEN_ONCE,
      payerUserId: "the other person's id: neither person is ever told who the other is",
    },
  },
  reset: { kind: "keep", reason: "who pays for Flump Plus is not financial data" },
  valueMap: {
    facts: { payerUserId: "plus-second-place", endsAt: "plus-second-place" },
    notFacts: { memberUserId: OWNER, joinedAt: WRITTEN_AT },
  },
});

export const PLUS_INVITATIONS = table({
  entity: PlusInvitation,
  userColumn: "payerUserId",
  erasure: "delete-rows",
  export: {
    via: "the export's notes: when the person's open link to their Flump Plus plan for two stops working",
    columns: ["expiresAt"],
    excluded: {
      tokenHash: "secret: the hash that identifies the link, never exported",
      payerUserId: GIVEN_ONCE,
      createdAt: "when the link was made, given by its expiry less 7 days",
    },
  },
  reset: { kind: "keep", reason: "an open invitation link is not financial data" },
  valueMap: {
    noUserFacts: "an open link to a plan for two, not a fact about the person's money",
    columns: ["payerUserId", "tokenHash", "createdAt", "expiresAt"],
  },
});
