import type { AccountDetailsOption, AccountGoalRequest } from "@flump/api-contract";
import { BankSyncOrchestrator, isBankProviderError } from "@flump/banking/server";
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectRepository } from "@nestjs/typeorm";
import type { EntityManager, Repository } from "typeorm";
import { recordAuditEvent } from "../../audit/audit-events";
import { grantConsentOnce, withdrawConsent } from "../../audit/consents";
import { PlanService } from "../../billing/plan.service";
import { safeErrorSummary } from "../../common/log-safe";
import { keysetPage } from "../../contract/pagination";
import type { KeysetOrder, PageRequest } from "../../contract/pagination";
import { BankConnection } from "../../entities/bank-connection.entity";
import { revokeConnectionConsent } from "../banking/bank-connection-consent";
import { issueOAuthState, withPkceChallenge } from "../banking/bank-connection-oauth";
import {
  accessTokenAad,
  BankConnectionSync,
  ConnectionNeedsReconnectError,
  SYNC_DEADLINE_MS,
} from "../banking/bank-connection-sync";
import type { JudgedToken, SyncOutcome } from "../banking/bank-connection-sync";
import { toPublicConnection } from "../banking/bank-connection.public";
import { institutionDisplayName } from "../banking/institution-display-name";
import type { BankProvider } from "../banking/providers/provider.interface";
import { BankProviderRegistry } from "../banking/providers/provider.registry";
import { AccountGoalService } from "./account-goal.service";
import { AccountIntakeService } from "./account-intake.service";
import type {
  CreateMortgageWithPropertyDto,
  DeleteHomePairDto,
  SaveHomePairDto,
} from "./account-intake.service";
import type { CreateAccountDto, UpdateAccountDto } from "./account-writes";

/** GET /bank-connections order: newest first, id as tiebreak (keyset pagination). */
const CONNECTION_ORDER: KeysetOrder = {
  keys: [
    { column: '"c"."created_at"', kind: "timestamp" },
    { column: '"c"."id"', kind: "uuid" },
  ],
  direction: "DESC",
};

/** What the service uses of its repository. */
type BankConnectionRepo = Pick<
  Repository<BankConnection>,
  "createQueryBuilder" | "find" | "findOne" | "findOneOrFail" | "manager"
>;

@Injectable()
export class FinanceService {
  private readonly logger = new Logger(FinanceService.name);
  constructor(
    @InjectRepository(BankConnection)
    private readonly bankConnectionRepository: BankConnectionRepo,
    private readonly providerRegistry: BankProviderRegistry,
    private readonly configService: ConfigService,
    private readonly accountIntakeService: AccountIntakeService,
    @Inject(PlanService) private readonly planService: Pick<PlanService, "requirePlus">,
    private readonly accountGoalService?: AccountGoalService,
  ) {}

  async getAccounts(userId: string) {
    return this.accountIntakeService.getAccounts(userId);
  }

  listAccounts(
    userId: string,
    page: PageRequest,
    details?: AccountDetailsOption,
    manager?: EntityManager,
  ) {
    return this.accountIntakeService.listAccounts(userId, page, details, manager);
  }

  listAccountDetails(userId: string, page: PageRequest, accountId?: string) {
    return this.accountIntakeService.listAccountDetails(userId, page, accountId);
  }

  async getAccount(userId: string, id: string) {
    return this.accountIntakeService.getAccount(userId, id);
  }

  async getAccountDetails(userId: string, accountId?: string) {
    return this.accountIntakeService.getAccountDetails(userId, accountId);
  }

  async createAccount(userId: string, body: CreateAccountDto) {
    return this.accountIntakeService.createAccount(userId, body);
  }

  async updateAccount(userId: string, id: string, body: UpdateAccountDto, expectedVersion?: Date) {
    return this.accountIntakeService.updateAccount(userId, id, body, expectedVersion);
  }

  async createMortgageWithProperty(userId: string, body: CreateMortgageWithPropertyDto) {
    return this.accountIntakeService.createMortgageWithProperty(userId, body);
  }

  /** A home and its mortgage saved together from the combined home form, in one transaction. */
  async saveHomePair(userId: string, body: SaveHomePairDto) {
    return this.accountIntakeService.saveHomePair(userId, body);
  }

