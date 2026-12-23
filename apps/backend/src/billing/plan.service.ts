import type { EntitlementsResponse, PlanLimitKind } from "@flump/api-contract";
import { ENTITLEMENT_PLANS, ENTITLEMENT_SOURCES, ENTITLEMENT_STATUSES } from "@flump/api-contract";
import { AI_QUESTIONS_PER_MONTH, FREE_PLAN_LIMITS } from "@flump/business-details";
import { PRODUCT } from "@flump/product";
import { ForbiddenException, Inject, Injectable } from "@nestjs/common";
import { DataSource } from "typeorm";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import { isBetaAdmin } from "../auth/beta-access";
import { parseRows } from "../common/parse-rows";
import { FeatureStatesService } from "../features/feature-states.service";
import { resolveEntitlement } from "./entitlements";
import { manualAdminGrantProviderRef } from "./manual-admin-grant";
import { londonMonthWindow, ukTaxYearDateWindow } from "./plan-windows";
import type { BillingQueryDb } from "./stripe.client";

export const FREE_INVOICES_PER_MONTH = FREE_PLAN_LIMITS.invoicesPerMonth;
export const FREE_RECEIPTS_PER_TAX_YEAR = FREE_PLAN_LIMITS.receiptsPerTaxYear;
export const FREE_SAVED_PLANS = FREE_PLAN_LIMITS.savedPlans;
/**
 * In-app AI questions a month: free plan, and Plus (also everyone while `plus` is not enforced).
 * From `@flump/business-details`, the one home the terms of use quote too.
 */
export const FREE_AI_QUESTIONS_PER_MONTH = AI_QUESTIONS_PER_MONTH.free;
export const PLUS_AI_QUESTIONS_PER_MONTH = AI_QUESTIONS_PER_MONTH.plus;

/**
 * Monthly allowances read rather than refused: the caller decides what to answer at the limit (an
 * AI question answers `limit_reached`, not an error), so these are not `PlanLimitKind`s.
 */
export type PlanAllowanceKind = "ai_questions_per_month";

const GrantRow = z.object({
  source: z.enum(ENTITLEMENT_SOURCES),
  provider_ref: z.string(),
  plan: z.enum(ENTITLEMENT_PLANS),
  status: z.enum(ENTITLEMENT_STATUSES),
  current_period_end: z.date().nullable(),
  paid_by_other: z.boolean(),
  place_ends_at: z.date().nullable(),
});

const CountRow = z.object({ n: z.coerce.number().int() });

const plusRequiredException = () =>
  new ForbiddenException({
    code: "plus_required",
    message: `${PRODUCT.paidPlan.name} is needed for this feature.`,
  });

const planLimitReachedException = (message: string, limit?: PlanLimitKind) =>
  new ForbiddenException({
    code: "plan_limit_reached",
    ...(limit && { limit }),
    message,
  });

/**
 * Single home for Flump Plus entitlement checks and free-plan limits.
 *
 * Enforcement follows the `plus` rollout flag:
 * - `getEntitlement(userId)` ALWAYS reads `entitlement_grants` truthfully regardless of flags.
 * - `requirePlus(userId)` and `assertWithinLimit(userId, limit)` enforce only when the `plus`
 *   rollout flag is enabled for `userId` (`FeatureStatesService.isEnabled("plus", userId)`).
 *
 * Race safety:
 * - Invoice issuance takes `pg_advisory_xact_lock(hashtext('invoice_issue:' || userId))` inside
 *   its transaction before counting and issuing.
 * - Receipt upload takes `pg_advisory_xact_lock(hashtext('tax_receipts:' || userId))` in
 *   `lockReceiptUploads` before counting and saving. Self Assessment and business receipts count
 *   together.
 * - We also run a pre-upload check in each upload so a user at the 20-receipt
 *   limit is refused before bytes are written to object storage.
 */
@Injectable()
export class PlanService {
  constructor(
    @Inject(DataSource) private readonly dataSource: BillingQueryDb,
    @Inject(FeatureStatesService)
    private readonly features: Pick<FeatureStatesService, "isEnabled">,
  ) {}

