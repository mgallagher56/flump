import { randomUUID } from "node:crypto";
import { BankSyncOrchestrator, isBankProviderError } from "@flump/banking/server";
import { categorizeAccountType, takesChildMoney } from "@flump/finance-engine";
import { Logger } from "@nestjs/common";
import type { DataSource, EntityManager } from "typeorm";
import { z } from "zod";
import { safeErrorSummary } from "../../common/log-safe";
import { parseRows } from "../../common/parse-rows";
import { AccountDetail } from "../../entities/account-detail.entity";
import { Account } from "../../entities/account.entity";
import { BankConnection } from "../../entities/bank-connection.entity";
import { writeName } from "../../security/name-cipher";
import { writeConnectedSnapshot } from "../snapshots/connected-write";
import { londonDate } from "../snapshots/london-date";
import { resignHistoryForType, storedBalance } from "../snapshots/stored-balance";
import type { BankProvider, ProviderAccount } from "./providers/provider.interface";

// BE-12 (audit H3, H4, H2 sync side, M11 lazy re-encryption). The bank sync in three steps, each
// with its own guarantee:
//   1. `claim`: one sync per connection at a time, through a lease column (a second one gets 409).
//      A crashed sync's lease lapses after SYNC_LEASE_MS.
//   2. `activeAccessToken`: refresh (grant_type=refresh_token) outside any database transaction
//      (BE-18, audit N7 / S11), coalesced in-process and persisted with an optimistic
//      compare-and-swap on the previous ciphertext so no pooled connection or row lock is held
//      across the provider HTTP call; old ciphertext is re-encrypted to the active key version
//      with the connection id as associated data.
//   3. `writeAccounts`: one transaction; accounts are upserted on the partial unique index
//      (user_id, connection_id, external_account_id), so a retry or double click cannot insert a
//      duplicate. An account the provider reported unusably is skipped (savepoint), never
//      written as 0, and the sync is reported as partial.

/** Overall deadline for the provider calls of one sync. */
export const SYNC_DEADLINE_MS = 25_000;
/** How long a sync lease is honoured; longer than any sync can run. */
const SYNC_LEASE_MS = 120_000;
const TOKEN_REFRESH_MARGIN_MS = 300_000;

/**
 * The stored access token ciphertexts a verdict is about (B1). Empty means no token was stored.
 * A needs_reconnect or error status is written only while one of them is still the stored token.
 */
export type JudgedToken = ReadonlyArray<string>;

/** A taken sync lease. */
export interface SyncLease {
  /** The claimed timestamp; `release` clears only this lease. */
  readonly id: string;
  /** The access token stored when the lease was taken: what a failure before a token was read is about. */
  readonly storedAccess: JudgedToken;
}

/** The stored tokens cannot be used (missing, undecryptable, refused, or no way to refresh). */
export class ConnectionNeedsReconnectError extends Error {
  constructor(
    reason: string,
    /** The stored token this verdict is about; a reconnect since then makes it stale. */
    readonly judged: JudgedToken,
    options?: { cause?: unknown },
  ) {
    super(`bank connection needs reconnecting: ${reason}`, options);
    this.name = "ConnectionNeedsReconnectError";
  }
}

/** A usable access token, and the stored ciphertexts it was read from or written as. */
export interface ActiveAccessToken {
  token: string;
  storedAs: JudgedToken;
}

export interface SyncOutcome {
  total: number;
  updated: number;
  skipped: number;
}

export interface OAuthClientCredentials {
  clientId?: string;
  clientSecret?: string;
}

// Row shapes of the raw queries below, typed as pg returns them (bank_connections and accounts
// DDL): uuid and text as strings, numeric as a string, a nullable column as nullable. parseRows
// reads both the SELECT row array and the [rows, count] pg gives an UPDATE or DELETE RETURNING.

/** The taken lease (`sync_started_at::text`) and the access token stored at that moment. */
const LeaseRow = z.object({ lease: z.string(), accessToken: z.string().nullable() });
/** A RETURNING "id" of bank_connections or accounts (uuid). */
const IdRow = z.object({ id: z.string() });
/** A `SELECT 1` probe: only whether a row came back is read. */
const ProbeRow = z.object({});
/** The existing connected account an upsert found (balance is numeric(12,2)). */
const ExistingAccountRow = z.object({
  id: z.string(),
  type: z.string(),
  balance: z.string(),
  child_money: z.boolean(),
});

