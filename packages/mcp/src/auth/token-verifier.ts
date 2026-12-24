import { createHash } from "node:crypto";

import { filterKnownScopes, mcpScopesFromOAuth, OAUTH_SCOPES_SUPPORTED } from "./scopes.js";
import type { McpScope } from "./scopes.js";

export type { McpScope };

export interface VerifiedToken {
  userId: string;
  tokenId?: string;
  /**
   * The OAuth connection (one AI app, one authorization) a `type: "oauth"` token belongs to: the
   * key its rate limits, usage and audit rows are kept under, as `tokenId` is for a PAT.
   */
  connectionId?: string;
  scopes: Array<McpScope>;
  /**
   * Whether names and the user's own text are hidden. True as verified; `createFlumpMcpServer`
   * sets it per request to the opposite of the user's AI data access `showPersonalDetails`.
   */
  anonymizeInstitutions: boolean;
  type: "pat" | "oauth" | "dev";
}

export interface McpTokenRecord {
  id: string;
  userId: string;
  tokenHash: string;
  scopes: Array<string>;
  /** Stored on the token at minting; no longer read (AI data access decides, 20 Dec 2026). */
  anonymizeInstitutions: boolean;
  expiresAt: Date | null;
  revokedAt: Date | null;
}

export interface McpTokenStoreAdapter {
  /** The token, or null. Every refusal here counts as a guess against the caller's address. */
  findTokenByHash(hash: string): Promise<McpTokenRecord | null>;
  /**
   * Refuses a live, genuine token whose owner may not use it now, by throwing AuthorizationError.
   * Asked after the token's rate limit: such a refusal is not a guess, so a host must throw it
   * here and not in `findTokenByHash`, where nothing would limit it.
   */
  authorizeToken?(record: McpTokenRecord): Promise<void>;
  /** Called by the transport once per authenticated request with the number of `tools/call` messages. */
  recordRequest?(tokenId: string, toolCalls: number): Promise<void>;
}

/** What the host's OAuth verifier returns for an access token it has verified and accepted. */
export interface VerifiedOAuthAccess {
  userId: string;
  connectionId: string;
  /**
   * Whether this connection may propose changes for the person to review, which approving it in
   * Flump allows. The scopes the token claims are never read.
   */
  allowProposals: boolean;
}

/** A credential known to be genuine, before anything decides whether it may be used. */
export interface IdentifiedCaller<T = VerifiedToken> {
  /** The key the caller's rate limit is kept under: every caller has one, whatever comes next. */
  limitKey: string;
  /** Decides whether the caller may continue. Throws the refusal when they may not. */
  resolve(): Promise<T>;
}

/**
 * OAuth access tokens (owner, 20 Dec 2026: sign in with Flump from ChatGPT and Claude), in two
 * steps so the transport can limit the caller between them. `identifyAccessToken` verifies the JWT
 * (signature against the authorization server's keys, issuer, audience, expiry), throws
 * AuthenticationError for one it does not accept, and names the authorization the token was issued
 * under. `resolve` then finds the connection: it throws AuthenticationError for one the person
 * disconnected, ConnectionNotApprovedError for one waiting for their approval in Flump, and
 * AuthorizationError for any other refusal; any other error fails the request (fail closed).
 */
export interface McpOAuthAdapter {
  /** The protected resource: the public MCP URL, which every accepted token's audience names. */
  resource: string;
  /** The authorization server (issuer) clients are sent to. */
  issuer: string;
  identifyAccessToken(token: string): Promise<IdentifiedCaller<VerifiedOAuthAccess>>;
  /** Called once per authenticated request with the number of `tools/call` messages. */
  recordRequest?(connectionId: string, toolCalls: number): Promise<void>;
}

export interface TokenVerifierOptions {
  tokenStore?: McpTokenStoreAdapter;
  /** OAuth access tokens. Absent (the default): every JWT is refused. */
  oauth?: McpOAuthAdapter;
  /** Dev-only: the one exact token accepted as the dev identity. Never set in production. */
  devToken?: string;
  devUserId?: string;
}

