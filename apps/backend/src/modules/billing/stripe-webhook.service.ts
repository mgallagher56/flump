import type { BillingPlan, StripeWebhookResponse } from "@flump/api-contract";
import { BadRequestException, Inject, Injectable, Logger, Optional } from "@nestjs/common";
import { DataSource } from "typeorm";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import { recordAuditEvent } from "../../audit/audit-events";
import { billingUnavailableException, isBillingConfigured } from "../../billing/billing.config";
import { mapStripeSubscriptionStatus } from "../../billing/entitlements";
import {
  BILLING_STRIPE_CLIENT,
  invoiceSubscriptionId,
  subscriptionPeriodEnd,
} from "../../billing/stripe.client";
import type {
  BillingCharge,
  BillingStripeClient,
  BillingStripeEvent,
  BillingSubscription,
} from "../../billing/stripe.client";
import { parseRows } from "../../common/parse-rows";
import { isErasedIn } from "../privacy/erased-in";
import { lockUserDataShared } from "../privacy/user-data-lock";

const UserRow = z.object({ user_id: z.string() });

const SUBSCRIPTION_LOOKUP_PLAN = {
  flump_plus_monthly: "monthly",
  flump_plus_annual: "annual",
} as const satisfies Record<string, Extract<BillingPlan, "monthly" | "annual">>;

const LIFETIME_LOOKUP_KEY = "flump_plus_lifetime";

/**
 * Upsert guard: a grant ended by a refund or a lost chargeback is never reactivated by a later
 * checkout or `customer.subscription.*` event (owner decisions, 16 December 2026).
 */
const NEVER_REACTIVATE_GUARD = `COALESCE("entitlement_grants"."ended_reason", '') NOT IN ('refunded', 'dispute_lost')`;

interface DisputedGrant {
  isSubscription: boolean;
  providerRef: string;
}

type WebhookTarget =
  | { kind: "none" }
  | {
      kind: "sync_subscription";
      subscriptionId: string;
      fallbackCustomerId: string | null;
      fallbackUserId: string | null;
    }
  | {
      kind: "sync_lifetime_checkout";
      sessionId: string;
      paymentIntentId: string;
    }
  | {
      kind: "sync_charge_refund";
      chargeId: string;
      paymentIntentId: string;
    }
  | {
      kind: "audit_dispute";
      stripeCustomerId: string | null;
      metadataUserId: string | null;
      disputeId: string;
      status: string;
    }
  | {
      kind: "sync_dispute_closed";
      stripeCustomerId: string | null;
      metadataUserId: string | null;
      disputeId: string;
      /** The Plus grant the disputed charge paid for, or null when the charge has no payment intent. */
      grant: DisputedGrant | null;
    }
  | {
      kind: "audit_early_fraud_warning";
      stripeCustomerId: string | null;
      metadataUserId: string | null;
      warningId: string;
      fraudType: string;
    };

const stringId = (value: unknown): string | null => {
  if (typeof value === "string" && value.length > 0) {
    return value;
  }
  if (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "string"
  ) {
    return value.id;
  }
  return null;
};

const metadataUserId = (
  metadata: Partial<Record<string, string>> | null | undefined,
): string | null => {
  const raw = metadata?.user_id;
  return typeof raw === "string" && raw.trim().length > 0 ? raw.trim() : null;
};

function planFromSubscription(
  sub: BillingSubscription,
): Extract<BillingPlan, "monthly" | "annual"> | null {
  for (const item of sub.items?.data ?? []) {
    const key = item.price?.lookup_key;
    if (key === "flump_plus_monthly") {
      return SUBSCRIPTION_LOOKUP_PLAN.flump_plus_monthly;
    }
    if (key === "flump_plus_annual") {
      return SUBSCRIPTION_LOOKUP_PLAN.flump_plus_annual;
    }
  }
  return null;
}

