import { createHash } from "node:crypto";

import { filterKnownScopes, MCP_SCOPES } from "./scopes.js";
import type { McpScope } from "./scopes.js";

export type { McpScope };

export interface VerifiedToken {
  userId: string;
  tokenId?: string;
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
  findTokenByHash(hash: string): Promise<McpTokenRecord | null>;
  /** Called by the transport once per authenticated request with the number of `tools/call` messages. */
  recordRequest?(tokenId: string, toolCalls: number): Promise<void>;
}

export interface TokenVerifierOptions {
  tokenStore?: McpTokenStoreAdapter;
  expectedAudience?: string;
  authServerUrl?: string;
  /** Dev-only: the one exact token accepted as the dev identity. Never set in production. */
  devToken?: string;
  devUserId?: string;
}

export class AuthenticationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuthenticationError";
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

export function hashPatToken(token: string): string {
  return createHash("sha256").update(token.trim()).digest("hex");
}

export class TokenVerifier {
  private readonly tokenStore?: McpTokenStoreAdapter;
  private readonly expectedAudience: string;
  private readonly authServerUrl: string;
  private readonly devToken?: string;
  private readonly devUserId: string;

  constructor(options: TokenVerifierOptions = {}) {
    this.tokenStore = options.tokenStore;
    this.expectedAudience = options.expectedAudience ?? "flump-mcp";
    this.authServerUrl = options.authServerUrl ?? "https://api.workos.com";
    this.devToken = options.devToken || undefined;
    this.devUserId = options.devUserId ?? "dev_user";
  }

  /** Records one authenticated request (and its `tools/call` count) against a PAT. */
  async recordRequest(tokenId: string, toolCalls: number): Promise<void> {
    await this.tokenStore?.recordRequest?.(tokenId, toolCalls);
  }

  /**
   * RFC 9728 / OAuth 2.1 Protected Resource Metadata
   */
  getOAuthProtectedResourceMetadata() {
    return {
      resource: this.expectedAudience,
      authorization_servers: [this.authServerUrl],
      scopes_supported: [...MCP_SCOPES],
      bearer_methods_supported: ["header"],
    };
  }

  /**
   * Verifies an Authorization header: "Bearer flump_pat_..." or "Bearer <jwt>"
   */
  async verifyAuthorizationHeader(authHeader?: string): Promise<VerifiedToken> {
    // Checks the scheme, then slices: one regex with \s+ then (.*) is slow on a long run of
    // spaces (CodeQL js/polynomial-redos).
    if (!authHeader || !/^bearer\s/i.test(authHeader)) {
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
      return this.verifyPat(token);
    }

    // 2. Dev token (only when explicitly configured; exact match)
    if (this.devToken && token === this.devToken) {
      return {
        userId: this.devUserId,
        scopes: ["mcp:read:anonymized"],
        anonymizeInstitutions: true,
        type: "dev",
      };
    }

    // 3. OAuth JWTs are not verified (no signature check), so they are rejected until
    // the OAuth ticket adds real verification.
    throw new AuthenticationError(
      "OAuth tokens are not accepted. Use a token created in Flump under AI connections.",
    );
  }

  private async verifyPat(token: string): Promise<VerifiedToken> {
    const hash = hashPatToken(token);

    if (this.tokenStore) {
      const record = await this.tokenStore.findTokenByHash(hash);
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
        userId: record.userId,
        tokenId: record.id,
        scopes,
        // Always anonymised at token level: the stored flag no longer decides anything. The server
        // sets it per request from the user's AI data access (showPersonalDetails).
        anonymizeInstitutions: true,
        type: "pat",
      };
    }

    throw new AuthenticationError("This personal access token is not recognised.");
  }
}
