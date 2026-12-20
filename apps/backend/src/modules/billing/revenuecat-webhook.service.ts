import type { RevenueCatWebhookResponse } from "@flump/api-contract";
import { BadRequestException, Injectable, Logger, UnauthorizedException } from "@nestjs/common";
import { DataSource } from "typeorm";
import type { EntityManager } from "typeorm";
import { billingUnavailableException } from "../../billing/billing.config";
import {
  planRevenueCatEvent,
  revenueCatAuthMatches,
  revenueCatWebhookAuth,
  RevenueCatWebhookBody,
} from "../../billing/revenuecat";
import type { RevenueCatAction, RevenueCatEvent } from "../../billing/revenuecat";
import { isErasedIn } from "../privacy/erased-in";
import { lockUserDataShared } from "../privacy/user-data-lock";

/** `billing_events.event_id` is shared with Stripe: RevenueCat ids carry their own prefix. */
const EVENT_ID_PREFIX = "revenuecat:";

/** Same guard as the Stripe webhook: a refunded grant is never reactivated. */
const NEVER_REACTIVATE_GUARD = `COALESCE("entitlement_grants"."ended_reason", '') NOT IN ('refunded', 'dispute_lost')`;

/**
 * RevenueCat may deliver events out of order and Flump has no RevenueCat secret API key to re-fetch
 * the subscriber, so a dated grant never moves backwards: a write applies only when its period end
 * is later than the stored one (or equal, while the grant is still active). A stale `RENEWAL` after
 * an `EXPIRATION` therefore cannot reactivate the grant, and a stale `EXPIRATION` cannot end a
 * renewed one.
 */
const PERIOD_NOT_OLDER_GUARD = `(EXCLUDED."current_period_end" IS NULL
  OR "entitlement_grants"."current_period_end" IS NULL
  OR EXCLUDED."current_period_end" > "entitlement_grants"."current_period_end"
  OR ("entitlement_grants"."status" = 'active'
      AND EXCLUDED."current_period_end" = "entitlement_grants"."current_period_end"))`;

const invalidAuthorization = () =>
  new UnauthorizedException({ code: "unauthorized", message: "Invalid webhook authorization." });

const invalidPayload = () =>
  new BadRequestException({ code: "validation_failed", message: "Invalid webhook payload." });

/**
 * Handles RevenueCat webhook events for App Store and Google Play purchases of Flump Plus,
 * idempotently, on the Stripe webhook's pattern:
 * 1. Answers 503 `billing_unavailable` while `REVENUECAT_WEBHOOK_AUTH` is unset, then checks the
 *    `Authorization` header against it in constant time before reading the body.
 * 2. Records `billing_events.event_id` (`revenuecat:<id>`) in the same transaction as the grant
 *    write, so a failure rolls back for RevenueCat's retry and a duplicate answers 200 unchanged.
 * 3. Serialises per grant (`pg_advisory_xact_lock`) and never moves a period end backwards.
 * 4. Grants Plus only for the approved product ids (`planForProduct` in billing/revenuecat.ts), only to an app user
 *    id that is a known Flump user (the phone calls `Purchases.logIn` with it), never to an
 *    anonymous RevenueCat id.
 * 5. Checks `isErasedIn` under `lockUserDataShared` so a deleted account never gets rows back.
 *
 * Store grants are deleted with the account (`entitlement_grants` is erased with the user). Flump
 * cannot cancel an App Store or Google Play subscription: only the person can, in their store
 * account, so it keeps renewing in the store after deletion until they cancel it there.
 */
@Injectable()
export class RevenueCatWebhookService {
  private readonly logger = new Logger(RevenueCatWebhookService.name);

  constructor(private readonly dataSource: DataSource) {}

  async handleWebhook(
    rawBody: unknown,
    authorizationHeader: string | Array<string> | undefined,
  ): Promise<RevenueCatWebhookResponse> {
    const secret = revenueCatWebhookAuth(process.env);
    if (!secret) {
      throw billingUnavailableException();
    }
    if (!revenueCatAuthMatches(authorizationHeader, secret)) {
      throw invalidAuthorization();
    }
    if (!Buffer.isBuffer(rawBody)) {
      throw invalidPayload();
    }

    let event: RevenueCatEvent;
    try {
      const parsed = RevenueCatWebhookBody.safeParse(JSON.parse(rawBody.toString("utf8")));
      if (!parsed.success) {
        throw invalidPayload();
      }
      event = parsed.data.event;
    } catch {
      throw invalidPayload();
    }

    const eventId = `${EVENT_ID_PREFIX}${event.id}`;
    const existing = await this.dataSource.query<Array<unknown>>(
      `SELECT 1 AS "found" FROM "billing_events" WHERE "event_id" = $1 LIMIT 1`,
      [eventId],
    );
    if (Array.isArray(existing) && existing.length > 0) {
      return { received: true };
    }

    const action = planRevenueCatEvent(event);
    await this.dataSource.transaction(async (manager) => {
      const inserted = await manager.query<Array<{ event_id: string }>>(
        `INSERT INTO "billing_events" ("event_id", "type")
         VALUES ($1, $2)
         ON CONFLICT ("event_id") DO NOTHING
         RETURNING "event_id"`,
        [eventId, `revenuecat.${event.type}`.slice(0, 128)],
      );
      if (!Array.isArray(inserted) || inserted.length === 0) {
        return;
      }
      await this.applyAction(manager, event, action);
    });

    return { received: true };
  }