  /** A home and its mortgage deleted together, in one transaction. */
  async deleteHomePair(userId: string, body: DeleteHomePairDto) {
    return this.accountIntakeService.deleteHomePair(userId, body);
  }

  /**
   * One transaction: ownership check, then transactions, history and the account
   * (AccountIntakeService.deleteAccount). Another user's id is a 404 and deletes nothing.
   */
  async deleteAccount(userId: string, id: string) {
    return this.accountIntakeService.deleteAccount(userId, id);
  }

  private goals(): AccountGoalService {
    if (!this.accountGoalService) {
      throw new Error("AccountGoalService not configured");
    }
    return this.accountGoalService;
  }

  async listAccountGoals(userId: string) {
    return this.goals().listGoals(userId);
  }

  async listGoalsForAccount(userId: string, accountId: string) {
    return this.goals().listAccountGoals(userId, accountId);
  }

  async createAccountGoal(userId: string, accountId: string, input: AccountGoalRequest) {
    return this.goals().createGoal(userId, accountId, input);
  }

  async updateAccountGoal(
    userId: string,
    goalId: string,
    input: AccountGoalRequest,
    expectedVersion?: Date,
  ) {
    return this.goals().updateGoal(userId, goalId, input, expectedVersion);
  }

  async deleteAccountGoal(userId: string, goalId: string) {
    return this.goals().deleteGoal(userId, goalId);
  }

  async getBankConnections(userId: string) {
    const connections = await this.bankConnectionRepository.find({
      where: { userId },
      order: { createdAt: "DESC" },
    });
    return connections.map(toPublicConnection);
  }

  /** One page of the user's connections, newest first, without tokens (BE-09, M-API1). */
  async listBankConnections(userId: string, page: PageRequest) {
    const qb = this.bankConnectionRepository
      .createQueryBuilder("c")
      .where("c.userId = :userId", { userId });
    const { items, nextCursor } = await keysetPage(qb, CONNECTION_ORDER, page);
    return { items: items.map(toPublicConnection), nextCursor };
  }

  async connectBank(userId: string, body: { institutionId: string; token?: string }) {
    await this.planService.requirePlus(userId);
    const { institutionId, token } = body;
    const provider = this.providerRegistry?.getProvider(institutionId) ?? null;
    if (!provider) {
      throw new BadRequestException(
        `Financial institution "${institutionId}" is not currently supported for direct bank connections. Supported providers: Monzo Bank and Starling Bank.`,
      );
    }
    // 1. Token-based auth: store the token (encrypted, bound to the connection id), then sync.
    if (token) {
      // One transaction (BE-06): the connection, its stored token, the audit row (H12) and the
      // bank-access consent (M-PRIV3) commit together, before the sync verifies the token.
      const id = await this.bankConnectionRepository.manager.transaction(async (m) => {
        // One connection per user and bank (unique index): a double-clicked connect reuses it.
        const [row] = await m.query<Array<{ id: string }>>(
          `INSERT INTO "bank_connections" ("user_id", "institution_id", "status", "auth_type")
           VALUES ($1, $2, 'connected', 'token')
           ON CONFLICT ("user_id", "institution_id") DO UPDATE SET "updated_at" = now()
           RETURNING "id"`,
          [userId, institutionId],
        );
        const connectionId = (row as { id: string }).id;
        // The token is bound to the row id (AAD), so it is written once the id is known.
        await m.getRepository(BankConnection).update(
          { id: connectionId, userId },
          {
            status: "connected",
            authType: "token",
            accessToken: BankSyncOrchestrator.encryptToken(token, accessTokenAad(connectionId)),
            refreshToken: null,
            expiresAt: null,
          },
        );
        // Every token stored is recorded; a reconnect of the same bank keeps its first consent.
        await recordAuditEvent(m, {
          userId,
          action: "bank_connection.connected",
          targetId: connectionId,
          metadata: { institutionId, authType: "token" },
        });
        await grantConsentOnce(m, {
          userId,
          kind: "bank_access",
          version: `${institutionId}:token`,
          targetId: connectionId,
        });
        return connectionId;
      });

      const result = await this.runSync(userId, id, provider);
      if (result.kind === "busy") {
        throw new ConflictException(SYNC_BUSY_MESSAGE);
      }
      if (result.kind !== "ok") {
        throw new BadRequestException(
          "Token sync verification failed. Check the token and try again.",
        );
      }
      return {
        success: true,
        connection: toPublicConnection(result.connection),
        message: syncMessage(result.outcome),
      };
    }

    // 2. OAuth: a random single-use state and a PKCE challenge (audit M4).
    const clientId = this.oauthConfig(institutionId, "CLIENT_ID");
    const clientSecret = this.oauthConfig(institutionId, "CLIENT_SECRET");
    if (clientId && clientSecret) {
      const redirectUri = this.redirectUri(institutionId);
      // A transaction, so in a signed-in request the insert takes the user-data write fence.
      const { state, codeChallenge } = await this.bankConnectionRepository.manager.transaction(
        (m) => issueOAuthState(m, { userId, institutionId, redirectUri }),
      );
      const redirectUrl = withPkceChallenge(
        provider.getAuthUrl(clientId, redirectUri, state),
        codeChallenge,
      );
      return { success: true, oauth: true, redirectUrl };
    }

    // 3. Unconfigured.
    throw new BadRequestException(
      `OAuth credentials are not configured on the server for ${institutionDisplayName(institutionId)}. Please connect using a Personal Access Token or configure ${institutionId.toUpperCase()}_CLIENT_ID and ${institutionId.toUpperCase()}_CLIENT_SECRET.`,
    );
  }