  /**
   * Truthful Plus entitlement status for `userId`, independent of the `plus` rollout flag. The
   * second person on a plan for two has Plus from the payer's own grant, read here each time, so it
   * follows a cancellation, refund, lost dispute or erasure with nothing to keep in step. A
   * beta admin's own manual grant (`manualAdminGrantProviderRef`) counts only while `userId` is
   * still in `BETA_ADMIN_USER_IDS`: once removed they cannot reach the switch to turn it off.
   */
  async getEntitlement(
    userId: string,
    now: Date = new Date(),
    manager?: BillingQueryDb,
  ): Promise<EntitlementsResponse> {
    const db = manager ?? this.dataSource;
    const rows = parseRows(
      "billing.entitlements",
      GrantRow,
      await db.query(
        `SELECT "source", "provider_ref", "plan", "status", "current_period_end",
                false AS "paid_by_other", NULL::timestamptz AS "place_ends_at"
         FROM "entitlement_grants"
         WHERE "user_id" = $1 AND "status" = 'active'
         UNION ALL
         SELECT g."source", g."provider_ref", g."plan", g."status", g."current_period_end",
                true, m."ends_at"
         FROM "plus_members" m
         JOIN "entitlement_grants" g ON g."user_id" = m."payer_user_id"
         WHERE m."member_user_id" = $1 AND g."status" = 'active' AND g."people" = 2`,
        [userId],
      ),
    );
    const adminRef = manualAdminGrantProviderRef(userId);
    const counted = rows.filter(
      (r) =>
        !(r.source === "manual" && r.provider_ref === adminRef) || isBetaAdmin(process.env, userId),
    );
    const like = (r: z.infer<typeof GrantRow>) => ({
      source: r.source,
      plan: r.plan,
      status: r.status,
      currentPeriodEnd: r.current_period_end,
    });
    const theirs = counted.filter((r) => r.paid_by_other);
    return resolveEntitlement(
      counted.filter((r) => !r.paid_by_other).map(like),
      theirs[0] ? { grants: theirs.map(like), endsAt: theirs[0].place_ends_at } : null,
      now,
    );
  }

  /** Whether the plan for two is open to `userId` (the `plusForTwo` rollout flag). */
  async isForTwoOpenFor(userId: string): Promise<boolean> {
    return this.features.isEnabled("plusForTwo", userId);
  }

  /** Whether Flump Plus paywall and free-plan limits are enforced for `userId`. */
  async isPlusEnforcedFor(userId: string): Promise<boolean> {
    return this.features.isEnabled("plus", userId);
  }

  /** Refuses with `403 plus_required` when `plus` is enforced for `userId` and they lack Plus. */
  async requirePlus(
    userId: string,
    now: Date = new Date(),
    manager?: EntityManager,
  ): Promise<void> {
    if (!(await this.isPlusEnforcedFor(userId))) {
      return;
    }
    const entitlement = await this.getEntitlement(userId, now, manager);
    if (!entitlement.plus) {
      throw plusRequiredException();
    }
  }

  /**
   * How many of an allowance `userId` has. While `plus` is not enforced for them (testers before
   * launch) everyone gets the Plus allowance; once it is, the free allowance unless they have Plus.
   */
  async allowance(
    userId: string,
    _kind: PlanAllowanceKind,
    now: Date = new Date(),
  ): Promise<number> {
    if (!(await this.isPlusEnforcedFor(userId))) {
      return PLUS_AI_QUESTIONS_PER_MONTH;
    }
    const entitlement = await this.getEntitlement(userId, now);
    return entitlement.plus ? PLUS_AI_QUESTIONS_PER_MONTH : FREE_AI_QUESTIONS_PER_MONTH;
  }

  async assertSavedPlansWithinLimit(
    userId: string,
    plansAfterSave: number,
    manager: BillingQueryDb,
  ): Promise<void> {
    if (plansAfterSave <= FREE_SAVED_PLANS || !(await this.isPlusEnforcedFor(userId))) {
      return;
    }
    if (!(await this.getEntitlement(userId, new Date(), manager)).plus) {
      throw planLimitReachedException(
        `Free plan limit reached: you can keep up to ${FREE_SAVED_PLANS} saved plan${FREE_SAVED_PLANS === 1 ? "" : "s"}.`,
      );
    }
  }