function isUsableProviderAccount(pa: ProviderAccount): boolean {
  return (
    typeof pa.externalAccountId === "string" &&
    pa.externalAccountId.length > 0 &&
    typeof pa.name === "string" &&
    typeof pa.type === "string" &&
    pa.type.length > 0 &&
    typeof pa.balance === "number" &&
    Number.isFinite(pa.balance) &&
    typeof pa.currency === "string" &&
    pa.currency.length > 0
  );
}

/** Associated data binding a ciphertext to its connection and column (M11): no swapping. */
export const accessTokenAad = (connectionId: string): string => `${connectionId}:access`;
export const refreshTokenAad = (connectionId: string): string => `${connectionId}:refresh`;

/** The connection was deleted while the sync ran; nothing is written. */
class ConnectionGoneError extends Error {
  constructor() {
    super("bank connection was removed during the sync");
    this.name = "ConnectionGoneError";
  }
}

export class BankConnectionSync {
  private static readonly inFlightByDataSource = new WeakMap<
    DataSource,
    Map<string, Promise<ActiveAccessToken>>
  >();
  private readonly logger = new Logger("BankConnectionSync");

  constructor(private readonly dataSource: DataSource) {}

  private get inFlightRefreshes(): Map<string, Promise<ActiveAccessToken>> {
    let map = BankConnectionSync.inFlightByDataSource.get(this.dataSource);
    if (!map) {
      map = new Map<string, Promise<ActiveAccessToken>>();
      BankConnectionSync.inFlightByDataSource.set(this.dataSource, map);
    }
    return map;
  }

  /**
   * Takes the sync lease. Returns it with the access token stored at that moment, or null when
   * another sync for this connection holds it.
   */
  async claim(connectionId: string, userId: string): Promise<SyncLease | null> {
    const result: unknown = await this.dataSource.query(
      `UPDATE "bank_connections" SET "sync_started_at" = now()
       WHERE "id" = $1 AND "user_id" = $2
         AND ("sync_started_at" IS NULL
              OR "sync_started_at" < now() - make_interval(secs => $3::double precision))
       RETURNING "sync_started_at"::text AS "lease", "access_token" AS "accessToken"`,
      [connectionId, userId, SYNC_LEASE_MS / 1000],
    );
    // Outside a transaction, so a row that does not parse leaves the lease taken: it lapses after
    // SYNC_LEASE_MS like a crashed sync's, and the error fails this sync (no status is written).
    const [row] = parseRows("bank-sync.claim", LeaseRow, result);
    if (!row) {
      return null;
    }
    return { id: row.lease, storedAccess: row.accessToken ? [row.accessToken] : [] };
  }

  /** Releases only this sync's lease: a slow sync never clears a newer sync's lease. */
  async release(connectionId: string, lease: string): Promise<void> {
    try {
      await this.dataSource.query(
        `UPDATE "bank_connections" SET "sync_started_at" = NULL
         WHERE "id" = $1 AND "sync_started_at" = $2::timestamptz`,
        [connectionId, lease],
      );
    } catch (error) {
      // The lease lapses on its own; a failed release only delays the next sync.
      this.logger.warn(`Sync lease release failed: ${safeErrorSummary(error)}`);
    }
  }

  /**
   * Records a sync's resulting status, only while this sync's lease is still the current one
   * (L1): a sync that outlived SYNC_LEASE_MS never replaces the status a newer sync recorded. A
   * failure (needs_reconnect or error) is also written only while the stored access token is
   * still one the sync judged (B1), so a stale sync never marks a connection the user has
   * reconnected since. Returns false when either check missed (or the connection was removed) and
   * nothing was written.
   */
  async recordStatus(
    connectionId: string,
    userId: string,
    lease: string,
    status: "connected" | "needs_reconnect" | "error",
    judged: JudgedToken,
  ): Promise<boolean> {
    const result: unknown =
      status === "connected"
        ? await this.dataSource.query(
            `UPDATE "bank_connections"
             SET "status" = 'connected', "last_synced_at" = now(), "updated_at" = now()
             WHERE "id" = $1 AND "user_id" = $2 AND "sync_started_at" = $3::timestamptz
             RETURNING "id"`,
            [connectionId, userId, lease],
          )
        : await this.dataSource.query(
            `UPDATE "bank_connections" SET "status" = $5, "updated_at" = now()
             WHERE "id" = $1 AND "user_id" = $2 AND "sync_started_at" = $3::timestamptz
               AND ("access_token" = ANY($4::text[])
                    OR ("access_token" IS NULL AND cardinality($4::text[]) = 0))
             RETURNING "id"`,
            [connectionId, userId, lease, [...judged], status],
          );
    // A row that does not parse throws after the status was written; runSync logs it and still
    // releases the lease, and the next sync writes its own status.
    return parseRows("bank-sync.record-status", IdRow, result).length > 0;
  }

