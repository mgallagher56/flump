import { AuditEvent } from "../entities/audit-event.entity";
import { Consent } from "../entities/consent.entity";
import { GIVEN_ONCE, table } from "../user-data/user-data";

export const AUDIT_EVENTS = table({
  entity: AuditEvent,
  key: "auditEvents",
  deleteOnErasure: true,
  export: {
    shape: "rows",
    columns: ["id", "action", "actorType", "targetId", "requestId", "metadata", "createdAt"],
    excluded: { userId: GIVEN_ONCE },
    orderBy: ["id"],
    batchSize: 500,
    holds: "bookkeeping",
  },
  reset: {
    kind: "keep",
    reason:
      "security record of sensitive actions (BE-06, H12), the reset itself among them; kept 13 months by the retention job",
  },
  valueMap: {
    noUserFacts: "a security record of sensitive actions, not a fact about the person's money",
    columns: [
      "id",
      "userId",
      "action",
      "actorType",
      "targetId",
      "requestId",
      "metadata",
      "createdAt",
    ],
  },
});

export const CONSENTS = table({
  entity: Consent,
  key: "consents",
  deleteOnErasure: true,
  export: {
    shape: "rows",
    columns: ["id", "kind", "version", "targetId", "grantedAt", "withdrawnAt"],
    excluded: { userId: GIVEN_ONCE },
    orderBy: ["id"],
    batchSize: 500,
    holds: "bookkeeping",
  },
  reset: {
    kind: "keep",
    reason:
      "record of what the person agreed to and when; the reset withdraws the AI and bank consents rather than deleting them",
  },
  valueMap: {
    noUserFacts: "a record of what the person agreed to and when, not a fact about their money",
    columns: ["id", "userId", "kind", "version", "targetId", "grantedAt", "withdrawnAt"],
  },
});
