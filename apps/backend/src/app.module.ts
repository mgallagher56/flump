import type { ChangeKind } from "@flump/api-contract";
import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { TypeOrmModule } from "@nestjs/typeorm";
import { AppController } from "./app.controller";
import { AppService } from "./app.service";
import { LastActiveInterceptor } from "./audit/last-active.interceptor";
import { AuthModule } from "./auth/auth.module";
import { BetaModule } from "./beta/beta.module";
import type { ChangeHandler } from "./changes/change-handler";
import { ChangeHandlersModule } from "./changes/change-registry";
import { AppConfigModule, BOOT_CONFIG } from "./config/config.module";
import { typeOrmOptionsFromEnv } from "./config/typeorm.options";
import { ContractShadowInterceptor } from "./contract/contract-shadow.interceptor";
import { DeprecationInterceptor } from "./contract/deprecation.interceptor";
import { IdempotencyInterceptor } from "./contract/idempotency.interceptor";
import { ApiRoutesModule } from "./contract/route-table";
import { FeatureGateInterceptor } from "./features/feature-gate.interceptor";
import { FeaturesModule } from "./features/features.module";
import { SwitchesModule } from "./features/switches";
import { FeedbackModule } from "./feedback/feedback.module";
import { HealthController } from "./health/health.controller";
import { RetentionModule } from "./jobs/retention.module";
import { AgentModule } from "./modules/agent/agent.module";
import { AiDataAccessModule } from "./modules/ai-data-access/ai-data-access.module";
import { AskModule } from "./modules/ask/ask.module";
import { BankConsentBeforeErasure } from "./modules/banking/bank-consent-before-erasure";
import { BankingModule } from "./modules/banking/banking.module";
import { BillingModule } from "./modules/billing/billing.module";
import { budgetEntryHandler } from "./modules/budget/budget-entry-change.handler";
import { BudgetModule } from "./modules/budget/budget.module";
import { BusinessModule } from "./modules/business/business.module";
import { CheckInRemindersModule } from "./modules/check-in-reminders/check-in-reminders.module";
import { ExchangeRatesModule } from "./modules/exchange-rates/exchange-rates.module";
import { accountHandler } from "./modules/finance/account-change.handler";
import { debtPayoffGoalHandler } from "./modules/finance/debt-payoff-goal-change.handler";
import { FinanceModule } from "./modules/finance/finance.module";
import { savingsGoalHandler } from "./modules/finance/savings-goal-change.handler";
import { HouseholdModule } from "./modules/household/household.module";
import { ImportsModule } from "./modules/imports/imports.module";
import { invoiceHandler } from "./modules/invoicing/invoice-change.handler";
import { invoicingSettingsHandler } from "./modules/invoicing/invoicing-settings-change.handler";
import { InvoicingModule } from "./modules/invoicing/invoicing.module";
import { workLogHandler } from "./modules/invoicing/work-log-change.handler";
import { LegalNoticesModule } from "./modules/legal-notices/legal-notices.module";
import { NewsEmailsModule } from "./modules/news-emails/news-emails.module";
import { PlansModule } from "./modules/plans/plans.module";
import { PrivacyModule } from "./modules/privacy/privacy.module";
import { UserDataWriteFenceInterceptor } from "./modules/privacy/user-data-write-fence";
import { payHoursEntryHandler } from "./modules/profile/pay-hours-entry-change.handler";
import { profileFinanceHandler } from "./modules/profile/profile-finance-change.handler";
import { ProfileModule } from "./modules/profile/profile.module";
import { ReceiptReadingModule } from "./modules/receipt-reading/receipt-reading.module";
import { retirementPlanHandler } from "./modules/retirement/retirement-plan-change.handler";
import { RetirementModule } from "./modules/retirement/retirement.module";
import { SessionModule } from "./modules/session/session.module";
import { SignInModule } from "./modules/sign-in/sign-in.module";
import { balanceHandler } from "./modules/snapshots/balance-change.handler";
import { SnapshotsModule } from "./modules/snapshots/snapshots.module";
import { SplitCostsModule } from "./modules/split-costs/split-costs.module";
import { taxRecordHandler } from "./modules/tax/tax-record-change.handler";
import { TaxModule } from "./modules/tax/tax.module";
import { ViewAccessModule } from "./modules/view-access/view-access.module";
import { WorkspaceModule } from "./modules/workspace/workspace.module";
import { ObservabilityModule } from "./observability/observability.module";
import { slowQueryOptions } from "./observability/slow-query.logger";
import { FLUMP_ROUTES } from "./product/api-routes";
import { FLUMP_SWITCHES } from "./product/feature-flags";
import { FLUMP_USER_DATA } from "./product/flump-user-data";
import { FLUMP_RETENTION_POLICIES } from "./product/retention-policies";
import { NoStoreInterceptor } from "./security/no-store.interceptor";
import { SecurityModule } from "./security/security.module";
import { UserDataModule } from "./user-data/user-data.module";

