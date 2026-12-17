import type { EntitlementsResponse } from "@flump/api-contract";
import { Inject, Injectable } from "@nestjs/common";
import { DataSource } from "typeorm";
import { z } from "zod";
import { recordAuditEvent } from "../../audit/audit-events";
import { PlanService } from "../../billing/plan.service";
import { parseRows } from "../../common/parse-rows";

const GrantIdRow = z.object({ id: z.string() });

/** Fixed provider_ref per user so `(source, provider_ref)` uniqueness makes manual grants idempotent. */
export const manualAdminGrantProviderRef = (userId: string): string => `admin:${userId}`;

/**
 * Admin-only manual Flump Plus toggle for the caller's own account.
 *
 * Audit policy: an audit row (`entitlement.manual_granted` or `entitlement.manual_removed`) is
 * written in the same transaction only when the manual grant row is actually inserted or deleted.
 * Repeating `enabled: true` when already granted, or `enabled: false` when absent, is a harmless
 * no-op with no extra audit row.
 */
@Injectable()
export class BillingAdminService {
  constructor(
    @Inject(DataSource) private readonly dataSource: DataSource,
    @Inject(PlanService) private readonly planService: Pick<PlanService, "getEntitlement">,
  ) {}

  async setManualPlus(userId: string, enabled: boolean): Promise<EntitlementsResponse> {
    const providerRef = manualAdminGrantProviderRef(userId);
    return this.dataSource.transaction(async (manager) => {
      if (enabled) {
        const inserted = parseRows(
          "billing.admin-manual-grant-insert",
          GrantIdRow,
          await manager.query(
            `INSERT INTO "entitlement_grants"
               ("user_id", "source", "plan", "provider_ref", "status", "current_period_end", "ended_reason")
             VALUES ($1, 'manual', 'manual', $2, 'active', NULL, NULL)
             ON CONFLICT ("source", "provider_ref") DO NOTHING
             RETURNING "id"`,
            [userId, providerRef],
          ),
        );
        if (inserted[0]) {
          await recordAuditEvent(manager, {
            userId,
            action: "entitlement.manual_granted",
            targetId: inserted[0].id,
            metadata: { providerRef },
          });
        }
      } else {
        const deleted = parseRows(
          "billing.admin-manual-grant-delete",
          GrantIdRow,
          await manager.query(
            `DELETE FROM "entitlement_grants"
             WHERE "user_id" = $1 AND "source" = 'manual' AND "provider_ref" = $2
             RETURNING "id"`,
            [userId, providerRef],
          ),
        );
        if (deleted[0]) {
          await recordAuditEvent(manager, {
            userId,
            action: "entitlement.manual_removed",
            targetId: deleted[0].id,
            metadata: { providerRef },
          });
        }
      }
      return this.planService.getEntitlement(userId, new Date(), manager);
    });
  }
}
