import type { RevenueCatWebhookResponse } from "@flump/api-contract";
import { BadRequestException, Injectable, Logger, UnauthorizedException } from "@nestjs/common";
import { DataSource } from "typeorm";
import type { EntityManager } from "typeorm";
import { billingUnavailableException } from "../../billing/billing.config";
import {
  planRevenueCatEvent,
  revenueCatAllowsSandbox,
  revenueCatAuthMatches,
  revenueCatSandboxUserIds,
  revenueCatWebhookAuth,
  RevenueCatWebhookBody,
} from "../../billing/revenuecat";
import type { RevenueCatAction, RevenueCatEvent } from "../../billing/revenuecat";
import { queueRevenueCatDeletion } from "../../billing/revenuecat-cleanup";
import { isErasedIn } from "../privacy/erased-in";
import { lockUserDataShared } from "../privacy/user-data-lock";

/** `billing_events.event_id` is shared with Stripe: RevenueCat ids carry their own prefix. */
const EVENT_ID_PREFIX = "revenuecat:";

/**
 * A move to another product (monthly for annual, one person for two) keeps the store's transaction
 * id, so it lands on the same grant and can end sooner than the plan it replaces. Which product is
 * newer is decided by when each was bought (`purchased_at_ms`), never by period end:
 * a late event of the plan that was replaced changes nothing, whatever its end. A grant written
 * before purchase times were kept is compared with when it was last written.
 */
const SAME_PRODUCT = `("entitlement_grants"."plan", "entitlement_grants"."people")
  IS NOT DISTINCT FROM (EXCLUDED."plan", EXCLUDED."people")`;
const BOUGHT_LATER = `EXCLUDED."purchased_at" >
  COALESCE("entitlement_grants"."purchased_at", "entitlement_grants"."updated_at")`;

/** An end never touches a grant already ended by a refund or a lost dispute. */
const NOT_REFUNDED_GUARD = `COALESCE("entitlement_grants"."ended_reason", '') NOT IN ('refunded', 'dispute_lost')`;

/**
 * An activation of a refunded grant applies only when the event's purchase ($6, `purchased_at_ms`)
 * is later than the refund, which a refund stores as the grant's `current_period_end`. Apple keeps
 * the `original_transaction_id` when the person subscribes again in the same group, so the new
 * subscription lands on the refunded row; a stale event of the refunded purchase never revives it.
 * Nor does an event with no purchase time: a comparison with null is never true. A different
 * product bought later than the refunded one counts whenever the refund was made.
 */
const REACTIVATE_GUARD = `(${NOT_REFUNDED_GUARD}
  OR ("entitlement_grants"."ended_reason" = 'refunded'
      AND ($6::timestamptz > "entitlement_grants"."current_period_end"
           OR (NOT (${SAME_PRODUCT}) AND ${BOUGHT_LATER}))))`;

/**
 * RevenueCat may deliver events out of order and this handler does not re-fetch the subscriber, so a dated grant never moves backwards: a write applies only when its period end
 * is later than the stored one (or equal, while the grant is still active). A stale `RENEWAL` after
 * an `EXPIRATION` therefore cannot reactivate the grant, and a stale `EXPIRATION` cannot end a
 * renewed one.
 */
const PERIOD_NOT_OLDER_GUARD = `(EXCLUDED."current_period_end" IS NULL
  OR "entitlement_grants"."current_period_end" IS NULL
  OR EXCLUDED."current_period_end" > "entitlement_grants"."current_period_end"
  OR ("entitlement_grants"."status" = 'active'
      AND EXCLUDED."current_period_end" = "entitlement_grants"."current_period_end"))`;

/** A refund of an earlier payment for the product held does not end what was paid since. */
const REFUND_GUARD = `CASE WHEN ${SAME_PRODUCT}
  THEN COALESCE(EXCLUDED."purchased_at" >= "entitlement_grants"."purchased_at", true)
  ELSE ${BOUGHT_LATER} END`;
