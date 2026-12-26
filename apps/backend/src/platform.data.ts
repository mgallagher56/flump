import { AUDIT_EVENTS_POLICY } from "./audit/retention-policies";
import { AUDIT_EVENTS, CONSENTS } from "./audit/user-data";
import { IDEMPOTENCY_KEYS_POLICY } from "./contract/retention-policies";
import { IDEMPOTENCY_KEYS } from "./contract/user-data";
import { FEEDBACK_REPORTS_POLICY } from "./feedback/retention-policies";
import { FEEDBACK_REPORTS } from "./feedback/user-data";
import type { RetentionPolicy } from "./jobs/retention-policy";
import {
  AGENT_AUDIT_EVENTS_POLICY,
  MCP_OAUTH_CONNECTIONS_DISCONNECTED_POLICY,
  MCP_SIGN_IN_APPROVALS_POLICY,
  MCP_TOKENS_CLOSED_POLICY,
} from "./modules/ai-data-access/retention-policies";
import {
  AGENT_AUDIT_EVENTS,
  AI_DATA_ACCESS,
  MCP_OAUTH_CONNECTIONS,
  MCP_SIGN_IN_APPROVALS,
  MCP_TOKENS,
} from "./modules/ai-data-access/user-data";
import { BILLING_CUSTOMER, ENTITLEMENT_GRANTS, PLUS_EMAILS } from "./modules/billing/user-data";
import { LEGAL_NOTICES, TERMS_ACCEPTANCES } from "./modules/legal-notices/user-data";
import { NEWS_EMAILS } from "./modules/news-emails/user-data";
import { ACCOUNT_DELETION_TOMBSTONES_POLICY } from "./modules/privacy/retention-policies";
import { SIGN_IN_CODES_EXPIRED_POLICY } from "./modules/sign-in/retention-policies";
import { RATE_LIMIT_BUCKETS_EXPIRED_POLICY } from "./security/retention-policies";
import type { UserDataTable } from "./user-data/user-data";

/**
 * What the shared server itself holds on a person. Every product's `UserData` has these tables
 * beside its own, or an erasure would leave them behind.
 */
export const PLATFORM_USER_DATA: ReadonlyArray<UserDataTable> = [
  AGENT_AUDIT_EVENTS,
  AUDIT_EVENTS,
  CONSENTS,
  TERMS_ACCEPTANCES,
  LEGAL_NOTICES,
  NEWS_EMAILS,
  MCP_TOKENS,
  AI_DATA_ACCESS,
  MCP_OAUTH_CONNECTIONS,
  MCP_SIGN_IN_APPROVALS,
  IDEMPOTENCY_KEYS,
  FEEDBACK_REPORTS,
  ENTITLEMENT_GRANTS,
  PLUS_EMAILS,
  BILLING_CUSTOMER,
];

/** How long the shared server keeps its own rows. Every product runs these beside its own. */
export const PLATFORM_RETENTION: ReadonlyArray<RetentionPolicy> = [
  AUDIT_EVENTS_POLICY,
  AGENT_AUDIT_EVENTS_POLICY,
  MCP_TOKENS_CLOSED_POLICY,
  MCP_OAUTH_CONNECTIONS_DISCONNECTED_POLICY,
  MCP_SIGN_IN_APPROVALS_POLICY,
  IDEMPOTENCY_KEYS_POLICY,
  FEEDBACK_REPORTS_POLICY,
  ACCOUNT_DELETION_TOMBSTONES_POLICY,
  SIGN_IN_CODES_EXPIRED_POLICY,
  RATE_LIMIT_BUCKETS_EXPIRED_POLICY,
];
