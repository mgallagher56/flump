import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { AUTH_GATE } from "../../auth/auth-gate";
import { BillingCoreModule } from "../../billing/billing-core.module";
import { AccountDetail } from "../../entities/account-detail.entity";
import { Account } from "../../entities/account.entity";
import { BankConnection } from "../../entities/bank-connection.entity";
import { BudgetEntry } from "../../entities/budget-entry.entity";
import { ImportBatch } from "../../entities/import-batch.entity";
import { McpToken } from "../../entities/mcp-token.entity";
import { SnapshotCheckin } from "../../entities/snapshot-checkin.entity";
import { TaxRecord } from "../../entities/tax-record.entity";
import { TermsAcceptance } from "../../entities/terms-acceptance.entity";
import { Transaction } from "../../entities/transaction.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import { FeaturesModule } from "../../features/features.module";
import { IdentityModule } from "../../identity/identity.module";
import { MailModule } from "../../mail/mail.module";
import { BankingModule } from "../banking/banking.module";
import { PrivacyModule } from "../privacy/privacy.module";
import { AuthGateService } from "./auth-gate.service";
import { EmailChangeService } from "./email-change.service";
import { PayHistoryController } from "./pay-history.controller";
import { PayHistoryService } from "./pay-history.service";
import { PayHoursController } from "./pay-hours.controller";
import { PayHoursService } from "./pay-hours.service";
import { TermsAcceptanceService } from "./terms-acceptance.service";
import { UserProfileController } from "./user-profile.controller";
import { UserProfileService } from "./user-profile.service";

/** The user's profile, onboarding facts, checklist, financial-data reset and terms acceptance. */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      Account,
      AccountDetail,
      BankConnection,
      BudgetEntry,
      ImportBatch,
      McpToken,
      SnapshotCheckin,
      TaxRecord,
      TermsAcceptance,
      Transaction,
      UserProfile,
    ]),
    BankingModule,
    BillingCoreModule,
    FeaturesModule,
    IdentityModule,
    MailModule,
    PrivacyModule,
  ],
  controllers: [UserProfileController, PayHoursController, PayHistoryController],
  providers: [
    UserProfileService,
    EmailChangeService,
    TermsAcceptanceService,
    PayHoursService,
    PayHistoryService,
    // The AuthGate: the erased-account and terms questions of every signed-in
    // request (the AuthGuard, resolved lazily from the whole app) and of every AI connection token
    // (McpTokenService), in one database round trip.
    AuthGateService,
    { provide: AUTH_GATE, useExisting: AuthGateService },
  ],
  exports: [UserProfileService, TermsAcceptanceService, AUTH_GATE],
})
export class ProfileModule {}
