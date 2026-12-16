import type { EntitlementPlan, StripeWebhookResponse } from "@flump/api-contract";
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

type WebhookEffect =
  | { kind: "none" }
  | {
      kind: "upsert_subscription";
      stripeCustomerId: string | null;
      metadataUserId: string | null;
      subscription: BillingSubscription;
    }
  | {
      kind: "grant_lifetime";
      stripeCustomerId: string | null;
      metadataUserId: string | null;
      paymentIntentId: string;
    }
  | {
      kind: "refund_lifetime";
      stripeCustomerId: string | null;
      metadataUserId: string | null;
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

function planFromSubscription(sub: BillingSubscription): EntitlementPlan {
  const firstItem = sub.items?.data?.[0];
  const price = firstItem?.price;
  if (price?.lookup_key === "flump_plus_annual") {
    return "annual";
  }
  if (price?.lookup_key === "flump_plus_monthly") {
    return "monthly";
  }
  if (sub.metadata?.plan === "annual") {
    return "annual";
  }
  if (sub.metadata?.plan === "monthly") {
    return "monthly";
  }
  if (price?.recurring?.interval === "year") {
    return "annual";
  }
  return "monthly";
}

/**
 * Handles signed Stripe webhook events idempotently:
 * 1. Verifies `Stripe-Signature` on the raw request body first.
 * 2. Re-fetches authoritative objects from Stripe outside any DB transaction.
 * 3. Records `billing_events.event_id` in the same transaction as the state change so failures roll
 *    back for retry and duplicate deliveries answer 200 without re-applying.
 * 4. Checks `isErasedIn` under `lockUserDataShared` so a deleted user's customer never writes rows.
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

    const effect = await this.resolveAuthoritativeEffect(this.stripe, event);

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
      await this.applyEffect(manager, event, effect);
    });

    return { received: true };
  }

  private async resolveAuthoritativeEffect(
    stripe: BillingStripeClient,
    event: BillingStripeEvent,
  ): Promise<WebhookEffect> {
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
          const sub = await stripe.retrieveSubscription(subId);
          return {
            kind: "upsert_subscription",
            stripeCustomerId: stringId(sub.customer) ?? stringId(session.customer),
            metadataUserId: metadataUserId(sub.metadata) ?? metadataUserId(session.metadata),
            subscription: sub,
          };
        }
        if (session.mode === "payment" && session.payment_status === "paid") {
          const paymentIntentId = stringId(session.payment_intent);
          if (!paymentIntentId) {
            return { kind: "none" };
          }
          return {
            kind: "grant_lifetime",
            stripeCustomerId: stringId(session.customer),
            metadataUserId: metadataUserId(session.metadata),
            paymentIntentId,
          };
        }
        return { kind: "none" };
      }

      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        const sub = await stripe.retrieveSubscription(objectId);
        return {
          kind: "upsert_subscription",
          stripeCustomerId: stringId(sub.customer),
          metadataUserId: metadataUserId(sub.metadata),
          subscription: sub,
        };
      }

      case "invoice.paid":
      case "invoice.payment_failed": {
        const invoice = await stripe.retrieveInvoice(objectId);
        const subId = invoiceSubscriptionId(invoice);
        if (!subId) {
          return { kind: "none" };
        }
        const sub = await stripe.retrieveSubscription(subId);
        return {
          kind: "upsert_subscription",
          stripeCustomerId: stringId(sub.customer) ?? stringId(invoice.customer),
          metadataUserId: metadataUserId(sub.metadata) ?? metadataUserId(invoice.metadata),
          subscription: sub,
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
          kind: "refund_lifetime",
          stripeCustomerId: stringId(charge.customer),
          metadataUserId: metadataUserId(charge.metadata),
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
    if (typeof chargeRef === "object" && chargeRef !== null) {
      return {
        stripeCustomerId: stringId(chargeRef.customer),
        metadataUserId: metadataUserId(chargeRef.metadata),
      };
    }
    if (typeof chargeRef === "string" && chargeRef.length > 0) {
      const charge = await stripe.retrieveCharge(chargeRef);
      return {
        stripeCustomerId: stringId(charge.customer),
        metadataUserId: metadataUserId(charge.metadata),
      };
    }
    return { stripeCustomerId: null, metadataUserId: null };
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

  private async applyEffect(
    manager: EntityManager,
    event: BillingStripeEvent,
    effect: WebhookEffect,
  ): Promise<void> {
    if (effect.kind === "none") {
      return;
    }

    const userId = await this.resolveUserId(
      manager,
      effect.stripeCustomerId,
      effect.metadataUserId,
    );
    if (!userId) {
      this.logger.warn(
        JSON.stringify({
          event: "stripe_webhook_unmatched",
          eventId: event.id,
          type: event.type,
        }),
      );
      return;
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
      return;
    }

    if (effect.kind === "upsert_subscription") {
      const sub = effect.subscription;
      const plan = planFromSubscription(sub);
      const { status, endedReason } = mapStripeSubscriptionStatus(sub.status);
      const periodEnd = subscriptionPeriodEnd(sub);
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
         WHERE "entitlement_grants"."user_id" = EXCLUDED."user_id"`,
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

    if (effect.kind === "grant_lifetime") {
      await manager.query(
        `INSERT INTO "entitlement_grants"
           ("user_id", "source", "plan", "provider_ref", "status", "current_period_end", "ended_reason")
         VALUES ($1, 'stripe', 'lifetime', $2, 'active', NULL, NULL)
         ON CONFLICT ("source", "provider_ref") DO UPDATE SET
           "status" = 'active',
           "current_period_end" = NULL,
           "ended_reason" = NULL,
           "updated_at" = now()
         WHERE "entitlement_grants"."user_id" = EXCLUDED."user_id"`,
        [userId, effect.paymentIntentId],
      );
      this.logger.log(
        JSON.stringify({
          event: "stripe_webhook_grant_synced",
          eventId: event.id,
          type: event.type,
          providerRef: effect.paymentIntentId,
          plan: "lifetime",
          status: "active",
        }),
      );
      return;
    }

    if (effect.kind === "refund_lifetime") {
      await manager.query(
        `UPDATE "entitlement_grants"
         SET "status" = 'ended', "ended_reason" = 'refunded', "updated_at" = now()
         WHERE "user_id" = $1 AND "source" = 'stripe' AND "provider_ref" = $2 AND "plan" = 'lifetime'`,
        [userId, effect.paymentIntentId],
      );
      this.logger.log(
        JSON.stringify({
          event: "stripe_webhook_charge_refunded",
          eventId: event.id,
          type: event.type,
          providerRef: effect.paymentIntentId,
        }),
      );
      return;
    }

    if (effect.kind === "audit_dispute") {
      this.logger.warn(
        JSON.stringify({
          event: "stripe_webhook_dispute_created",
          eventId: event.id,
          type: event.type,
          providerRef: effect.disputeId,
          status: effect.status,
        }),
      );
      await recordAuditEvent(manager, {
        userId,
        action: "billing.dispute_created",
        actorType: "system",
        metadata: {
          providerEventId: event.id,
          providerRef: effect.disputeId,
          status: effect.status,
        },
      });
      return;
    }

    this.logger.warn(
      JSON.stringify({
        event: "stripe_webhook_early_fraud_warning",
        eventId: event.id,
        type: event.type,
        providerRef: effect.warningId,
        reason: effect.fraudType,
      }),
    );
    await recordAuditEvent(manager, {
      userId,
      action: "billing.early_fraud_warning_created",
      actorType: "system",
      metadata: {
        providerEventId: event.id,
        providerRef: effect.warningId,
        reason: effect.fraudType,
      },
    });
  }
}
