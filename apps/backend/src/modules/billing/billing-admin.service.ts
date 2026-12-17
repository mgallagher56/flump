import type { AdminPlusResponse } from "@flump/api-contract";
import { Inject, Injectable } from "@nestjs/common";
import { DataSource } from "typeorm";
import { z } from "zod";
import { recordAuditEvent } from "../../audit/audit-events";
import { manualAdminGrantProviderRef } from "../../billing/manual-admin-grant";
import { PlanService } from "../../billing/plan.service";
import { parseRows } from "../../common/parse-rows";

const GrantIdRow = z.object({ id: z.string() });

/**
 * Admin-only manual Flump Plus toggle for the caller's own account.
 *
 * `enabled` in each answer is whether the caller's own manual admin grant exists, read apart from
 * the entitlement: `computeEntitlement` may name another unbounded grant (a lifetime purchase) as
 * the source while the manual grant is still there.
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

  async getManualPlus(userId: string): Promise<AdminPlusResponse> {
    const found = parseRows(
      "billing.admin-manual-grant-read",
      GrantIdRow,
      await this.dataSource.query(
        `SELECT "id" FROM "entitlement_grants"
         WHERE "user_id" = $1 AND "source" = 'manual' AND "provider_ref" = $2
         LIMIT 1`,
        [userId, manualAdminGrantProviderRef(userId)],
      ),
    );
    return {
      enabled: found.length > 0,
      entitlements: await this.planService.getEntitlement(userId),
    };
  }

  async setManualPlus(userId: string, enabled: boolean): Promise<AdminPlusResponse> {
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
      // The provider ref carries the user id, so after this write the caller's grant exists
      // exactly when `enabled` is true (inserted now, or already there).
      return {
        enabled,
        entitlements: await this.planService.getEntitlement(userId, new Date(), manager),
      };
    });
  }
}
