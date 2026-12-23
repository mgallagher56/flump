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
 * RevenueCat may deliver events late and in any order, and this handler does not read the
 * subscription back, so each write says when it applies. The rules are model-checked over every
 * order by the verify-plus-payments skill: change them there too.
 *
 * One store subscription keeps one transaction id, and so one grant, through renewals, a move to
 * another product and subscribing again. Which purchase is newer is decided by when each was bought
 * (`purchased_at_ms`), never by period end (a move can end sooner) or by when an event was made (a
 * refund's event can be made after the next purchase, and a renewal charged before its period
 * starts is refunded before its own purchase time). A grant with no purchase time is compared with
 * its refund, or with when it was last written.
 */
const LATER_PURCHASE = `COALESCE(EXCLUDED."purchased_at" > COALESCE("entitlement_grants"."purchased_at",
  CASE WHEN "entitlement_grants"."ended_reason" = 'refunded'
    THEN "entitlement_grants"."current_period_end" ELSE "entitlement_grants"."updated_at" END), false)`;
const SAME_PRODUCT = `("entitlement_grants"."plan", "entitlement_grants"."people")
  IS NOT DISTINCT FROM (EXCLUDED."plan", EXCLUDED."people")`;
const NOT_REFUNDED = `"entitlement_grants"."ended_reason" IS DISTINCT FROM 'refunded'`;

/**
 * An event of the product held never moves its period back: a stale `RENEWAL` after an
 * `EXPIRATION` cannot reactivate the grant, and a stale `EXPIRATION` cannot end a renewed one.
 */
const PERIOD_NOT_OLDER = `(EXCLUDED."current_period_end" > "entitlement_grants"."current_period_end"
  OR ("entitlement_grants"."status" = 'active'
      AND EXCLUDED."current_period_end" = "entitlement_grants"."current_period_end"))`;

/**
 * Made ($8) no earlier than the last refund or reversal of the purchase held. So a refund that
 * arrives after its own reversal changes nothing, and nor does a reversal after a second refund.
 */
const NOT_BEFORE_REFUND_DECISION = `COALESCE($8::timestamptz >= "entitlement_grants"."refund_decided_at", true)`;

/**
 * The purchase held, not an earlier one of the same product: that one can end later (Google Play
 * shortens the first period after a move), and a refund of it ends nothing paid since.
 */
const PURCHASE_HELD = `(${SAME_PRODUCT}
  AND COALESCE(EXCLUDED."purchased_at" >= "entitlement_grants"."purchased_at", true))`;

/** When each write applies to a grant that is already there. A later purchase always does. */
const APPLIES = {
  activate: `${NOT_REFUNDED} AND ${PURCHASE_HELD} AND ${PERIOD_NOT_OLDER}`,
  expired: `${NOT_REFUNDED} AND ${PURCHASE_HELD} AND ${PERIOD_NOT_OLDER}
    AND ${NOT_BEFORE_REFUND_DECISION}`,
  refunded: `${PURCHASE_HELD} AND ${NOT_BEFORE_REFUND_DECISION}`,
  restore: `NOT (${NOT_REFUNDED}) AND ${PURCHASE_HELD} AND ${NOT_BEFORE_REFUND_DECISION}`,
};