  /**
   * Refuses with `403 plan_limit_reached` when `plus` is enforced for `userId`, they lack Plus,
   * and adding one more item would exceed the free allowance.
   * For `receipts_per_tax_year`, passing `receiptOn` (the id of the tax record or business payment)
   * lets a replacement on a row that already has a receipt pass without counting against the limit.
   */
  async assertWithinLimit(
    userId: string,
    limit: PlanLimitKind,
    options: { manager?: EntityManager; receiptOn?: string; now?: Date; adding?: number } = {},
  ): Promise<void> {
    if (!(await this.isPlusEnforcedFor(userId))) {
      return;
    }
    const now = options.now ?? new Date();
    const db = options.manager ?? this.dataSource;
    const entitlement = await this.getEntitlement(userId, now, options.manager);
    if (entitlement.plus) {
      return;
    }

    if (limit === "invoices_per_month") {
      const window = londonMonthWindow(now);
      const [row] = parseRows(
        "billing.invoices-month-count",
        CountRow,
        await db.query(
          `SELECT COUNT(*)::int AS "n"
           FROM "invoices"
           WHERE "user_id" = $1
             AND (
               ("issued_at" IS NOT NULL AND "issued_at" >= $2 AND "issued_at" < $3)
               OR ("issued_at" IS NULL AND "status" IN ('issued', 'paid') AND "issue_date" >= $4 AND "issue_date" <= $5)
             )`,
          [userId, window.startUtc, window.endUtc, window.startDate, window.endDate],
        ),
      );
      if ((row?.n ?? 0) + (options.adding ?? 1) > FREE_INVOICES_PER_MONTH) {
        throw planLimitReachedException(
          `Free plan limit reached: you can issue up to ${FREE_INVOICES_PER_MONTH} invoices each month.`,
          "invoices_per_month",
        );
      }
      return;
    }

    // Replacing an existing receipt on the same row counts as no new receipt.
    if (options.receiptOn) {
      const existing = await db.query(
        `SELECT 1 AS "found"
         FROM "tax_records"
         WHERE "id" = $1 AND "user_id" = $2
           AND ("receipt_key" IS NOT NULL OR "receipt_data" IS NOT NULL)
         UNION ALL
         SELECT 1
         FROM "business_payments"
         WHERE "id" = $1 AND "receipt_key" IS NOT NULL
           AND "business_id" IN (SELECT "id" FROM "businesses" WHERE "user_id" = $2)
         LIMIT 1`,
        [options.receiptOn, userId],
      );
      if (Array.isArray(existing) && existing.length > 0) {
        return;
      }
    }

    const taxWindow = ukTaxYearDateWindow(now);
    const [row] = parseRows(
      "billing.receipts-tax-year-count",
      CountRow,
      await db.query(
        `SELECT COUNT(*)::int AS "n"
         FROM (
           SELECT "receipt_attached_at"
           FROM "tax_records"
           WHERE "user_id" = $1 AND ("receipt_key" IS NOT NULL OR "receipt_data" IS NOT NULL)
           UNION ALL
           SELECT "receipt_attached_at"
           FROM "business_payments"
           WHERE "business_id" IN (SELECT "id" FROM "businesses" WHERE "user_id" = $1)
             AND "receipt_key" IS NOT NULL
         ) AS "receipts"
         WHERE "receipt_attached_at" >= $2 AND "receipt_attached_at" < $3`,
        [userId, taxWindow.startUtc, taxWindow.endUtc],
      ),
    );
    if ((row?.n ?? 0) >= FREE_RECEIPTS_PER_TAX_YEAR) {
      throw planLimitReachedException(
        `Free plan limit reached: you can attach up to ${FREE_RECEIPTS_PER_TAX_YEAR} receipts in a tax year.`,
        "receipts_per_tax_year",
      );
    }
  }
}
