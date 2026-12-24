import { createHash } from "node:crypto";
import { AuthenticationError } from "@flump/mcp";
import { Logger } from "@nestjs/common";
import { createRemoteJWKSet, errors, jwtVerify } from "jose";
import type { JWTPayload, JWTVerifyGetKey } from "jose";
import { readMcpOAuthConfig } from "../../auth/mcp-oauth.config";

/** What an AuthKit MCP access token says once its signature and claims are checked. */
export interface McpOAuthClaims {
  /** The WorkOS user id (`sub`): the same id a web session resolves to (WorkOsJwtVerifier). */
  userId: string;
  /** The OAuth client (`client_id`, else `azp`). */
  clientId: string;
  /** SHA-256 of `sid`, the AuthKit authorization the token was issued under. */
  sessionKey: string;
  /** The scopes the token claims: kept on a new connection as a record only, never read for access. */
  claimedScopes: Array<string>;
  /** When the token was issued (`iat`); null when it does not say. */
  issuedAt: Date | null;
}

/** The algorithms AuthKit signs with. `none` and every HMAC algorithm are never accepted. */
const MCP_OAUTH_ALGORITHMS = ["RS256", "ES256"];

const MAX_CLIENT_ID = 512;

/** Seconds of clock drift allowed on `exp` and `nbf`. */
export const MCP_OAUTH_CLOCK_TOLERANCE_SECONDS = 30;

/**
 * The AuthKit key set while OAuth is on (null while off). A provider of its own so a test can put
 * a local key set in its place; production always fetches `<issuer>/oauth2/jwks`.
 */
export const MCP_OAUTH_KEYS = "MCP_OAUTH_KEYS";

export function mcpOAuthKeysFor(env: Record<string, string | undefined>): JWTVerifyGetKey | null {
  const config = readMcpOAuthConfig(env);
  // jose caches the key set and refetches it at most every 30 s when it meets an unknown key id.
  return config.enabled ? createRemoteJWKSet(new URL(config.jwksUrl)) : null;
}

/** The scopes in `scope` (a space-separated string, RFC 9068) or `scp` (an array of strings). */
function claimedScopes(payload: JWTPayload): Array<string> {
  if (typeof payload.scope === "string") {
    return payload.scope.split(" ").filter(Boolean);
  }
  if (Array.isArray(payload.scp)) {
    return payload.scp.filter((s): s is string => typeof s === "string");
  }
  return [];
}

function clientIdOf(payload: JWTPayload): string | null {
  const raw = typeof payload.client_id === "string" ? payload.client_id : payload.azp;
  if (typeof raw !== "string" || raw.length === 0 || raw.length > MAX_CLIENT_ID) {
    return null;
  }
  return raw;
}

class ClaimRefused extends Error {
  constructor(readonly claim: string) {
    super(`claim refused: ${claim}`);
  }
}

/**
 * Verifies an AuthKit access token for the MCP server (owner, 20 Dec 2026): the signature against
 * the AuthKit key set, an allowed algorithm, the issuer (the AuthKit domain), the audience (exactly
 * the MCP resource URL, the Resource Indicator), `exp` (and `nbf` when present), a `sub`, a `sid`
 * and a client id. Refused as well: a token for an AI agent identity (`sub_profile` "ai_agent", as
 * WorkOS advises) and a token issued to Flump's own web app client (a web session is never an MCP
 * credential). A web session token has no audience, so the audience check refuses it too.
 *
 * Every refusal is an AuthenticationError with one fixed message; the reason is logged as a jose
 * code or a claim name, never a claim value or the token. A token whose signature checked out but
 * that has expired is marked genuine: not a guess (see AuthenticationError.genuine).
 */
export class McpOAuthJwtVerifier {
  private readonly logger = new Logger(McpOAuthJwtVerifier.name);

  constructor(
    private readonly opts: {
      jwks: JWTVerifyGetKey;
      issuer: string;
      audience: string;
      /** Flump's own WorkOS client id: a token issued to it is a web session, never accepted here. */
      webClientId?: string;
    },
  ) {}

  async verify(token: string): Promise<McpOAuthClaims> {
    try {
      const { payload } = await jwtVerify(token, this.opts.jwks, {
        issuer: this.opts.issuer,
        audience: this.opts.audience,
        algorithms: MCP_OAUTH_ALGORITHMS,
        requiredClaims: ["exp", "sub", "sid"],
        // A little give for clock drift between AuthKit and this server on exp and nbf.
        clockTolerance: MCP_OAUTH_CLOCK_TOLERANCE_SECONDS,
      });
      if (typeof payload.sub !== "string" || payload.sub.length === 0) {
        throw new ClaimRefused("sub");
      }
      if (typeof payload.sid !== "string" || payload.sid.length === 0) {
        throw new ClaimRefused("sid");
      }
      if (payload.sub_profile === "ai_agent") {
        throw new ClaimRefused("sub_profile");
      }
      const clientId = clientIdOf(payload);
      if (!clientId) {
        throw new ClaimRefused("client_id");
      }
      if (this.opts.webClientId !== undefined && clientId === this.opts.webClientId) {
        throw new ClaimRefused("client_id");
      }
      return {
        userId: payload.sub,
        clientId,
        sessionKey: createHash("sha256").update(payload.sid).digest("hex"),
        claimedScopes: claimedScopes(payload),
        issuedAt: typeof payload.iat === "number" ? new Date(payload.iat * 1000) : null,
      };
    } catch (error) {
      const code =
        error instanceof ClaimRefused
          ? `claim=${error.claim}`
          : error instanceof errors.JOSEError
            ? error.code
            : "unknown";
      this.logger.warn(`mcp oauth token refused: ${code}`);
      // jose checks the signature before the claims, so an expired token was genuinely issued.
      throw new AuthenticationError("This sign-in has expired or is not valid. Connect again.", {
        genuine: error instanceof errors.JWTExpired,
      });
    }
  }
}
