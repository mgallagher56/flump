import { Module } from "@nestjs/common";
import { BillingCoreModule } from "../../billing/billing-core.module";
import { IdentityModule } from "../../identity/identity.module";
import { ReceiptsModule } from "../../receipts/receipts.module";
import { AccountDataController } from "./account-data.controller";
import { AccountDeletionService } from "./account-deletion.service";
import { AccountExportService } from "./account-export.service";
import { UserDataWriteFence } from "./user-data-write-fence";

/** Account deletion and the account export (BE-04). What they cover comes from `UserDataModule`. */
@Module({
  imports: [BillingCoreModule, IdentityModule, ReceiptsModule],
  controllers: [AccountDataController],
  providers: [
    AccountDeletionService,
    AccountExportService,
    // F1: every transaction of a signed-in request takes the shared lockUserData and rechecks.
    UserDataWriteFence,
  ],
  exports: [AccountDeletionService, AccountExportService],
})
export class PrivacyModule {}