function isLifetimeCheckoutSession(
  items: { data?: Array<{ price?: { lookup_key?: string | null } | null }> } | null | undefined,
): boolean {
  return (items?.data ?? []).some((item) => item.price?.lookup_key === LIFETIME_LOOKUP_KEY);
}

/**
 * Handles signed Stripe webhook events idempotently:
 * 1. Verifies `Stripe-Signature` on the raw request body first.
 * 2. Records `billing_events.event_id` in the same transaction as the state change so failures roll
 *    back for retry and duplicate deliveries answer 200 without re-applying.
 * 3. Serialises per `provider_ref` (`pg_advisory_xact_lock`) and re-fetches authoritative objects
 *    from Stripe inside the lock before writing, preventing out-of-order webhook resurrection.
 * 4. Grants Plus only for approved Flump Plus `lookup_key` prices (never from metadata).
 * 5. Checks `isErasedIn` under `lockUserDataShared` so a deleted user's customer never writes rows.
 *
 * Handled events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
 * `customer.subscription.created|updated|deleted`, `invoice.paid`, `invoice.payment_failed`,
 * `charge.refunded` (full refund ends a lifetime grant), `charge.dispute.created` (log and audit),
 * `charge.dispute.closed` (lost ends the grant and cancels a subscription; otherwise log and audit)
 * and `radar.early_fraud_warning.created` (log and audit). Anything else is recorded and ignored.
 */
@Injectable()
export class StripeWebhookService {
  private readonly logger = new Logger(StripeWebhookService.name);

  constructor(
    private readonly dataSource: DataSource,
    @Optional()
    @Inject(BILLING_STRIPE_CLIENT)
    private readonly stripe: BillingStripeClient | null = null,
  ) {}

  async handleWebhook(
    rawBody: unknown,
    signatureHeader: string | Array<string> | undefined,
  ): Promise<StripeWebhookResponse> {
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
    if (!this.stripe || !isBillingConfigured(process.env) || !webhookSecret) {
      throw billingUnavailableException();
    }

    const signature = typeof signatureHeader === "string" ? signatureHeader.trim() : "";
    if (!Buffer.isBuffer(rawBody) || signature.length === 0) {
      throw new BadRequestException({
        code: "validation_failed",
        message: "Invalid webhook signature.",
      });
    }

    let event: BillingStripeEvent;
    try {
      event = this.stripe.verifyWebhookEvent(rawBody, signature, webhookSecret);
    } catch {
      throw new BadRequestException({
        code: "validation_failed",
        message: "Invalid webhook signature.",
      });
    }

    // Fast path for already-processed retries before calling Stripe's API.
    const existing = await this.dataSource.query<Array<unknown>>(
      `SELECT 1 AS "found" FROM "billing_events" WHERE "event_id" = $1 LIMIT 1`,
      [event.id],
    );
    if (Array.isArray(existing) && existing.length > 0) {
      return { received: true };
    }

    const stripe = this.stripe;
    const target = await this.discoverTarget(stripe, event);

    await this.dataSource.transaction(async (manager) => {
      const inserted = await manager.query<Array<{ event_id: string }>>(
        `INSERT INTO "billing_events" ("event_id", "type")
         VALUES ($1, $2)
         ON CONFLICT ("event_id") DO NOTHING
         RETURNING "event_id"`,
        [event.id, event.type],
      );
      if (!Array.isArray(inserted) || inserted.length === 0) {
        return;
      }
      await this.applyTarget(manager, stripe, event, target);
    });

    return { received: true };
  }

