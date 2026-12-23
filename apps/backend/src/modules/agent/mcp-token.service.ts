import { randomBytes } from "node:crypto";
import {
  AuthenticationError,
  AuthorizationError,
  hashPatToken,
  WRITE_STAGE_SCOPE,
} from "@flump/mcp";
import type { McpTokenRecord, McpTokenStoreAdapter } from "@flump/mcp";
import { BadRequestException, Inject, Injectable, Logger, NotFoundException } from "@nestjs/common";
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
import { McpToken } from "../../entities/mcp-token.entity";
import { FeatureStatesService } from "../../features/feature-states.service";

const PAT_EXPIRY_DAYS = [7, 30, 90, 365] as const;
const DEFAULT_PAT_EXPIRY_DAYS = 90;

/** What the service uses of its repository. */
type McpTokenRepo = Pick<
  Repository<McpToken>,
  "count" | "create" | "createQueryBuilder" | "find" | "findOne" | "manager" | "query"
>;

/** Token store adapter for the MCP handler, plus personal access token CRUD. */
@Injectable()
export class McpTokenService implements Required<McpTokenStoreAdapter> {
  private readonly logger = new Logger(McpTokenService.name);

  constructor(
    @InjectRepository(McpToken)
    private readonly mcpTokenRepository: McpTokenRepo,
    @Inject(AUTH_GATE) private readonly gate: AuthGate,
    @Inject(FeatureStatesService)
    private readonly features: Pick<FeatureStatesService, "isEnabled">,
    @Inject(PlanService)
    private readonly planService: Pick<
      PlanService,
      "requirePlus" | "isPlusEnforcedFor" | "getEntitlement"
    >,
  ) {}

  // --- McpTokenStoreAdapter implementation ---

  async findTokenByHash(tokenHash: string): Promise<McpTokenRecord | null> {
    const found = await this.mcpTokenRepository.findOne({ where: { tokenHash } });
    if (!found) {
      return null;
    }
    // E29-T8: a token is unusable while the kill switch is on, or while the connectAi rollout flag
    // is off for its owner (its ceiling is the MCP allowlist, features/env-ceilings.ts). Listing
    // and revoking tokens is not gated so users can revoke during an outage (those routes sit
    // behind AuthGuard).
    if (!readMcpAccessConfig(process.env).enabled) {
      return null;
    }
    if (!(await this.features.isEnabled("connectAi", found.userId))) {
      this.logger.warn(`mcp_token_denied tokenId=${found.id} reason=connect_ai_off`);
      return null;
    }
    // The membership and the terms are asked of the AuthGate together: one round trip after the
    // token read, none when the env allows the owner and the terms answer is cached. A failed read
    // throws, so the request fails rather than passing.
    // Terms only for a live token: a revoked or expired one keeps its own refusal (the
    // verifier's), so the message never sends someone to agree for a token that would fail anyway.
    const live =
      found.revokedAt === null &&
      found.expiresAt !== null &&
      new Date(found.expiresAt).getTime() > Date.now();
    const allowedByEnv = isBetaUserIdAllowedByEnv(process.env, found.userId);
    const answers = await this.gate.answer(found.userId, {
      erased: false,
      member: !allowedByEnv,
      terms: live,
    });
    // BE-15 S1, invite links: while the beta is invite-only a token works only while its owner is
    // allowed by user id (an admin, BETA_ALLOWED_USER_IDS or an active member), checked on every
    // request, so removing a member stops their tokens at once (refused, not revoked). A token
    // carries no email, so an owner known only to the email list is refused (fail closed).
    if (!allowedByEnv && !answers.member) {
      this.logger.warn(`mcp_token_denied tokenId=${found.id} reason=beta_allowlist`);
      return null;
    }
    // Terms acceptance: a token works only while its owner has agreed to the terms in force,
    // checked on every request. A new terms version coming into force stops the token until the
    // owner agrees in Flump; the token is refused, not revoked. The message says where to agree.
    if (live && !answers.termsAgreed) {
      this.logger.warn(`mcp_token_denied tokenId=${found.id} reason=terms_not_accepted`);
      throw new AuthenticationError(
        "Open Flump to read our updated terms or privacy notice. This AI connection will work again once you have.",
      );
    }
    // S2: a row without an expiry is refused here as well as in the verifier.
    if (!found.expiresAt) {
      this.logger.warn(`mcp_token_denied tokenId=${found.id} reason=no_expiry`);
      return null;
    }
    return {
      id: found.id,
      userId: found.userId,
      tokenHash: found.tokenHash,
      scopes: found.scopes,
      anonymizeInstitutions: found.anonymizeInstitutions,
      expiresAt: found.expiresAt,
      revokedAt: found.revokedAt,
    };
  }

