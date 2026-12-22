import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { BillingCoreModule } from "../../billing/billing-core.module";
import { Invoice } from "../../entities/invoice.entity";
import { InvoicingSettings } from "../../entities/invoicing-settings.entity";
import { WorkLogEntry } from "../../entities/work-log-entry.entity";
import { WorkTimer } from "../../entities/work-timer.entity";
import { FeaturesModule } from "../../features/features.module";
import { InvoicingController } from "./invoicing.controller";
import { InvoicingService } from "./invoicing.service";
import { WorkTimerController } from "./work-timer.controller";
import { WorkTimerService } from "./work-timer.service";

@Module({
  imports: [
    BillingCoreModule,
    FeaturesModule,
    TypeOrmModule.forFeature([InvoicingSettings, WorkLogEntry, Invoice, WorkTimer]),
  ],
  controllers: [InvoicingController, WorkTimerController],
  providers: [InvoicingService, WorkTimerService],
  exports: [InvoicingService],
})
export class InvoicingModule {}
