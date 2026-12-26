import type { BillingPlan } from "@flump/api-contract";
import Stripe from "stripe";

export const BILLING_STRIPE_CLIENT = Symbol("BILLING_STRIPE_CLIENT");
const STRIPE_API_VERSION = "2026-11-18.endive" as const;

type BillingQueryResult = ReadonlyArray<object> | [ReadonlyArray<object>, number];

export interface BillingQueryDb {
  query(sql: string, parameters?: Array<unknown>): Promise<BillingQueryResult>;
}

export interface BillingTxDb extends BillingQueryDb {
  transaction<T>(work: (manager: BillingQueryDb) => Promise<T>): Promise<T>;
}

export interface BillingStripeEvent {
  id: string;
  type: string;
  data?: { object?: { id?: unknown } | object };
}

interface BillingCheckoutSession {
  id: string;
  mode: string | null;
  customer: string | { id: string } | null;
  subscription: string | { id: string } | null;
  client_reference_id: string | null;
  metadata?: Partial<Record<string, string>> | null;
}

export interface BillingSubscription {
  id: string;
  customer: string | { id: string };
  status: string;
  canceled_at?: number | null;
  cancel_at?: number | null;
  ended_at?: number | null;
  cancellation_details?: { reason?: string | null } | null;
  metadata?: Partial<Record<string, string>> | null;
  items?: {
    data?: Array<{
      id?: string;
      current_period_end?: number;
      price?: {
        lookup_key?: string | null;
        recurring?: { interval?: string } | null;
      } | null;
    }>;
  };
}

interface BillingInvoice {
  id: string;
  customer: string | { id: string } | null;
  billing_reason?: string | null;
  period_end?: number;
  metadata?: Partial<Record<string, string>> | null;
  parent?: {
    subscription_details?: {
      subscription?: string | { id: string } | null;
    } | null;
  } | null;
}

export interface BillingCharge {
  id: string;
  customer: string | { id: string } | null;
  payment_intent: string | { id: string } | null;
  metadata?: Partial<Record<string, string>> | null;
}

interface BillingDispute {
  id: string;
  charge: string | BillingCharge;
  status: string;
  metadata?: Partial<Record<string, string>> | null;
}

interface BillingEarlyFraudWarning {
  id: string;
  charge: string | BillingCharge;
  fraud_type: string;
}

export interface BillingCheckoutSessionInput {
  customerId: string;
  priceId: string;
  userId: string;
  plan: BillingPlan;
  successUrl: string;
  cancelUrl: string;
}

export interface BillingPortalSessionInput {
  customerId: string;
  configurationId: string;
  returnUrl: string;
}

/** Stripe's own page to confirm one subscription item moving to another price. */
export interface BillingPlanChangeSessionInput extends BillingPortalSessionInput {
  subscriptionId: string;
  itemId: string;
  priceId: string;
}

interface ListedSubscription {
  id: string;
  status: string;
  isEnding: boolean;
}

export interface BillingRenewal {
  renewsAt: Date;
  startedAt: Date;
  billingAnchor: Date;
  lookupKey: string | null;
  amountDue: number;
  laterPrice: number;
  previous: { amount: number; paidAt: Date } | null;
}

export interface BillingStripeClient {
  createCustomer(userId: string): Promise<{ id: string }>;
  findPriceByLookupKey(lookupKey: string): Promise<{ id: string } | null>;
  createCheckoutSession(
    input: BillingCheckoutSessionInput,
  ): Promise<{ id: string; url: string | null }>;
  createPortalSession(input: BillingPortalSessionInput): Promise<{ url: string }>;
  createPlanChangeSession(input: BillingPlanChangeSessionInput): Promise<{ url: string }>;
  /** The event Stripe signed, or null when the signature is not Stripe's or is too old. */
  verifyWebhookEvent(
    rawBody: Buffer,
    signature: string,
    webhookSecret: string,
  ): Promise<BillingStripeEvent | null>;
  retrieveCheckoutSession(sessionId: string): Promise<BillingCheckoutSession>;
  retrieveSubscription(subscriptionId: string): Promise<BillingSubscription>;
  findRenewal(subscriptionId: string): Promise<BillingRenewal | null>;
  retrieveInvoice(invoiceId: string): Promise<BillingInvoice>;
  retrieveCharge(chargeId: string): Promise<BillingCharge>;
  retrieveDispute(disputeId: string): Promise<BillingDispute>;
  findPaymentIntentInvoiceId(paymentIntentId: string): Promise<string | null>;
  retrieveEarlyFraudWarning(warningId: string): Promise<BillingEarlyFraudWarning>;
  listCustomerSubscriptions(customerId: string): Promise<Array<ListedSubscription>>;
  expireOpenCheckoutSessions(customerId: string): Promise<void>;
  cancelSubscription(subscriptionId: string): Promise<void>;
  deleteCustomer(customerId: string): Promise<void>;
}