  /** Flump Plus, asked of a live token once its rate limit has been applied. */
  async authorizeToken({ id, userId }: Pick<McpTokenRecord, "id" | "userId">): Promise<void> {
    if (!(await this.planService.isPlusEnforcedFor(userId))) {
      return;
    }
    const entitlement = await this.planService.getEntitlement(userId);
    if (!entitlement.plus) {
      this.logger.warn(`mcp_token_denied tokenId=${id} reason=plus_required`);
      throw new AuthorizationError("plus_required", "Flump Plus is needed to use Connect AI.");
    }
  }

  async recordRequest(tokenId: string, toolCalls: number): Promise<void> {
    await this.mcpTokenRepository
      .createQueryBuilder()
      .update(McpToken)
      .set({
        totalToolCalls: () => "total_tool_calls + :n",
        lastUsedAt: () => "now()",
      })
      .where("id = :id", { id: tokenId })
      .setParameter("n", toolCalls)
      .execute();
    // BE-06 (D4): use through an AI connection counts as activity for the 24-month rule. At most
    // one write a day per user; never fails the MCP request.
    await this.mcpTokenRepository
      .query(
        `UPDATE "user_profiles" p SET "last_active_at" = now()
         FROM "mcp_tokens" t
         WHERE t."id" = $1 AND p."user_id" = t."user_id"
           AND p."last_active_at" < now() - interval '1 day'`,
        [tokenId],
      )
      .catch(() => undefined);
  }

  // --- Token Management CRUD ---

  async createPatToken(
    userId: string,
    name: string,
    options: {
      expiryDays?: number | null;
      anonymizeInstitutions?: boolean;
      /** Opt in to `write:stage` (E17 re-plan PR D). Default off. */
      allowStaging?: boolean;
    } = {},
  ) {
    await this.planService.requirePlus(userId);
    if (typeof name !== "string") {
      throw new BadRequestException("Token name must be a string.");
    }
    const cleanName = name.normalize("NFC").trim();
    if (/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(cleanName)) {
      throw new BadRequestException("Token name must not contain control or invisible characters.");
    }
    if (cleanName.length < 1 || cleanName.length > 64) {
      throw new BadRequestException("Token name must be 1 to 64 characters.");
    }

    const expiryDays =
      options.expiryDays === undefined ? DEFAULT_PAT_EXPIRY_DAYS : options.expiryDays;
    if (
      typeof expiryDays !== "number" ||
      !(PAT_EXPIRY_DAYS as ReadonlyArray<number>).includes(expiryDays)
    ) {
      throw new BadRequestException(
        `Token expiry must be one of ${PAT_EXPIRY_DAYS.join(", ")} days. Tokens that never expire are not allowed.`,
      );
    }

    if (
      options.anonymizeInstitutions !== undefined &&
      typeof options.anonymizeInstitutions !== "boolean"
    ) {
      throw new BadRequestException("anonymizeInstitutions must be a boolean.");
    }
    // Accepted for older clients, and decides nothing: since AI data access (20 Dec 2026) the
    // user's showPersonalDetails setting decides, per request, whether names are shown. Every
    // token is stored anonymised; the retired step-up that would have read this never shipped.
    const anonymizeInstitutions = true;

    if (options.allowStaging !== undefined && typeof options.allowStaging !== "boolean") {
      throw new BadRequestException("allowStaging must be a boolean.");
    }

    // Generate 32-hex cryptographically secure PAT
    const randomSecret = randomBytes(16).toString("hex");
    const rawToken = `flump_pat_${randomSecret}`;
    const tokenHash = hashPatToken(rawToken);
    const tokenPrefix = `flump_pat_${randomSecret.slice(0, 4)}...${randomSecret.slice(-4)}`;

    // Read always; staging only when the user opted in at mint (default off).
    const scopes = ["mcp:read:anonymized"];
    if (options.allowStaging === true) {
      scopes.push(WRITE_STAGE_SCOPE);
    }
    const expiresAt = new Date(Date.now() + expiryDays * 86_400 * 1000);

    const token = this.mcpTokenRepository.create({
      userId,
      name: cleanName,
      tokenHash,
      tokenPrefix,
      scopes,
      anonymizeInstitutions,
      expiresAt,
    });

    // BE-06: the token, its audit record (H12) and the AI-access consent (M-PRIV3) in one
    // transaction: a token never exists without the record of its minting.
    const saved = await this.mcpTokenRepository.manager.transaction(async (m) => {
      const row = await m.getRepository(McpToken).save(token);
      await recordAuditEvent(m, {
        userId,
        action: "mcp_token.minted",
        targetId: row.id,
        metadata: { scopes, expiryDays, allowStaging: options.allowStaging === true },
      });
      await grantConsent(m, {
        userId,
        kind: "ai_access",
        version: scopes.join(","),
        targetId: row.id,
      });
      return row;
    });

    return {
      id: saved.id,
      name: saved.name,
      tokenPrefix: saved.tokenPrefix,
      rawToken, // ONLY returned once upon creation!
      scopes: saved.scopes,
      anonymizeInstitutions: saved.anonymizeInstitutions,
      expiresAt: saved.expiresAt,
      createdAt: saved.createdAt,
    };
  }

