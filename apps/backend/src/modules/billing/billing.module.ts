import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { BetaAdminGuard } from "../../beta/beta-admin.guard";
import { BillingCoreModule } from "../../billing/billing-core.module";
import { BillingCustomer } from "../../entities/billing-customer.entity";
import { BillingEvent } from "../../entities/billing-event.entity";
import { EntitlementGrant } from "../../entities/entitlement-grant.entity";
import { BillingAdminController } from "./billing-admin.controller";
import { BillingAdminService } from "./billing-admin.service";
import { BillingController } from "./billing.controller";
import { BillingService } from "./billing.service";
import { StripeWebhookController } from "./stripe-webhook.controller";
import { StripeWebhookService } from "./stripe-webhook.service";

@Module({
  imports: [
    TypeOrmModule.forFeature([BillingCustomer, EntitlementGrant, BillingEvent]),
    BillingCoreModule,
  ],
  controllers: [BillingController, BillingAdminController, StripeWebhookController],
  providers: [BillingService, BillingAdminService, BetaAdminGuard, StripeWebhookService],
})
export class BillingModule {}