  /**
   * A usable plaintext access token, with the ciphertexts it is stored as. Reads the stored
   * tokens outside any transaction, calls the provider's token refresh endpoint without holding a
   * database connection or row lock (N7 / S11), and persists the new tokens with a conditional compare-and-swap on the previous ciphertext.
   * Throws ConnectionNeedsReconnectError (also when the provider rejects the refresh token, with
   * the provider error as its cause) or another BankProviderError.
   */
  async activeAccessToken(
    connectionId: string,
    provider: BankProvider,
    credentials: OAuthClientCredentials,
  ): Promise<ActiveAccessToken> {
    const existing = this.inFlightRefreshes.get(connectionId);
    if (existing) {
      return existing;
    }

    const work = this.resolveActiveAccessToken(connectionId, provider, credentials).finally(() => {
      this.inFlightRefreshes.delete(connectionId);
    });
    this.inFlightRefreshes.set(connectionId, work);
    return work;
  }

  private async resolveActiveAccessToken(
    connectionId: string,
    provider: BankProvider,
    credentials: OAuthClientCredentials,
  ): Promise<ActiveAccessToken> {
    const repo = this.dataSource.getRepository(BankConnection);
    const conn = await repo.findOne({ where: { id: connectionId } });
    if (!conn?.accessToken) {
      throw new ConnectionNeedsReconnectError("no stored access token", []);
    }
    const judged: JudgedToken = [conn.accessToken];

    let access: string;
    let refresh: string | null = null;
    try {
      access = BankSyncOrchestrator.decryptToken(conn.accessToken, accessTokenAad(conn.id));
      if (conn.refreshToken) {
        refresh = BankSyncOrchestrator.decryptToken(conn.refreshToken, refreshTokenAad(conn.id));
      }
    } catch (error) {
      this.logger.error(`Stored bank tokens unusable: ${safeErrorSummary(error)}`);
      throw new ConnectionNeedsReconnectError("stored tokens cannot be decrypted", judged);
    }

    const expiring = BankSyncOrchestrator.isTokenExpiring(conn.expiresAt, TOKEN_REFRESH_MARGIN_MS);
    if (expiring) {
      if (!refresh) {
        throw new ConnectionNeedsReconnectError("access token expired, no refresh token", judged);
      }
      if (!credentials.clientId || !credentials.clientSecret) {
        throw new ConnectionNeedsReconnectError(
          "OAuth client credentials are not configured",
          judged,
        );
      }
      const spentRefresh = refresh;
      // Network I/O runs outside any DB transaction or row lock (N7 / S11).
      let tokens: Awaited<ReturnType<BankProvider["refreshToken"]>>;
      try {
        tokens = await provider.refreshToken(
          credentials.clientId,
          credentials.clientSecret,
          spentRefresh,
        );
      } catch (error) {
        if (isBankProviderError(error) && error.code === "AUTH_EXPIRED") {
          const latest = await repo.findOne({ where: { id: connectionId } });
          if (
            latest?.accessToken &&
            (latest.accessToken !== conn.accessToken ||
              latest.refreshToken !== conn.refreshToken) &&
            !BankSyncOrchestrator.isTokenExpiring(latest.expiresAt, TOKEN_REFRESH_MARGIN_MS)
          ) {
            return this.storedAccessToken(latest);
          }
          // The verdict is about the token read before the refresh: a reconnect that commits
          // after the reread above replaces it, and then needs_reconnect is not written (B1).
          throw new ConnectionNeedsReconnectError("the bank refused the refresh token", judged, {
            cause: error,
          });
        }
        throw error;
      }

      access = tokens.accessToken;
      if (tokens.refreshToken) {
        refresh = tokens.refreshToken;
      }
      const nextAccessCipher = BankSyncOrchestrator.encryptToken(access, accessTokenAad(conn.id));
      const nextRefreshCipher = refresh
        ? BankSyncOrchestrator.encryptToken(refresh, refreshTokenAad(conn.id))
        : null;
      const nextExpiresAt = BankSyncOrchestrator.calculateExpiryDate(tokens.expiresIn) ?? null;

      let prevAccessCipher = conn.accessToken;
      let prevRefreshCipher = conn.refreshToken;
      for (let attempt = 0; attempt < 3; attempt++) {
        // Autocommit on purpose: a row that does not parse throws after the new tokens are stored,
        // so a rotated refresh token is kept (a rollback would lose it). runSync records no status
        // (the judged token is no longer stored, B1), and the next sync reads the stored tokens.
        const updated = parseRows(
          "bank-sync.token-cas",
          IdRow,
          await this.dataSource.query(
            `UPDATE "bank_connections"
                SET "access_token" = $1,
                    "refresh_token" = $2,
                    "expires_at" = $3,
                    "updated_at" = now()
              WHERE "id" = $4
                AND "access_token" = $5
                AND "refresh_token" IS NOT DISTINCT FROM $6
              RETURNING "id"`,
            [
              nextAccessCipher,
              nextRefreshCipher,
              nextExpiresAt,
              conn.id,
              prevAccessCipher,
              prevRefreshCipher,
            ],
          ),
        );
        if (updated.length > 0) {
          return { token: access, storedAs: [nextAccessCipher] };
        }

        const latest = await repo.findOne({ where: { id: connectionId } });
        if (!latest?.accessToken) {
          throw new ConnectionNeedsReconnectError("no stored access token", []);
        }
        if (!BankSyncOrchestrator.isTokenExpiring(latest.expiresAt, TOKEN_REFRESH_MARGIN_MS)) {
          return this.storedAccessToken(latest);
        }
        // Still expiring: if M11 lazy re-encryption rewrote the ciphertext with the same
        // refresh token while refresh was in flight, retry CAS against the latest ciphertext.
        const latestRefresh = latest.refreshToken ? this.decryptStoredRefreshToken(latest) : null;
        if (latestRefresh !== spentRefresh) {
          throw new ConnectionNeedsReconnectError(
            "stored tokens were rotated concurrently and remain expiring",
            [latest.accessToken],
          );
        }
        prevAccessCipher = latest.accessToken;
        prevRefreshCipher = latest.refreshToken;
      }
      throw new ConnectionNeedsReconnectError(
        "unable to persist refreshed banking tokens",
        prevAccessCipher ? [prevAccessCipher] : [],
      );
    }

    // Lazy re-encryption (M11): old key-version ciphertext moves to the active key.
    const stale =
      BankSyncOrchestrator.tokenNeedsReencrypt(conn.accessToken) ||
      (conn.refreshToken !== null && BankSyncOrchestrator.tokenNeedsReencrypt(conn.refreshToken));
    if (stale) {
      const reencrypted = BankSyncOrchestrator.encryptToken(access, accessTokenAad(conn.id));
      await this.dataSource.query(
        `UPDATE "bank_connections"
            SET "access_token" = $1,
                "refresh_token" = $2,
                "updated_at" = now()
          WHERE "id" = $3
            AND "access_token" = $4
            AND "refresh_token" IS NOT DISTINCT FROM $5`,
        [
          reencrypted,
          refresh ? BankSyncOrchestrator.encryptToken(refresh, refreshTokenAad(conn.id)) : null,
          conn.id,
          conn.accessToken,
          conn.refreshToken,
        ],
      );
      // Whether or not the CAS matched, the token is stored as one of these two ciphertexts
      // (under the lease no other sync rewrites it); a reconnect stores neither.
      return { token: access, storedAs: [conn.accessToken, reencrypted] };
    }
    return { token: access, storedAs: judged };
  }

