import { join } from "node:path";
import type { TypeOrmModuleOptions } from "@nestjs/typeorm";
import { AccountDetail } from "../entities/account-detail.entity";
import { AccountGoal } from "../entities/account-goal.entity";
import { Account } from "../entities/account.entity";
import { AskAnswer } from "../entities/ask-answer.entity";
import { AskUsage } from "../entities/ask-usage.entity";
import { BankConnection } from "../entities/bank-connection.entity";
import { BankOAuthState } from "../entities/bank-oauth-state.entity";
import { BudgetEntry } from "../entities/budget-entry.entity";
import { BusinessCost } from "../entities/business-cost.entity";
import { BusinessDate } from "../entities/business-date.entity";
import { BusinessMember } from "../entities/business-member.entity";
import { BusinessMoneyIn } from "../entities/business-money-in.entity";
import { BusinessPayment } from "../entities/business-payment.entity";
import { Business } from "../entities/business.entity";
import { CheckInReminderConsent } from "../entities/check-in-reminder-consent.entity";
import { CheckInReminderSend } from "../entities/check-in-reminder-send.entity";
import { ExchangeRateDay } from "../entities/exchange-rate-day.entity";
import { HouseholdAccountMatch } from "../entities/household-account-match.entity";
import { HouseholdInvitation } from "../entities/household-invitation.entity";
import { HouseholdMember } from "../entities/household-member.entity";
import { HouseholdSharedAccount } from "../entities/household-shared-account.entity";
import { HouseholdSharedBudgetEntry } from "../entities/household-shared-budget-entry.entity";
import { Household } from "../entities/household.entity";
import { ImportBatch } from "../entities/import-batch.entity";
import { Invoice } from "../entities/invoice.entity";
import { InvoicingSettings } from "../entities/invoicing-settings.entity";
import { PayHistoryEntry } from "../entities/pay-history-entry.entity";
import { PayHoursEntry } from "../entities/pay-hours-entry.entity";
import { PlusInvitation } from "../entities/plus-invitation.entity";
import { PlusMember } from "../entities/plus-member.entity";
import { ReceiptRead } from "../entities/receipt-read.entity";
import { RetirementPlan } from "../entities/retirement-plan.entity";
import { SavedPlan } from "../entities/saved-plan.entity";
import { SignUpAdvert } from "../entities/sign-up-advert.entity";
import { SnapshotCheckin } from "../entities/snapshot-checkin.entity";
import { SplitActivity } from "../entities/split-activity.entity";
import { SplitCostPart } from "../entities/split-cost-part.entity";
import { SplitCost } from "../entities/split-cost.entity";
import { SplitGroup } from "../entities/split-group.entity";
import { SplitLink } from "../entities/split-link.entity";
import { SplitPayment } from "../entities/split-payment.entity";
import { SplitPerson } from "../entities/split-person.entity";
import { TaxRecord } from "../entities/tax-record.entity";
import { Transaction } from "../entities/transaction.entity";
import { UserProfile } from "../entities/user-profile.entity";
import { ViewAccess } from "../entities/view-access.entity";
import { WorkLogEntry } from "../entities/work-log-entry.entity";
import { WorkTimer } from "../entities/work-timer.entity";
import { NameEncryptionSubscriber } from "../security/name-encryption.subscriber";
import { BASE_ENTITIES } from "./base-entities";
import type { EntityClass } from "./base-entities";
import { resolveDbConfig } from "./db.config";
import type { Env } from "./db.config";
import { postgresConnection } from "./postgres-connection";

/** Every entity class TypeORM loads. */
export const ENTITIES: Array<EntityClass> = [
  ...BASE_ENTITIES,
  Account,
  Transaction,
  AccountDetail,
  AccountGoal,
  BankConnection,
  BankOAuthState,
  UserProfile,
  BudgetEntry,
  TaxRecord,
  CheckInReminderConsent,
  CheckInReminderSend,
  AskAnswer,
  AskUsage,
  ReceiptRead,
  RetirementPlan,
  SignUpAdvert,
  SnapshotCheckin,
  ImportBatch,
  InvoicingSettings,
  WorkLogEntry,
  WorkTimer,
  SplitGroup,
  SplitPerson,
  SplitCost,
  SplitCostPart,
  SplitPayment,
  SplitActivity,
  Business,
  BusinessCost,
  BusinessDate,
  BusinessMember,
  BusinessMoneyIn,
  BusinessPayment,
  SavedPlan,
  SplitLink,
  PayHoursEntry,
  PayHistoryEntry,
  Invoice,
  Household,
  HouseholdMember,
  HouseholdInvitation,
  HouseholdSharedAccount,
  HouseholdSharedBudgetEntry,
  HouseholdAccountMatch,
  ExchangeRateDay,
  PlusInvitation,
  PlusMember,
  ViewAccess,
];

// Relative to this file so it resolves under both `bun src/...` (ts) and dist/ (js).
// Migration file names MUST end in their timestamp digits (Name1794355200000.ts) or they are
// silently ignored; `*[0-9]` is what skips specs, .d.ts and source maps in the same folder.
const MIGRATIONS_GLOB = join(__dirname, "..", "migrations", "*[0-9]{.ts,.js}");

/** The single source of TypeORM options (used by the Nest app and the CLI data source). */
export function typeOrmOptionsFromEnv(env: Env): TypeOrmModuleOptions {
  const db = resolveDbConfig(env);
  return {
    ...postgresConnection(db),
    entities: ENTITIES,
    // E36 H4: encrypts and decrypts the user-typed names; inert while NAME_ENCRYPTION_MODE is unset.
    subscribers: [NameEncryptionSubscriber],
    migrations: [MIGRATIONS_GLOB],
    synchronize: db.synchronize,
    migrationsRun: db.migrationsRun,
    // Each migration runs in its own transaction, so one that must not (an index built
    // CONCURRENTLY) can opt out with `transaction = false`. Every migration takes the shared
    // advisory lock itself (config/migration-lock.ts), so instances still serialise. Trade-off:
    // if migration N fails, migrations 1..N-1 stay committed (each must be safe on its own).
    migrationsTransactionMode: "each",
  };
}
