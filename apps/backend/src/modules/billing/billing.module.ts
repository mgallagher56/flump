import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { BetaAdminGuard } from "../../beta/beta-admin.guard";
import { BillingCoreModule } from "../../billing/billing-core.module";
import { BillingCustomer } from "../../entities/billing-customer.entity";
import { BillingEvent } from "../../entities/billing-event.entity";
import { EntitlementGrant } from "../../entities/entitlement-grant.entity";
import { PlusInvitation } from "../../entities/plus-invitation.entity";
import { PlusMember } from "../../entities/plus-member.entity";
import { BillingAdminController } from "./billing-admin.controller";
import { BillingAdminService } from "./billing-admin.service";
import { BillingController } from "./billing.controller";
import { BillingService } from "./billing.service";
import { PlusSharingController } from "./plus-sharing.controller";
import { PlusSharingService } from "./plus-sharing.service";
import { RevenueCatWebhookController } from "./revenuecat-webhook.controller";
import { RevenueCatWebhookService } from "./revenuecat-webhook.service";
import { StripeWebhookController } from "./stripe-webhook.controller";
import { StripeWebhookService } from "./stripe-webhook.service";

@Module({
  imports: [
    TypeOrmModule.forFeature([
      BillingCustomer,
      EntitlementGrant,
      BillingEvent,
      PlusInvitation,
      PlusMember,
    ]),
    BillingCoreModule,
  ],
  controllers: [
    BillingController,
    BillingAdminController,
    PlusSharingController,
    StripeWebhookController,
    RevenueCatWebhookController,
  ],
  providers: [
    BillingService,
    BillingAdminService,
    PlusSharingService,
    BetaAdminGuard,
    StripeWebhookService,
    RevenueCatWebhookService,
  ],
})
export class BillingModule {}