  private storedAccessToken(conn: Pick<BankConnection, "id" | "accessToken">): ActiveAccessToken {
    if (!conn.accessToken) {
      throw new ConnectionNeedsReconnectError("no stored access token", []);
    }
    const judged = [conn.accessToken];
    try {
      const token = BankSyncOrchestrator.decryptToken(conn.accessToken, accessTokenAad(conn.id));
      return { token, storedAs: judged };
    } catch (error) {
      this.logger.error(`Stored bank tokens unusable: ${safeErrorSummary(error)}`);
      throw new ConnectionNeedsReconnectError("stored tokens cannot be decrypted", judged);
    }
  }

  private decryptStoredRefreshToken(
    conn: Pick<BankConnection, "id" | "accessToken" | "refreshToken">,
  ): string {
    const judged = conn.accessToken ? [conn.accessToken] : [];
    if (!conn.refreshToken) {
      throw new ConnectionNeedsReconnectError("no stored refresh token", judged);
    }
    try {
      return BankSyncOrchestrator.decryptToken(conn.refreshToken, refreshTokenAad(conn.id));
    } catch (error) {
      this.logger.error(`Stored bank tokens unusable: ${safeErrorSummary(error)}`);
      throw new ConnectionNeedsReconnectError("stored tokens cannot be decrypted", judged);
    }
  }

