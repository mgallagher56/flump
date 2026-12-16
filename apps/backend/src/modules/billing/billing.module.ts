import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { BillingCoreModule } from "../../billing/billing-core.module";
import { BillingCustomer } from "../../entities/billing-customer.entity";
import { BillingEvent } from "../../entities/billing-event.entity";
import { EntitlementGrant } from "../../entities/entitlement-grant.entity";
import { BillingController } from "./billing.controller";
import { BillingService } from "./billing.service";
import { StripeWebhookController } from "./stripe-webhook.controller";
import { StripeWebhookService } from "./stripe-webhook.service";

@Module({
  imports: [
    TypeOrmModule.forFeature([BillingCustomer, EntitlementGrant, BillingEvent]),
    BillingCoreModule,
  ],
  controllers: [BillingController, StripeWebhookController],
  providers: [BillingService, StripeWebhookService],
})
export class BillingModule {}
