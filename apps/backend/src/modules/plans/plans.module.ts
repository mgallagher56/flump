import { Module } from "@nestjs/common";
import { BillingCoreModule } from "../../billing/billing-core.module";
import { PlansController } from "./plans.controller";
import { SavedPlansService } from "./saved-plans.service";

@Module({
  imports: [BillingCoreModule],
  controllers: [PlansController],
  providers: [SavedPlansService],
})
export class PlansModule {}