/** An event of the product held, or of one bought after it. */
const CURRENT_PRODUCT_GUARD = `(${SAME_PRODUCT} OR ${BOUGHT_LATER})`;
/** An event of a product bought later, or of the one held if it does not move its period back. */
const NOT_STALE_GUARD = `CASE WHEN ${SAME_PRODUCT} THEN ${PERIOD_NOT_OLDER_GUARD}
  ELSE ${BOUGHT_LATER} END`;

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
 * 4. Grants Plus only for the approved product ids (`productFor` in billing/revenuecat.ts), only to an app user
 *    id that is a known Flump user (the phone calls `Purchases.logIn` with it), never to an
 *    anonymous RevenueCat id (an anonymous one falls back to `original_app_user_id` and `aliases`).
 * 5. Checks `isErasedIn` under `lockUserDataShared` so a deleted account never gets rows back.
 * 6. Ignores `SANDBOX` events unless `REVENUECAT_ALLOW_SANDBOX` is `true` (staging only) or the
 *    event is about an account in `REVENUECAT_SANDBOX_USER_IDS` (the app stores' reviewers).
 *
 * Store grants are deleted with the account (`entitlement_grants` is erased with the user). Flump
 * cannot cancel an App Store or Google Play subscription: only the person can, in their store
 * account, so it keeps renewing in the store after deletion until they cancel it there.
 *
 * Account deletion also queues the RevenueCat customer (the Flump user id and the purchase history)
 * for deletion, and `RevenueCatCleanup` deletes it. A purchase event or transfer that still names an erased user shows
 * RevenueCat holds them again (a store renewal, a phone that was still signed in), so it queues
 * that customer once more.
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

    const action = planRevenueCatEvent(event, {
      allowSandbox: revenueCatAllowsSandbox(process.env),
      sandboxUserIds: revenueCatSandboxUserIds(process.env),
    });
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
   * the rest of the transaction. An erased one is queued for deletion at RevenueCat. A known user is one who has agreed to the terms or has a
   * profile: the phone app can only sign in such a person and pass their id to `Purchases.logIn`.
   */
  private async fenceUser(manager: EntityManager, userId: string): Promise<boolean> {
    await lockUserDataShared(manager, userId);
    if (await isErasedIn(manager, userId)) {
      await queueRevenueCatDeletion(manager, userId);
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

  /** The first of `userIds` that is a known Flump user and not erased, or null. */
  private async resolveUser(
    manager: EntityManager,
    userIds: Array<string>,
  ): Promise<string | null> {
    for (const userId of userIds) {
      if (await this.fenceUser(manager, userId)) {
        return userId;
      }
    }
    return null;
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
    const userId = await this.resolveUser(manager, action.userIds);
    if (!userId) {
      this.log("warn", "revenuecat_webhook_unmatched", event);
      return;
    }

    if (action.kind === "activate") {
      await manager.query(
        `INSERT INTO "entitlement_grants"
           ("user_id", "source", "plan", "provider_ref", "status", "current_period_end", "ended_reason", "purchased_at", "people")
         VALUES ($1, $2, $3, $4, 'active', $5, NULL, $6, $7)
         ON CONFLICT ("source", "provider_ref") DO UPDATE SET
           "plan" = EXCLUDED."plan",
           "people" = EXCLUDED."people",
           "purchased_at" = COALESCE(EXCLUDED."purchased_at", "entitlement_grants"."purchased_at"),
           "status" = 'active',
           "current_period_end" = EXCLUDED."current_period_end",
           "ended_reason" = NULL,
           "updated_at" = now()
         WHERE "entitlement_grants"."user_id" = EXCLUDED."user_id"
           AND ${REACTIVATE_GUARD}
           AND ${NOT_STALE_GUARD}`,
        [
          userId,
          action.source,
          action.plan,
          action.providerRef,
          action.periodEnd,
          action.purchasedAt,
          action.people,
        ],
      );
    } else if (action.kind === "restore") {
      // Apple reversed a refund: the refunded grant is active again whatever its stored period.
      await manager.query(
        `INSERT INTO "entitlement_grants"
           ("user_id", "source", "plan", "provider_ref", "status", "current_period_end", "ended_reason", "purchased_at", "people")
         VALUES ($1, $2, $3, $4, 'active', $5, NULL, $6, $7)
         ON CONFLICT ("source", "provider_ref") DO UPDATE SET
           "plan" = EXCLUDED."plan",
           "people" = EXCLUDED."people",
           "purchased_at" = COALESCE(EXCLUDED."purchased_at", "entitlement_grants"."purchased_at"),
           "status" = 'active',
           "current_period_end" = EXCLUDED."current_period_end",
           "ended_reason" = NULL,
           "updated_at" = now()
         WHERE "entitlement_grants"."user_id" = EXCLUDED."user_id"
           AND "entitlement_grants"."ended_reason" = 'refunded'
           AND ${CURRENT_PRODUCT_GUARD}`,
        [
          userId,
          action.source,
          action.plan,
          action.providerRef,
          action.periodEnd,
          action.purchasedAt,
          action.people,
        ],
      );
    } else {
      // A refund of the product held ends the grant whatever its period, and stores the moment of the refund (now when
      // the event has no timestamp) as its period end for REACTIVATE_GUARD; an expiry applies only
      // when it is not stale. A dated grant needs an end (CHK_entitlement_grants_period_end).
      const periodEnd = action.periodEnd ?? new Date();
      await manager.query(
        `INSERT INTO "entitlement_grants"
           ("user_id", "source", "plan", "provider_ref", "status", "current_period_end", "ended_reason", "purchased_at", "people")
         VALUES ($1, $2, $3, $4, 'ended', $5, $6, $7, $8)
         ON CONFLICT ("source", "provider_ref") DO UPDATE SET
           "plan" = EXCLUDED."plan",
           "people" = EXCLUDED."people",
           "purchased_at" = COALESCE(EXCLUDED."purchased_at", "entitlement_grants"."purchased_at"),
           "status" = 'ended',
           "current_period_end" = COALESCE(EXCLUDED."current_period_end", "entitlement_grants"."current_period_end"),
           "ended_reason" = EXCLUDED."ended_reason",
           "updated_at" = now()
         WHERE "entitlement_grants"."user_id" = EXCLUDED."user_id"
           AND ${NOT_REFUNDED_GUARD}
           AND ${action.endedReason === "refunded" ? REFUND_GUARD : NOT_STALE_GUARD}`,
        [
          userId,
          action.source,
          action.plan,
          action.providerRef,
          periodEnd,
          action.endedReason,
          action.purchasedAt,
          action.people,
        ],
      );
    }
    this.log("log", "revenuecat_webhook_grant_synced", event, {
      source: action.source,
      plan: action.plan,
      status: action.kind === "end" ? "ended" : "active",
      reason: action.kind === "end" ? action.endedReason : undefined,
    });
  }

  /**
   * The store moved its purchases to another app user id (the same Apple or Google account
   * restored purchases while signed in to a different Flump account): the `transferred_from`
   * users' grants from the event's store move to the `transferred_to` user (`planTransfer` says
   * why a whole store's grants move: the event names no transaction). Users are locked in a fixed
   * order so two transfers cannot deadlock.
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
    for (const userId of action.fromUserIds) {
      if (await isErasedIn(manager, userId)) {
        await queueRevenueCatDeletion(manager, userId);
      }
    }
    if (!(await this.fenceUser(manager, action.toUserId))) {
      this.log("warn", "revenuecat_webhook_unmatched", event);
      return;
    }
    await manager.query(
      `UPDATE "entitlement_grants"
       SET "user_id" = $1, "updated_at" = now()
       WHERE "user_id" = ANY($2::varchar[]) AND "source" = ANY($3::varchar[])`,
      [action.toUserId, action.fromUserIds, action.sources],
    );
    this.log("log", "revenuecat_webhook_transferred", event, {
      fromCount: action.fromUserIds.length,
    });
  }
}
