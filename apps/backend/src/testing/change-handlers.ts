import type { ChangeHandlers } from "../changes/change-registry";
import { budgetEntryHandler } from "../modules/budget/budget-entry-change.handler";
import { businessCostHandler } from "../modules/business/business-cost-change.handler";
import { businessPaymentHandler } from "../modules/business/business-payment-change.handler";
import { accountHandler } from "../modules/finance/account-change.handler";
import { debtPayoffGoalHandler } from "../modules/finance/debt-payoff-goal-change.handler";
import { savingsGoalHandler } from "../modules/finance/savings-goal-change.handler";
import { invoiceHandler } from "../modules/invoicing/invoice-change.handler";
import { invoicingSettingsHandler } from "../modules/invoicing/invoicing-settings-change.handler";
import { workLogHandler } from "../modules/invoicing/work-log-change.handler";
import { payHoursEntryHandler } from "../modules/profile/pay-hours-entry-change.handler";
import { profileFinanceHandler } from "../modules/profile/profile-finance-change.handler";
import { retirementPlanHandler } from "../modules/retirement/retirement-plan-change.handler";
import { balanceHandler } from "../modules/snapshots/balance-change.handler";
import { checkInHandler } from "../modules/snapshots/check-in-change.handler";
import { taxRecordHandler } from "../modules/tax/tax-record-change.handler";

/** The real change handlers, as app.module.ts maps them, for specs that build ImportsService. */
export const CHANGE_HANDLERS_FOR_TESTS: ChangeHandlers = {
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
