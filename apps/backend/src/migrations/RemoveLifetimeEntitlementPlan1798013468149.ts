import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * Flump Plus has no lifetime option (owner, 22 December 2026), so `entitlement_grants` no longer
 * takes the plan `lifetime`. It was never sold: any row is a test purchase. Such a row becomes
 * `manual`, the one plan that still needs no end date, rather than being deleted, so its access and
 * its provider reference stay as they were.
 */
export class RemoveLifetimeEntitlementPlan1798013468149 implements MigrationInterface {
  name = "RemoveLifetimeEntitlementPlan1798013468149";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    // Taken before the update, so no lifetime row can arrive between it and the new checks.
    await queryRunner.query('LOCK TABLE "entitlement_grants" IN ACCESS EXCLUSIVE MODE');
    await queryRunner.query(
      `UPDATE "entitlement_grants" SET "plan" = 'manual', "updated_at" = now() WHERE "plan" = 'lifetime'`,
    );
    await this.replaceChecks(queryRunner, {
      plans: "'monthly', 'annual', 'manual'",
      openEnded: `"plan" = 'manual'`,
    });
  }

  /** Allows `lifetime` again. Rows changed by `up` stay `manual`: nothing says which they were. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    await this.replaceChecks(queryRunner, {
      plans: "'monthly', 'annual', 'lifetime', 'manual'",
      openEnded: `"plan" IN ('lifetime', 'manual')`,
    });
  }

  private async replaceChecks(
    queryRunner: QueryRunner,
    checks: { plans: string; openEnded: string },
  ): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "entitlement_grants"
        DROP CONSTRAINT IF EXISTS "CHK_entitlement_grants_enums",
        DROP CONSTRAINT IF EXISTS "CHK_entitlement_grants_period_end",
        ADD CONSTRAINT "CHK_entitlement_grants_enums" CHECK (
          "source" IN ('stripe', 'app_store', 'play', 'manual')
          AND "plan" IN (${checks.plans})
          AND "status" IN ('active', 'ended')
        ),
        ADD CONSTRAINT "CHK_entitlement_grants_period_end" CHECK (
          "current_period_end" IS NOT NULL OR ${checks.openEnded}
        )`);
  }
}
