import { Module } from "@nestjs/common";
import { FeaturesModule } from "../features/features.module";
import { isBillingConfigured } from "./billing.config";
import { PlanService } from "./plan.service";
import { RevenueCatCleanup } from "./revenuecat-cleanup";
import { REVENUECAT_CLIENT, RevenueCatApiClient, revenueCatApiConfig } from "./revenuecat.client";
import type { RevenueCatClient } from "./revenuecat.client";
import { StripeCleanup } from "./stripe-cleanup";
import { BILLING_STRIPE_CLIENT, StripeSdkClient } from "./stripe.client";
import type { BillingStripeClient } from "./stripe.client";

/**
 * Platform billing core: Stripe and RevenueCat client providers, durable customer deletion cleanups, and
 * `PlanService` (entitlement reads + paywall/limit checks). Imported by domain modules
 * (`BillingModule`, `FinanceModule`, `AgentModule`, `InvoicingModule`, `TaxModule`, `PrivacyModule`)
 * without creating any cross-module domain edges.
 */
@Module({
  imports: [FeaturesModule],
  providers: [
    {
      provide: BILLING_STRIPE_CLIENT,
      useFactory: (): BillingStripeClient | null => {
        if (!isBillingConfigured(process.env)) {
          return null;
        }
        const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
        return secretKey ? new StripeSdkClient(secretKey) : null;
      },
    },
    {
      provide: REVENUECAT_CLIENT,
      useFactory: (): RevenueCatClient | null => {
        const config = revenueCatApiConfig(process.env);
        return config ? new RevenueCatApiClient(config) : null;
      },
    },
    StripeCleanup,
    RevenueCatCleanup,
    PlanService,
  ],
  exports: [BILLING_STRIPE_CLIENT, StripeCleanup, RevenueCatCleanup, PlanService],
})
export class BillingCoreModule {}
