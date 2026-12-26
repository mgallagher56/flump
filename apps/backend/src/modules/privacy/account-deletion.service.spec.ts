import { Logger, ServiceUnavailableException } from "@nestjs/common";
import type { DataSource } from "typeorm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { InMemoryIdentityAdapter, WorkOSIdentityAdapter } from "../../identity/identity.adapter";
import { FLUMP_USER_DATA } from "../../product/flump-user-data";
import { USER_DATA_REGISTRY, USER_LINKED_TABLES } from "../../product/user-data-registry";
import {
  countingRevenueCatCleanup,
  CountingRevenueCatCleanup,
  countingStripeCleanup,
  CountingStripeCleanup,
} from "../../testing/billingDeps";
import { at } from "../../testing/must";
import { countingReceiptCleanup } from "../../testing/receiptStoreDeps";
import type { BeforeErasure } from "../../user-data/user-data";
import { BankConsentBeforeErasure } from "../banking/bank-consent-before-erasure";
import { LoggingBankConsentRevoker } from "../banking/bank-consent-revoker";
import { AccountDeletionService } from "./account-deletion.service";
import { TOMBSTONE_KEY_ENV_VAR, tombstoneSubjectHash } from "./tombstone-key";
import {
  DATA_LOCK_STATEMENT,
  DATA_LOCK_WAIT_RESET_STATEMENT,
  DATA_LOCK_WAIT_STATEMENT,
} from "./user-data-lock";

/** A DataSource stand-in: every delete reports one row; one tombstone row is kept in memory. */
function fakeDataSource() {
  const deletes: Array<string> = [];
  const updates: Array<{ entity: string; where: unknown; patch: unknown }> = [];
  let tombstone: { id: string; deletedAt: Date; identityDeletedAt: Date | null } | null = null;
  const auditInsert = vi.fn(async () => undefined);
  let pending: Date | null = null;
  const tombstoneRepo = {
    createQueryBuilder: () => {
      const qb = {
        insert: () => qb,
        values: (v: { deletedAt: Date }) => {
          pending = v.deletedAt;
          return qb;
        },
        orIgnore: () => qb,
        returning: () => qb,
        execute: async () => {
          // ON CONFLICT DO NOTHING: a retry keeps the first deletion time and returns no row.
          if (tombstone) {
            return { raw: [] };
          }
          tombstone = {
            id: "11111111-1111-4111-8111-111111111111",
            deletedAt: pending as Date,
            identityDeletedAt: null,
          };
          return { raw: [{ id: tombstone.id }] };
        },
      };
      return qb;
    },
    delete: vi.fn(async () => ({ affected: 0 })),
    findOneByOrFail: async () => ({ ...tombstone }),
    exists: vi.fn(async () => tombstone !== null),
    update: vi.fn(async (_where: unknown, patch: { identityDeletedAt: Date }) => {
      if (tombstone) {
        tombstone.identityDeletedAt = patch.identityDeletedAt;
      }
    }),
  };
  const repoFor = (entity: { name: string }) => {
    if (entity.name === "AccountDeletionTombstone") {
      return tombstoneRepo;
    }
    return {
      delete: async () => {
        deletes.push(entity.name);
        return { affected: 1 };
      },
      update: async (where: unknown, patch: unknown) => {
        updates.push({ entity: entity.name, where, patch });
        return { affected: 1 };
      },
      find: async () =>
        entity.name === "BankConnection"
          ? [{ id: "c1", institutionId: "monzo", authType: "oauth" }]
          : [],
      insert: entity.name === "AuditEvent" ? auditInsert : undefined,
    };
  };
  // SEC-F: the sweep declares its audit-delete reason on the transaction's manager first.
  const managerQuery = vi.fn(async (_sql: string, _params?: Array<unknown>) => []);
  const ds = {
    transaction: vi.fn(async (cb: (m: unknown) => unknown) =>
      cb({ getRepository: repoFor, query: managerQuery }),
    ),
    getRepository: repoFor,
    // No website sign-up to news emails waits for an account.
    query: vi.fn(async () => []),
  };
  return {
    ds,
    deletes,
    updates,
    tombstoneRepo,
    auditInsert,
    managerQuery,
    current: () => tombstone,
  };
}

/** The erasures below that hold no bank connection. */
const noOutsideServices: BeforeErasure = { run: async () => undefined };

