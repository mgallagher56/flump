import { Module } from "@nestjs/common";
import { BillingCoreModule } from "../../billing/billing-core.module";
import { ReceiptsModule } from "../../receipts/receipts.module";
import { BusinessMoneyController } from "./business-money.controller";
import { BusinessMoneyService } from "./business-money.service";
import { BusinessPeopleController } from "./business-people.controller";
import { BusinessPeopleService } from "./business-people.service";
import { BusinessController } from "./business.controller";
import { BusinessService } from "./business.service";
import { YearPackController } from "./year-pack.controller";
import { YearPackService } from "./year-pack.service";

/** The Business area. Erasure, reset and export of its rows live in the privacy module. */
@Module({
  imports: [BillingCoreModule, ReceiptsModule],
  controllers: [
    BusinessController,
    BusinessMoneyController,
    BusinessPeopleController,
    YearPackController,
  ],
  providers: [BusinessService, BusinessMoneyService, BusinessPeopleService, YearPackService],
})
export class BusinessModule {}