const isStripeMissingError = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  (("statusCode" in error && error.statusCode === 404) ||
    ("code" in error && error.code === "resource_missing"));

/** Extracts the latest `current_period_end` across items on a Stripe 23.x Subscription. */
export function subscriptionPeriodEnd(sub: BillingSubscription): Date | null {
  const ends = sub.items?.data
    ?.map((item) => item.current_period_end)
    .filter((n): n is number => typeof n === "number" && Number.isFinite(n));
  if (!ends || ends.length === 0) {
    return null;
  }
  return new Date(Math.max(...ends) * 1000);
}

/** Extracts the subscription id from a Stripe 23.x Invoice (`parent.subscription_details`). */
export function invoiceSubscriptionId(invoice: BillingInvoice): string | null {
  const sub = invoice.parent?.subscription_details?.subscription;
  if (!sub) {
    return null;
  }
  return typeof sub === "string" ? sub : sub.id;
}

/** Live Stripe SDK wrapper constructed once when all three billing env variables are set. */
export class StripeSdkClient implements BillingStripeClient {
  private readonly sdk: Stripe;

  constructor(secretKey: string, options: Pick<Stripe.StripeConfig, "httpClient"> = {}) {
    this.sdk = new Stripe(secretKey, { ...options, apiVersion: STRIPE_API_VERSION });
  }

  async createCustomer(userId: string): Promise<{ id: string }> {
    const customer = await this.sdk.customers.create({
      metadata: { user_id: userId },
    });
    return { id: customer.id };
  }

  async findPriceByLookupKey(lookupKey: string): Promise<{ id: string } | null> {
    const prices = await this.sdk.prices.list({
      lookup_keys: [lookupKey],
      active: true,
      limit: 1,
    });
    const price = prices.data[0];
    return price ? { id: price.id } : null;
  }

  async createCheckoutSession(
    input: BillingCheckoutSessionInput,
  ): Promise<{ id: string; url: string | null }> {
    const metadata = { user_id: input.userId, plan: input.plan };
    const session = await this.sdk.checkout.sessions.create({
      mode: "subscription",
      customer: input.customerId,
      client_reference_id: input.userId,
      line_items: [{ price: input.priceId, quantity: 1 }],
      metadata,
      subscription_data: { metadata },
      success_url: input.successUrl,
      cancel_url: input.cancelUrl,
      automatic_tax: { enabled: false },
    });
    return { id: session.id, url: session.url };
  }

  async expireOpenCheckoutSessions(customerId: string): Promise<void> {
    const open = await this.sdk.checkout.sessions.list({
      customer: customerId,
      status: "open",
      limit: 100,
    });
    for (const session of open.data) {
      await this.sdk.checkout.sessions.expire(session.id);
    }
  }

  async createPortalSession(input: BillingPortalSessionInput): Promise<{ url: string }> {
    const session = await this.sdk.billingPortal.sessions.create({
      customer: input.customerId,
      configuration: input.configurationId,
      return_url: input.returnUrl,
    });
    return { url: session.url };
  }

  async createPlanChangeSession(input: BillingPlanChangeSessionInput): Promise<{ url: string }> {
    const session = await this.sdk.billingPortal.sessions.create({
      customer: input.customerId,
      configuration: input.configurationId,
      return_url: input.returnUrl,
      flow_data: {
        type: "subscription_update_confirm",
        subscription_update_confirm: {
          subscription: input.subscriptionId,
          items: [{ id: input.itemId, price: input.priceId, quantity: 1 }],
        },
        after_completion: { type: "redirect", redirect: { return_url: input.returnUrl } },
      },
    });
    return { url: session.url };
  }

  /**
   * Must stay asynchronous: the deployed backend runs on Bun, where Stripe's library can only check
   * a signature with `constructEventAsync` and its synchronous twin always throws. Only a bad
   * signature answers null. Any other fault is thrown, so it cannot pass for a bad signature.
   */
  async verifyWebhookEvent(
    rawBody: Buffer,
    signature: string,
    webhookSecret: string,
  ): Promise<Stripe.Event | null> {
    // Stripe's library throws a plain TypeError on a part with no value, such as `t=1,v1`.
    if (!signature.split(",").every((part) => /^[^=]+=./.test(part))) {
      return null;
    }
    try {
      return await this.sdk.webhooks.constructEventAsync(rawBody, signature, webhookSecret);
    } catch (error) {
      if (error instanceof Stripe.errors.StripeSignatureVerificationError) {
        return null;
      }
      throw error;
    }
  }

