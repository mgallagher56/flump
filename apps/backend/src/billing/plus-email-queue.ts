import type { EntityManager } from "typeorm";
import type { PlusEmailKind } from "../entities/plus-email.entity";

export async function queuePlusEmail(
  manager: Pick<EntityManager, "query">,
  subscriptionId: string,
  kind: Extract<PlusEmailKind, "renewed" | "cancelled">,
  aboutAt: Date,
): Promise<void> {
  await manager.query(
    `INSERT INTO "plus_emails" ("provider_ref", "kind", "about_at", "user_id")
     SELECT "provider_ref", $2, $3, "user_id" FROM "entitlement_grants"
     WHERE "source" = 'stripe' AND "provider_ref" = $1
       AND "ended_reason" IS DISTINCT FROM 'dispute_lost'
     ON CONFLICT DO NOTHING`,
    [subscriptionId, kind, aboutAt],
  );
}
