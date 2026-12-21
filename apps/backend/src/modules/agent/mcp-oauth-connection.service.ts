import { AuthenticationError, AuthorizationError, ConnectionNotApprovedError } from "@flump/mcp";
import type { VerifiedOAuthAccess } from "@flump/mcp";
import {
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { IsNull } from "typeorm";
import type { Repository } from "typeorm";
import { recordAuditEvent } from "../../audit/audit-events";
import { grantConsent, withdrawConsent } from "../../audit/consents";
import { AUTH_GATE } from "../../auth/auth-gate";
import type { AuthGate } from "../../auth/auth-gate";
import { isBetaUserIdAllowedByEnv } from "../../auth/beta-access";
import { readMcpAccessConfig } from "../../auth/mcp-access";
import {
  cimdHostOf,
  isMcpOAuthClientAllowed,
  readMcpOAuthClientHosts,
} from "../../auth/mcp-oauth.config";
import { PlanService } from "../../billing/plan.service";
import { preconditionFailed } from "../../contract/etag";
import { keysetPage } from "../../contract/pagination";
import type { KeysetOrder, PageRequest } from "../../contract/pagination";
import { McpOAuthConnection } from "../../entities/mcp-oauth-connection.entity";
import { FeatureStatesService } from "../../features/feature-states.service";
import { AiDataAccessService } from "../ai-data-access/ai-data-access.service";
import { runAsUserRequest } from "../privacy/user-data-lock";
import { fetchCimdClientName } from "./cimd-client-name";
import type { CimdFetch } from "./cimd-client-name";
import type { McpOAuthClaims } from "./mcp-oauth.verifier";

/** What the service uses of its repository. */
type ConnectionRepo = Pick<
  Repository<McpOAuthConnection>,
  "createQueryBuilder" | "findOne" | "manager" | "query"
>;

/** The injection token for the fetch a CIMD client name is read with (tests put a stand-in). */
export const CIMD_FETCH = "CIMD_FETCH";

const REVOKED_MESSAGE =
  "This AI connection was disconnected in Flump. Connect again from your AI app, then approve it in Flump.";
/** What the AI app shows while the person has not approved the connection in Flump. */
export const NOT_APPROVED_MESSAGE = "Open Flump, go to Connect AI and approve this connection.";
const TOO_MANY_MESSAGE =
  "This account has too many AI connections. Open Flump, go to Connect AI and disconnect one you no longer use.";
const CLIENT_NOT_ALLOWED_MESSAGE = "This AI app cannot connect to Flump.";

/** Connections not disconnected (waiting or approved) a person may have at once. */
export const MAX_LIVE_CONNECTIONS_PER_USER = 10;
/** The same for one AI app of one person (each sign-in from the app is its own connection). */
export const MAX_LIVE_CONNECTIONS_PER_CLIENT = 3;

/** The status a connection shows: waiting for approval, approved, or disconnected. */
export type McpConnectionStatus = "pending" | "approved" | "revoked";

export function connectionStatus(
  row: Pick<McpOAuthConnection, "approvedAt" | "revokedAt">,
): McpConnectionStatus {
  if (row.revokedAt) {
    return "revoked";
  }
  return row.approvedAt ? "approved" : "pending";
}

const sameMillisecond = (a: Date, b: Date) => a.getTime() === b.getTime();

const notFound = () => new NotFoundException("AI connection not found.");
const revokedConflict = () =>
  new ConflictException({
    code: "connection_revoked",
    message: "This AI app was disconnected. Connect it again from the app, then approve it here.",
  });
const notApprovedConflict = () =>
  new ConflictException({
    code: "connection_not_approved",
    message: "Approve this AI app before you change what it can do.",
  });

/**
 * AI apps connected through Flump sign-in (OAuth, owner 20 Dec 2026): resolves a verified access
 * token to its connection, and lists, approves, changes and revokes connections for the signed-in
 * person.
 *
 * Every new connection waits for the person's approval in Flump before it can read anything
 * (security review, 21 Dec 2026): the first verified call of a new authorization records the
 * connection as waiting and is refused with a message the AI app shows. Approving records the
 * `ai_access` consent. A connection gets every check a personal access token gets
 * (McpTokenService.findTokenByHash: kill switch, connectAi rollout flag and the MCP allow-list
 * ceiling, beta membership, terms, Flump Plus) plus the erasure. A disconnected or waiting
 * connection is reported before the membership, terms and plan checks, so the AI app is told the
 * reason the person can act on.
 */
@Injectable()
export class McpOAuthConnectionService {
  private readonly logger = new Logger(McpOAuthConnectionService.name);
  private readonly clientHosts = readMcpOAuthClientHosts(process.env);

  constructor(
    @InjectRepository(McpOAuthConnection)
    private readonly repo: ConnectionRepo,
    @Inject(AUTH_GATE) private readonly gate: AuthGate,
    @Inject(FeatureStatesService)
    private readonly features: Pick<FeatureStatesService, "isEnabled">,
    @Inject(PlanService)
    private readonly planService: Pick<PlanService, "isPlusEnforcedFor" | "getEntitlement">,
    @Inject(AiDataAccessService)
    private readonly aiDataAccess: Pick<AiDataAccessService, "assertAnyShared">,
    // The global fetch unless a test provides one: only ever called for an allow-listed host.
    @Optional() @Inject(CIMD_FETCH) private readonly cimdFetch?: CimdFetch,
  ) {}

  /**
   * The connection a verified token belongs to. A new authorization is recorded waiting for
   * approval and refused. Refusals: a disconnected connection is 401 (the AI app should sign in
   * again, which makes a new connection that waits for approval); a waiting one is
   * ConnectionNotApprovedError; every other refusal of a valid token is 403 with a code.
   */
  async resolve(claims: McpOAuthClaims): Promise<VerifiedOAuthAccess> {
    const { userId } = claims;
    if (!readMcpAccessConfig(process.env).enabled) {
      throw new AuthorizationError("mcp_disabled", "AI connections are temporarily unavailable.");
    }
    if (!isMcpOAuthClientAllowed(claims.clientId, this.clientHosts)) {
      this.logger.warn("mcp_oauth_denied reason=client_not_allowed");
      throw new AuthorizationError("client_not_allowed", CLIENT_NOT_ALLOWED_MESSAGE);
    }
    const existing = await this.find(claims);
    if (existing?.revokedAt) {
      this.logger.warn(`mcp_oauth_denied connectionId=${existing.id} reason=revoked`);
      throw new AuthenticationError(REVOKED_MESSAGE, { genuine: true });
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
    if (!(await this.features.isEnabled("connectAi", userId))) {
      this.logger.warn("mcp_oauth_denied reason=connect_ai_off");
      throw new AuthorizationError("connect_ai_unavailable", "Connect AI is not available yet.");
    }
    const isMember = allowedByEnv || answers.member === true;
    if (!existing) {
      // Someone who cannot use Flump could never approve it, so no connection is recorded.
      if (!isMember) {
        this.notInvited();
      }
      const created = await this.createPending(claims);
      this.logger.warn(`mcp_oauth_denied connectionId=${created.id} reason=not_approved`);
      throw new ConnectionNotApprovedError(NOT_APPROVED_MESSAGE);
    }
    if (!existing.approvedAt) {
      this.logger.warn(`mcp_oauth_denied connectionId=${existing.id} reason=not_approved`);
      throw new ConnectionNotApprovedError(NOT_APPROVED_MESSAGE);
    }
    if (!isMember) {
      this.notInvited();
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
    // An approved connection keeps working while nothing is shared and lists no data tools, as a
    // token does (the server's per-request gate).
    return {
      userId: existing.userId,
      connectionId: existing.id,
      allowProposals: existing.allowProposals,
    };
  }

  private notInvited(): never {
    this.logger.warn("mcp_oauth_denied reason=beta_allowlist");
    throw new AuthorizationError(
      "not_invited",
      "This account has not been invited to the Flump beta.",
    );
  }

  private find(claims: McpOAuthClaims): Promise<McpOAuthConnection | null> {
    return this.repo.findOne({
      where: { userId: claims.userId, clientId: claims.clientId, sessionKey: claims.sessionKey },
    });
  }

  /**
   * Records a new connection waiting for approval, with its audit event, in one transaction under
   * the user's write fence (this runs outside the AuthGuard), so it cannot land after an erasure.
   * No consent yet: that is written when the person approves it. Refused once the person has
   * MAX_LIVE_CONNECTIONS_PER_USER connections not disconnected, or MAX_LIVE_CONNECTIONS_PER_CLIENT
   * of this app; a per-user lock makes the count and the insert one step. Two first calls at once:
   * one inserts, the other finds its row.
   */
  private async createPending(claims: McpOAuthClaims): Promise<McpOAuthConnection> {
    const { userId } = claims;
    const scopes = claims.claimedScopes.filter((s) => /^[A-Za-z0-9:_.-]{1,64}$/.test(s));
    const clientName =
      (await fetchCimdClientName(claims.clientId, this.clientHosts, this.cimdFetch)) ??
      cimdHostOf(claims.clientId)?.slice(0, 128) ??
      null;
    const outcome = await runAsUserRequest(
      userId,
      () =>
        this.repo.manager.transaction(async (m) => {
          await m.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
            `mcp_oauth_connections:${userId}`,
          ]);
          const live = await m
            .getRepository(McpOAuthConnection)
            .createQueryBuilder("c")
            .select("COUNT(*)", "total")
            .addSelect("COUNT(*) FILTER (WHERE c.clientId = :clientId)", "forClient")
            .where("c.userId = :userId AND c.revokedAt IS NULL", { userId })
            .setParameter("clientId", claims.clientId)
            .getRawOne<{ total: string; forClient: string }>();
          if (
            Number(live?.total ?? 0) >= MAX_LIVE_CONNECTIONS_PER_USER ||
            Number(live?.forClient ?? 0) >= MAX_LIVE_CONNECTIONS_PER_CLIENT
          ) {
            return "too_many" as const;
          }
          const result = await m
            .createQueryBuilder()
            .insert()
            .into(McpOAuthConnection)
            .values({
              userId,
              clientId: claims.clientId,
              clientName,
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
            metadata: { status: "pending" },
          });
          return id;
        }),
      { waitForLock: true },
    );
    if (outcome === "too_many") {
      this.logger.warn("mcp_oauth_denied reason=too_many_connections");
      throw new AuthorizationError("too_many_connections", TOO_MANY_MESSAGE);
    }
    const row = await this.find(claims);
    if (!row) {
      throw new Error("mcp oauth connection missing after insert");
    }
    if (outcome) {
      this.logger.log(`mcp_oauth_pending connectionId=${row.id}`);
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
        // Usage is not an edit: the version an If-Match is checked against stays as it was.
        updatedAt: () => "updated_at",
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
   * Approves one of the person's connections waiting for approval (POST
   * /mcp-connections/:id/approve), recording the `ai_access` consent and an audit event with it.
   * Another person's connection is the same 404 as a missing one; a disconnected one is 409.
   * Refused (409 `ai_data_access_required`) while nothing is shared with AI, as minting a token is.
   * Approving twice keeps the first approval and records nothing new.
   */
  async approve(userId: string, id: string) {
    const row = await this.repo.findOne({ where: { id, userId } });
    if (!row) {
      throw notFound();
    }
    if (row.revokedAt) {
      throw revokedConflict();
    }
    if (row.approvedAt) {
      return toConnectionListItem(row);
    }
    await this.aiDataAccess.assertAnyShared(userId);
    const approved = await this.repo.manager.transaction(async (m) => {
      const result = await m
        .getRepository(McpOAuthConnection)
        .update(
          { id, userId, approvedAt: IsNull(), revokedAt: IsNull() },
          { approvedAt: new Date() },
        );
      if ((result.affected ?? 0) !== 1) {
        return false;
      }
      await recordAuditEvent(m, { userId, action: "mcp_connection.approved", targetId: id });
      await grantConsent(m, { userId, kind: "ai_access", version: "oauth-read", targetId: id });
      return true;
    });
    const after = await this.repo.findOne({ where: { id, userId } });
    if (!after) {
      throw notFound();
    }
    if (!approved && after.revokedAt) {
      throw revokedConflict();
    }
    if (approved) {
      this.logger.log(`mcp_oauth_approved connectionId=${id}`);
    }
    return toConnectionListItem(after);
  }

  /**
   * Turns "Let this app propose changes for you to review" on or off for an approved connection
   * (PATCH /mcp-connections/:id), with an audit event when it changes. `expected` is the If-Match
   * version: a connection changed since is 412. Waiting or disconnected connections are 409.
   */
  async setAllowProposals(userId: string, id: string, allowProposals: boolean, expected?: Date) {
    const result = await this.repo.manager.transaction(async (m) => {
      const repo = m.getRepository(McpOAuthConnection);
      const row = await repo.findOne({
        where: { id, userId },
        lock: { mode: "pessimistic_write" },
      });
      if (!row) {
        throw notFound();
      }
      if (expected !== undefined && !sameMillisecond(row.updatedAt, expected)) {
        throw preconditionFailed();
      }
      if (row.revokedAt) {
        throw revokedConflict();
      }
      if (!row.approvedAt) {
        throw notApprovedConflict();
      }
      if (row.allowProposals === allowProposals) {
        return row;
      }
      await repo.update({ id, userId }, { allowProposals });
      await recordAuditEvent(m, {
        userId,
        action: "mcp_connection.proposals_changed",
        targetId: id,
        // The same audit key a token mint uses for its "propose changes" choice.
        metadata: { allowStaging: allowProposals },
      });
      return repo.findOneOrFail({ where: { id, userId } });
    });
    return toConnectionListItem(result);
  }

  /**
   * Disconnects one of the person's AI apps: the connection and every other connection of the same
   * app (OAuth client) for the person that is not disconnected yet, so the revoke holds for the app,
   * not one sign-in. The rows stay revoked, and a later sign-in from the app is a new connection
   * that waits for approval again. Another person's connection is the same 404 as a missing one.
   * Revoking twice keeps the first time and records nothing new.
   */
  async revoke(userId: string, id: string) {
    const row = await this.repo.findOne({ where: { id, userId } });
    if (!row) {
      throw notFound();
    }
    const now = new Date();
    await this.repo.manager.transaction(async (m) => {
      const repo = m.getRepository(McpOAuthConnection);
      const live = await repo.find({
        where: { userId, clientId: row.clientId, revokedAt: IsNull() },
        lock: { mode: "pessimistic_write" },
      });
      for (const connection of live) {
        await repo.update({ id: connection.id, userId }, { revokedAt: now });
        await recordAuditEvent(m, {
          userId,
          action: "mcp_connection.revoked",
          targetId: connection.id,
        });
        await withdrawConsent(m, { userId, kind: "ai_access", targetId: connection.id }, now);
      }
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
export function toConnectionListItem(row: McpOAuthConnection) {
  return {
    id: row.id,
    clientId: row.clientId,
    clientName: row.clientName,
    status: connectionStatus(row),
    allowProposals: row.allowProposals,
    lastUsedAt: row.lastUsedAt,
    totalToolCalls: row.totalToolCalls,
    createdAt: row.createdAt,
    approvedAt: row.approvedAt,
    revokedAt: row.revokedAt,
    updatedAt: row.updatedAt,
  };
}