  async retrieveCheckoutSession(sessionId: string): Promise<Stripe.Checkout.Session> {
    return this.sdk.checkout.sessions.retrieve(sessionId);
  }

  async retrieveSubscription(subscriptionId: string): Promise<Stripe.Subscription> {
    return this.sdk.subscriptions.retrieve(subscriptionId, {
      expand: ["items.data.price"],
    });
  }

  async findRenewal(subscriptionId: string): Promise<BillingRenewal | null> {
    const sub = await this.retrieveSubscription(subscriptionId);
    const renewsAt = subscriptionPeriodEnd(sub);
    if (
      !renewsAt ||
      sub.status !== "active" ||
      sub.cancel_at_period_end ||
      (sub.cancel_at !== null && sub.cancel_at * 1000 <= renewsAt.getTime())
    ) {
      return null;
    }
    const schedule = typeof sub.schedule === "string" ? sub.schedule : sub.schedule?.id;
    const [preview, invoices] = await Promise.all([
      this.sdk.invoices.createPreview(schedule ? { schedule } : { subscription: sub.id }),
      this.sdk.invoices.list({ subscription: sub.id, status: "paid", limit: 12 }),
    ]);
    const line = preview.lines.data.find(
      ({ parent }) =>
        parent?.type === "subscription_item_details" &&
        !parent.subscription_item_details?.proration,
    );
    const priceRef = line?.pricing?.price_details?.price;
    if (!priceRef) {
      throw new Error(`Stripe subscription ${sub.id} has no price on its next invoice`);
    }
    const price =
      typeof priceRef === "string" ? await this.sdk.prices.retrieve(priceRef) : priceRef;
    if (price.unit_amount === null) {
      throw new Error(`Stripe price ${price.id} has no amount`);
    }
    const last = invoices.data.find((invoice) => invoice.billing_reason === "subscription_cycle");
    return {
      renewsAt,
      startedAt: new Date(sub.start_date * 1000),
      billingAnchor: new Date(sub.billing_cycle_anchor * 1000),
      lookupKey: price.lookup_key,
      amountDue: preview.amount_due,
      laterPrice: price.unit_amount,
      previous: last
        ? {
            amount: last.amount_paid,
            paidAt: new Date((last.status_transitions.paid_at ?? last.created) * 1000),
          }
        : null,
    };
  }

  async retrieveInvoice(invoiceId: string): Promise<Stripe.Invoice> {
    return this.sdk.invoices.retrieve(invoiceId);
  }

  async retrieveCharge(chargeId: string): Promise<Stripe.Charge> {
    return this.sdk.charges.retrieve(chargeId);
  }

  async retrieveDispute(disputeId: string): Promise<Stripe.Dispute> {
    return this.sdk.disputes.retrieve(disputeId);
  }

  async findPaymentIntentInvoiceId(paymentIntentId: string): Promise<string | null> {
    const list = await this.sdk.invoicePayments.list({
      payment: { type: "payment_intent", payment_intent: paymentIntentId },
      limit: 1,
    });
    const invoice = list.data[0]?.invoice;
    if (!invoice) {
      return null;
    }
    return typeof invoice === "string" ? invoice : (invoice.id ?? null);
  }

  async retrieveEarlyFraudWarning(warningId: string): Promise<Stripe.Radar.EarlyFraudWarning> {
    return this.sdk.radar.earlyFraudWarnings.retrieve(warningId);
  }

  async listCustomerSubscriptions(customerId: string): Promise<Array<ListedSubscription>> {
    try {
      const list = await this.sdk.subscriptions.list({
        customer: customerId,
        status: "all",
        limit: 100,
      });
      return list.data.map((s) => ({
        id: s.id,
        status: s.status,
        isEnding: s.cancel_at_period_end || Boolean(s.cancel_at),
      }));
    } catch (error) {
      if (isStripeMissingError(error)) {
        return [];
      }
      throw error;
    }
  }

  async cancelSubscription(subscriptionId: string): Promise<void> {
    try {
      await this.sdk.subscriptions.cancel(subscriptionId, { invoice_now: false, prorate: false });
    } catch (error) {
      if (!isStripeMissingError(error)) {
        throw error;
      }
    }
  }

  async deleteCustomer(customerId: string): Promise<void> {
    try {
      await this.sdk.customers.del(customerId);
    } catch (error) {
      if (!isStripeMissingError(error)) {
        throw error;
      }
    }
  }
}
