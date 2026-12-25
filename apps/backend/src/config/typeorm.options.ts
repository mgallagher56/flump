import { join } from "node:path";
import type { TypeOrmModuleOptions } from "@nestjs/typeorm";
import { AccountDeletionTombstone } from "../entities/account-deletion-tombstone.entity";
import { AccountDetail } from "../entities/account-detail.entity";
import { AccountGoal } from "../entities/account-goal.entity";
import { Account } from "../entities/account.entity";
import { AgentAuditEvent } from "../entities/agent-audit-event.entity";
import { AiDataAccess } from "../entities/ai-data-access.entity";
import { AskAnswer } from "../entities/ask-answer.entity";
import { AskUsage } from "../entities/ask-usage.entity";
import { AuditEvent } from "../entities/audit-event.entity";
import { BankConnection } from "../entities/bank-connection.entity";
import { BankOAuthState } from "../entities/bank-oauth-state.entity";
import { BillingCustomer } from "../entities/billing-customer.entity";
import { BillingEvent } from "../entities/billing-event.entity";
import { BudgetEntry } from "../entities/budget-entry.entity";
import { BusinessCost } from "../entities/business-cost.entity";
import { BusinessPayment } from "../entities/business-payment.entity";
import { Business } from "../entities/business.entity";
import { CheckInReminderConsent } from "../entities/check-in-reminder-consent.entity";
import { CheckInReminderSend } from "../entities/check-in-reminder-send.entity";
import { Consent } from "../entities/consent.entity";
import { EntitlementGrant } from "../entities/entitlement-grant.entity";
import { ExchangeRateDay } from "../entities/exchange-rate-day.entity";
import { FeatureReview } from "../entities/feature-review.entity";
import { FeatureState } from "../entities/feature-state.entity";
import { FeedbackReport } from "../entities/feedback-report.entity";
import { HouseholdAccountMatch } from "../entities/household-account-match.entity";
import { HouseholdInvitation } from "../entities/household-invitation.entity";
import { HouseholdMember } from "../entities/household-member.entity";
import { HouseholdSharedAccount } from "../entities/household-shared-account.entity";
import { HouseholdSharedBudgetEntry } from "../entities/household-shared-budget-entry.entity";
import { Household } from "../entities/household.entity";
import { IdempotencyKey } from "../entities/idempotency-key.entity";
import { ImportBatch } from "../entities/import-batch.entity";
import { Invoice } from "../entities/invoice.entity";
import { InvoicingSettings } from "../entities/invoicing-settings.entity";
import { LegalNotice } from "../entities/legal-notice.entity";
import { McpOAuthConnection } from "../entities/mcp-oauth-connection.entity";
import { McpToken } from "../entities/mcp-token.entity";
import { NewsSubscription } from "../entities/news-subscription.entity";
import { PayHistoryEntry } from "../entities/pay-history-entry.entity";
import { PayHoursEntry } from "../entities/pay-hours-entry.entity";
import { PlusInvitation } from "../entities/plus-invitation.entity";
import { PlusMember } from "../entities/plus-member.entity";
import { ReceiptObjectDeletion } from "../entities/receipt-object-deletion.entity";
import { ReceiptRead } from "../entities/receipt-read.entity";
import { ResendContactDeletion } from "../entities/resend-contact-deletion.entity";
import { RetirementPlan } from "../entities/retirement-plan.entity";
import { RevenueCatCustomerDeletion } from "../entities/revenuecat-customer-deletion.entity";
import { SavedPlan } from "../entities/saved-plan.entity";
import { SnapshotCheckin } from "../entities/snapshot-checkin.entity";
import { SplitActivity } from "../entities/split-activity.entity";
import { SplitCostPart } from "../entities/split-cost-part.entity";
import { SplitCost } from "../entities/split-cost.entity";
import { SplitGroup } from "../entities/split-group.entity";
import { SplitLink } from "../entities/split-link.entity";
import { SplitPayment } from "../entities/split-payment.entity";
import { SplitPerson } from "../entities/split-person.entity";
import { StripeCustomerDeletion } from "../entities/stripe-customer-deletion.entity";
import { TaxRecord } from "../entities/tax-record.entity";
import { TermsAcceptance } from "../entities/terms-acceptance.entity";
import { Transaction } from "../entities/transaction.entity";
import { UserProfile } from "../entities/user-profile.entity";
import { ViewAccess } from "../entities/view-access.entity";
import { WorkLogEntry } from "../entities/work-log-entry.entity";
import { WorkTimer } from "../entities/work-timer.entity";
import { NameEncryptionSubscriber } from "../security/name-encryption.subscriber";
import { resolveDbConfig } from "./db.config";
import type { DbHostConnection, Env } from "./db.config";

