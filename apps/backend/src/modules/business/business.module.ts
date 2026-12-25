import { Module } from "@nestjs/common";
import { BillingCoreModule } from "../../billing/billing-core.module";
import { ReceiptsModule } from "../../receipts/receipts.module";
import { BusinessMoneyController } from "./business-money.controller";
import { BusinessMoneyService } from "./business-money.service";
import { BusinessController } from "./business.controller";
import { BusinessService } from "./business.service";

/** The Business area. Erasure, reset and export of its rows live in the privacy module. */
@Module({
  imports: [BillingCoreModule, ReceiptsModule],
  controllers: [BusinessController, BusinessMoneyController],
  providers: [BusinessService, BusinessMoneyService],
})
export class BusinessModule {}
