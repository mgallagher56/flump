import { BankConnection } from "../../entities/bank-connection.entity";
import { BankOAuthState } from "../../entities/bank-oauth-state.entity";
import { GIVEN_ONCE, table } from "../../user-data/user-data";
import { institutionDisplayName } from "./institution-display-name";

export const BANK_CONNECTIONS = table({
  entity: BankConnection,
  key: "bankConnections",
  deleteOnErasure: true,
  export: {
    shape: "rows",
    columns: [
      "id",
      "institutionId",
      "institutionName",
      "status",
      "authType",
      "expiresAt",
      "lastSyncedAt",
      "createdAt",
      "updatedAt",
    ],
    derived: {
      institutionName: {
        from: "institutionId",
        compute: (id) => institutionDisplayName(String(id)),
        reason: "a fixed lookup from institutionId, so not stored (E36 decision D2)",
      },
    },
    excluded: {
      userId: GIVEN_ONCE,
      accessToken: "secret: a bank credential, never exported",
      refreshToken: "secret: a bank credential, never exported",
      syncStartedAt: "operational: the sync lease, cleared when each sync ends",
    },
    orderBy: ["id"],
    batchSize: 500,
    holds: "data",
  },
  reset: {
    kind: "financial-clear",
    reason: "bank links carry credentials to financial data; consent is revoked first",
  },
  valueMap: {
    noUserFacts:
      "credentials and status of a bank link for the deferred bank sync; no fact about the person's money",
    columns: [
      "id",
      "userId",
      "institutionId",
      "status",
      "accessToken",
      "refreshToken",
      "expiresAt",
      "authType",
      "lastSyncedAt",
      "syncStartedAt",
      "createdAt",
      "updatedAt",
    ],
  },
});

export const BANK_OAUTH_STATES = table({
  entity: BankOAuthState,
  key: "bankOAuthStates",
  deleteOnErasure: true,
  export: {
    shape: "rows",
    columns: ["id", "institutionId", "expiresAt", "createdAt"],
    excluded: {
      userId: GIVEN_ONCE,
      stateHash: "secret: identifies a pending bank consent, never exported",
      codeVerifier: "secret: the PKCE verifier for a pending bank consent, never exported",
      redirectUri: "server configuration, not the user's data",
    },
    orderBy: ["id"],
    batchSize: 500,
    holds: "bookkeeping",
  },
  reset: {
    kind: "revoke",
    reason: "a pending bank consent could link a bank after the reset; it is cancelled",
  },
  valueMap: {
    noUserFacts: "a pending bank consent, kept for minutes while the bank redirects back",
    columns: [
      "id",
      "userId",
      "institutionId",
      "stateHash",
      "codeVerifier",
      "redirectUri",
      "expiresAt",
      "createdAt",
    ],
  },
});
