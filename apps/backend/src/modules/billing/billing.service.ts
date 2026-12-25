import type {
  BillingPlan,
  BillingSessionUrlResponse,
  EntitlementsResponse,
  PlanPeople,
} from "@flump/api-contract";
import { PRODUCT } from "@flump/product";
import {
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { DataSource } from "typeorm";
import { z } from "zod";
import {
  billingUnavailableException,
  isBillingConfigured,
  resolveBillingWebOrigin,
} from "../../billing/billing.config";
import { PlanService } from "../../billing/plan.service";
import {
  plansForTwoFrom,
  plusLookupKey,
  plusProduct,
  SINGLE_STRIPE_PLAN_SQL,
} from "../../billing/plus-products";
import { StripeCleanup } from "../../billing/stripe-cleanup";
import { BILLING_STRIPE_CLIENT } from "../../billing/stripe.client";
import type { BillingQueryDb, BillingStripeClient, BillingTxDb } from "../../billing/stripe.client";
import { safeErrorSummary } from "../../common/log-safe";
import { parseRows } from "../../common/parse-rows";
import { featureDisabledException } from "../../features/feature-gate.interceptor";
import { StripeWebhookService } from "./stripe-webhook.service";

const PRICE_CACHE_TTL_MS = 5 * 60 * 1000;

const CustomerRow = z.object({ stripe_customer_id: z.string() });
const GrantRefRow = z.object({ provider_ref: z.string() });
const FoundRow = z.object({ found: z.boolean() });

/** 409: there is no single plan paid through Stripe to move to the plan for two. */
const planChangeUnavailable = () =>
  new ConflictException({
    code: "plan_change_unavailable",
    message: "There is no plan paid on the website to change.",
  });

@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);
  private readonly priceCache = new Map<string, { priceId: string; expiresAt: number }>();

  constructor(
    @Inject(DataSource) private readonly dataSource: BillingTxDb,
    @Inject(PlanService) private readonly planService: Pick<
      PlanService,
      "getEntitlement" | "isForTwoOpenFor"
    >,
    @Optional()
    @Inject(BILLING_STRIPE_CLIENT)
    private readonly stripe: BillingStripeClient | null = null,
    @Optional()
    @Inject(StripeCleanup)
    private readonly stripeCleanup: Pick<StripeCleanup, "kick"> | null = null,
    @Optional()
    @Inject(StripeWebhookService)
    private readonly grants: Pick<StripeWebhookService, "syncSubscription"> | null = null,
  ) {}

  clearPriceCache(): void {
    this.priceCache.clear();
  }

  /** Truthful Plus entitlement status for the signed-in caller. */
  async getEntitlements(userId: string): Promise<EntitlementsResponse> {
    return this.planService.getEntitlement(userId);
  }

  /**
   * Creates a Stripe Checkout Session for Flump Plus, monthly or annual, for one person or two. The
   * second person on somebody else's plan may buy their own: they lose the other when they leave it
   * or it ends.
   */
  async createCheckoutSession(
    userId: string,
    plan: BillingPlan,
    people: PlanPeople = 1,
  ): Promise<BillingSessionUrlResponse> {
    if (people === 2 && !(await this.planService.isForTwoOpenFor(userId))) {
      throw featureDisabledException();
    }
    const stripe = this.requireStripe();
    const origin = resolveBillingWebOrigin(process.env);
    if (!origin) {
      throw billingUnavailableException();
    }

    await this.refuseIfPlus(userId);

    const customerId = await this.findOrCreateCustomer(stripe, userId);
    await stripe.expireOpenCheckoutSessions(customerId);
    const paid = await stripe.listCustomerSubscriptions(customerId);
    let isPaying = false;
    for (const { id, status, isEnding } of paid) {
      const isLive = status === "active" || status === "trialing";
      if (isLive || status === "past_due") {
        const isSynced = await this.syncGrant(id, customerId);
        await this.refuseIfPlus(userId);
        isPaying ||= isLive && !(isEnding && isSynced);
      }
    }
    if (isPaying) {
      throw new ConflictException({
        code: "plus_confirming",
        message: "Your payment is still being confirmed.",
      });
    }
    const priceId = await this.resolvePriceId(stripe, plusLookupKey(plan, people));
    const session = await stripe.createCheckoutSession({
      customerId,
      priceId,
      userId,
      plan,
      successUrl: `${origin}/app/plus/return?session_id={CHECKOUT_SESSION_ID}`,
      cancelUrl: `${origin}/app/plus`,
    });
    if (!session.url) {
      throw billingUnavailableException();
    }
    return { url: session.url };
  }

  private async refuseIfPlus(userId: string): Promise<void> {
    const current = await this.planService.getEntitlement(userId);
    if (current.plus && !current.shared) {
      throw new ConflictException({
        code: "already_plus",
        message: `You already have ${PRODUCT.paidPlan.name}.`,
      });
    }
  }

  private async syncGrant(subscriptionId: string, customerId: string): Promise<boolean> {
    try {
      if (!this.grants) {
        return false;
      }
      await this.grants.syncSubscription(subscriptionId, customerId);
      return true;
    } catch (error) {
      this.logger.warn(
        JSON.stringify({ event: "stripe_checkout_sync_failed", error: safeErrorSummary(error) }),
      );
      return false;
    }
  }

  /** Creates a Stripe Billing Portal session using the Flump portal configuration for the caller. */
  async createPortalSession(userId: string): Promise<BillingSessionUrlResponse> {
    const stripe = this.requireStripe();
    const customerId = await this.findCustomerId(userId);
    if (!customerId) {
      throw new NotFoundException({
        code: "no_billing_customer",
        message: "No billing account was found.",
      });
    }
    // Stripe's page offers the plan for two only to somebody Flump offers it to or who pays for it.
    const forTwo =
      (await this.planService.isForTwoOpenFor(userId)) || (await this.paysForTwo(userId));
    const session = await stripe.createPortalSession({
      customerId,
      ...this.portalSettings(forTwo),
    });
    return { url: session.url };
  }

  /**
   * Stripe's page to confirm moving the caller's single plan to the plan for two, with what is due.
   * Changes nothing itself: the subscription's own webhook says when it has changed.
   */
  async createChangeToTwoSession(
    userId: string,
    plan: BillingPlan,
  ): Promise<BillingSessionUrlResponse> {
    const stripe = this.requireStripe();
    // The ordinary portal configuration does not offer these prices, so there is no falling back.
    if (!process.env.STRIPE_PORTAL_FOR_TWO_CONFIG_ID?.trim()) {
      throw billingUnavailableException();
    }
    const customerId = await this.findCustomerId(userId);
    const grants = parseRows(
      "billing.change-to-two-grant",
      GrantRefRow,
      await this.dataSource.query(SINGLE_STRIPE_PLAN_SQL, [userId]),
    );
    const subscriptionId = grants[0]?.provider_ref;
    if (!customerId || !subscriptionId) {
      throw planChangeUnavailable();
    }
    const subscription = await stripe.retrieveSubscription(subscriptionId);
    const item = subscription.items?.data?.find(
      (i) => plusProduct(i.price?.lookup_key)?.people === 1,
    );
    const itemId = item?.id;
    const current = plusProduct(item?.price?.lookup_key)?.plan;
    if (!itemId || !current || !plansForTwoFrom(current).includes(plan)) {
      throw planChangeUnavailable();
    }
    const session = await stripe.createPlanChangeSession({
      customerId,
      ...this.portalSettings(true),
      subscriptionId,
      itemId,
      priceId: await this.resolvePriceId(stripe, plusLookupKey(plan, 2)),
    });
    return { url: session.url };
  }

  /** The portal configuration (the one with the plan for two when `forTwo`) and the way back. */
  private portalSettings(forTwo: boolean): { configurationId: string; returnUrl: string } {
    const configurationId = (
      (forTwo ? process.env.STRIPE_PORTAL_FOR_TWO_CONFIG_ID?.trim() : "") ||
      process.env.STRIPE_PORTAL_CONFIG_ID
    )?.trim();
    const origin = resolveBillingWebOrigin(process.env);
    if (!configurationId || !origin) {
      throw billingUnavailableException();
    }
    return { configurationId, returnUrl: `${origin}/app/settings?tab=plan` };
  }

  private async paysForTwo(userId: string): Promise<boolean> {
    const rows = parseRows(
      "billing.pays-for-two",
      FoundRow,
      await this.dataSource.query(
        `SELECT EXISTS (
           SELECT 1 FROM "entitlement_grants"
           WHERE "user_id" = $1 AND "source" = 'stripe' AND "status" = 'active' AND "people" = 2
         ) AS "found"`,
        [userId],
      ),
    );
    return rows[0]?.found === true;
  }

  private requireStripe(): BillingStripeClient {
    if (!this.stripe || !isBillingConfigured(process.env)) {
      throw billingUnavailableException();
    }
    return this.stripe;
  }

  private async findCustomerId(userId: string): Promise<string | null> {
    const rows = parseRows(
      "billing.customer-read",
      CustomerRow,
      await this.dataSource.query(
        `SELECT "stripe_customer_id" FROM "billing_customers" WHERE "user_id" = $1`,
        [userId],
      ),
    );
    return rows[0]?.stripe_customer_id ?? null;
  }

  private async findOrCreateCustomer(stripe: BillingStripeClient, userId: string): Promise<string> {
    const existing = await this.findCustomerId(userId);
    if (existing) {
      return existing;
    }

    const created = await stripe.createCustomer(userId);
    let savedId: string;
    try {
      savedId = await this.dataSource.transaction(async (manager) => {
        await manager.query(
          `INSERT INTO "billing_customers" ("user_id", "stripe_customer_id")
           VALUES ($1, $2)
           ON CONFLICT ("user_id") DO NOTHING`,
          [userId, created.id],
        );
        const rows = parseRows(
          "billing.customer-confirm",
          CustomerRow,
          await manager.query(
            `SELECT "stripe_customer_id" FROM "billing_customers" WHERE "user_id" = $1`,
            [userId],
          ),
        );
        const winnerId = rows[0]?.stripe_customer_id ?? created.id;
        if (winnerId !== created.id) {
          // Another concurrent request won the insert; queue the duplicate for outbox deletion.
          await this.enqueueCustomerDeletion(manager, created.id);
        }
        return winnerId;
      });
    } catch (error) {
      // If the fenced insert failed (e.g. erasure fence 410 or DB error), enqueue the orphan
      // outside any transaction so UserDataWriteFence does not reject the cleanup insert.
      try {
        await this.enqueueCustomerDeletion(this.dataSource, created.id);
        this.stripeCleanup?.kick();
      } catch (outboxError) {
        this.logger.warn(
          `failed to enqueue orphan stripe customer in outbox: ${safeErrorSummary(outboxError)}`,
        );
      }
      throw error;
    }

    if (savedId !== created.id) {
      this.stripeCleanup?.kick();
    }
    return savedId;
  }

  private async enqueueCustomerDeletion(
    db: BillingQueryDb,
    stripeCustomerId: string,
  ): Promise<void> {
    await db.query(
      `INSERT INTO "stripe_customer_deletions" ("stripe_customer_id", "due_at")
       VALUES ($1, now())
       ON CONFLICT ("stripe_customer_id") DO UPDATE
         SET "due_at" = LEAST("stripe_customer_deletions"."due_at", EXCLUDED."due_at")`,
      [stripeCustomerId],
    );
  }

  private async resolvePriceId(stripe: BillingStripeClient, lookupKey: string): Promise<string> {
    const now = Date.now();
    const cached = this.priceCache.get(lookupKey);
    if (cached && cached.expiresAt > now) {
      return cached.priceId;
    }
    const price = await stripe.findPriceByLookupKey(lookupKey);
    if (!price) {
      this.logger.error(`Stripe price lookup failed for lookup_key=${lookupKey}`);
      throw billingUnavailableException();
    }
    this.priceCache.set(lookupKey, { priceId: price.id, expiresAt: now + PRICE_CACHE_TTL_MS });
    return price.id;
  }
}