describe("AccountDeletionService", () => {
  const saved = process.env[TOMBSTONE_KEY_ENV_VAR];
  const savedNodeEnv = process.env.NODE_ENV;
  let identity: InMemoryIdentityAdapter;
  let log: { mock: { calls: Array<Array<unknown>> } };

  beforeEach(() => {
    process.env.NODE_ENV = "test";
    identity = new InMemoryIdentityAdapter();
    log = vi.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.env.NODE_ENV = savedNodeEnv;
    if (saved === undefined) {
      delete process.env[TOMBSTONE_KEY_ENV_VAR];
    } else {
      process.env[TOMBSTONE_KEY_ENV_VAR] = saved;
    }
  });

  /** The service over the fake data source, as one process sees it. */
  const onFake = (f: ReturnType<typeof fakeDataSource>) =>
    new AccountDeletionService(
      f.ds as never,
      identity,
      noOutsideServices,
      countingReceiptCleanup(),
      countingStripeCleanup(),
      countingRevenueCatCleanup(),
      FLUMP_USER_DATA,
    );

  /** The service over a stand-in data source that only answers the tombstone read. */
  const overExists = (exists: () => Promise<boolean>) =>
    new AccountDeletionService(
      { getRepository: () => ({ exists }) } as never,
      identity,
      noOutsideServices,
      countingReceiptCleanup(),
      countingStripeCleanup(),
      countingRevenueCatCleanup(),
      FLUMP_USER_DATA,
    );

  it("deletes every registry table in order, then the login, and logs counts only", async () => {
    const f = fakeDataSource();
    const revoker = new LoggingBankConsentRevoker();
    const revoke = vi.spyOn(revoker, "revokeAll");
    const stripeCleanup = new CountingStripeCleanup();
    const revenueCatCleanup = new CountingRevenueCatCleanup();
    const dataSource: DataSource = f.ds as never;
    const service = new AccountDeletionService(
      dataSource,
      identity,
      new BankConsentBeforeErasure(dataSource, revoker),
      countingReceiptCleanup(),
      stripeCleanup,
      revenueCatCleanup,
      FLUMP_USER_DATA,
    );

    await expect(service.deleteAccount("user_A")).resolves.toEqual({ status: "deleted" });
    expect(stripeCleanup.kicks).toBe(1);
    expect(revenueCatCleanup.kicks).toBe(1);

    // The sweep runs in the deletion transaction and once more after it commits.
    // Then the linked tables: rows naming the person are deleted, the Split costs link blanked.
    const order = [
      ...USER_DATA_REGISTRY.map((t) => t.entity.name),
      ...USER_LINKED_TABLES.filter((t) => t.erasure === "delete-rows").flatMap((t) =>
        // A row that names two people goes when either is erased: one delete a column. Unless it is
        // the first one's own record, which the second is taken out of instead.
        t.secondUserColumn && !t.keptWithoutSecond
          ? [t.entity.name, t.entity.name]
          : [t.entity.name],
      ),
    ];
    expect(order.slice(-9)).toEqual([
      "HouseholdMember",
      "HouseholdInvitation",
      "HouseholdSharedAccount",
      "PlusMember",
      "PlusMember",
      "PlusInvitation",
      "ViewAccess",
      "HouseholdSharedBudgetEntry",
      "HouseholdAccountMatch",
    ]);
    expect(f.deletes).toEqual([...order, ...order]);
    const updates = ["SplitPerson", "BusinessMember"].map((entity) => ({
      entity,
      where: { memberUserId: "user_A" },
      patch: { memberUserId: null },
    }));
    expect(f.updates).toEqual([...updates, ...updates]);
    expect(f.ds.transaction).toHaveBeenCalledTimes(2);
    const erasePass = [
      [expect.stringContaining(`FROM "businesses" WHERE "id" IN`), ["user_A"]],
      [expect.stringContaining(`FROM "business_members" WHERE "member_user_id"`), ["user_A"]],
      [expect.stringContaining(`DELETE FROM "households"`), ["user_A"]],
      [expect.stringContaining(`DELETE FROM "household_invitations"`), ["user_A"]],
      ["SELECT set_config($1, $2, true)", ["flump.audit_delete", "erasure"]],
      // Split costs: the groups are locked, then read. With none, nothing else is run.
      [expect.stringContaining(`FROM "split_groups"`), ["user_A"]],
      [expect.stringContaining(`FROM "split_people" mine`), ["user_A"]],
      // View-only access they were given ends today, and names them no more.
      [expect.stringMatching(/FROM "view_accesses"[\s\S]*FOR UPDATE/), ["user_A"]],
      [
        expect.stringMatching(/UPDATE "view_accesses"[\s\S]*WHERE "viewer_user_id" = \$1/),
        ["user_A", expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/)],
      ],
    ];
    // SEC-F: each sweep declares the erasure reason inside its own transaction.
    // The erasure transaction first takes the per-user lock it shares with the reset, waiting up
    // to 30 s for it (statement limit 30 s + 5 s headroom), then goes back to the pool's limits.
    expect(f.managerQuery.mock.calls).toEqual([
      [DATA_LOCK_WAIT_STATEMENT, ["30000", "35000"]],
      [DATA_LOCK_STATEMENT, ["user-data:user_A"]],
      [DATA_LOCK_WAIT_RESET_STATEMENT],
      [`SELECT "id" FROM "businesses" WHERE "user_id" = $1 FOR UPDATE`, ["user_A"]],
      [expect.stringContaining(`FROM "business_members" m JOIN "businesses" b`), ["user_A"]],
      // E34 C3: the household closes (leaveHousehold) before the sweep, as leaving locks it first.
      ...erasePass,
      ...erasePass,
    ]);
    expect(identity.deletedUsers).toEqual(["user_A"]);
    expect(revoke).toHaveBeenCalledWith("user_A", [
      { id: "c1", institutionId: "monzo", authType: "oauth" },
    ]);
    expect(f.current()?.identityDeletedAt).toBeInstanceOf(Date);
    expect(f.auditInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: null,
        action: "user.deleted",
        targetId: "11111111-1111-4111-8111-111111111111",
      }),
    );
    const events = log.mock.calls.map((call: Array<unknown>) => call[0] as Record<string, unknown>);
    const deleted = events.filter((e: Record<string, unknown>) => e?.event === "account_deleted");
    expect(deleted).toHaveLength(1);
    expect(Object.keys(at(deleted, 0)).sort()).toEqual(["event", "removed", "tombstoneId"]);
    expect(JSON.stringify(deleted[0])).not.toContain("user_A");
    // The household counts go on their own line: the tombstone id and counts, no user id, never the other person's.
    const household = events.map(String).filter((e) => e.startsWith("account_deleted_household"));
    expect(household).toEqual([
      "account_deleted_household tombstoneId=11111111-1111-4111-8111-111111111111 householdsClosed=0 invitationsRemoved=0",
    ]);
    const split = events.map(String).filter((e) => e.startsWith("account_deleted_split_costs"));
    expect(split).toEqual([
      "account_deleted_split_costs tombstoneId=11111111-1111-4111-8111-111111111111 groupsDeleted=0 groupsLeft=0",
    ]);
  });

  it("takes the per-user lock before it deletes anything, so a concurrent reset waits for it", async () => {
    const f = fakeDataSource();
    // Log the lock into the same statement list as the deletes, to see which ran first.
    f.managerQuery.mockImplementation(async (sql: string) => {
      if (sql === DATA_LOCK_STATEMENT) {
        f.deletes.push("LOCK");
      }
      return [];
    });
    const service = new AccountDeletionService(
      f.ds as never,
      identity,
      noOutsideServices,
      countingReceiptCleanup(),
      countingStripeCleanup(),
      countingRevenueCatCleanup(),
      FLUMP_USER_DATA,
    );
    await service.deleteAccount("user_A");
    expect(f.deletes[0]).toBe("LOCK");
    expect(f.deletes.filter((s) => s === "LOCK")).toHaveLength(1);
  });

  it("answers identity_pending when WorkOS fails, and a retry finishes the job", async () => {
    const f = fakeDataSource();
    const service = new AccountDeletionService(
      f.ds as never,
      identity,
      noOutsideServices,
      countingReceiptCleanup(),
      countingStripeCleanup(),
      countingRevenueCatCleanup(),
      FLUMP_USER_DATA,
    );
    identity.deleteFailure = new Error("WorkOS unavailable");
    await expect(service.deleteAccount("user_A")).resolves.toEqual({
      status: "identity_pending",
    });
    expect(f.current()?.identityDeletedAt).toBeNull();

    identity.deleteFailure = null;
    await expect(service.deleteAccount("user_A")).resolves.toEqual({ status: "deleted" });
    expect(identity.deletedUsers).toEqual(["user_A"]);

    // Once the login is gone, a further retry does not call WorkOS again.
    await expect(service.deleteAccount("user_A")).resolves.toEqual({ status: "deleted" });
    expect(identity.deletedUsers).toEqual(["user_A"]);

    // Only the first deletion is recorded; the retries find the earlier tombstone.
    expect(f.auditInsert).toHaveBeenCalledTimes(1);
  });

  it("fails closed with 503 when the tombstone key is missing in production", async () => {
    process.env.NODE_ENV = "production";
    delete process.env[TOMBSTONE_KEY_ENV_VAR];
    const f = fakeDataSource();
    const service = new AccountDeletionService(
      f.ds as never,
      identity,
      noOutsideServices,
      countingReceiptCleanup(),
      countingStripeCleanup(),
      countingRevenueCatCleanup(),
      FLUMP_USER_DATA,
    );
    const error = vi.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
    const thrown = await service.deleteAccount("user_A").catch((error: unknown) => error);
    expect(thrown).toBeInstanceOf(ServiceUnavailableException);
    // N1: a stable code in the error envelope, and an operator log naming the variable only.
    expect((thrown as ServiceUnavailableException).getResponse()).toMatchObject({
      code: "account_deletion_unavailable",
      // A plain message for the person alongside the code: never blank.
      message: expect.stringMatching(/\w/),
    });
    expect(error).toHaveBeenCalledTimes(1);
    expect(String(error.mock.calls[0]?.[0])).toContain(TOMBSTONE_KEY_ENV_VAR);
    expect(f.ds.transaction).not.toHaveBeenCalled();
    expect(identity.deletedUsers).toEqual([]);
    await expect(service.isErased("user_A")).resolves.toBe(false);
  });

  it("isErased is true only after a deletion", async () => {
    const f = fakeDataSource();
    const service = new AccountDeletionService(
      f.ds as never,
      identity,
      noOutsideServices,
      countingReceiptCleanup(),
      countingStripeCleanup(),
      countingRevenueCatCleanup(),
      FLUMP_USER_DATA,
    );
    await expect(service.isErased("user_A")).resolves.toBe(false);
    await service.deleteAccount("user_A");
    await expect(service.isErased("user_A")).resolves.toBe(true);
  });

  it("remembers an erased account, so later requests do not read the tombstone again", async () => {
    const f = fakeDataSource();
    // The account is erased through one instance; a second instance (another process) has an
    // empty cache and must find the tombstone in the database once, then answer from memory.
    await onFake(f).deleteAccount("user_A");
    const other = onFake(f);
    f.tombstoneRepo.exists.mockClear();

    await expect(other.isErased("user_A")).resolves.toBe(true);
    await expect(other.isErased("user_A")).resolves.toBe(true);
    await expect(other.isErased("user_A")).resolves.toBe(true);
    // One database read for three requests: the first finds the tombstone, the rest hit the cache.
    expect(f.tombstoneRepo.exists).toHaveBeenCalledTimes(1);
  });

  it("never caches a no: an erasure by another process is seen on the very next lookup", async () => {
    const f = fakeDataSource();
    const service = onFake(f);
    await expect(service.isErased("user_A")).resolves.toBe(false);
    // Still no, from the table each time: a no is never remembered.
    await expect(service.isErased("user_A")).resolves.toBe(false);
    expect(f.tombstoneRepo.exists).toHaveBeenCalledTimes(2);
    // Another instance (another process) erases the account.
    await onFake(f).deleteAccount("user_A");
    await expect(service.isErased("user_A")).resolves.toBe(true);
  });

  it("erasedLookup: the keyed hash to read, a cached yes once remembered, and the read keyed by that hash", async () => {
    // A configured key, so the hash below is worked out independently of the service.
    const configured = "k".repeat(64);
    process.env[TOMBSTONE_KEY_ENV_VAR] = configured;
    const exists = vi.fn(async () => false);
    const service = overExists(exists);
    const subjectHash = tombstoneSubjectHash(configured, "user_A");
    expect(service.erasedLookup("user_A")).toEqual({ subjectHash });
    await service.isErased("user_A");
    expect(exists).toHaveBeenCalledWith({ where: { subjectHash } });
    service.rememberErased("user_A");
    expect(service.erasedLookup("user_A")).toEqual({ erased: true });
    expect(service.erasedLookup("user_B")).toEqual({
      subjectHash: tombstoneSubjectHash(configured, "user_B"),
    });
  });

  it("with no tombstone key, answers not erased without any read", async () => {
    process.env.NODE_ENV = "production";
    delete process.env[TOMBSTONE_KEY_ENV_VAR];
    // A read would say erased: the answer must come from the missing key, not the table.
    const exists = vi.fn(async () => true);
    const service = overExists(exists);
    expect(service.erasedLookup("user_A")).toEqual({ erased: false });
    await expect(service.isErased("user_A")).resolves.toBe(false);
    expect(exists).not.toHaveBeenCalled();
  });

  it("keeps at most 10,000 erased ids in memory and starts the cache again when it is full", async () => {
    // Every id has a tombstone here, so every lookup that reaches the database answers true.
    const exists = vi.fn(async () => true);
    const service = overExists(exists);

    // 10,000 distinct ids: the cache holds 0, 1, ... 9,999 before each add, never 10,000, so it
    // is never cleared and ends up holding all 10,000.
    for (let i = 0; i < 10_000; i += 1) {
      await service.isErased(`user_${i}`);
    }
    expect(exists).toHaveBeenCalledTimes(10_000);

    // user_0 is still cached: no database read.
    await expect(service.isErased("user_0")).resolves.toBe(true);
    expect(exists).toHaveBeenCalledTimes(10_000);

    // The 10,001st id finds the cache full (10,000), so the cache is cleared before it is added.
    await expect(service.isErased("user_10000")).resolves.toBe(true);
    expect(exists).toHaveBeenCalledTimes(10_001);

    // user_1 was dropped by the clear, so it is read from the database again.
    await expect(service.isErased("user_1")).resolves.toBe(true);
    expect(exists).toHaveBeenCalledTimes(10_002);
  });

  it("still erases the account when revoking bank consent fails, and warns the operator", async () => {
    const f = fakeDataSource();
    const revoker = new LoggingBankConsentRevoker();
    vi.spyOn(revoker, "revokeAll").mockRejectedValue(new Error("provider down"));
    const dataSource: DataSource = f.ds as never;
    const service = new AccountDeletionService(
      dataSource,
      identity,
      new BankConsentBeforeErasure(dataSource, revoker),
      countingReceiptCleanup(),
      countingStripeCleanup(),
      countingRevenueCatCleanup(),
      FLUMP_USER_DATA,
    );
    const warn = vi.mocked(Logger.prototype.warn);
    warn.mockClear();

    await expect(service.deleteAccount("user_A")).resolves.toEqual({ status: "deleted" });
    expect(identity.deletedUsers).toEqual(["user_A"]);
    // One warning, for the failed revoke only (WorkOS succeeded), and it never names the user.
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]?.[0])).not.toContain("user_A");
  });
});

