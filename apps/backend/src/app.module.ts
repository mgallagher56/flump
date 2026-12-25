import type { ChangeKind } from "@flump/api-contract";
import { Module } from "@nestjs/common";
import type { ChangeHandler } from "./changes/change-handler";
import { ChangeHandlersModule } from "./changes/change-registry";
import { typeOrmOptionsFromEnv } from "./config/typeorm.options";
import { AdvertsModule } from "./modules/adverts/adverts.module";
import { AgentModule } from "./modules/agent/agent.module";
import { AskModule } from "./modules/ask/ask.module";
import { BankConsentBeforeErasure } from "./modules/banking/bank-consent-before-erasure";
import { BankingModule } from "./modules/banking/banking.module";
import { PlusSharingModule } from "./modules/billing/plus-sharing.module";
import { budgetEntryHandler } from "./modules/budget/budget-entry-change.handler";
import { BudgetModule } from "./modules/budget/budget.module";
import { businessCostHandler } from "./modules/business/business-cost-change.handler";
import { businessPaymentHandler } from "./modules/business/business-payment-change.handler";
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
import { PlansModule } from "./modules/plans/plans.module";
import { PlusEmailsModule } from "./modules/plus-emails/plus-emails.module";
import { payHoursEntryHandler } from "./modules/profile/pay-hours-entry-change.handler";
import { profileFinanceHandler } from "./modules/profile/profile-finance-change.handler";
import { ProfileModule } from "./modules/profile/profile.module";
import { ReceiptReadingModule } from "./modules/receipt-reading/receipt-reading.module";
import { retirementPlanHandler } from "./modules/retirement/retirement-plan-change.handler";
import { RetirementModule } from "./modules/retirement/retirement.module";
import { balanceHandler } from "./modules/snapshots/balance-change.handler";
import { checkInHandler } from "./modules/snapshots/check-in-change.handler";
import { SnapshotsModule } from "./modules/snapshots/snapshots.module";
import { SplitCostsModule } from "./modules/split-costs/split-costs.module";
import { taxRecordHandler } from "./modules/tax/tax-record-change.handler";
import { TaxModule } from "./modules/tax/tax.module";
import { ViewAccessModule } from "./modules/view-access/view-access.module";
import { WorkspaceModule } from "./modules/workspace/workspace.module";
import { PlatformModule } from "./platform.module";
import { FLUMP_ROUTES } from "./product/api-routes";
import { FLUMP_SWITCHES } from "./product/feature-flags";
import { FLUMP_USER_DATA } from "./product/flump-user-data";
import { JoinedAreasModule } from "./product/joined-areas.module";
import { FLUMP_RETENTION_POLICIES } from "./product/retention-policies";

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
  business_cost: businessCostHandler,
  business_payment: businessPaymentHandler,
  check_in: checkInHandler,
};

/**
 * The composition root (BE-13, audit M22): the shared platform, then one module per domain under
 * src/modules. Each domain module registers its own repositories, so a missing provider fails
 * at boot. Dependency direction is enforced by scripts/backend-laws/check-module-boundaries.ts.
 */
@Module({
  imports: [
    // First: its request checks run in the order it lists them, before any other module's.
    PlatformModule.forRoot({
      routes: FLUMP_ROUTES,
      switches: FLUMP_SWITCHES,
      userData: FLUMP_USER_DATA,
      beforeErasure: { use: BankConsentBeforeErasure, imports: [BankingModule] },
      retention: FLUMP_RETENTION_POLICIES,
      database: (env) => typeOrmOptionsFromEnv(env),
    }),
    ChangeHandlersModule.forRoot(changeHandlers),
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
    PlusSharingModule,
    CheckInRemindersModule,
    PlusEmailsModule,
    JoinedAreasModule,
    HouseholdModule,
    SplitCostsModule,
    BusinessModule,
    PlansModule,
    AdvertsModule,
    ViewAccessModule,
    ExchangeRatesModule,
  ],
})
export class AppModule {}