  /** Writes the provider's accounts and this month's snapshots in one transaction. */
  async writeAccounts(
    connectionId: string,
    userId: string,
    providerAccounts: Array<ProviderAccount>,
  ): Promise<SyncOutcome> {
    // One clock reading for year, month and date (E30 D3).
    const today = londonDate();
    const [year, month] = today.split("-").map(Number) as [number, number];
    const outcome: SyncOutcome = { total: providerAccounts.length, updated: 0, skipped: 0 };

    await this.dataSource.transaction(async (manager) => {
      // Holds off a concurrent disconnect until this commits, and stops here if it already ran:
      // a sync never writes accounts back for a connection the user removed.
      const live: unknown = await manager.query(
        `SELECT 1 FROM "bank_connections" WHERE "id" = $1 AND "user_id" = $2 FOR SHARE`,
        [connectionId, userId],
      );
      // Inside the transaction: a row that does not parse rolls it back, nothing is written.
      if (parseRows("bank-sync.live-connection", ProbeRow, live).length === 0) {
        throw new ConnectionGoneError();
      }
      for (const [index, pa] of providerAccounts.entries()) {
        if (!isUsableProviderAccount(pa)) {
          outcome.skipped += 1;
          this.logger.warn(`Bank sync skipped account #${index + 1}: unusable provider data`);
          continue;
        }
        await manager.query("SAVEPOINT bank_sync_account");
        try {
          await this.upsertAccount(manager, { connectionId, userId, pa, year, month, today });
          await manager.query("RELEASE SAVEPOINT bank_sync_account");
          outcome.updated += 1;
        } catch (error) {
          await manager.query("ROLLBACK TO SAVEPOINT bank_sync_account");
          outcome.skipped += 1;
          this.logger.warn(`Bank sync skipped account #${index + 1}: ${safeErrorSummary(error)}`);
        }
      }
    });
    return outcome;
  }

