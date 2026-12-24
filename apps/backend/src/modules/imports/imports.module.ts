import { Module } from "@nestjs/common";
import { BillingCoreModule } from "../../billing/billing-core.module";
import { FeaturesModule } from "../../features/features.module";
import { ImportsController } from "./imports.controller";
import { ImportsService } from "./imports.service";

/** Staged imports reviewed by the user before they are written (E17). */
@Module({
  imports: [FeaturesModule, BillingCoreModule],
  controllers: [ImportsController],
  providers: [ImportsService],
  exports: [ImportsService],
})
export class ImportsModule {}
