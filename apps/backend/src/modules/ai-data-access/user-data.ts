import { AgentAuditEvent } from "../../entities/agent-audit-event.entity";
import { AiDataAccess } from "../../entities/ai-data-access.entity";
import { McpOAuthConnection } from "../../entities/mcp-oauth-connection.entity";
import { McpSignInApproval } from "../../entities/mcp-sign-in-approval.entity";
import { McpToken } from "../../entities/mcp-token.entity";
import { GIVEN_ONCE, table } from "../../user-data/user-data";

export const AI_DATA_ACCESS = table({
  entity: AiDataAccess,
  key: "aiDataAccess",
  deleteOnErasure: true,
  export: {
    shape: "object",
    columns: ["dataSets", "showPersonalDetails", "version", "createdAt", "updatedAt"],
    excluded: {
      id: "internal row id, never shown",
      userId: GIVEN_ONCE,
    },
    orderBy: ["createdAt"],
    batchSize: 1,
    holds: "bookkeeping",
  },
  reset: {
    kind: "revoke",
    reason:
      "what AI may read; a reset revokes every AI token and withdraws AI consent, so the choices go back to nothing shared",
  },
  valueMap: {
    noUserFacts:
      "the person's choices about what AI may read (data sets and personal details), not a fact about their money",
    columns: [
      "id",
      "userId",
      "dataSets",
      "showPersonalDetails",
      "version",
      "createdAt",
      "updatedAt",
    ],
  },
});

export const AGENT_AUDIT_EVENTS = table({
  entity: AgentAuditEvent,
  key: "agentAuditEvents",
  deleteOnErasure: true,
  export: {
    shape: "rows",
    columns: [
      "id",
      "tokenId",
      "connectionId",
      "clientName",
      "toolName",
      "scopesUsed",
      "outcome",
      "errorCode",
      "latencyMs",
      "responseBytes",
      "createdAt",
    ],
    excluded: {
      userId: GIVEN_ONCE,
      argsFingerprint: "a keyed hash with no meaning outside the server, not the arguments",
    },
    orderBy: ["id"],
    batchSize: 500,
    holds: "data",
  },
  reset: {
    kind: "keep",
    reason:
      "security log of what agents did (tool names, timings, no amounts); kept 13 months so the person can still see past agent access",
  },
  valueMap: {
    noUserFacts: "a security log of what agents did: tool names and timings, no amounts",
    columns: [
      "id",
      "userId",
      "tokenId",
      "connectionId",
      "clientName",
      "toolName",
      "scopesUsed",
      "outcome",
      "errorCode",
      "latencyMs",
      "responseBytes",
      "argsFingerprint",
      "createdAt",
    ],
  },
});

export const MCP_TOKENS = table({
  entity: McpToken,
  key: "mcpTokens",
  deleteOnErasure: true,
  export: {
    shape: "rows",
    columns: [
      "id",
      "name",
      "tokenPrefix",
      "scopes",
      "anonymizeInstitutions",
      "expiresAt",
      "lastUsedAt",
      "totalToolCalls",
      "revokedAt",
      "createdAt",
    ],
    excluded: {
      userId: GIVEN_ONCE,
      tokenHash: "secret: the hash that authenticates the token, never exported",
    },
    orderBy: ["id"],
    batchSize: 500,
    holds: "data",
  },
  reset: {
    kind: "revoke",
    reason: "an agent token reads financial data; a reset must not leave a working one behind",
  },
  valueMap: {
    noUserFacts: "an agent access token and its settings, not a fact about the person's money",
    columns: [
      "id",
      "userId",
      "name",
      "tokenHash",
      "tokenPrefix",
      "scopes",
      "anonymizeInstitutions",
      "expiresAt",
      "lastUsedAt",
      "totalToolCalls",
      "revokedAt",
      "createdAt",
    ],
  },
});

export const MCP_OAUTH_CONNECTIONS = table({
  entity: McpOAuthConnection,
  key: "mcpOAuthConnections",
  deleteOnErasure: true,
  export: {
    shape: "rows",
    columns: [
      "id",
      "clientId",
      "clientName",
      "scopes",
      "lastUsedAt",
      "totalToolCalls",
      "approvedAt",
      "allowProposals",
      "revokedAt",
      "createdAt",
    ],
    excluded: {
      userId: GIVEN_ONCE,
      sessionKey:
        "a hash of the AuthKit authorization id, used only to match tokens to the connection",
      signInId: "a random id that matches tokens to the sign-in the person approved",
      updatedAt: "the version an edit is checked against, not a fact about the connection",
      authorizationEndedAt:
        "whether the sign-in service has been told of the disconnect, which revokedAt records",
    },
    orderBy: ["id"],
    batchSize: 500,
    holds: "data",
  },
  reset: {
    // Not deleted: a token the AI app already holds stays valid until it expires, so a deleted row
    // would be made again on its next call. resetFinancialData revokes every row instead
    // (approved and waiting), which refuses that sign-in for good, then ends it at WorkOS.
    kind: "keep",
    reason:
      "an AI app's connection; a reset revokes it in place (resetFinancialData), since deleting the row would let the app's still-valid sign-in reconnect on its next call",
  },
  valueMap: {
    noUserFacts:
      "an AI app the person connected by signing in and its use, not a fact about their money",
    columns: [
      "id",
      "userId",
      "clientId",
      "clientName",
      "sessionKey",
      "signInId",
      "scopes",
      "lastUsedAt",
      "totalToolCalls",
      "approvedAt",
      "allowProposals",
      "revokedAt",
      "authorizationEndedAt",
      "createdAt",
      "updatedAt",
    ],
  },
});

export const MCP_SIGN_IN_APPROVALS = table({
  entity: McpSignInApproval,
  key: "mcpSignInApprovals",
  deleteOnErasure: true,
  export: {
    shape: "rows",
    columns: ["id", "clientId", "expiresAt", "createdAt"],
    excluded: { userId: GIVEN_ONCE },
    orderBy: ["id"],
    batchSize: 500,
    holds: "bookkeeping",
  },
  reset: {
    kind: "revoke",
    reason: "an approval not used yet could connect an AI app after the reset; it is cancelled",
  },
  valueMap: {
    noUserFacts: "an AI app approved while signing in, kept for minutes until its first call",
    columns: ["id", "userId", "clientId", "expiresAt", "createdAt"],
  },
});
