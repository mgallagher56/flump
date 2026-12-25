import { createHash, randomUUID } from "node:crypto";
import "reflect-metadata";
import { Logger } from "@nestjs/common";
import { DataSource, EntityManager } from "typeorm";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";
import { resetToMigrated } from "../../../test/support/migratedDatabase";
import { cliDataSourceOptions } from "../../data-source.options";
import { AccountDeletionTombstone } from "../../entities/account-deletion-tombstone.entity";
import { AccountDetail } from "../../entities/account-detail.entity";
import { AccountGoal } from "../../entities/account-goal.entity";
import { Account } from "../../entities/account.entity";
import { AuditEvent } from "../../entities/audit-event.entity";
import { BankConnection } from "../../entities/bank-connection.entity";
import { BudgetEntry } from "../../entities/budget-entry.entity";
import { Transaction } from "../../entities/transaction.entity";
import { InMemoryIdentityAdapter } from "../../identity/identity.adapter";
import { FLUMP_USER_DATA } from "../../product/flump-user-data";
import { USER_DATA_REGISTRY } from "../../product/user-data-registry";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { countingRevenueCatCleanup, countingStripeCleanup } from "../../testing/billingDeps";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { emptyTables } from "../../testing/emptyTables";
import { must } from "../../testing/must";
import { countingReceiptCleanup } from "../../testing/receiptStoreDeps";
import { BankConsentBeforeErasure } from "../banking/bank-consent-before-erasure";
import type { BankConsentRevoker } from "../banking/bank-consent-revoker";
import { AccountDeletionService } from "./account-deletion.service";
import { TOMBSTONE_KEY_ENV_VAR, tombstoneSubjectHash } from "./tombstone-key";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const PERSON = ["user", "erase", String(Date.now())].join("_");
const OTHER = `${PERSON}_other`;
const KEY = "k".repeat(64);
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const NOTHING_REMOVED = Object.fromEntries(USER_DATA_REGISTRY.map((table) => [table.key, 0]));

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "account deletion counts and refusals (real Postgres)",
  () => {
    let ds: DataSource;
    let identity: InMemoryIdentityAdapter;
    let revokeAll: ReturnType<typeof vi.fn<BankConsentRevoker["revokeAll"]>>;
    let warn: ReturnType<typeof vi.fn<(line: unknown) => void>>;
    let log: ReturnType<typeof vi.fn<(line: unknown) => void>>;

    const newService = () =>
      new AccountDeletionService(
        ds,
        identity,
        new BankConsentBeforeErasure(ds, { revokeAll }),
        countingReceiptCleanup(),
        countingStripeCleanup(),
        countingRevenueCatCleanup(),
        FLUMP_USER_DATA,
      );

    const addAccount = (n: number, userId: string) =>
      ds.getRepository(Account).insert({
        id: uuid(n),
        userId,
        name: `Account ${n}`,
        type: "Saving",
        balance: 10,
      });

    const addTransactions = async (count: number, accountId: string, userId: string) => {
      for (let i = 0; i < count; i += 1) {
        await ds.getRepository(Transaction).insert({
          accountId,
          userId,
          amount: 1,
          description: "Coffee",
          category: "food",
        });
      }
    };

    const addDetail = (accountId: string, userId: string, month: number) =>
      ds.getRepository(AccountDetail).insert({
        accountId,
        userId,
        year: 2026,
        month,
        value: 10,
        asOfDate: `2026-0${month}-28`,
      });

    const addGoal = (accountId: string, userId: string) =>
      ds.getRepository(AccountGoal).insert({ accountId, userId, targetAmount: 100 });

    const addLines = async (count: number) => {
      for (let i = 0; i < count; i += 1) {
        await ds.getRepository(BudgetEntry).insert({
          userId: PERSON,
          category: "food",
          name: `Line ${i}`,
          amount: 1,
        });
      }
    };

    const joinHousehold = async () => {
      const id = randomUUID();
      await ds.query(`INSERT INTO households (id) VALUES ($1)`, [id]);
      await ds.query(
        `INSERT INTO household_members (household_id, user_id, slot) VALUES ($1, $2, 1), ($1, $3, 2)`,
        [id, PERSON, `${PERSON}_${id}`],
      );
      await ds.query(
        `INSERT INTO household_invitations (token_hash, inviter_user_id, expires_at)
         VALUES ($1, $2, '2026-12-30T10:00:00Z')`,
        [createHash("sha256").update(id).digest("hex"), PERSON],
      );
    };

    const joinGroups = async (alone: number, shared: number) => {
      for (let i = 0; i < alone + shared; i += 1) {
        const id = randomUUID();
        await ds.query(`INSERT INTO split_groups (id, name, currency) VALUES ($1, 'Trip', 'GBP')`, [
          id,
        ]);
        await ds.query(
          `INSERT INTO split_people (id, group_id, member_user_id, name)
           VALUES (gen_random_uuid(), $1, $2, 'Me'), (gen_random_uuid(), $1, $3, 'Friend')`,
          [id, PERSON, i < alone ? null : OTHER],
        );
      }
    };

    const afterFirstCommit = (work: () => Promise<void>) => {
      let ran = false;
      ds.subscribers.push({
        afterTransactionCommit: async () => {
          if (!ran) {
            ran = true;
            await work();
          }
        },
      });
    };

    const tombstone = () =>
      ds
        .getRepository(AccountDeletionTombstone)
        .findOneByOrFail({ subjectHash: tombstoneSubjectHash(KEY, PERSON) });

    const check = (service: AccountDeletionService, level: "READ COMMITTED" | "REPEATABLE READ") =>
      ds.transaction(level, (manager) => service.isErasedForWrite(PERSON, manager));

    beforeAll(async () => {
      assertSafeTestDatabase(must(TEST_DATABASE_URL, "TEST_DATABASE_URL"), process.env);
      ds = new DataSource({
        ...cliDataSourceOptions({ NODE_ENV: "test", DATABASE_URL: TEST_DATABASE_URL }),
        migrations: [],
        synchronize: false,
        migrationsRun: false,
      });
      await ds.initialize();
      await resetToMigrated(ds);
    });

    beforeEach(async () => {
      for (const table of [
        "accounts",
        "account_details",
        "account_goals",
        "transactions",
        "budget_entries",
        "bank_connections",
        "households",
        "household_invitations",
        "split_groups",
        "account_deletion_tombstones",
      ]) {
        await ds.query(`DELETE FROM "${table}"`);
      }
      await emptyTables(ds, ["audit_events"]);
      vi.stubEnv(TOMBSTONE_KEY_ENV_VAR, KEY);
      identity = new InMemoryIdentityAdapter();
      revokeAll = vi.fn<BankConsentRevoker["revokeAll"]>().mockResolvedValue(undefined);
      warn = vi.fn<(line: unknown) => void>();
      log = vi.fn<(line: unknown) => void>();
      vi.spyOn(Logger.prototype, "warn").mockImplementation(warn);
      vi.spyOn(Logger.prototype, "log").mockImplementation(log);
    });

    afterEach(() => {
      ds.subscribers.length = 0;
      vi.restoreAllMocks();
      vi.unstubAllEnvs();
    });

    afterAll(async () => {
      if (ds?.isInitialized) {
        await ds.destroy();
      }
    });

    it("adds up what both passes removed, and records the first pass", async () => {
      await addAccount(1, PERSON);
      await addAccount(2, OTHER);
      await addTransactions(3, uuid(1), PERSON);
      await addTransactions(2, uuid(1), OTHER);
      await addTransactions(1, uuid(2), PERSON);
      await addDetail(uuid(1), PERSON, 1);
      await addDetail(uuid(1), PERSON, 2);
      await addDetail(uuid(1), PERSON, 3);
      await addGoal(uuid(1), PERSON);
      await addGoal(uuid(1), PERSON);
      await addLines(2);
      afterFirstCommit(async () => {
        await addAccount(3, PERSON);
        await addTransactions(4, uuid(3), PERSON);
        await addLines(5);
      });

      await expect(newService().deleteAccount(PERSON)).resolves.toEqual({ status: "deleted" });

      const { id } = await tombstone();
      // First pass, on the person's account plus under their id elsewhere:
      // transactions (3 + 2) + 1 = 6.
      const first = {
        ...NOTHING_REMOVED,
        accounts: 1,
        transactions: 6,
        accountDetails: 3,
        accountGoals: 2,
        budgetEntries: 2,
      };
      expect(await ds.getRepository(AuditEvent).find()).toMatchObject([
        {
          userId: null,
          action: "user.deleted",
          targetId: id,
          metadata: {
            removed: expect.arrayContaining([
              "accounts:1",
              "transactions:6",
              "accountDetails:3",
              "accountGoals:2",
              "budgetEntries:2",
            ]),
          },
        },
      ]);
      // With the second pass: accounts 1 + 1, transactions 6 + 4, budget lines 2 + 5.
      expect(log).toHaveBeenCalledWith({
        event: "account_deleted",
        tombstoneId: id,
        removed: { ...first, accounts: 2, transactions: 10, budgetEntries: 7 },
      });
    });

    it("adds up the households, links and groups both passes closed", async () => {
      await joinHousehold();
      await joinGroups(2, 1);
      afterFirstCommit(async () => {
        await joinHousehold();
        await joinGroups(1, 3);
      });
      await newService().deleteAccount(PERSON);
      const { id } = await tombstone();
      // Households 1 + 1, links 1 + 1, groups deleted 2 + 1, groups left 1 + 3.
      expect(log).toHaveBeenCalledWith(
        `account_deleted_household tombstoneId=${id} householdsClosed=2 invitationsRemoved=2`,
      );
      expect(log).toHaveBeenCalledWith(
        `account_deleted_split_costs tombstoneId=${id} groupsDeleted=3 groupsLeft=4`,
      );
    });

    it("leaves another person's accounts and what hangs off them alone", async () => {
      await addAccount(1, PERSON);
      await addAccount(2, OTHER);
      await addTransactions(2, uuid(2), OTHER);
      await addDetail(uuid(2), OTHER, 1);
      await addGoal(uuid(2), OTHER);
      await newService().deleteAccount(PERSON);
      const left = await Promise.all(
        [Account, Transaction, AccountDetail, AccountGoal].map((entity) =>
          ds.getRepository(entity).countBy({ userId: OTHER }),
        ),
      );
      expect(left).toEqual([1, 2, 1, 1]);
    });

    it("refuses an empty user id and touches nothing", async () => {
      await addAccount(1, PERSON);
      await expect(newService().deleteAccount("")).rejects.toMatchObject({
        status: 503,
        response: {
          code: "account_deletion_unavailable",
          message: "Account deletion is not available right now. Try again later.",
        },
      });
      expect(await ds.getRepository(AccountDeletionTombstone).count()).toBe(0);
      expect(await ds.getRepository(Account).count()).toBe(1);
      expect(revokeAll).not.toHaveBeenCalled();
      expect(identity.deletedUsers).toEqual([]);
    });

    it("works from its own tombstone when others exist, and remembers the erasure", async () => {
      await ds.getRepository(AccountDeletionTombstone).insert({
        id: uuid(90),
        subjectHash: tombstoneSubjectHash(KEY, OTHER),
        deletedAt: new Date("2026-11-01T10:00:00Z"),
        identityDeletedAt: new Date("2026-11-01T10:00:00Z"),
        expiresAt: new Date("2099-11-01T10:00:00Z"),
      });
      const service = newService();
      await service.deleteAccount(PERSON);
      expect(identity.deletedUsers).toEqual([PERSON]);
      const { id, identityDeletedAt } = await tombstone();
      expect(identityDeletedAt).toBeInstanceOf(Date);
      expect(await ds.getRepository(AuditEvent).find()).toMatchObject([{ targetId: id }]);
      expect(service.erasedLookup(PERSON)).toEqual({ erased: true });
      expect(service.erasedLookup(OTHER)).toEqual({
        subjectHash: tombstoneSubjectHash(KEY, OTHER),
      });
    });

    it("records a repeated erasure once", async () => {
      await newService().deleteAccount(PERSON);
      await newService().deleteAccount(PERSON);
      expect(await ds.getRepository(AuditEvent).count()).toBe(1);
    });

    it("asks the bank to end only the caller's connections, with no tokens passed", async () => {
      await ds.getRepository(BankConnection).insert([
        { id: uuid(61), userId: PERSON, institutionId: "monzo", authType: "oauth" },
        { id: uuid(62), userId: OTHER, institutionId: "starling", authType: "oauth" },
      ]);
      await newService().deleteAccount(PERSON);
      expect(revokeAll.mock.calls).toEqual([
        [PERSON, [{ id: uuid(61), institutionId: "monzo", authType: "oauth" }]],
      ]);
    });

    it("says which step failed when the bank or the sign-in provider does", async () => {
      const service = newService();
      revokeAll.mockRejectedValue(new Error("provider down"));
      identity.deleteFailure = new Error("sign-in down");
      await expect(service.deleteAccount(PERSON)).resolves.toEqual({ status: "identity_pending" });
      expect(warn.mock.calls).toEqual([
        ["Before erasure warning: Error (provider down)"],
        ["account_deleted identity removal pending: Error (sign-in down)"],
      ]);
      expect((await tombstone()).identityDeletedAt).toBeNull();
    });

    it.each([
      ["a full key", KEY, []],
      [
        "a short key",
        "k".repeat(31),
        [
          [
            "DELETION_TOMBSTONE_KEY is shorter than 32 characters: account deletion returns 503 until it is fixed.",
          ],
        ],
      ],
    ])("warns at the start only when the key needs fixing: %s", (_case, key, lines) => {
      vi.stubEnv(TOMBSTONE_KEY_ENV_VAR, key);
      newService();
      expect(warn.mock.calls).toEqual(lines);
    });

    describe("the check before a write", () => {
      it("reads the tombstone each time until it finds one, then remembers it", async () => {
        const service = newService();
        expect(await check(service, "READ COMMITTED")).toBe(false);
        expect(service.erasedLookup(PERSON)).toEqual({
          subjectHash: tombstoneSubjectHash(KEY, PERSON),
        });
        await newService().deleteAccount(PERSON);
        expect(await check(service, "READ COMMITTED")).toBe(true);
        expect(service.erasedLookup(PERSON)).toEqual({ erased: true });
      });

      it("refuses a transaction that could miss an erasure", async () => {
        await expect(check(newService(), "REPEATABLE READ")).rejects.toThrow(
          "The user-data write fence needs READ COMMITTED",
        );
      });

      it("refuses when the database gives no answer", async () => {
        const manager = new EntityManager(ds);
        vi.spyOn(manager, "query").mockResolvedValue([]);
        await expect(newService().isErasedForWrite(PERSON, manager)).rejects.toThrow(
          "The user-data write fence needs READ COMMITTED",
        );
      });
    });
  },
);
