import { SplitPerson } from "../../entities/split-person.entity";
import { GIVEN_ONCE, ROW_ID, WRITTEN_AT, table } from "../../user-data/user-data";

// The groups themselves belong to everyone in them, so this link is the only user column. Erasure
// clears the name too, or deletes the group (forgetSplitCosts, before this sweep).
export const SPLIT_PEOPLE = table({
  entity: SplitPerson,
  userColumn: "memberUserId",
  erasure: "blank-column",
  export: {
    via: "the export's notes: each group the person is in, their name there, since when, and the costs and payments they are part of",
    columns: ["name", "joinedAt"],
    excluded: {
      id: ROW_ID,
      groupId: "the group's own id, meaningless outside the app; its name is given instead",
      memberUserId: GIVEN_ONCE,
      createdAt: "when somebody added the name to the group, before the person joined it",
      hasLeft: "whether the group leaves them out of new costs, a setting of the group's",
      updatedAt: WRITTEN_AT,
    },
  },
  reset: {
    kind: "keep",
    reason: "the costs belong to everyone in the group; a person leaves a group to be rid of it",
  },
  valueMap: {
    noUserFacts:
      "who is in which Split costs group; a group's costs belong to the group and never feed the person's own figures",
    columns: [
      "id",
      "groupId",
      "memberUserId",
      "joinedAt",
      "name",
      "hasLeft",
      "createdAt",
      "updatedAt",
    ],
  },
});
