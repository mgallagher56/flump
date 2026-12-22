import { Module } from "@nestjs/common";
import { BillingCoreModule } from "../../billing/billing-core.module";
import { ReceiptsModule } from "../../receipts/receipts.module";
import { BusinessController } from "./business.controller";
import { BusinessService } from "./business.service";

/** The Business area. Erasure, reset and export of its rows live in the privacy module. */
@Module({
  imports: [BillingCoreModule, ReceiptsModule],
  controllers: [BusinessController],
  providers: [BusinessService],
})
export class BusinessModule {}
