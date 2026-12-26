import type { StripeWebhookResponse } from "@flump/api-contract";
import { BadRequestException, Inject, Injectable, Logger, Optional } from "@nestjs/common";
import { DataSource } from "typeorm";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import { recordAuditEvent } from "../../audit/audit-events";
import { billingUnavailableException, isBillingConfigured } from "../../billing/billing.config";
import { mapStripeSubscriptionStatus } from "../../billing/entitlements";
import { queuePlusEmail } from "../../billing/plus-email-queue";
import { subscriptionProduct } from "../../billing/plus-products";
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

/**
 * Upsert guard: a grant ended by a lost chargeback is never reactivated by a later checkout or
 * `customer.subscription.*` event (owner decision, 16 December 2026).
 */
const NEVER_REACTIVATE_GUARD = `COALESCE("entitlement_grants"."ended_reason", '') <> 'dispute_lost'`;

type WebhookTarget =
  | { kind: "none" }
  | {
      kind: "sync_subscription";
      subscriptionId: string;
      fallbackCustomerId: string | null;
      fallbackUserId: string | null;
      renewedAt?: Date | null;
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
      /** The subscription the disputed charge paid for, or null when it paid for none. */
      subscriptionId: string | null;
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

function cancelledAt(sub: BillingSubscription): Date | null {
  return sub.canceled_at && sub.cancellation_details?.reason === "cancellation_requested"
    ? new Date(sub.canceled_at * 1000)
    : null;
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
 * 6. Queues the emails the UK subscription rules ask for after a cancellation and after a yearly
 *    renewal (`plus_emails`), in the same transaction. `PlusEmailSender` sends them.
 *
 * Handled events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
 * `customer.subscription.created|updated|deleted`, `invoice.paid`, `invoice.payment_failed`,
 * `charge.dispute.created` (log and audit), `charge.dispute.closed` (lost ends the grant and cancels
 * the subscription; otherwise log and audit) and `radar.early_fraud_warning.created` (log and
 * audit). Anything else is recorded and ignored. That includes a one-off payment, since Plus is sold
 * only as a subscription, and `charge.refunded`: a subscription's own events say when Plus ends.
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

    const event = await this.stripe.verifyWebhookEvent(rawBody, signature, webhookSecret);
    if (!event) {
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

  async syncSubscription(subscriptionId: string, stripeCustomerId: string): Promise<void> {
    const stripe = this.stripe;
    if (!stripe) {
      throw billingUnavailableException();
    }
    await this.dataSource.transaction((manager) =>
      this.applyTarget(
        manager,
        stripe,
        { id: "none", type: "checkout.refused" },
        {
          kind: "sync_subscription",
          subscriptionId,
          fallbackCustomerId: stripeCustomerId,
          fallbackUserId: null,
        },
      ),
    );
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
          renewedAt:
            event.type === "invoice.paid" &&
            invoice.billing_reason === "subscription_cycle" &&
            invoice.period_end
              ? new Date(invoice.period_end * 1000)
              : null,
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
          subscriptionId: paymentIntentId
            ? await this.subscriptionForPaymentIntent(stripe, paymentIntentId)
            : null,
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
   * A subscription charge's payment intent belongs to an invoice of that subscription. Null for a
   * payment that belongs to no subscription, which paid for no Plus grant.
   */
  private async subscriptionForPaymentIntent(
    stripe: BillingStripeClient,
    paymentIntentId: string,
  ): Promise<string | null> {
    const invoiceId = await stripe.findPaymentIntentInvoiceId(paymentIntentId);
    return invoiceId ? invoiceSubscriptionId(await stripe.retrieveInvoice(invoiceId)) : null;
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
      const product = subscriptionProduct(sub);
      if (!product) {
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
      const { plan, people } = product;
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
           ("user_id", "source", "plan", "provider_ref", "status", "current_period_end", "ended_reason", "people")
         -- A move up to two people counts once it is paid for, not while the payment is late, also
         -- when this is the first event to arrive for the subscription.
         VALUES ($1, 'stripe', $2, $3, $4, $5, $6, CASE WHEN $8 THEN 1 ELSE $7::smallint END)
         ON CONFLICT ("source", "provider_ref") DO UPDATE SET
           "plan" = EXCLUDED."plan",
           "people" = CASE WHEN $8 THEN LEAST("entitlement_grants"."people", $7::smallint)
                           ELSE EXCLUDED."people" END,
           "status" = EXCLUDED."status",
           "current_period_end" = EXCLUDED."current_period_end",
           "ended_reason" = EXCLUDED."ended_reason",
           "updated_at" = now()
         WHERE "entitlement_grants"."user_id" = EXCLUDED."user_id"
           AND ${NEVER_REACTIVATE_GUARD}`,
        [userId, plan, sub.id, status, periodEnd, endedReason, people, sub.status === "past_due"],
      );
      const cancelled = cancelledAt(sub);
      if (cancelled) {
        await queuePlusEmail(manager, sub.id, "cancelled", cancelled);
      }
      if (target.renewedAt && plan === "annual") {
        await queuePlusEmail(manager, sub.id, "renewed", target.renewedAt);
      }
      this.logger.log(
        JSON.stringify({
          event: "stripe_webhook_grant_synced",
          eventId: event.id,
          type: event.type,
          providerRef: sub.id,
          plan,
          people,
          status,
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
   * A lost chargeback ends the grant the charge paid for; the person's data stays (owner decision,
   * 16 December 2026). The subscription is also cancelled at once in Stripe (no proration, no
   * refund) so it never charges again. Won and other outcomes are logged and
   * audited only. The dispute is re-fetched inside the per-ref lock, so only Stripe's own status
   * decides.
   */
  private async applyDisputeClosed(
    manager: EntityManager,
    stripe: BillingStripeClient,
    event: BillingStripeEvent,
    target: Extract<WebhookTarget, { kind: "sync_dispute_closed" }>,
  ): Promise<void> {
    if (target.subscriptionId) {
      await this.lockProviderRef(manager, target.subscriptionId);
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

    const grantRef = dispute.status === "lost" ? target.subscriptionId : null;
    if (grantRef) {
      await manager.query(
        `UPDATE "entitlement_grants"
         SET "status" = 'ended', "ended_reason" = 'dispute_lost', "updated_at" = now()
         WHERE "user_id" = $1 AND "source" = 'stripe' AND "provider_ref" = $2`,
        [userId, grantRef],
      );
      const sub = await stripe.retrieveSubscription(grantRef);
      if (sub.status !== "canceled") {
        await stripe.cancelSubscription(grantRef);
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