  async listTokens(userId: string) {
    const tokens = await this.mcpTokenRepository.find({
      where: { userId },
      order: { createdAt: "DESC" },
    });
    return tokens.map((tok) => toTokenListItem(tok));
  }

  /** One page of the user's tokens, newest first (GET /mcp-tokens, BE-09 keyset pagination). */
  async listTokensPage(userId: string, page: PageRequest) {
    const qb = this.mcpTokenRepository
      .createQueryBuilder("t")
      .where("t.userId = :userId", { userId });
    const { items, nextCursor } = await keysetPage(qb, TOKEN_ORDER, page);
    return { items: items.map((tok) => toTokenListItem(tok)), nextCursor };
  }

  /** True when `tokenId` is one of the user's tokens (revoked and expired ones included). */
  async ownsToken(userId: string, tokenId: string): Promise<boolean> {
    return (await this.mcpTokenRepository.count({ where: { id: tokenId, userId } })) > 0;
  }

  async revokeToken(userId: string, tokenId: string) {
    const token = await this.mcpTokenRepository.findOne({
      where: { id: tokenId, userId },
    });
    if (!token) {
      throw new NotFoundException("AI Connection token not found.");
    }

    // Revoking twice keeps the first revocation time and records nothing new.
    if (token.revokedAt) {
      return { success: true };
    }
    const now = new Date();
    await this.mcpTokenRepository.manager.transaction(async (m) => {
      // Only the request that actually sets revoked_at records it (two concurrent revokes).
      const result = await m
        .getRepository(McpToken)
        .update({ id: token.id, userId, revokedAt: IsNull() }, { revokedAt: now });
      if ((result.affected ?? 0) !== 1) {
        return;
      }
      await recordAuditEvent(m, { userId, action: "mcp_token.revoked", targetId: token.id });
      await withdrawConsent(m, { userId, kind: "ai_access", targetId: token.id }, now);
    });
    return { success: true };
  }
}

/** GET /mcp-tokens order: newest first, id as tiebreak. */
const TOKEN_ORDER: KeysetOrder = {
  keys: [
    { column: '"t"."created_at"', kind: "timestamp" },
    { column: '"t"."id"', kind: "uuid" },
  ],
  direction: "DESC",
};

/** One row of GET /mcp-tokens: never the hash or the revocation time. */
function toTokenListItem(tok: McpToken) {
  const now = Date.now();
  return {
    id: tok.id,
    name: tok.name,
    tokenPrefix: tok.tokenPrefix,
    scopes: tok.scopes,
    anonymizeInstitutions: tok.anonymizeInstitutions,
    expiresAt: tok.expiresAt,
    lastUsedAt: tok.lastUsedAt,
    totalToolCalls: tok.totalToolCalls,
    createdAt: tok.createdAt,
    isRevoked: !!tok.revokedAt,
    // Expired from the instant itself, as the MCP verifier refuses it (token-verifier.ts).
    isExpired: !!(tok.expiresAt && new Date(tok.expiresAt).getTime() <= now),
  };
}
