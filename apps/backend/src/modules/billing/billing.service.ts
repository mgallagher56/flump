import type {
  BillingPlan,
  BillingSessionUrlResponse,
  EntitlementsResponse,
} from "@flump/api-contract";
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
import { StripeCleanup } from "../../billing/stripe-cleanup";
import { BILLING_STRIPE_CLIENT } from "../../billing/stripe.client";
import type { BillingQueryDb, BillingStripeClient, BillingTxDb } from "../../billing/stripe.client";
import { safeErrorSummary } from "../../common/log-safe";
import { parseRows } from "../../common/parse-rows";

const PRICE_CACHE_TTL_MS = 5 * 60 * 1000;

const LOOKUP_KEYS: Readonly<Record<BillingPlan, string>> = {
  monthly: "flump_plus_monthly",
  annual: "flump_plus_annual",
  lifetime: "flump_plus_lifetime",
};

const CustomerRow = z.object({ stripe_customer_id: z.string() });

@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);
  private readonly priceCache = new Map<string, { priceId: string; expiresAt: number }>();

  constructor(
    @Inject(DataSource) private readonly dataSource: BillingTxDb,
    @Inject(PlanService) private readonly planService: Pick<PlanService, "getEntitlement">,
    @Optional()
    @Inject(BILLING_STRIPE_CLIENT)
    private readonly stripe: BillingStripeClient | null = null,
    @Optional()
    @Inject(StripeCleanup)
    private readonly stripeCleanup: Pick<StripeCleanup, "kick"> | null = null,
  ) {}

  clearPriceCache(): void {
    this.priceCache.clear();
  }

  /** Truthful Plus entitlement status for the signed-in caller. */
  async getEntitlements(userId: string): Promise<EntitlementsResponse> {
    return this.planService.getEntitlement(userId);
  }

  /** Creates a Stripe Checkout Session for Flump Plus (monthly, annual, or lifetime). */
  async createCheckoutSession(
    userId: string,
    plan: BillingPlan,
  ): Promise<BillingSessionUrlResponse> {
    const stripe = this.requireStripe();
    const origin = resolveBillingWebOrigin(process.env);
    if (!origin) {
      throw billingUnavailableException();
    }

    const current = await this.planService.getEntitlement(userId);
    if (current.plus) {
      throw new ConflictException({
        code: "already_plus",
        message: "You already have Flump Plus.",
      });
    }

    const customerId = await this.findOrCreateCustomer(stripe, userId);
    const priceId = await this.resolvePriceId(stripe, LOOKUP_KEYS[plan]);
    const session = await stripe.createCheckoutSession({
      mode: plan === "lifetime" ? "payment" : "subscription",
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

  /** Creates a Stripe Billing Portal session using the configured Flump portal configuration. */
  async createPortalSession(userId: string): Promise<BillingSessionUrlResponse> {
    const stripe = this.requireStripe();
    const portalConfigId = process.env.STRIPE_PORTAL_CONFIG_ID?.trim();
    const origin = resolveBillingWebOrigin(process.env);
    if (!portalConfigId || !origin) {
      throw billingUnavailableException();
    }

    const customerId = await this.findCustomerId(userId);
    if (!customerId) {
      throw new NotFoundException({
        code: "no_billing_customer",
        message: "No billing account was found.",
      });
    }

    const session = await stripe.createPortalSession({
      customerId,
      configurationId: portalConfigId,
      returnUrl: `${origin}/app/settings`,
    });
    return { url: session.url };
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