  async syncBankConnection(userId: string, id: string) {
    await this.planService.requirePlus(userId);
    const connection = await this.bankConnectionRepository.findOne({ where: { id, userId } });
    if (!connection) {
      throw new NotFoundException("Bank connection not found");
    }
    const provider = this.providerRegistry?.getProvider(connection.institutionId);
    if (!provider) {
      throw new BadRequestException(
        "Bank connection has no active token or credentials to refresh.",
      );
    }

    const result = await this.runSync(userId, id, provider);
    switch (result.kind) {
      case "busy":
        throw new ConflictException(SYNC_BUSY_MESSAGE);
      case "ok":
        return {
          success: true,
          connection: toPublicConnection(result.connection),
          message: syncMessage(result.outcome),
          accounts: { updated: result.outcome.updated, skipped: result.outcome.skipped },
        };
      case "needs_reconnect":
        return {
          success: false,
          connection: toPublicConnection(result.connection),
          error:
            "This bank connection needs to be reconnected. Please reconnect it to resume syncing.",
        };
      default:
        // Provider error text is logged, not returned: it can echo credentials or internals.
        return {
          success: false,
          connection: toPublicConnection(result.connection),
          error: "Sync failed. Please try again, or reconnect the bank if it keeps failing.",
        };
    }
  }

  /**
   * One sync of one connection (BE-12): the lease, the token (refreshed under a row lock), the
   * provider read under one deadline, and the account writes in one transaction. Records the
   * connection's resulting status; never throws for a provider failure.
   */
  private async runSync(userId: string, id: string, provider: BankProvider): Promise<SyncResult> {
    const sync = this.bankSync();
    const lease = await sync.claim(id, userId);
    if (!lease) {
      return { kind: "busy" };
    }

    let status: "connected" | "error" | "needs_reconnect" = "error";
    let outcome: SyncOutcome | undefined;
    // The stored token a failure is about (B1): the one stored at claim until a token is read,
    // then the one the sync used; empty: none was stored.
    let judged: JudgedToken = lease.storedAccess;
    try {
      const institutionId = (await this.bankConnectionRepository.findOneOrFail({ where: { id } }))
        .institutionId;
      const token = await sync.activeAccessToken(id, provider, {
        clientId: this.oauthConfig(institutionId, "CLIENT_ID"),
        clientSecret: this.oauthConfig(institutionId, "CLIENT_SECRET"),
      });
      judged = token.storedAs;
      const providerAccounts = await provider.fetchAccounts(token.token, {
        signal: AbortSignal.timeout(SYNC_DEADLINE_MS),
      });
      outcome = await sync.writeAccounts(id, userId, providerAccounts);
      status = outcome.total > 0 && outcome.updated === 0 ? "error" : "connected";
    } catch (error) {
      this.logger.error(`Bank sync failed: ${safeErrorSummary(error)}`);
      status = needsReconnect(error) ? "needs_reconnect" : "error";
      if (error instanceof ConnectionNeedsReconnectError) {
        judged = error.judged;
      }
    } finally {
      try {
        // Only the status columns are written: the token columns may have just been refreshed.
        // Only under this sync's lease (L1), and a failure only while the judged token is still
        // stored (B1): a newer sync, or a reconnect that landed during this sync, keeps its
        // status. Nothing is written, and the user is told to sync again, not to reconnect.
        if (!(await sync.recordStatus(id, userId, lease.id, status, judged))) {
          status = "error";
        }
      } catch (error) {
        this.logger.error(`Bank sync status not saved: ${safeErrorSummary(error)}`);
      } finally {
        await sync.release(id, lease.id);
      }
    }

    // Disconnected while the sync ran: nothing was written, and there is nothing to return.
    const connection = await this.bankConnectionRepository.findOne({ where: { id, userId } });
    if (!connection) {
      throw new NotFoundException("Bank connection not found");
    }
    if (status === "connected" && outcome) {
      return { kind: "ok", connection, outcome };
    }
    return { kind: status === "needs_reconnect" ? "needs_reconnect" : "failed", connection };
  }