/** "Bearer" (any case) followed by a space or tab, read from the first seven characters only. */
function hasBearerScheme(authHeader: string): boolean {
  const head = authHeader.slice(0, BEARER_PREFIX_LENGTH).toLowerCase();
  return head === "bearer " || head === "bearer\t";
}

const BEARER_PREFIX_LENGTH = "bearer ".length;

export class AuthenticationError extends Error {
  /**
   * True when the credential was genuine (an OAuth token with a valid signature that has expired or
   * whose connection was disconnected): not a guess, so it does not count towards the failed-attempt
   * limit per IP. AI apps call from shared addresses and refresh their five-minute tokens, so an
   * expired token must not lock other people out.
   */
  readonly genuine: boolean;

  constructor(message: string, options: { genuine?: boolean } = {}) {
    super(message);
    this.name = "AuthenticationError";
    this.genuine = options.genuine === true;
  }
}

export class AuthorizationError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "AuthorizationError";
  }
}

/**
 * A valid OAuth access token whose connection the person has not approved in Flump yet (security
 * review, 21 Dec 2026). `/mcp` answers the handshake and one tool that says to approve it, so the AI
 * app reads as connected and does not send the person to sign in again; other routes answer 403.
 */
export class ConnectionNotApprovedError extends AuthorizationError {
  constructor(message: string) {
    super(CONNECTION_NOT_APPROVED, message);
    this.name = "ConnectionNotApprovedError";
  }
}

export const CONNECTION_NOT_APPROVED = "connection_not_approved";

/** The JSON-RPC error code for a connection waiting for approval (the server error range). */
export const CONNECTION_NOT_APPROVED_RPC_CODE = -32_001;

/** Options for one verification. */
export interface VerifyOptions {
  /**
   * Personal access tokens only (the local server's REST routes): a JWT is refused before the
   * OAuth adapter is asked, so it records no connection, consent or audit row.
   */
  patOnly?: boolean;
}

export const PAT_ONLY_MESSAGE = "This route takes a token created in Flump under AI connections.";

/** Three base64url parts: the compact JWS form an OAuth access token takes. */
const JWT_SHAPE = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

export function hashPatToken(token: string): string {
  return createHash("sha256").update(token.trim()).digest("hex");
}

export class TokenVerifier {
  private readonly tokenStore?: McpTokenStoreAdapter;
  private readonly oauth?: McpOAuthAdapter;
  private readonly devToken?: string;
  private readonly devUserId: string;

  constructor(options: TokenVerifierOptions = {}) {
    this.tokenStore = options.tokenStore;
    this.oauth = options.oauth;
    this.devToken = options.devToken || undefined;
    this.devUserId = options.devUserId ?? "dev_user";
  }

  /** Records one authenticated request (and its `tools/call` count) against a PAT. */
  async recordRequest(tokenId: string, toolCalls: number): Promise<void> {
    await this.tokenStore?.recordRequest?.(tokenId, toolCalls);
  }

  /** Records one authenticated request (and its `tools/call` count) against an OAuth connection. */
  async recordConnectionRequest(connectionId: string, toolCalls: number): Promise<void> {
    await this.oauth?.recordRequest?.(connectionId, toolCalls);
  }

  /**
   * RFC 9728 protected resource metadata, or null while OAuth is off (no metadata is served then).
   */
  getOAuthProtectedResourceMetadata() {
    if (!this.oauth) {
      return null;
    }
    return {
      resource: this.oauth.resource,
      authorization_servers: [this.oauth.issuer],
      bearer_methods_supported: ["header"],
      scopes_supported: [...OAUTH_SCOPES_SUPPORTED],
    };
  }

  /**
   * Verifies an Authorization header in one go, with no rate limit between the steps. A transport
   * uses `identifyAuthorizationHeader`, so that callers who end up refused are limited too.
   */
  async verifyAuthorizationHeader(
    authHeader?: string,
    options: VerifyOptions = {},
  ): Promise<VerifiedToken> {
    return (await this.identifyAuthorizationHeader(authHeader, options)).resolve();
  }