  private async upsertAccount(
    manager: EntityManager,
    w: {
      connectionId: string;
      userId: string;
      pa: ProviderAccount;
      year: number;
      month: number;
      today: string;
    },
  ): Promise<void> {
    const { connectionId, userId, pa } = w;
    const value = storedBalance(pa.type, pa.balance);
    const details = manager.getRepository(AccountDetail);

    // E36 H4: the id is made here so the name can be encrypted under it before the insert. On a
    // conflict the existing row keeps its own id and is renamed under that id below.
    // Inside the per-account savepoint: a row that does not parse rolls this account back and it
    // is skipped, as for any other upsert error.
    const newId = randomUUID();
    const inserted = parseRows(
      "bank-sync.upsert-account.insert",
      IdRow,
      await manager.query(
        `INSERT INTO "accounts"
           ("id", "user_id", "name", "type", "balance", "currency", "connection_id", "external_account_id")
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT ("user_id", "connection_id", "external_account_id")
           WHERE "connection_id" IS NOT NULL AND "external_account_id" IS NOT NULL
           DO NOTHING
         RETURNING "id"`,
        [
          newId,
          userId,
          writeName("accounts", "name", newId, pa.name),
          pa.type,
          value,
          pa.currency,
          connectionId,
          pa.externalAccountId,
        ],
      ),
    );

    let accountId = inserted[0]?.id;
    if (!accountId) {
      const [existing] = parseRows(
        "bank-sync.upsert-account.existing",
        ExistingAccountRow,
        await manager.query(
          `SELECT "id", "type", "balance", "child_money" FROM "accounts"
           WHERE "user_id" = $1 AND "connection_id" = $2 AND "external_account_id" = $3
           FOR UPDATE`,
          [userId, connectionId, pa.externalAccountId],
        ),
      );
      if (!existing) {
        throw new Error("account vanished between insert and select");
      }
      accountId = existing.id;
      // A bank knows what an account is, not whose money it holds. One marked as a child's keeps
      // the person's type when the bank calls it a current account, which cannot carry the mark:
      // taking the mark off would put the child's money in the person's own totals. Both types
      // store the balance with the same sign.
      const keepsType = existing.child_money && pa.type === "Current";
      if (existing.type !== pa.type && !keepsType) {
        // A reclassified account follows the new type's sign rule (BE-05): history first, while
        // the row is still the old type, so the database check holds after every statement.
        await resignHistoryForType(details, accountId, pa.type);
        await manager.query(
          // Any other type that cannot carry the mark (a loan, a card) takes it off, with the
          // Junior ISA kind that needs it.
          `UPDATE "accounts" SET "name" = $1, "type" = $2, "balance" = $3,
             "child_money" = "child_money" AND $5,
             "account_subtype" =
               CASE WHEN "account_subtype" = 'junior_isa' AND NOT $5 THEN NULL
                    ELSE "account_subtype" END
           WHERE "id" = $4`,
          [
            writeName("accounts", "name", accountId, pa.name),
            pa.type,
            storedBalance(pa.type, Number(existing.balance)),
            accountId,
            takesChildMoney(categorizeAccountType(pa.type)),
          ],
        );
      } else {
        // The balance moves only through writeConnectedSnapshot, which respects a manual value.
        await manager.query(`UPDATE "accounts" SET "name" = $1 WHERE "id" = $2`, [
          writeName("accounts", "name", accountId, pa.name),
          accountId,
        ]);
      }
    }

    await writeConnectedSnapshot(details, manager.getRepository(Account), {
      accountId,
      userId,
      year: w.year,
      month: w.month,
      value,
      asOfDate: w.today,
    });
    // E19 D8-A: synced transactions are deliberately not stored.
  }

  /** Deletes a connection and everything synced from it, in one transaction. */
  /**
   * `alsoInTransaction` runs last in the same transaction (BE-06: the disconnect's audit row and
   * consent withdrawal), so the deletion and its record commit or roll back together.
   */
  async deleteConnectionData(
    connectionId: string,
    userId: string,
    alsoInTransaction?: (manager: EntityManager) => Promise<unknown>,
  ): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      // Waits for a running sync's account writes to commit, so they are deleted too.
      await manager.query(
        `SELECT 1 FROM "bank_connections" WHERE "id" = $1 AND "user_id" = $2 FOR UPDATE`,
        [connectionId, userId],
      );
      // uuid against uuid (N6): account_id has been a uuid key to accounts since
      // AccountIdForeignKeys1794358200000, so no cast is needed and the account_id indexes apply.
      const owned = `SELECT "id" FROM "accounts" WHERE "connection_id" = $1 AND "user_id" = $2`;
      await manager.query(`DELETE FROM "account_details" WHERE "account_id" IN (${owned})`, [
        connectionId,
        userId,
      ]);
      await manager.query(`DELETE FROM "transactions" WHERE "account_id" IN (${owned})`, [
        connectionId,
        userId,
      ]);
      await manager.query(`DELETE FROM "accounts" WHERE "connection_id" = $1 AND "user_id" = $2`, [
        connectionId,
        userId,
      ]);
      await manager.query(`DELETE FROM "bank_connections" WHERE "id" = $1 AND "user_id" = $2`, [
        connectionId,
        userId,
      ]);
      await alsoInTransaction?.(manager);
    });
  }
}
