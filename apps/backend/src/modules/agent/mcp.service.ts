import { createHash } from "node:crypto";
import { AI_DATA_SETS } from "@flump/api-contract";
import type { ContextPackResponse, McpInputResponse } from "@flump/api-contract";
import { buildFlumpAiContextPack, formatAiContextPackMarkdown } from "@flump/finance-engine";
import { DEFAULT_CURRENCY } from "@flump/format";
import { withDisplayCurrency } from "@flump/format/server";
import { HttpMcpHandler, RAW_INPUT_AUDIT_NAME, RAW_INPUT_SCOPES } from "@flump/mcp";
import type { McpAuditCaller, McpAuditEvent } from "@flump/mcp";
import { ConflictException, Inject, Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { JWTVerifyGetKey } from "jose";
import { AUTH_MODE } from "../../auth/auth.module";
import { DEV_BYPASS_TOKEN, DEV_USER } from "../../auth/dev-bypass.verifier";
import {
  isProductionLike,
  mcpAllowedOriginsBootWarning,
  mcpOpenAccessBootWarning,
  readMcpAccessConfig,
} from "../../auth/mcp-access";
import { mcpOAuthBootWarning, readMcpOAuthConfig } from "../../auth/mcp-oauth.config";
import { FeatureStatesService } from "../../features/feature-states.service";
import { mcpToolFilter } from "../../features/mcp-tool-areas";
import type { SharedRateLimitStore } from "../../security/rate-limit.store";
import { SHARED_RATE_LIMIT_STORE } from "../../security/shared-rate-limit";
import {
  aiDataAccessRequiredException,
  AiDataAccessService,
} from "../ai-data-access/ai-data-access.service";
import { webOriginBootWarning } from "../imports/review-url";
import { runAsUserRequest } from "../privacy/user-data-lock";
import { AgentAuditService } from "./agent-audit.service";
import { AgentDataService } from "./agent-data.service";
import {
  contextPackPartsLeftOut,
  keepsEnginePackShape,
  notSharedSets,
  redactContextPack,
} from "./context-pack-access";
import { McpImportsAdapter } from "./mcp-imports.adapter";
import { toMcpInputToken, toMcpInputWire } from "./mcp-input";
import { McpOAuthConnectionService } from "./mcp-oauth-connection.service";
import { MCP_OAUTH_KEYS, McpOAuthJwtVerifier } from "./mcp-oauth.verifier";
import { McpTokenService } from "./mcp-token.service";

/** What the MCP service reads of the AI data access settings: the choice, fresh per request. */
export type McpAiDataAccess = Pick<AiDataAccessService, "forMcp">;

/** Handler wiring and the offline context pack. Tokens and data live in their own services. */
@Injectable()
export class McpService {
  private readonly logger = new Logger(McpService.name);
  /** L6: the MCP package (handler, limiters, tools) logs through Nest, not `console`. */
  private readonly mcpLogger = new Logger("FlumpMcp");
  private httpHandler: HttpMcpHandler;

  constructor(
    private readonly tokenService: McpTokenService,
    private readonly agentData: AgentDataService,
    private readonly configService: ConfigService,
    @Inject(AUTH_MODE) authMode: "workos" | "dev",
    private readonly audit: AgentAuditService,
    private readonly importsAdapter: McpImportsAdapter,
    private readonly features: FeatureStatesService,
    @Inject(AiDataAccessService) private readonly aiDataAccess: McpAiDataAccess,
    // BE-07 (M10): the shared Postgres counters, so the MCP limits hold across replicas and
    // restarts. Optional only for unit tests that build the service by hand (in-memory default).
    @Inject(SHARED_RATE_LIMIT_STORE)
    private readonly limitStore?: SharedRateLimitStore,
    // OAuth sign-in for AI apps (20 Dec 2026). Optional only for unit tests that build the service
    // by hand: without it OAuth stays off whatever the environment says.
    @Inject(McpOAuthConnectionService)
    private readonly oauthConnections?: Pick<
      McpOAuthConnectionService,
      "resolve" | "recordRequest"
    >,
    @Inject(MCP_OAUTH_KEYS) private readonly oauthKeys?: JWTVerifyGetKey | null,
  ) {
    const warning = mcpOpenAccessBootWarning(process.env);
    if (warning) {
      this.logger.warn(warning);
    }
    const originWarning = mcpAllowedOriginsBootWarning(process.env);
    if (originWarning) {
      this.logger.warn(originWarning);
    }
    const webOriginWarning = webOriginBootWarning(process.env);
    if (webOriginWarning) {
      this.logger.warn(webOriginWarning);
    }
    const oauthWarning = mcpOAuthBootWarning(process.env);
    if (oauthWarning) {
      this.logger.warn(oauthWarning);
    }
    if (!process.env.MCP_AUDIT_HMAC_KEY) {
      this.logger.warn(
        "MCP_AUDIT_HMAC_KEY is not set: MCP audit rows will have no argument fingerprint.",
      );
    }
    this.httpHandler = new HttpMcpHandler({
      dataProvider: this.agentData,
      // E17 re-plan PR D: staging (write:stage enforced again in the adapter) and the audit trail.
      // Both run in this process, so no client can skip the audit.
      imports: this.importsAdapter,
      audit: (caller, event) => this.recordAudit(caller, event),
      // Rollout flags: a tool that belongs to an area switched off for the caller is not
      // registered on their server (features/mcp-tool-areas.ts).
      toolFilterFor: async (verified) =>
        mcpToolFilter(await this.features.enabledFor(verified.userId)),
      // Outside the UK the tools built on UK rules are left out, whatever the flags say.
      ukRulesFor: (verified) => this.features.ukRulesFor(verified.userId),
      // AI data access (owner, 20 Dec 2026): the data sets the user shares and whether personal
      // details are shown, read from the database on every request (never cached), so a set
      // switched off is gone from the very next request.
      dataAccessFor: (verified) => this.aiDataAccess.forMcp(verified.userId),
      currencyFor: (verified) => this.agentData.getCurrency(verified.userId),
      fingerprintArgs: (args) => this.audit.fingerprint(args),
      // E20-N18: the kill switch is read per request; origins are read once at boot.
      isEnabled: () => readMcpAccessConfig(process.env).enabled,
      allowedOrigins: readMcpAccessConfig(process.env).allowedOrigins,
      ...(this.limitStore && { limitStore: this.limitStore }),
      tokenStore: this.tokenService,
      // Defence in depth: the dev bypass token is never emitted in a production-like process,
      // even if authMode were somehow "dev" (resolveAuthMode already refuses that at boot).
      ...(authMode === "dev" &&
        !isProductionLike(process.env) && { devToken: DEV_BYPASS_TOKEN, devUserId: DEV_USER.id }),
      ...this.oauthOptions(),
      logger: this.mcpLogger,
    });
  }

  /**
   * The OAuth adapter and 401 challenge while OAuth is on (auth/mcp-oauth.config.ts), else nothing:
   * every JWT is then refused and the challenge names no metadata. Read once at boot.
   */
  private oauthOptions() {
    const config = readMcpOAuthConfig(process.env);
    const connections = this.oauthConnections;
    const jwks = this.oauthKeys;
    if (!config.enabled || !connections || !jwks) {
      return {};
    }
    const verifier = new McpOAuthJwtVerifier({
      jwks,
      issuer: config.issuer,
      audience: config.resource,
      webClientId: process.env.WORKOS_CLIENT_ID?.trim() || undefined,
    });
    this.logger.log(`MCP OAuth is on: issuer ${config.issuer}, resource ${config.resource}`);
    return {
      oauth: {
        resource: config.resource,
        issuer: config.issuer,
        // Limited per authorization (one sign-in from one app), which the signed token names, so
        // the limit applies before the connection is looked up, made or refused.
        identifyAccessToken: async (token: string) => {
          const claims = await verifier.verify(token);
          const limitKey = createHash("sha256")
            .update(JSON.stringify([claims.userId, claims.clientId, claims.sessionKey]))
            .digest("hex");
          return { limitKey, resolve: () => connections.resolve(claims) };
        },
        recordRequest: (connectionId: string, toolCalls: number) =>
          connections.recordRequest(connectionId, toolCalls),
      },
      resourceMetadataUrl: config.resourceMetadataUrl,
    };
  }

  /**
   * One audit row per tool call, prompt get and resource read (prompts and resources are named
   * `prompt_get_*` and `resource_read_*`). A failed write is logged and never fails the call.
   */
  async recordAudit(caller: McpAuditCaller, event: McpAuditEvent): Promise<void> {
    try {
      // /mcp is outside the AuthGuard and its interceptor, so the token's user is set here: the
      // insert takes the user-data write fence and cannot land after the user's erasure. It waits
      // up to the pool's 5 s lock_timeout for a reset of the same user rather than being refused; a
      // longer wait still drops the row (logged below), as it did before the fence tried the lock.
      await runAsUserRequest(
        caller.token.userId,
        () =>
          this.audit.record({
            userId: caller.token.userId,
            tokenId: caller.token.tokenId ?? null,
            connectionId: caller.token.connectionId ?? null,
            clientName: caller.clientName ?? null,
            toolName: event.tool,
            scopesUsed: event.scopesUsed,
            outcome: event.outcome,
            errorCode: event.errorCode ?? null,
            latencyMs: event.durationMs,
            responseBytes: event.responseBytes,
            argsFingerprint: event.argsFingerprint ?? null,
          }),
        { waitForLock: true },
      );
    } catch (error) {
      this.logger.error(`mcp_audit_write_failed: ${error instanceof Error ? error.name : "error"}`);
    }
  }

  getHttpHandler(): HttpMcpHandler {
    return this.httpHandler;
  }

  /** The RFC 9728 protected resource metadata while MCP OAuth is on, else null. */
  getOAuthMetadata() {
    return this.httpHandler.getOAuthMetadata();
  }

  // --- Raw input for a personal access token (GET /mcp/input) ---

  /** One audit row for a raw-input read, named like a resource read. */
  async recordInputRead(
    caller: McpAuditCaller,
    result: { outcome: "ok" | "denied" | "error"; startedAt: number; responseBytes?: number },
  ): Promise<void> {
    const required = [...RAW_INPUT_SCOPES.anyOf, ...RAW_INPUT_SCOPES.allOf];
    await this.recordAudit(caller, {
      tool: RAW_INPUT_AUDIT_NAME,
      outcome: result.outcome,
      ...(result.outcome === "denied" && { errorCode: "INSUFFICIENT_SCOPE" }),
      durationMs: Date.now() - result.startedAt,
      responseBytes: result.responseBytes ?? 0,
      scopesUsed: required.filter((s) => caller.token.scopes.includes(s)),
    });
  }

  /**
   * The token owner's engine input, loaded exactly as the remote tools load it, and anonymised
   * before it leaves unless the user has turned on personal details. The user id comes from the
   * verified token only. The raw input crosses every data set, so it is sent only while the user
   * shares all of them (AI data access): otherwise 409 `ai_data_access_required`, audited as denied.
   */
  async getInput(caller: McpAuditCaller): Promise<McpInputResponse> {
    const startedAt = Date.now();
    const { token } = caller;
    try {
      const access = await this.aiDataAccess.forMcp(token.userId);
      if (!AI_DATA_SETS.every((set) => access.dataSets.includes(set))) {
        await this.recordInputRead(caller, { outcome: "denied", startedAt });
        throw new ConflictException({
          code: "ai_data_access_required",
          message:
            'The local AI connection reads every kind of data. Share every data set in Connect AI under "What AI can use", or use the remote connection.',
        });
      }
      const anonymise = !access.showPersonalDetails;
      const raw = await this.agentData.getUserFinancialData(token.userId);
      const body = {
        token: toMcpInputToken(token, anonymise),
        // Retirement is open to everyone the beta lets in (owner, 20 Nov 2026, superseding RD9).
        // Still sent: a local MCP server released before then hides the retirement tools unless
        // this says they are available.
        retirementAvailable: true,
        currency: raw.currency ?? DEFAULT_CURRENCY,
        input: toMcpInputWire(raw, anonymise),
      };
      await this.recordInputRead(caller, {
        outcome: "ok",
        startedAt,
        responseBytes: Buffer.byteLength(JSON.stringify(body)),
      });
      return body;
    } catch (error) {
      if (!(error instanceof ConflictException)) {
        await this.recordInputRead(caller, { outcome: "error", startedAt });
      }
      throw error;
    }
  }

  // --- Context Pack for Offline Exporter ---

  /**
   * The offline pack, with only the data sets the user shares (AI data access) and names only when
   * they have turned on personal details. `anonymize` can only make it more private: false is
   * ignored while personal details are off. Refused with 409 `ai_data_access_required` while
   * nothing is shared.
   */
  async getContextPack(userId: string, anonymize = true): Promise<ContextPackResponse> {
    const access = await this.aiDataAccess.forMcp(userId);
    if (access.dataSets.length === 0) {
      throw aiDataAccessRequiredException();
    }
    const anonymizeInstitutions = anonymize || !access.showPersonalDetails;
    const rawData = await this.agentData.getUserFinancialData(userId, { anonymizeInstitutions });
    return withDisplayCurrency(rawData.currency, () => {
      const { pack, budgetNotShared } = redactContextPack(
        buildFlumpAiContextPack(rawData, { anonymizeInstitutions }),
        access.dataSets,
        rawData.picture.housingPayment,
      );
      if (!keepsEnginePackShape(pack)) {
        throw new Error("The redacted context pack has an unknown schema version.");
      }
      return {
        pack,
        // From the same redacted pack as the JSON, so the two can never differ.
        markdown: formatAiContextPackMarkdown(pack, {
          leaveOut: contextPackPartsLeftOut(access.dataSets),
          budgetNotShared,
        }),
        notShared: notSharedSets(access.dataSets),
      };
    });
  }
}