  /**
   * Disconnects a bank (audit H10): consent is revoked at the provider first (best effort,
   * outside the transaction), then the connection and everything synced from it are deleted in
   * one transaction. `consentRevoked: false` means the user must remove access in their bank's
   * app.
   */
  async deleteBankConnection(userId: string, id: string) {
    const connection = await this.bankConnectionRepository.findOne({ where: { id, userId } });
    if (!connection) {
      throw new NotFoundException("Bank connection not found");
    }
    const outcome = this.providerRegistry
      ? await revokeConnectionConsent(this.providerRegistry, connection)
      : "no_token";
    // BE-06: the audit row and consent withdrawal commit with the deletion.
    await this.bankSync().deleteConnectionData(connection.id, userId, async (m) => {
      await recordAuditEvent(m, {
        userId,
        action: "bank_connection.disconnected",
        targetId: connection.id,
        metadata: {
          institutionId: connection.institutionId,
          consentRevoked: outcome === "revoked",
        },
      });
      await withdrawConsent(m, { userId, kind: "bank_access", targetId: connection.id });
    });
    return { success: true, consentRevoked: outcome === "revoked" };
  }

  private cachedBankSync?: BankConnectionSync;

  private bankSync(): BankConnectionSync {
    if (!this.cachedBankSync) {
      this.cachedBankSync = new BankConnectionSync(
        this.bankConnectionRepository.manager.connection,
      );
    }
    return this.cachedBankSync;
  }

  private oauthConfig(
    institutionId: string,
    key: "CLIENT_ID" | "CLIENT_SECRET",
  ): string | undefined {
    return this.configService?.get<string>(`${institutionId.toUpperCase()}_${key}`) || undefined;
  }

  /** The OAuth redirect URI is required config (audit H3): never a localhost fallback. */
  private redirectUri(institutionId: string): string {
    const specific = this.configService?.get<string>(`${institutionId.toUpperCase()}_REDIRECT_URI`);
    if (specific) {
      return specific;
    }
    const backendUrl = this.configService?.get<string>("BACKEND_URL");
    if (!backendUrl) {
      this.logger.error(`No OAuth redirect URI configured for ${institutionId}`);
      throw new ServiceUnavailableException("Bank connections are not configured on this server.");
    }
    return `${backendUrl.replace(/\/+$/, "")}/bank-connections/callback`;
  }
}

const SYNC_BUSY_MESSAGE = "A sync for this bank connection is already running. Try again shortly.";

type SyncResult =
  | { kind: "busy" }
  | { kind: "ok"; connection: BankConnection; outcome: SyncOutcome }
  | { kind: "needs_reconnect" | "failed"; connection: BankConnection };

/** Expired or revoked consent (M13): the user has to reconnect; retrying will not help. */
function needsReconnect(err: unknown): boolean {
  return (
    err instanceof ConnectionNeedsReconnectError ||
    (isBankProviderError(err) && err.code === "AUTH_EXPIRED")
  );
}

function syncMessage(outcome: SyncOutcome): string {
  const noun = outcome.total === 1 ? "account" : "accounts";
  if (outcome.skipped === 0) {
    return `Synced ${outcome.updated} ${noun}.`;
  }
  return `Updated ${outcome.updated} of ${outcome.total} ${noun}. The rest could not be read from the bank this time.`;
}
