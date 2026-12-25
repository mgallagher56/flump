import { ViewAccess } from "../../entities/view-access.entity";
import { GIVEN_ONCE, ROW_ID, WRITTEN_AT, table } from "../../user-data/user-data";

// Erasing the giver takes the row. Erasing the viewer ends it and clears their address and id.
export const VIEW_ACCESS = table({
  entity: ViewAccess,
  userColumn: "giverUserId",
  secondUserColumn: "viewerUserId",
  keptWithoutSecond:
    "forgetViewedAccess, before the sweep, ends the access and clears the viewer's address and id; the rest is the giver's record of who could see their figures (DPIA view-only access)",
  erasure: "delete-rows",
  export: {
    via: "the export's notes: for access the person gave, the address, who it is, what it shows and its dates; for access they were given, who they are to the other person and its dates",
    columns: [
      "email",
      "kind",
      "parts",
      "taxYears",
      "endsOn",
      "linkExpiresAt",
      "firstLookedOn",
      "lastLookedOn",
      "endedOn",
      "createdAt",
    ],
    excluded: {
      id: ROW_ID,
      giverUserId: GIVEN_ONCE,
      viewerUserId: "the other person's id: neither person is ever given the other's",
      tokenHash: "secret: the hash that identifies the link, never exported",
      updatedAt: WRITTEN_AT,
    },
  },
  reset: {
    kind: "keep",
    reason:
      "a reset ends open access and deletes links nobody opened (stopGivenAccess); the record of who could see the old figures stays 13 months",
  },
  valueMap: {
    noUserFacts:
      "who a person lets look at their figures, at which parts and until when, not a fact about the person's money",
    columns: [
      "id",
      "giverUserId",
      "viewerUserId",
      "email",
      "kind",
      "parts",
      "taxYears",
      "endsOn",
      "tokenHash",
      "linkExpiresAt",
      "firstLookedOn",
      "lastLookedOn",
      "endedOn",
      "createdAt",
      "updatedAt",
    ],
  },
});
