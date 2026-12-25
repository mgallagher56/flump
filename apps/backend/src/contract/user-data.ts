import { IdempotencyKey } from "../entities/idempotency-key.entity";
import { GIVEN_ONCE, table } from "../user-data/user-data";

export const IDEMPOTENCY_KEYS = table({
  entity: IdempotencyKey,
  key: "idempotencyKeys",
  deleteOnErasure: true,
  export: {
    shape: "rows",
    columns: ["id", "routeId", "statusCode", "createdAt"],
    excluded: {
      userId: GIVEN_ONCE,
      key: "a random retry key made by the client, not personal data",
      requestHash: "a hash of a request body, with no meaning outside the server",
      responseBody: "a stored copy of a create response; the rows it describes are exported above",
      responseHeaders: "the ETag and Location of a stored create response, operational only",
    },
    orderBy: ["id"],
    batchSize: 500,
    holds: "bookkeeping",
  },
  reset: {
    kind: "financial-clear",
    reason:
      "stored create responses (BE-09 Idempotency-Key) echo the accounts and amounts a reset removes",
  },
  valueMap: {
    noUserFacts:
      "a stored create response kept so a retried request is not applied twice; the rows it describes are the facts",
    columns: [
      "id",
      "userId",
      "routeId",
      "key",
      "requestHash",
      "statusCode",
      "responseBody",
      "responseHeaders",
      "createdAt",
    ],
  },
});