describe("LoggingBankConsentRevoker", () => {
  it("logs institutions and a count only, nothing for no connections", async () => {
    const warn = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    const revoker = new LoggingBankConsentRevoker();
    await revoker.revokeAll("user_A", []);
    expect(warn).not.toHaveBeenCalled();
    await revoker.revokeAll("user_A", [
      { id: "c1", institutionId: "monzo", authType: "oauth" },
      { id: "c2", institutionId: "monzo", authType: "oauth" },
    ]);
    const line = String(warn.mock.calls[0]?.[0]);
    expect(JSON.parse(line)).toEqual({
      event: "bank_consent_revoke_pending",
      connections: 2,
      institutions: ["monzo"],
    });
    expect(line).not.toContain("user_A");
    expect(line).not.toContain("c1");
    warn.mockRestore();
  });
});

const adapterWith = (deleteUser: (id: string) => Promise<void>) => {
  const adapter = new WorkOSIdentityAdapter({ get: () => undefined } as never);
  (adapter as unknown as { client: unknown }).client = { userManagement: { deleteUser } };
  return adapter;
};

describe("WorkOSIdentityAdapter.deleteUser", () => {
  it("treats a 404 as already deleted and rethrows anything else", async () => {
    const notFound = Object.assign(new Error("Not Found"), {
      status: 404,
      name: "NotFoundException",
    });
    await expect(
      adapterWith(async () => {
        throw notFound;
      }).deleteUser("u"),
    ).resolves.toBe(undefined);
    const boom = Object.assign(new Error("Server error"), { status: 500 });
    await expect(
      adapterWith(async () => {
        throw boom;
      }).deleteUser("u"),
    ).rejects.toBe(boom);
  });

  it("throws when WorkOS is not configured, so the deletion stays pending", async () => {
    const adapter = new WorkOSIdentityAdapter({ get: () => undefined } as never);
    await expect(adapter.deleteUser("u")).rejects.toThrow("WorkOS client not configured");
  });
});