  /**
   * Checks that an Authorization header ("Bearer flump_pat_..." or "Bearer <jwt>") holds a genuine
   * credential and says whose limit it counts against. The caller is accepted only by `resolve`.
   */
  async identifyAuthorizationHeader(
    authHeader?: string,
    options: VerifyOptions = {},
  ): Promise<IdentifiedCaller> {
    // Checks the scheme with plain string tests, then slices: no regex runs on the header, so a long
    // or crafted value cannot make matching slow (CodeQL js/polynomial-redos, Semgrep regex_dos).
    if (!authHeader || !hasBearerScheme(authHeader)) {
      throw new AuthenticationError(
        "Missing or malformed Authorization header. Expected: Bearer <token>",
      );
    }

    const token = authHeader.slice("bearer".length).trim();
    if (!token) {
      throw new AuthenticationError("Empty Bearer token provided.");
    }

    // 1. Personal Access Token (PAT)
    if (token.startsWith("flump_pat_")) {
      return this.identifyPat(token);
    }

    // 2. Dev token (only when explicitly configured; exact match)
    if (this.devToken && token === this.devToken) {
      const verified: VerifiedToken = {
        userId: this.devUserId,
        scopes: ["mcp:read:anonymized"],
        anonymizeInstitutions: true,
        type: "dev",
      };
      return { limitKey: `usr:${verified.userId}`, resolve: async () => verified };
    }

    // A route for personal access tokens alone refuses a JWT before anything resolves it.
    if (options.patOnly) {
      throw new AuthenticationError(PAT_ONLY_MESSAGE);
    }

    // 3. OAuth access token (a JWT), verified by the host only when OAuth is on. Off, every JWT
    // is refused: nothing here ever reads a JWT without its signature checked.
    if (this.oauth && JWT_SHAPE.test(token)) {
      const identified = await this.oauth.identifyAccessToken(token);
      return {
        limitKey: `conn:${identified.limitKey}`,
        resolve: async () => {
          const access = await identified.resolve();
          return {
            userId: access.userId,
            connectionId: access.connectionId,
            scopes: mcpScopesFromOAuth(access.allowProposals === true),
            // As for a PAT: the server sets it per request from the user's AI data access.
            anonymizeInstitutions: true,
            type: "oauth",
          };
        },
      };
    }

    throw new AuthenticationError(
      "This token is not accepted. Connect with Flump sign-in, or use a token created in Flump under AI connections.",
    );
  }

  private async identifyPat(token: string): Promise<IdentifiedCaller> {
    const hash = hashPatToken(token);

    const store = this.tokenStore;
    if (store) {
      const record = await store.findTokenByHash(hash);
      if (!record) {
        throw new AuthenticationError("This personal access token is not recognised.");
      }

      if (record.revokedAt) {
        throw new AuthenticationError("This AI connection token has been revoked.");
      }

      // S2: every token is minted with an expiry, so a row without one (or with an unreadable
      // one) is refused rather than treated as never expiring.
      const expiresAtMs = record.expiresAt ? new Date(record.expiresAt).getTime() : Number.NaN;
      if (Number.isNaN(expiresAtMs)) {
        throw new AuthenticationError("This AI connection token has no expiry. Create a new one.");
      }
      // Valid only while now is before the expiry (as for a JWT exp), so refused at the instant itself.
      if (expiresAtMs <= Date.now()) {
        throw new AuthenticationError("This AI connection token has expired.");
      }

      const scopes = filterKnownScopes(record.scopes ?? ["mcp:read:anonymized"]);

      return {
        limitKey: `tok:${record.id}`,
        resolve: async () => {
          await store.authorizeToken?.(record);
          return {
            userId: record.userId,
            tokenId: record.id,
            scopes,
            // Always anonymised at token level: the stored flag no longer decides anything. The
            // server sets it per request from the user's AI data access (showPersonalDetails).
            anonymizeInstitutions: true,
            type: "pat",
          };
        },
      };
    }

    throw new AuthenticationError("This personal access token is not recognised.");
  }
}