  private log(level: "log" | "warn", name: string, event: RevenueCatEvent, extra = {}): void {
    this.logger[level](
      JSON.stringify({
        event: name,
        eventId: event.id,
        type: event.type,
        environment: event.environment ?? null,
        ...extra,
      }),
    );
  }

  /**
   * Whether `userId` is a known Flump user who is not erased; holds the shared user-data lock for
   * the rest of the transaction. A known user is one who has agreed to the terms or has a
   * profile: the phone app can only sign in such a person and pass their id to `Purchases.logIn`.
   */
  private async fenceUser(manager: EntityManager, userId: string): Promise<boolean> {
    await lockUserDataShared(manager, userId);
    if (await isErasedIn(manager, userId)) {
      return false;
    }
    const rows = await manager.query<Array<unknown>>(
      `SELECT 1 AS "found" FROM "terms_acceptances" WHERE "user_id" = $1
       UNION ALL
       SELECT 1 AS "found" FROM "user_profiles" WHERE "user_id" = $1
       LIMIT 1`,
      [userId],
    );
    return Array.isArray(rows) && rows.length > 0;
  }

  private async applyAction(
    manager: EntityManager,
    event: RevenueCatEvent,
    action: RevenueCatAction,
  ): Promise<void> {
    if (action.kind === "ignore") {
      this.log("log", "revenuecat_webhook_ignored", event, { reason: action.reason });
      return;
    }

    if (action.kind === "transfer") {
      await this.applyTransfer(manager, event, action);
      return;
    }

    await manager.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
      `revenuecat_grant:${action.source}:${action.providerRef}`,
    ]);
    if (!(await this.fenceUser(manager, action.userId))) {
      this.log("warn", "revenuecat_webhook_unmatched", event, {
        providerRef: action.providerRef,
      });
      return;
    }

    if (action.kind === "activate") {
      await manager.query(
        `INSERT INTO "entitlement_grants"
           ("user_id", "source", "plan", "provider_ref", "status", "current_period_end", "ended_reason")
         VALUES ($1, $2, $3, $4, 'active', $5, NULL)
         ON CONFLICT ("source", "provider_ref") DO UPDATE SET
           "plan" = EXCLUDED."plan",
           "status" = 'active',
           "current_period_end" = EXCLUDED."current_period_end",
           "ended_reason" = NULL,
           "updated_at" = now()
         WHERE "entitlement_grants"."user_id" = EXCLUDED."user_id"
           AND ${NEVER_REACTIVATE_GUARD}
           AND ${PERIOD_NOT_OLDER_GUARD}`,
        [action.userId, action.source, action.plan, action.providerRef, action.periodEnd],
      );
    } else {
      // A refund ends the grant whatever its period; an expiry only when it is not stale. A dated
      // grant needs an end (CHK_entitlement_grants_period_end): a refund with none ends it now.
      const periodEnd = action.plan === "lifetime" ? null : (action.periodEnd ?? new Date());
      await manager.query(
        `INSERT INTO "entitlement_grants"
           ("user_id", "source", "plan", "provider_ref", "status", "current_period_end", "ended_reason")
         VALUES ($1, $2, $3, $4, 'ended', $5, $6)
         ON CONFLICT ("source", "provider_ref") DO UPDATE SET
           "status" = 'ended',
           "current_period_end" = COALESCE(EXCLUDED."current_period_end", "entitlement_grants"."current_period_end"),
           "ended_reason" = EXCLUDED."ended_reason",
           "updated_at" = now()
         WHERE "entitlement_grants"."user_id" = EXCLUDED."user_id"
           AND ${NEVER_REACTIVATE_GUARD}
           ${action.endedReason === "refunded" ? "" : `AND ${PERIOD_NOT_OLDER_GUARD}`}`,
        [
          action.userId,
          action.source,
          action.plan,
          action.providerRef,
          periodEnd,
          action.endedReason,
        ],
      );
    }
    this.log("log", "revenuecat_webhook_grant_synced", event, {
      providerRef: action.providerRef,
      source: action.source,
      plan: action.plan,
      status: action.kind === "activate" ? "active" : "ended",
      reason: action.kind === "end" ? action.endedReason : undefined,
    });
  }

  /**
   * The store moved its purchases to another app user id (the same Apple or Google account
   * restored purchases while signed in to a different Flump account): the store grants of the
   * `transferred_from` users move to the `transferred_to` user. Users are locked in a fixed order
   * so two transfers cannot deadlock.
   */
  private async applyTransfer(
    manager: EntityManager,
    event: RevenueCatEvent,
    action: Extract<RevenueCatAction, { kind: "transfer" }>,
  ): Promise<void> {
    const everyone = [...new Set([action.toUserId, ...action.fromUserIds])].sort();
    for (const userId of everyone) {
      await lockUserDataShared(manager, userId);
    }
    if (!(await this.fenceUser(manager, action.toUserId))) {
      this.log("warn", "revenuecat_webhook_unmatched", event);
      return;
    }
    await manager.query(
      `UPDATE "entitlement_grants"
       SET "user_id" = $1, "updated_at" = now()
       WHERE "user_id" = ANY($2::varchar[]) AND "source" IN ('app_store', 'play')`,
      [action.toUserId, action.fromUserIds],
    );
    this.log("log", "revenuecat_webhook_transferred", event, {
      fromCount: action.fromUserIds.length,
    });
  }
}