/** Every entity class TypeORM loads. */
export const ENTITIES: Array<abstract new (...args: never) => object> = [
  Account,
  Transaction,
  AccountDetail,
  AccountGoal,
  BankConnection,
  BankOAuthState,
  UserProfile,
  BudgetEntry,
  TaxRecord,
  TermsAcceptance,
  LegalNotice,
  CheckInReminderConsent,
  CheckInReminderSend,
  NewsSubscription,
  ResendContactDeletion,
  McpToken,
  McpOAuthConnection,
  AskAnswer,
  AskUsage,
  ReceiptRead,
  AiDataAccess,
  RetirementPlan,
  SnapshotCheckin,
  ImportBatch,
  AgentAuditEvent,
  AccountDeletionTombstone,
  IdempotencyKey,
  AuditEvent,
  Consent,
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
  ReceiptObjectDeletion,
  FeatureState,
  ExchangeRateDay,
  FeatureReview,
  FeedbackReport,
  BillingCustomer,
  EntitlementGrant,
  PlusInvitation,
  PlusMember,
  ViewAccess,
  BillingEvent,
  StripeCustomerDeletion,
  RevenueCatCustomerDeletion,
];

// Relative to this file so it resolves under both `bun src/...` (ts) and dist/ (js).
// Migration file names MUST end in their timestamp digits (Name1794355200000.ts) or they are
// silently ignored; `*[0-9]` is what skips specs, .d.ts and source maps in the same folder.
const MIGRATIONS_GLOB = join(__dirname, "..", "migrations", "*[0-9]{.ts,.js}");

/**
 * The single source of TypeORM options (used by the Nest app and the CLI data source).
 *
 * DATABASE_URL is split into discrete fields rather than handed to the driver:
 * a `?sslmode=...` in the URL could otherwise override the resolver's `ssl`
 * decision inside pg. Query parameters on the URL are therefore ignored.
 */
export function typeOrmOptionsFromEnv(env: Env): TypeOrmModuleOptions {
  const db = resolveDbConfig(env);

  let connection: DbHostConnection;
  if ("url" in db.connection) {
    const url = new URL(db.connection.url);
    connection = {
      host: url.hostname,
      port: url.port ? Number(url.port) : 5432,
      username: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password),
      database: decodeURIComponent(url.pathname.replace(/^\//, "")),
    };
  } else {
    connection = db.connection;
  }

  return {
    type: "postgres",
    ...connection,
    ssl: db.ssl,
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
    // Handed to the pg Pool. Fail fast instead of queueing forever: a request waits at most
    // connectionTimeoutMillis for a connection, and Postgres cancels a statement, a lock wait
    // or an idle open transaction past its limit. These apply to migrations at boot too; a
    // migration lifts them for itself through the helpers in config/migration-lock.ts.
    extra: {
      max: db.pool.max,
      connectionTimeoutMillis: db.pool.connectionTimeoutMillis,
      idleTimeoutMillis: db.pool.idleTimeoutMillis,
      statement_timeout: db.pool.statementTimeoutMillis,
      lock_timeout: db.pool.lockTimeoutMillis,
      idle_in_transaction_session_timeout: db.pool.idleInTransactionTimeoutMillis,
      // Timestamp columns have no time zone (audit M5), so the session is pinned to UTC
      // to match the UTC Node process (main.ts).
      options: "-c TimeZone=UTC",
    },
  };
}