  private async discoverTarget(
    stripe: BillingStripeClient,
    event: BillingStripeEvent,
  ): Promise<WebhookTarget> {
    const obj = event.data?.object;
    const objectId =
      obj && typeof obj === "object" && "id" in obj && typeof obj.id === "string" ? obj.id : null;
    if (!objectId) {
      return { kind: "none" };
    }

    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded": {
        const session = await stripe.retrieveCheckoutSession(objectId);
        if (session.mode === "subscription") {
          const subId = stringId(session.subscription);
          if (!subId) {
            return { kind: "none" };
          }
          return {
            kind: "sync_subscription",
            subscriptionId: subId,
            fallbackCustomerId: stringId(session.customer),
            fallbackUserId: metadataUserId(session.metadata),
          };
        }
        if (session.mode === "payment" && session.payment_status === "paid") {
          const paymentIntentId = stringId(session.payment_intent);
          if (!paymentIntentId) {
            return { kind: "none" };
          }
          return {
            kind: "sync_lifetime_checkout",
            sessionId: objectId,
            paymentIntentId,
          };
        }
        return { kind: "none" };
      }

      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted":
        return {
          kind: "sync_subscription",
          subscriptionId: objectId,
          fallbackCustomerId: null,
          fallbackUserId: null,
        };

      case "invoice.paid":
      case "invoice.payment_failed": {
        const invoice = await stripe.retrieveInvoice(objectId);
        const subId = invoiceSubscriptionId(invoice);
        if (!subId) {
          return { kind: "none" };
        }
        return {
          kind: "sync_subscription",
          subscriptionId: subId,
          fallbackCustomerId: stringId(invoice.customer),
          fallbackUserId: metadataUserId(invoice.metadata),
        };
      }

      case "charge.refunded": {
        const charge = await stripe.retrieveCharge(objectId);
        if (!charge.refunded) {
          return { kind: "none" };
        }
        const paymentIntentId = stringId(charge.payment_intent);
        if (!paymentIntentId) {
          return { kind: "none" };
        }
        return {
          kind: "sync_charge_refund",
          chargeId: objectId,
          paymentIntentId,
        };
      }

      case "charge.dispute.created": {
        const dispute = await stripe.retrieveDispute(objectId);
        const chargeCustomer = await this.customerFromChargeRef(stripe, dispute.charge);
        return {
          kind: "audit_dispute",
          stripeCustomerId: chargeCustomer.stripeCustomerId,
          metadataUserId: metadataUserId(dispute.metadata) ?? chargeCustomer.metadataUserId,
          disputeId: dispute.id,
          status: dispute.status,
        };
      }

      case "charge.dispute.closed": {
        const dispute = await stripe.retrieveDispute(objectId);
        const charge = await this.chargeFromRef(stripe, dispute.charge);
        const paymentIntentId = charge ? stringId(charge.payment_intent) : null;
        return {
          kind: "sync_dispute_closed",
          stripeCustomerId: charge ? stringId(charge.customer) : null,
          metadataUserId:
            metadataUserId(dispute.metadata) ?? (charge ? metadataUserId(charge.metadata) : null),
          disputeId: dispute.id,
          grant: paymentIntentId ? await this.grantForPaymentIntent(stripe, paymentIntentId) : null,
        };
      }

      case "radar.early_fraud_warning.created": {
        const warning = await stripe.retrieveEarlyFraudWarning(objectId);
        const chargeCustomer = await this.customerFromChargeRef(stripe, warning.charge);
        return {
          kind: "audit_early_fraud_warning",
          stripeCustomerId: chargeCustomer.stripeCustomerId,
          metadataUserId: chargeCustomer.metadataUserId,
          warningId: warning.id,
          fraudType: warning.fraud_type,
        };
      }

