import { AiDataAccess } from "../../entities/ai-data-access.entity";
import { GIVEN_ONCE, table } from "../../user-data/user-data";

export const AI_DATA_ACCESS = table({
  entity: AiDataAccess,
  key: "aiDataAccess",
  deleteOnErasure: true,
  export: {
    shape: "object",
    columns: ["dataSets", "showPersonalDetails", "version", "createdAt", "updatedAt"],
    excluded: {
      id: "internal row id, never shown",
      userId: GIVEN_ONCE,
    },
    orderBy: ["createdAt"],
    batchSize: 1,
    holds: "bookkeeping",
  },
  reset: {
    kind: "revoke",
    reason:
      "what AI may read; a reset revokes every AI token and withdraws AI consent, so the choices go back to nothing shared",
  },
  valueMap: {
    noUserFacts:
      "the person's choices about what AI may read (data sets and personal details), not a fact about their money",
    columns: [
      "id",
      "userId",
      "dataSets",
      "showPersonalDetails",
      "version",
      "createdAt",
      "updatedAt",
    ],
  },
});
