import { AuthenticationError, AuthorizationError } from "@flump/mcp";
import type { VerifiedOAuthAccess } from "@flump/mcp";
import { Inject, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { IsNull } from "typeorm";
import type { Repository } from "typeorm";
import { recordAuditEvent } from "../../audit/audit-events";
import { grantConsent, withdrawConsent } from "../../audit/consents";
import { AUTH_GATE } from "../../auth/auth-gate";
import type { AuthGate } from "../../auth/auth-gate";
import { isBetaUserIdAllowedByEnv } from "../../auth/beta-access";
import { readMcpAccessConfig } from "../../auth/mcp-access";
import { PlanService } from "../../billing/plan.service";
import { keysetPage } from "../../contract/pagination";
import type { KeysetOrder, PageRequest } from "../../contract/pagination";
import { McpOAuthConnection } from "../../entities/mcp-oauth-connection.entity";
import { FeatureStatesService } from "../../features/feature-states.service";
import { AiDataAccessService } from "../ai-data-access/ai-data-access.service";
import { runAsUserRequest } from "../privacy/user-data-lock";
import type { McpOAuthClaims } from "./mcp-oauth.verifier";

/** What the service uses of its repository. */
type ConnectionRepo = Pick<
  Repository<McpOAuthConnection>,
  "createQueryBuilder" | "findOne" | "manager" | "query"
>;

const REVOKED_MESSAGE =
  "This AI connection was disconnected in Flump. Connect again from your AI app to use it.";
const AI_DATA_ACCESS_MESSAGE =
  'Choose what AI can use in Flump first: Settings, Connect AI, "What AI can use".';

/**
 * A readable name for an OAuth client: the host of a client id metadata document URL (CIMD, for
 * example `claude.ai`), else null. A dynamically registered client's id says nothing readable.
 */
function clientNameFor(clientId: string): string | null {
  try {
    const url = new URL(clientId);
    return url.protocol === "https:" ? url.hostname.slice(0, 128) : null;
  } catch {
    return null;
  }
}

/**
 * AI apps connected through Flump sign-in (OAuth, owner 20 Dec 2026): resolves a verified access
 * token to its connection, applying every check a personal access token gets
 * (McpTokenService.findTokenByHash: kill switch, connectAi rollout flag and the MCP allow-list
 * ceiling, beta membership, terms, Flump Plus) plus the erasure, since a connection is created on
 * first use; and lists and revokes connections for the signed-in person.
 */
@Injectable()
export class McpOAuthConnectionService {
  private readonly logger = new Logger(McpOAuthConnectionService.name);

  constructor(
    @InjectRepository(McpOAuthConnection)
    private readonly repo: ConnectionRepo,
    @Inject(AUTH_GATE) private readonly gate: AuthGate,
    @Inject(FeatureStatesService)
    private readonly features: Pick<FeatureStatesService, "isEnabled">,
    @Inject(PlanService)
    private readonly planService: Pick<PlanService, "isPlusEnforcedFor" | "getEntitlement">,
    @Inject(AiDataAccessService)
    private readonly aiDataAccess: Pick<AiDataAccessService, "forMcp">,
  ) {}

  /**
   * The connection a verified token belongs to, created (with its consent and audit event) on the
   * first call of a new authorization. Refusals: a disconnected connection is 401 (the AI app
   * should sign in again); every other refusal of a valid token is 403 with a code.
   */
  async resolve(claims: McpOAuthClaims): Promise<VerifiedOAuthAccess> {
    const { userId } = claims;
    if (!readMcpAccessConfig(process.env).enabled) {
      throw new AuthorizationError("mcp_disabled", "AI connections are temporarily unavailable.");
    }
    if (!(await this.features.isEnabled("connectAi", userId))) {
      this.logger.warn("mcp_oauth_denied reason=connect_ai_off");
      throw new AuthorizationError("connect_ai_unavailable", "Connect AI is not available yet.");
    }
    const allowedByEnv = isBetaUserIdAllowedByEnv(process.env, userId);
    // A failed read throws, so the request fails rather than passing.
    const answers = await this.gate.answer(userId, {
      erased: true,
      member: !allowedByEnv,
      terms: true,
    });
    if (answers.erased) {
      this.logger.warn("mcp_oauth_denied reason=erased");
      throw new AuthorizationError("account_deleted", "This Flump account has been deleted.");
    }
    if (!allowedByEnv && !answers.member) {
      this.logger.warn("mcp_oauth_denied reason=beta_allowlist");
      throw new AuthorizationError(
        "not_invited",
        "This account has not been invited to the Flump beta.",
      );
    }
    if (!answers.termsAgreed) {
      this.logger.warn("mcp_oauth_denied reason=terms_not_accepted");
      throw new AuthorizationError(
        "terms_not_accepted",
        "Open Flump to read our updated terms or privacy notice. This AI connection will work again once you have.",
      );
    }
    if (await this.planService.isPlusEnforcedFor(userId)) {
      const entitlement = await this.planService.getEntitlement(userId);
      if (!entitlement.plus) {
        this.logger.warn("mcp_oauth_denied reason=plus_required");
        throw new AuthorizationError("plus_required", "Flump Plus is needed to use Connect AI.");
      }
    }

    const existing = await this.find(claims);
    if (existing) {
      return this.accessFor(existing, claims);
    }
    // A new connection is the OAuth form of minting a token: refused while nothing is shared,
    // so no connection or consent is recorded for an AI that could read nothing. An existing one
    // keeps working and lists no data tools, as a token does (the server's per-request gate).
    const access = await this.aiDataAccess.forMcp(userId);
    if (access.dataSets.length === 0) {
      throw new AuthorizationError("ai_data_access_required", AI_DATA_ACCESS_MESSAGE);
    }
    const created = await this.create(claims);
    return this.accessFor(created, claims);
  }

  private accessFor(row: McpOAuthConnection, claims: McpOAuthClaims): VerifiedOAuthAccess {
    if (row.revokedAt) {
      this.logger.warn(`mcp_oauth_denied connectionId=${row.id} reason=revoked`);
      throw new AuthenticationError(REVOKED_MESSAGE, { genuine: true });
    }
    return { userId: row.userId, connectionId: row.id, grantedScopes: claims.grantedScopes };
  }

  private find(claims: McpOAuthClaims): Promise<McpOAuthConnection | null> {
    return this.repo.findOne({
      where: { userId: claims.userId, clientId: claims.clientId, sessionKey: claims.sessionKey },
    });
  }

  /**
   * Inserts the connection with its consent and audit event in one transaction, under the user's
   * write fence (this runs outside the AuthGuard), so it cannot land after an erasure. Two first
   * calls at once: one inserts, the other finds its row.
   */
  private async create(claims: McpOAuthClaims): Promise<McpOAuthConnection> {
    const { userId } = claims;
    const scopes = claims.grantedScopes.filter((s) => /^[A-Za-z0-9:_.-]{1,64}$/.test(s));
    const inserted = await runAsUserRequest(
      userId,
      () =>
        this.repo.manager.transaction(async (m) => {
          const result = await m
            .createQueryBuilder()
            .insert()
            .into(McpOAuthConnection)
            .values({
              userId,
              clientId: claims.clientId,
              clientName: clientNameFor(claims.clientId),
              sessionKey: claims.sessionKey,
              scopes,
            })
            .orIgnore()
            .returning(["id"])
            .execute();
          const id = insertedId(result.raw);
          if (!id) {
            return null;
          }
          await recordAuditEvent(m, {
            userId,
            action: "mcp_connection.connected",
            targetId: id,
            metadata: { scopes },
          });
          await grantConsent(m, {
            userId,
            kind: "ai_access",
            version: scopes.join(",") || "oauth",
            targetId: id,
          });
          return id;
        }),
      { waitForLock: true },
    );
    const row = await this.find(claims);
    if (!row) {
      throw new Error("mcp oauth connection missing after insert");
    }
    if (inserted) {
      this.logger.log(`mcp_oauth_connected connectionId=${row.id}`);
    }
    return row;
  }

  /** One authenticated request: its `tools/call` count and the time. Never fails the request. */
  async recordRequest(connectionId: string, toolCalls: number): Promise<void> {
    await this.repo
      .createQueryBuilder()
      .update(McpOAuthConnection)
      .set({
        totalToolCalls: () => "total_tool_calls + :n",
        lastUsedAt: () => "now()",
      })
      .where("id = :id", { id: connectionId })
      .setParameter("n", toolCalls)
      .execute();
    // BE-06 (D4): use through an AI connection counts as activity for the 24-month rule, at most
    // one write a day per user, as for a token.
    await this.repo
      .query(
        `UPDATE "user_profiles" p SET "last_active_at" = now()
         FROM "mcp_oauth_connections" c
         WHERE c."id" = $1 AND p."user_id" = c."user_id"
           AND p."last_active_at" < now() - interval '1 day'`,
        [connectionId],
      )
      .catch(() => undefined);
  }

  /** One page of the person's connections, newest first (GET /mcp-connections). */
  async listPage(userId: string, page: PageRequest) {
    const qb = this.repo.createQueryBuilder("c").where("c.userId = :userId", { userId });
    const { items, nextCursor } = await keysetPage(qb, CONNECTION_ORDER, page);
    return { items: items.map((row) => toConnectionListItem(row)), nextCursor };
  }

  /**
   * Revokes one of the person's connections. Another person's connection is the same 404 as a
   * missing one. Revoking twice keeps the first time and records nothing new.
   */
  async revoke(userId: string, id: string) {
    const row = await this.repo.findOne({ where: { id, userId } });
    if (!row) {
      throw new NotFoundException("AI connection not found.");
    }
    if (row.revokedAt) {
      return { success: true };
    }
    const now = new Date();
    await this.repo.manager.transaction(async (m) => {
      const result = await m
        .getRepository(McpOAuthConnection)
        .update({ id, userId, revokedAt: IsNull() }, { revokedAt: now });
      if ((result.affected ?? 0) !== 1) {
        return;
      }
      await recordAuditEvent(m, { userId, action: "mcp_connection.revoked", targetId: id });
      await withdrawConsent(m, { userId, kind: "ai_access", targetId: id }, now);
    });
    return { success: true };
  }
}

/** The id RETURNING gave for the inserted row, or null when the insert was ignored (a conflict). */
function insertedId(raw: unknown): string | null {
  const first: unknown = Array.isArray(raw) ? raw[0] : undefined;
  if (
    typeof first === "object" &&
    first !== null &&
    "id" in first &&
    typeof first.id === "string"
  ) {
    return first.id;
  }
  return null;
}

/** GET /mcp-connections order: newest first, id as tiebreak. */
const CONNECTION_ORDER: KeysetOrder = {
  keys: [
    { column: '"c"."created_at"', kind: "timestamp" },
    { column: '"c"."id"', kind: "uuid" },
  ],
  direction: "DESC",
};

/** One row of GET /mcp-connections: never the session key. */
function toConnectionListItem(row: McpOAuthConnection) {
  return {
    id: row.id,
    clientId: row.clientId,
    clientName: row.clientName,
    scopes: row.scopes,
    lastUsedAt: row.lastUsedAt,
    totalToolCalls: row.totalToolCalls,
    createdAt: row.createdAt,
    isRevoked: row.revokedAt !== null,
    revokedAt: row.revokedAt,
  };
}