/**
 * Every kind a change set can hold, with its domain module's handler. Typed against every
 * `ChangeKind`, so a kind added to `CHANGE_KINDS` in the contract without a handler here fails to
 * compile. Handlers are stateless const objects that take the caller's EntityManager.
 */
const changeHandlers: Record<ChangeKind, ChangeHandler> = {
  work_log: workLogHandler,
  tax_record: taxRecordHandler,
  budget_entry: budgetEntryHandler,
  invoice: invoiceHandler,
  invoicing_settings: invoicingSettingsHandler,
  account: accountHandler,
  balance: balanceHandler,
  savings_goal: savingsGoalHandler,
  retirement_plan: retirementPlanHandler,
  profile_finance: profileFinanceHandler,
  pay_hours_entry: payHoursEntryHandler,
  debt_payoff_goal: debtPayoffGoalHandler,
};

/**
 * The composition root (BE-13, audit M22): platform modules, then one module per domain under
 * src/modules. Each domain module registers its own repositories, so a missing provider fails
 * at boot. Dependency direction is enforced by scripts/backend-laws/check-module-boundaries.ts.
 */
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ChangeHandlersModule.forRoot(changeHandlers),
    ApiRoutesModule.forRoot(FLUMP_ROUTES),
    SwitchesModule.forRoot(FLUMP_SWITCHES),
    UserDataModule.forRoot({
      userData: FLUMP_USER_DATA,
      beforeErasure: BankConsentBeforeErasure,
      imports: [BankingModule],
    }),
    AuthModule,
    AppConfigModule,
    SecurityModule,
    ObservabilityModule,
    TypeOrmModule.forRootAsync({
      // Injecting BOOT_CONFIG makes boot validation run before any connection attempt.
      inject: [BOOT_CONFIG],
      // Slow-query log (M15) merged here so typeorm.options.ts stays the CLI's single source.
      useFactory: () => ({
        ...typeOrmOptionsFromEnv(process.env),
        ...slowQueryOptions(process.env),
      }),
    }),
    FinanceModule,
    ProfileModule,
    RetirementModule,
    BudgetModule,
    TaxModule,
    WorkspaceModule,
    InvoicingModule,
    SnapshotsModule,
    ImportsModule,
    AgentModule,
    AskModule,
    ReceiptReadingModule,
    AiDataAccessModule,
    PrivacyModule,
    BetaModule,
    BillingModule,
    LegalNoticesModule,
    CheckInRemindersModule,
    NewsEmailsModule,
    FeedbackModule,
    FeaturesModule,
    RetentionModule.forRoot(FLUMP_RETENTION_POLICIES),
    HouseholdModule,
    SplitCostsModule,
    BusinessModule,
    PlansModule,
    ViewAccessModule,
    ExchangeRatesModule,
    SessionModule,
    SignInModule,
  ],
  controllers: [AppController, HealthController],
  providers: [
    AppService,
    // Cache-Control: no-store on every authenticated response, unless a route chooses (E12 S7).
    { provide: APP_INTERCEPTOR, useClass: NoStoreInterceptor },
    // First of the rest, so every interceptor after it (the idempotency claim) and the handler run
    // inside it: their transactions take the user-data write fence (privacy finding F1).
    { provide: APP_INTERCEPTOR, useClass: UserDataWriteFenceInterceptor },
    // Rollout flags: refuses a flagged route while its area is off for the caller, before the
    // contract check, the idempotency claim or the handler do any work.
    { provide: APP_INTERCEPTOR, useClass: FeatureGateInterceptor },
    { provide: APP_INTERCEPTOR, useClass: DeprecationInterceptor },
    { provide: APP_INTERCEPTOR, useClass: ContractShadowInterceptor },
    // After the contract interceptor, so the key's hash is over the parsed request body.
    { provide: APP_INTERCEPTOR, useClass: IdempotencyInterceptor },
    // BE-06: last_active_at for the 24-month inactive-account rule (D4).
    { provide: APP_INTERCEPTOR, useClass: LastActiveInterceptor },
  ],
})
export class AppModule {}
