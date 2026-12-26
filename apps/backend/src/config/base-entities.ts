import { AccountDeletionTombstone } from "../entities/account-deletion-tombstone.entity";
import { AgentAuditEvent } from "../entities/agent-audit-event.entity";
import { AiDataAccess } from "../entities/ai-data-access.entity";
import { AuditEvent } from "../entities/audit-event.entity";
import { BillingCustomer } from "../entities/billing-customer.entity";
import { BillingEvent } from "../entities/billing-event.entity";
import { Consent } from "../entities/consent.entity";
import { EntitlementGrant } from "../entities/entitlement-grant.entity";
import { FeatureReview } from "../entities/feature-review.entity";
import { FeatureState } from "../entities/feature-state.entity";
import { FeedbackReport } from "../entities/feedback-report.entity";
import { IdempotencyKey } from "../entities/idempotency-key.entity";
import { LegalNotice } from "../entities/legal-notice.entity";
import { McpOAuthConnection } from "../entities/mcp-oauth-connection.entity";
import { McpSignInApproval } from "../entities/mcp-sign-in-approval.entity";
import { McpSignInPerson } from "../entities/mcp-sign-in-person.entity";
import { McpToken } from "../entities/mcp-token.entity";
import { NewsSubscription } from "../entities/news-subscription.entity";
import { PlusEmail } from "../entities/plus-email.entity";
import { ReceiptObjectDeletion } from "../entities/receipt-object-deletion.entity";
import { ResendContactDeletion } from "../entities/resend-contact-deletion.entity";
import { RevenueCatCustomerDeletion } from "../entities/revenuecat-customer-deletion.entity";
import { StripeCustomerDeletion } from "../entities/stripe-customer-deletion.entity";
import { TermsAcceptance } from "../entities/terms-acceptance.entity";

/** A class TypeORM loads as a table. */
export type EntityClass = abstract new (...args: never) => object;

/** The tables the shared server keeps, which every product loads beside its own. */
export const BASE_ENTITIES: ReadonlyArray<EntityClass> = [
  AccountDeletionTombstone,
  AgentAuditEvent,
  AiDataAccess,
  AuditEvent,
  BillingCustomer,
  BillingEvent,
  Consent,
  EntitlementGrant,
  FeatureReview,
  FeatureState,
  FeedbackReport,
  IdempotencyKey,
  LegalNotice,
  McpOAuthConnection,
  McpSignInApproval,
  McpSignInPerson,
  McpToken,
  NewsSubscription,
  PlusEmail,
  ReceiptObjectDeletion,
  ResendContactDeletion,
  RevenueCatCustomerDeletion,
  StripeCustomerDeletion,
  TermsAcceptance,
];
