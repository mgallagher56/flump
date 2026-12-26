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
import type { EntityManager, Repository } from "typeorm";
import { z } from "zod";
import { recordAuditEvent } from "../../audit/audit-events";
import { grantConsent, withdrawConsent } from "../../audit/consents";
import { AUTH_GATE } from "../../auth/auth-gate";
import type { AuthGate } from "../../auth/auth-gate";
import { readMcpAccessConfig } from "../../auth/mcp-access";
import {
  cimdHostOf,
  isMcpOAuthClientAllowed,
  readMcpOAuthClientHosts,
} from "../../auth/mcp-oauth.config";
import { PlanService } from "../../billing/plan.service";
import { keysetPage } from "../../contract/pagination";
import type { KeysetOrder, PageRequest } from "../../contract/pagination";
import { McpOAuthConnection } from "../../entities/mcp-oauth-connection.entity";
import { McpSignInApproval } from "../../entities/mcp-sign-in-approval.entity";
import { FeatureStatesService } from "../../features/feature-states.service";
import { USER_IDENTITY_ADAPTER } from "../../identity/identity.adapter";
import type { UserIdentityAdapter } from "../../identity/identity.adapter";
import { AiDataAccessService } from "../ai-data-access/ai-data-access.service";
import { readWebOrigin } from "../imports/review-url";
import { deleteUnusedSignInPeople } from "../privacy/ai-app-sign-in-people";
import { endRevokedAiAppAuthorizations } from "../privacy/end-ai-app-authorizations";
import { runAsUserRequest } from "../privacy/user-data-lock";
import { fetchCimdClientName } from "./cimd-client-name";
import type { CimdFetch } from "./cimd-client-name";
import { MCP_OAUTH_CLOCK_TOLERANCE_SECONDS } from "./mcp-oauth.verifier";
import type { McpOAuthClaims } from "./mcp-oauth.verifier";

/** What the service uses of its repository. */
type ConnectionRepo = Pick<
  Repository<McpOAuthConnection>,
  "createQueryBuilder" | "find" | "findOne" | "manager" | "query" | "update"
>;

/** The injection token for the fetch a CIMD client name is read with (tests put a stand-in). */
const CIMD_FETCH = "CIMD_FETCH";

/** The web app's Connect AI page, where a waiting app is approved. */
const CONNECT_AI_PATH = "/app/settings?tab=connect-ai";

const REVOKED_MESSAGE =
  "This AI connection was disconnected in Flump. Connect again from your AI app, then approve it in Flump.";
/** What the AI app shows while the person has not approved the connection in Flump. */
export function notApprovedMessage(env: Record<string, string | undefined> = process.env): string {
  const origin = readWebOrigin(env);
  const link = origin ? ` (${origin}${CONNECT_AI_PATH})` : "";
  return `Open Flump, go to Connect AI${link} and approve this connection. Then start a new chat here.`;
}
const TOO_MANY_MESSAGE =
  "This account has too many AI connections. Open Flump, go to Connect AI and disconnect one you no longer use.";
const SIGN_IN_UNKNOWN_MESSAGE = "This sign-in has ended. Connect Flump again from your AI app.";
const CLIENT_NOT_ALLOWED_MESSAGE = "This AI app cannot connect to Flump.";

/** Connections not disconnected (waiting or approved) a person may have at once. */
const MAX_LIVE_CONNECTIONS_PER_USER = 10;
/** The same for one AI app of one person (each sign-in from the app is its own connection). */
const MAX_LIVE_CONNECTIONS_PER_CLIENT = 3;
const UNAPPROVED_KEPT_FOR = "1 day";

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

/**
 * Whether a refused token shows that WorkOS still honours a disconnected connection's
 * authorization: it was issued after the disconnect, and after the authorization was last ended. An
 * older token shows nothing, and acting on it could end a newer sign-in that has not called yet.
 */
function stillAuthorized(
  row: Pick<McpOAuthConnection, "revokedAt" | "authorizationEndedAt">,
  issuedAt: Date | null,
): boolean {
  if (!row.revokedAt || !issuedAt) {
    return false;
  }
  // The tolerance covers our clock and WorkOS's disagreeing.
  const last = row.authorizationEndedAt ?? row.revokedAt;
  return issuedAt.getTime() > last.getTime() + MCP_OAUTH_CLOCK_TOLERANCE_SECONDS * 1000;
}

