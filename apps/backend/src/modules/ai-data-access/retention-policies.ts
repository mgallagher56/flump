import type { RetentionPolicy } from "../../jobs/retention-policy";

export const AGENT_AUDIT_EVENTS_POLICY: RetentionPolicy = {
  name: "agent_audit_events",
  table: "agent_audit_events",
  where: `"created_at" < $1::timestamptz - interval '13 months'`,
  reason: "AI connection activity is an audit record, kept 13 months (D4)",
};

export const MCP_TOKENS_CLOSED_POLICY: RetentionPolicy = {
  name: "mcp_tokens_closed",
  table: "mcp_tokens",
  // Revoked or expired 13 months ago: every audit row of the token has gone by then as well.
  where: `("revoked_at" < $1::timestamptz - interval '13 months'
           OR "expires_at" < $1::timestamptz - interval '13 months')`,
  reason: "a revoked or expired AI token is kept as long as its audit rows (13 months)",
};

export const MCP_SIGN_IN_APPROVALS_POLICY: RetentionPolicy = {
  name: "mcp_sign_in_approvals",
  table: "mcp_sign_in_approvals",
  where: `"expires_at" < $1::timestamptz`,
  reason: "an approval the AI app did not use within ten minutes does nothing",
};

export const MCP_OAUTH_CONNECTIONS_DISCONNECTED_POLICY: RetentionPolicy = {
  name: "mcp_oauth_connections_disconnected",
  table: "mcp_oauth_connections",
  // A call from an app whose row has gone starts a new connection that waits for approval, so
  // deleting the row never lets a disconnected app back in.
  where: `"revoked_at" < $1::timestamptz - interval '90 days'`,
  reason: "the record of a disconnected AI app is kept 90 days (owner, 24 Dec 2026)",
};