      default:
        return { kind: "none" };
    }
  }

  private async customerFromChargeRef(
    stripe: BillingStripeClient,
    chargeRef: string | BillingCharge,
  ): Promise<{ stripeCustomerId: string | null; metadataUserId: string | null }> {
    const charge = await this.chargeFromRef(stripe, chargeRef);
    return {
      stripeCustomerId: charge ? stringId(charge.customer) : null,
      metadataUserId: charge ? metadataUserId(charge.metadata) : null,
    };
  }

  private async chargeFromRef(
    stripe: BillingStripeClient,
    chargeRef: string | BillingCharge | null | undefined,
  ): Promise<BillingCharge | null> {
    if (typeof chargeRef === "string") {
      return chargeRef.length > 0 ? stripe.retrieveCharge(chargeRef) : null;
    }
    return chargeRef ?? null;
  }

  /**
   * A subscription charge's payment intent belongs to an invoice of that subscription; a lifetime
   * charge's payment intent is itself the grant's `provider_ref`.
   */
  private async grantForPaymentIntent(
    stripe: BillingStripeClient,
    paymentIntentId: string,
  ): Promise<DisputedGrant> {
    const invoiceId = await stripe.findPaymentIntentInvoiceId(paymentIntentId);
    const subscriptionId = invoiceId
      ? invoiceSubscriptionId(await stripe.retrieveInvoice(invoiceId))
      : null;
    return subscriptionId
      ? { isSubscription: true, providerRef: subscriptionId }
      : { isSubscription: false, providerRef: paymentIntentId };
  }

  private async resolveUserId(
    manager: EntityManager,
    stripeCustomerId: string | null,
    fallbackUserId: string | null,
  ): Promise<string | null> {
    if (stripeCustomerId) {
      const rows = parseRows(
        "billing.webhook-customer-lookup",
        UserRow,
        await manager.query(
          `SELECT "user_id" FROM "billing_customers" WHERE "stripe_customer_id" = $1`,
          [stripeCustomerId],
        ),
      );
      if (rows[0]?.user_id) {
        return rows[0].user_id;
      }
    }
    return fallbackUserId;
  }

  private async lockProviderRef(manager: EntityManager, providerRef: string): Promise<void> {
    await manager.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
      `stripe_grant:${providerRef}`,
    ]);
  }

  private async checkUserFence(
    manager: EntityManager,
    event: BillingStripeEvent,
    stripeCustomerId: string | null,
    fallbackUserId: string | null,
  ): Promise<string | null> {
    const userId = await this.resolveUserId(manager, stripeCustomerId, fallbackUserId);
    if (!userId) {
      this.logger.warn(
        JSON.stringify({
          event: "stripe_webhook_unmatched",
          eventId: event.id,
          type: event.type,
        }),
      );
      return null;
    }

    // Erasure fence: lock shared on userId and refuse to write rows for an erased account.
    await lockUserDataShared(manager, userId);
    if (await isErasedIn(manager, userId)) {
      this.logger.log(
        JSON.stringify({
          event: "stripe_webhook_ignored_erased",
          eventId: event.id,
          type: event.type,
        }),
      );
      return null;
    }
    return userId;
  }

  private async applyTarget(
    manager: EntityManager,
    stripe: BillingStripeClient,
    event: BillingStripeEvent,
    target: WebhookTarget,
  ): Promise<void> {
    if (target.kind === "none") {
      return;
    }

    if (target.kind === "sync_subscription") {
      await this.lockProviderRef(manager, target.subscriptionId);
      const sub = await stripe.retrieveSubscription(target.subscriptionId);
      const plan = planFromSubscription(sub);
      if (!plan) {
        this.logger.warn(
          JSON.stringify({
            event: "stripe_webhook_ignored_unrecognized_price",
            eventId: event.id,
            type: event.type,
            providerRef: sub.id,
          }),
        );
        return;
      }
      const periodEnd = subscriptionPeriodEnd(sub);
      if (!periodEnd) {
        this.logger.error(
          JSON.stringify({
            event: "stripe_webhook_missing_period_end",
            eventId: event.id,
            type: event.type,
            providerRef: sub.id,
            plan,
          }),
        );
        throw new Error(`Stripe subscription ${sub.id} is missing current_period_end`);
      }

      const userId = await this.checkUserFence(
        manager,
        event,
        stringId(sub.customer) ?? target.fallbackCustomerId,
        metadataUserId(sub.metadata) ?? target.fallbackUserId,
      );
      if (!userId) {
        return;
      }

      const { status, endedReason } = mapStripeSubscriptionStatus(sub.status);
      await manager.query(
        `INSERT INTO "entitlement_grants"
           ("user_id", "source", "plan", "provider_ref", "status", "current_period_end", "ended_reason")
         VALUES ($1, 'stripe', $2, $3, $4, $5, $6)
         ON CONFLICT ("source", "provider_ref") DO UPDATE SET
           "plan" = EXCLUDED."plan",
           "status" = EXCLUDED."status",
           "current_period_end" = EXCLUDED."current_period_end",
           "ended_reason" = EXCLUDED."ended_reason",
           "updated_at" = now()
         WHERE "entitlement_grants"."user_id" = EXCLUDED."user_id"
           AND ${NEVER_REACTIVATE_GUARD}`,
        [userId, plan, sub.id, status, periodEnd, endedReason],
      );
      this.logger.log(
        JSON.stringify({
          event: "stripe_webhook_grant_synced",
          eventId: event.id,
          type: event.type,
          providerRef: sub.id,
          plan,
          status,
        }),
      );
      return;
    }

    if (target.kind === "sync_lifetime_checkout") {
      await this.lockProviderRef(manager, target.paymentIntentId);
      const session = await stripe.retrieveCheckoutSession(target.sessionId);
      if (session.mode !== "payment" || session.payment_status !== "paid") {
        return;
      }
      if (!isLifetimeCheckoutSession(session.line_items)) {
        this.logger.warn(
          JSON.stringify({
            event: "stripe_webhook_ignored_unrecognized_price",
            eventId: event.id,
            type: event.type,
            providerRef: target.paymentIntentId,
          }),
        );
        return;
      }

      const charges = await stripe.listPaymentIntentCharges(target.paymentIntentId);
      const latestCharge = charges[0];
      if (latestCharge) {
        if (latestCharge.refunded) {
          this.logger.log(
            JSON.stringify({
              event: "stripe_webhook_lifetime_skipped_refunded",
              eventId: event.id,
              type: event.type,
              providerRef: target.paymentIntentId,
            }),
          );
          return;
        }
        if (latestCharge.disputed) {
          const disputes = await stripe.listChargeDisputes(latestCharge.id);
          if (disputes.some((d) => d.status === "lost")) {
            this.logger.log(
              JSON.stringify({
                event: "stripe_webhook_lifetime_skipped_dispute_lost",
                eventId: event.id,
                type: event.type,
                providerRef: target.paymentIntentId,
              }),
            );
            return;
          }
        }
      }

      const userId = await this.checkUserFence(
        manager,
        event,
        stringId(session.customer),
        metadataUserId(session.metadata),
      );
      if (!userId) {
        return;
      }

      await manager.query(
        `INSERT INTO "entitlement_grants"
           ("user_id", "source", "plan", "provider_ref", "status", "current_period_end", "ended_reason")
         VALUES ($1, 'stripe', 'lifetime', $2, 'active', NULL, NULL)
         ON CONFLICT ("source", "provider_ref") DO UPDATE SET
           "status" = 'active',
           "current_period_end" = NULL,
           "ended_reason" = NULL,
           "updated_at" = now()
         WHERE "entitlement_grants"."user_id" = EXCLUDED."user_id"
           AND ${NEVER_REACTIVATE_GUARD}`,
        [userId, target.paymentIntentId],
      );
      this.logger.log(
        JSON.stringify({
          event: "stripe_webhook_grant_synced",
          eventId: event.id,
          type: event.type,
          providerRef: target.paymentIntentId,
          plan: "lifetime",
          status: "active",
        }),
      );
      return;
    }

    if (target.kind === "sync_charge_refund") {
      await this.lockProviderRef(manager, target.paymentIntentId);
      const charge = await stripe.retrieveCharge(target.chargeId);
      if (!charge.refunded) {
        return;
      }
      const userId = await this.checkUserFence(
        manager,
        event,
        stringId(charge.customer),
        metadataUserId(charge.metadata),
      );
      if (!userId) {
        return;
      }

      await manager.query(
        `UPDATE "entitlement_grants"
         SET "status" = 'ended', "ended_reason" = 'refunded', "updated_at" = now()
         WHERE "user_id" = $1 AND "source" = 'stripe' AND "provider_ref" = $2 AND "plan" = 'lifetime'`,
        [userId, target.paymentIntentId],
      );
      this.logger.log(
        JSON.stringify({
          event: "stripe_webhook_charge_refunded",
          eventId: event.id,
          type: event.type,
          providerRef: target.paymentIntentId,
        }),
      );
      return;
    }

    if (target.kind === "sync_dispute_closed") {
      await this.applyDisputeClosed(manager, stripe, event, target);
      return;
    }

    const userId = await this.checkUserFence(
      manager,
      event,
      target.stripeCustomerId,
      target.metadataUserId,
    );
    if (!userId) {
      return;
    }

    if (target.kind === "audit_dispute") {
      this.logger.warn(
        JSON.stringify({
          event: "stripe_webhook_dispute_created",
          eventId: event.id,
          type: event.type,
          providerRef: target.disputeId,
          status: target.status,
        }),
      );
      await recordAuditEvent(manager, {
        userId,
        action: "billing.dispute_created",
        actorType: "system",
        metadata: {
          providerEventId: event.id,
          providerRef: target.disputeId,
          status: target.status,
        },
      });
      return;
    }

    if (target.kind === "audit_early_fraud_warning") {
      this.logger.warn(
        JSON.stringify({
          event: "stripe_webhook_early_fraud_warning",
          eventId: event.id,
          type: event.type,
          providerRef: target.warningId,
          reason: target.fraudType,
        }),
      );
      await recordAuditEvent(manager, {
        userId,
        action: "billing.early_fraud_warning_created",
        actorType: "system",
        metadata: {
          providerEventId: event.id,
          providerRef: target.warningId,
          reason: target.fraudType,
        },
      });
    }
  }

  /**
   * A lost chargeback ends the grant the charge paid for, lifetime included; the person's data
   * stays (owner decision, 16 December 2026). A subscription is also cancelled at once in Stripe
   * (no proration, no refund) so it never charges again. Won and other outcomes are logged and
   * audited only. The dispute is re-fetched inside the per-ref lock, so only Stripe's own status
   * decides.
   */
  private async applyDisputeClosed(
    manager: EntityManager,
    stripe: BillingStripeClient,
    event: BillingStripeEvent,
    target: Extract<WebhookTarget, { kind: "sync_dispute_closed" }>,
  ): Promise<void> {
    if (target.grant) {
      await this.lockProviderRef(manager, target.grant.providerRef);
    }
    const dispute = await stripe.retrieveDispute(target.disputeId);
    const userId = await this.checkUserFence(
      manager,
      event,
      target.stripeCustomerId,
      target.metadataUserId,
    );
    if (!userId) {
      return;
    }

    const lostGrant = dispute.status === "lost" ? target.grant : null;
    const grantRef = lostGrant?.providerRef ?? null;
    if (lostGrant) {
      await manager.query(
        `UPDATE "entitlement_grants"
         SET "status" = 'ended', "ended_reason" = 'dispute_lost', "updated_at" = now()
         WHERE "user_id" = $1 AND "source" = 'stripe' AND "provider_ref" = $2`,
        [userId, lostGrant.providerRef],
      );
      if (lostGrant.isSubscription) {
        const sub = await stripe.retrieveSubscription(lostGrant.providerRef);
        if (sub.status !== "canceled") {
          await stripe.cancelSubscription(lostGrant.providerRef);
        }
      }
    }

    this.logger.warn(
      JSON.stringify({
        event: "stripe_webhook_dispute_closed",
        eventId: event.id,
        type: event.type,
        providerRef: dispute.id,
        grantRef,
        status: dispute.status,
      }),
    );
    await recordAuditEvent(manager, {
      userId,
      action: "billing.dispute_closed",
      actorType: "system",
      metadata: {
        providerEventId: event.id,
        providerRef: dispute.id,
        status: dispute.status,
        reason: grantRef ? "dispute_lost" : undefined,
      },
    });
  }
}