const notFound = () => new NotFoundException("AI connection not found.");
const revokedConflict = () =>
  new ConflictException({
    code: "connection_revoked",
    message: "This AI app was disconnected. Connect it again from the app, then approve it here.",
  });

/**
 * AI apps connected through Flump sign-in (OAuth, owner 20 Dec 2026): resolves a verified access
 * token to its connection, and lists, approves and revokes connections for the signed-in
 * person.
 *
 * Every new connection waits for the person's approval in Flump before it can read anything
 * (security review, 21 Dec 2026): the first verified call of a new authorization records the
 * connection as waiting, and until it is approved the AI app gets only a message saying so. Approving records the
 * `ai_access` consent. A connection gets every check a personal access token gets
 * (McpTokenService.findTokenByHash and authorizeToken: kill switch, connectAi rollout flag, terms,
 * Flump Plus) plus the erasure. A disconnected or waiting
 * connection is reported before the terms and plan checks, so the AI app is told the
 * reason the person can act on.
 */
@Injectable()
export class McpOAuthConnectionService {
  private readonly logger = new Logger(McpOAuthConnectionService.name);
  private readonly clientHosts = readMcpOAuthClientHosts(process.env);
  /** One call to WorkOS at a time for each person and app, however many refused calls arrive. */
  private readonly ending = new Map<string, Promise<void>>();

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
    @Inject(USER_IDENTITY_ADAPTER)
    private readonly identity: Pick<
      UserIdentityAdapter,
      "endAppAuthorizations" | "finishesAiAppSignIns" | "deleteAiAppSignInPerson"
    >,
    // The global fetch unless a test provides one: only ever called for an allow-listed host.
    @Optional() @Inject(CIMD_FETCH) private readonly cimdFetch?: CimdFetch,
  ) {}

  /**
   * The connection a verified token belongs to. A new authorization is recorded waiting for
   * approval and refused. Refusals: a disconnected connection is 401 (the AI app should sign in
   * again, which makes a new connection that waits for approval); a waiting one is
   * ConnectionNotApprovedError; every other refusal of a valid token is an AuthorizationError, which
   * `/mcp` answers with a handshake and the reason.
   */
  async resolve(token: McpOAuthClaims): Promise<VerifiedOAuthAccess> {
    if (!readMcpAccessConfig(process.env).enabled) {
      throw new AuthorizationError("mcp_disabled", "AI connections are temporarily unavailable.");
    }
    if (!isMcpOAuthClientAllowed(token.clientId, this.clientHosts)) {
      this.logger.warn("mcp_oauth_denied reason=client_not_allowed");
      throw new AuthorizationError("client_not_allowed", CLIENT_NOT_ALLOWED_MESSAGE);
    }
    const { claims, signInId, existing } = z.uuid().safeParse(token.userId).success
      ? await this.findSignIn(token)
      : { claims: token, signInId: null, existing: await this.find(token) };
    const { userId } = claims;
    if (existing?.revokedAt) {
      this.logger.warn(`mcp_oauth_denied connectionId=${existing.id} reason=revoked`);
      // Before the refusal that sends the person to sign in again: that sign-in only makes a new
      // connection once the old authorization has ended.
      if (!claims.issuedAt) {
        this.logger.warn(`mcp_oauth_token_without_iat connectionId=${existing.id}`);
      }
      if (signInId === null && stillAuthorized(existing, claims.issuedAt)) {
        const endedAt = existing.authorizationEndedAt;
        if (endedAt) {
          this.logger.warn(`mcp_oauth_authorization_reused connectionId=${existing.id}`);
        }
        await this.endAuthorizations(
          userId,
          existing.clientId,
          endedAt ? { id: existing.id, endedAt } : undefined,
        );
      }
      throw new AuthenticationError(REVOKED_MESSAGE, { genuine: true });
    }
    // A failed read throws, so the request fails rather than passing.
    const answers = await this.gate.answer(userId, { erased: true, terms: true });
    if (answers.erased) {
      this.logger.warn("mcp_oauth_denied reason=erased");
      throw new AuthorizationError("account_deleted", "This Flump account has been deleted.");
    }
    if (!(await this.features.isEnabled("connectAi", userId))) {
      this.logger.warn("mcp_oauth_denied reason=connect_ai_off");
      throw new AuthorizationError("connect_ai_unavailable", "Connect AI is not available yet.");
    }
    const connection =
      existing ??
      (await (signInId === null
        ? this.createPending(claims)
        : this.connectSignIn(claims, signInId)));
    if (!connection.approvedAt) {
      this.logger.warn(`mcp_oauth_denied connectionId=${connection.id} reason=not_approved`);
      throw new ConnectionNotApprovedError(notApprovedMessage());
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
      userId: connection.userId,
      connectionId: connection.id,
      allowProposals: connection.allowProposals,
    };
  }

  private endAuthorizations(
    userId: string,
    clientId: string,
    again?: { id: string; endedAt: Date },
  ): Promise<void> {
    const key = JSON.stringify([userId, clientId]);
    const running = this.ending.get(key);
    if (running) {
      return running;
    }
    const work = endRevokedAiAppAuthorizations(
      { connections: this.repo, identity: this.identity },
      userId,
      { clientId, again },
    ).finally(() => this.ending.delete(key));
    this.ending.set(key, work);
    return work;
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
    const described = await this.describe(claims);
    const outcome = await runAsUserRequest(
      userId,
      () =>
        this.repo.manager.transaction(async (m) => {
          await lockConnections(m, userId);
          await m
            .createQueryBuilder()
            .delete()
            .from(McpOAuthConnection)
            .where("userId = :userId AND approvedAt IS NULL AND revokedAt IS NULL", { userId })
            .andWhere(`createdAt < now() - interval '${UNAPPROVED_KEPT_FOR}'`)
            .execute();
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
              ...described,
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

  private async describe(claims: McpOAuthClaims) {
    return {
      clientId: claims.clientId,
      clientName:
        (await fetchCimdClientName(claims.clientId, this.clientHosts, this.cimdFetch)) ??
        cimdHostOf(claims.clientId)?.slice(0, 128) ??
        null,
      sessionKey: claims.sessionKey,
      scopes: claims.claimedScopes.filter((s) => /^[A-Za-z0-9:_.-]{1,64}$/.test(s)),
    };
  }

  private async findSignIn(token: McpOAuthClaims): Promise<SignInFound> {
    const signInId = token.userId;
    const existing = await this.repo.findOne({ where: { signInId } });
    if (existing) {
      if (existing.clientId !== token.clientId || existing.sessionKey !== token.sessionKey) {
        throw this.unknownSignIn("another_app");
      }
      return { claims: { ...token, userId: existing.userId }, signInId, existing };
    }
    const approval = await usableApproval(this.repo.manager, signInId).getOne();
    if (!approval) {
      throw this.unknownSignIn("no_approval");
    }
    const { userId } = approval;
    if (approval.clientId !== token.clientId) {
      await runAsUserRequest(userId, () =>
        this.repo.manager.transaction((m) =>
          m.getRepository(McpSignInApproval).delete({ id: signInId, userId }),
        ),
      );
      await this.endUnusedSignIns([signInId]);
      throw this.unknownSignIn("another_app");
    }
    return { claims: { ...token, userId }, signInId, existing: null };
  }

  private unknownSignIn(reason: string): AuthenticationError {
    this.logger.warn(`mcp_oauth_denied reason=sign_in_${reason}`);
    return new AuthenticationError(SIGN_IN_UNKNOWN_MESSAGE, { genuine: true });
  }

  private endUnusedSignIns(seenAtWorkOs: ReadonlyArray<string>): Promise<void> {
    return deleteUnusedSignInPeople({ db: this.repo, identity: this.identity }, seenAtWorkOs);
  }

  private async connectSignIn(
    claims: McpOAuthClaims,
    signInId: string,
  ): Promise<McpOAuthConnection> {
    const { userId, clientId } = claims;
    const described = await this.describe(claims);
    const outcome = await runAsUserRequest(
      userId,
      () =>
        this.repo.manager.transaction(async (m) => {
          await lockConnections(m, userId);
          const live = await m.getRepository(McpOAuthConnection).find({
            where: { userId, revokedAt: IsNull() },
            lock: { mode: "pessimistic_write" },
          });
          if (live.some((row) => row.signInId === signInId)) {
            return "connected";
          }
          const replaced = live.filter((row) => row.clientId === clientId);
          if (live.length - replaced.length >= MAX_LIVE_CONNECTIONS_PER_USER) {
            return "too_many";
          }
          const approval = await usableApproval(m, signInId)
            .andWhere("a.userId = :userId AND a.clientId = :clientId", { userId, clientId })
            .getOne();
          if (!approval) {
            return "no_approval";
          }
          await m.getRepository(McpSignInApproval).delete({ id: signInId, userId });
          const now = new Date();
          for (const row of replaced) {
            await disconnect(m, row, now);
          }
          const { id } = await m.getRepository(McpOAuthConnection).save({
            userId,
            ...described,
            signInId,
            approvedAt: now,
            allowProposals: true,
          });
          await recordAuditEvent(m, {
            userId,
            action: "mcp_connection.connected",
            targetId: id,
            metadata: { status: "approved" },
          });
          await recordApproval(m, userId, id);
          this.logger.log(`mcp_oauth_approved_in_sign_in connectionId=${id}`);
          return signInIdsOf(replaced);
        }),
      { waitForLock: true },
    );
    if (outcome === "too_many") {
      this.logger.warn("mcp_oauth_denied reason=too_many_connections");
      throw new AuthorizationError("too_many_connections", TOO_MANY_MESSAGE);
    }
    if (typeof outcome === "object" && outcome.length > 0) {
      await this.endUnusedSignIns(outcome);
    }
    const row = await this.repo.findOne({
      where: { signInId, userId, clientId, sessionKey: claims.sessionKey, revokedAt: IsNull() },
    });
    if (outcome === "no_approval" || !row) {
      throw this.unknownSignIn("no_approval");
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
   * An approved app may also propose changes, which the person reviews before anything is saved
   * (owner, 24 Dec 2026): the consent covers both.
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
          { approvedAt: new Date(), allowProposals: true },
        );
      if ((result.affected ?? 0) !== 1) {
        return false;
      }
      await recordApproval(m, userId, id);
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
   * Disconnects one of the person's AI apps: the connection and every other connection of the same
   * app (OAuth client) for the person that is not disconnected yet, so the revoke holds for the app,
   * not one sign-in. The rows stay revoked, and the app's authorization is then ended at WorkOS, so
   * a later sign-in from the app is a new connection that waits for approval again. Another person's connection is the same 404 as a missing one.
   * Revoking twice keeps the first time and records nothing new.
   */
  async revoke(userId: string, id: string) {
    const row = await this.repo.findOne({ where: { id, userId } });
    if (!row) {
      throw notFound();
    }
    const now = new Date();
    const ended = await this.repo.manager.transaction(async (m) => {
      await lockConnections(m, userId);
      await m.getRepository(McpSignInApproval).delete({ userId, clientId: row.clientId });
      const live = await m.getRepository(McpOAuthConnection).find({
        where: { userId, clientId: row.clientId, revokedAt: IsNull() },
        lock: { mode: "pessimistic_write" },
      });
      for (const connection of live) {
        await disconnect(m, connection, now);
      }
      return signInIdsOf(live);
    });
    // Work already running read the rows before this disconnect, so it is let finish first.
    await this.ending.get(JSON.stringify([userId, row.clientId]));
    await this.endAuthorizations(userId, row.clientId);
    await this.endUnusedSignIns(ended);
    return { success: true };
  }
}

interface SignInFound {
  claims: McpOAuthClaims;
  signInId: string;
  existing: McpOAuthConnection | null;
}

const signInIdsOf = (rows: ReadonlyArray<McpOAuthConnection>): Array<string> =>
  rows.flatMap(({ signInId }) => signInId ?? []);

async function lockConnections(m: EntityManager, userId: string): Promise<void> {
  await m.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`mcp_oauth_connections:${userId}`]);
}

const usableApproval = (m: EntityManager, id: string) =>
  m
    .getRepository(McpSignInApproval)
    .createQueryBuilder("a")
    .where("a.id = :id AND a.expiresAt > now()", { id });

async function recordApproval(m: EntityManager, userId: string, id: string): Promise<void> {
  await recordAuditEvent(m, { userId, action: "mcp_connection.approved", targetId: id });
  await grantConsent(m, {
    userId,
    kind: "ai_access",
    version: "oauth-read-propose",
    targetId: id,
  });
}

async function disconnect(
  m: EntityManager,
  { id, userId }: Pick<McpOAuthConnection, "id" | "userId">,
  now: Date,
): Promise<void> {
  await m.getRepository(McpOAuthConnection).update({ id, userId }, { revokedAt: now });
  await recordAuditEvent(m, { userId, action: "mcp_connection.revoked", targetId: id });
  await withdrawConsent(m, { userId, kind: "ai_access", targetId: id }, now);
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