type GrantAction = Extract<RevenueCatAction, { kind: "activate" | "restore" | "end" }>;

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
 * 3. Serialises per grant (`pg_advisory_xact_lock`) and applies an event only when it is not older
 *    than what the grant already holds (`APPLIES`).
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
      // Nobody to give Plus to, but a refund or expiry still ends the grant whoever holds it: the
      // purchase may have moved to an account that is now deleted, by a TRANSFER that never came.
      const holder = action.kind === "end" ? await this.holderOf(manager, action) : null;
      if (holder) {
        await this.writeGrant(manager, holder, { ...action, namesOwner: false });
      }
      return;
    }

    await this.nameOwner(manager, userId, action);
    await this.writeGrant(manager, userId, action);
    this.log("log", "revenuecat_webhook_grant_synced", event, {
      source: action.source,
      plan: action.plan,
      status: action.kind === "end" ? "ended" : "active",
      reason: action.kind === "end" ? action.endedReason : undefined,
    });
  }

  /**
   * RevenueCat names the owner of the purchase in every event, so the newest event says whose the
   * grant is, whether or not it changes what is paid. This is what puts it right when a `TRANSFER`
   * is late or never comes. `updated_at` is left alone: it stands in for a missing purchase time.
   */
  private async nameOwner(
    manager: EntityManager,
    userId: string,
    action: GrantAction,
  ): Promise<void> {
    if (!action.namesOwner || !action.generatedAt) {
      return;
    }
    await manager.query(
      `UPDATE "entitlement_grants" SET "user_id" = $1, "attributed_at" = $4
       WHERE "source" = $2 AND "provider_ref" = $3
         AND $4::timestamptz > COALESCE("attributed_at", "updated_at")`,
      [userId, action.source, action.providerRef, action.generatedAt],
    );
  }

  /** Who has this purchase's grant, or null with none; holds their shared user-data lock. */
  private async holderOf(manager: EntityManager, action: GrantAction): Promise<string | null> {
    const rows = await manager.query<Array<{ user_id: string }>>(
      `SELECT "user_id" FROM "entitlement_grants" WHERE "source" = $1 AND "provider_ref" = $2`,
      [action.source, action.providerRef],
    );
    return this.resolveUser(
      manager,
      rows.map((row) => row.user_id),
    );
  }

  /** Writes the grant, when the event is not older than what it holds. Never changes its owner. */
  private async writeGrant(
    manager: EntityManager,
    userId: string,
    action: GrantAction,
  ): Promise<void> {
    const write = action.kind === "end" ? action.endedReason : action.kind;
    const decidesRefund = write === "refunded" || write === "restore";
    const generatedAt = action.generatedAt ?? (decidesRefund ? new Date() : null);
    await manager.query(
      `INSERT INTO "entitlement_grants"
         ("user_id", "source", "plan", "provider_ref", "current_period_end", "purchased_at", "people",
          "refund_decided_at", "attributed_at", "status", "ended_reason")
       VALUES ($1, $2, $3, $4, $5, $6, $7, CASE WHEN $9 THEN $8::timestamptz END, $10, $11, $12)
       ON CONFLICT ("source", "provider_ref") DO UPDATE SET
         "plan" = EXCLUDED."plan",
         "people" = EXCLUDED."people",
         "purchased_at" = COALESCE(EXCLUDED."purchased_at", "entitlement_grants"."purchased_at"),
         "status" = EXCLUDED."status",
         "current_period_end" = EXCLUDED."current_period_end",
         "ended_reason" = EXCLUDED."ended_reason",
         "refund_decided_at" = CASE WHEN $9 OR ${LATER_PURCHASE} THEN EXCLUDED."refund_decided_at"
                                    ELSE "entitlement_grants"."refund_decided_at" END,
         "updated_at" = now()
       WHERE ${LATER_PURCHASE} OR (${APPLIES[write]})`,
      [
        userId,
        action.source,
        action.plan,
        action.providerRef,
        // A dated grant needs an end (CHK_entitlement_grants_period_end).
        action.periodEnd ?? new Date(),
        action.purchasedAt,
        action.people,
        generatedAt,
        decidesRefund,
        action.namesOwner ? action.generatedAt : null,
        action.kind === "end" ? "ended" : "active",
        action.kind === "end" ? action.endedReason : null,
      ],
    );
    if (write === "restore") {
      // The refund this reverses has not arrived: remember the reversal, so it changes nothing then.
      await manager.query(
        `UPDATE "entitlement_grants" SET "refund_decided_at" = $1
         WHERE "source" = $2 AND "provider_ref" = $3 AND "plan" = $4 AND "people" = $5
           AND ${NOT_REFUNDED} AND COALESCE($6::timestamptz >= "purchased_at", true)
           AND COALESCE("refund_decided_at" < $1::timestamptz, true)`,
        [
          generatedAt,
          action.source,
          action.providerRef,
          action.plan,
          action.people,
          action.purchasedAt,
        ],
      );
    }
  }

  /**
   * The store moved its purchases to another app user id (the same Apple or Google account
   * restored purchases while signed in to a different Flump account): the `transferred_from`
   * users' grants from the event's store move to the `transferred_to` user (`planTransfer` says
   * why a whole store's grants move: the event names no transaction). A grant whose owner a newer
   * event has named stays, and the target's own are marked too, so an older transfer cannot take
   * them back. Users are locked in a fixed order so two transfers cannot deadlock.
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
       SET "user_id" = $1, "updated_at" = now(), "attributed_at" = $4
       WHERE ("user_id" = $1 OR "user_id" = ANY($2::varchar[])) AND "source" = ANY($3::varchar[])
         AND COALESCE("attributed_at" < $4::timestamptz, true)`,
      [action.toUserId, action.fromUserIds, action.sources, action.generatedAt ?? new Date()],
    );
    this.log("log", "revenuecat_webhook_transferred", event, {
      fromCount: action.fromUserIds.length,
    });
  }
}
