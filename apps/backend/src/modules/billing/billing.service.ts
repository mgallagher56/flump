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
import { BILLING_STRIPE_CLIENT } from "../../billing/stripe.client";
import type { BillingStripeClient, BillingTxDb } from "../../billing/stripe.client";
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
      successUrl: `${origin}/plus/return?session_id={CHECKOUT_SESSION_ID}`,
      cancelUrl: `${origin}/plus`,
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
      returnUrl: `${origin}/settings`,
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
    const savedId = await this.dataSource.transaction(async (manager) => {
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
      return rows[0]?.stripe_customer_id ?? created.id;
    });

    if (savedId !== created.id) {
      // Another concurrent request won the insert; remove the unused duplicate customer best-effort.
      await stripe.deleteCustomer(created.id).catch(() => undefined);
    }
    return savedId;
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
