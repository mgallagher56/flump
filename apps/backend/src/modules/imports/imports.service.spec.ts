import { BadRequestException, ConflictException } from "@nestjs/common";
import type { DataSource, EntityManager } from "typeorm";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { encodeCursor } from "../../contract/pagination";
import type { ImportBatch } from "../../entities/import-batch.entity";
import { allowAllPlanService } from "../../testing/billingDeps";
import { CHANGE_HANDLERS_FOR_TESTS } from "../../testing/change-handlers";
import { ALL_AREAS_ON } from "../../testing/feature-states";
import { writeSnapshotRows } from "../snapshots/snapshot-write";
import { expireStale } from "./import-helpers";
import { ImportsService } from "./imports.service";

// Unit tests over a stand-in manager: the database work is pinned by
// imports-batched-writes.integration.spec.ts. These pin which shared paths commit and revert use.

const recordAuditEvent = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock("../../audit/audit-events", () => ({ recordAuditEvent }));

const newAccountFields = vi.hoisted(() => ({
  spy: undefined as unknown as ReturnType<typeof vi.fn>,
}));
vi.mock("../finance/account-writes", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../finance/account-writes")>();
  newAccountFields.spy = vi.fn(actual.newAccountFields);
  return { ...actual, newAccountFields: newAccountFields.spy };
});

vi.mock("../snapshots/snapshot-write", () => ({ writeSnapshotRows: vi.fn(async () => []) }));

const batchRef = vi.hoisted(() => ({ current: undefined as unknown }));
vi.mock("./import-helpers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./import-helpers")>();
  return {
    ...actual,
    lockUser: vi.fn(async () => undefined),
    expireStale: vi.fn(async () => undefined),
    findOwned: vi.fn(async () => batchRef.current),
    resolveAccountMap: vi.fn(async () => ({ mappedIds: [], ownedById: new Map() })),
    readExisting: vi.fn(async () => new Map()),
  };
});

const OWNER_ID = ["user", "ai9"].join("-");
const BATCH_ID = "0b6f1c1e-2a3b-4c5d-8e9f-0a1b2c3d4e5f";
const NOW = new Date("2026-11-14T12:00:00Z");
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const baseBatch = (overrides: Partial<ImportBatch>): ImportBatch =>
  ({
    id: BATCH_ID,
    userId: OWNER_ID,
    status: "staged",
    idempotencyKey: "k",
    expiresAt: new Date("2026-11-15T12:00:00Z"),
    counts: {
      rows: 1,
      staged: 1,
      new: null,
      overwrite: null,
      unchanged: null,
      skipped: null,
      errors: 0,
    },
    payload: { accounts: [], balances: [], chunkKeys: [] },
    revertData: null,
    createdAt: NOW,
    updatedAt: NOW,
    committedAt: null,
    revertedAt: null,
    ...overrides,
  }) as unknown as ImportBatch;

/** A query builder that records each call and answers with itself, for the paged list. */
const pageQueryStub = () => {
  const calls: Array<[string, Array<unknown>]> = [];
  const qb: Record<string, unknown> = {};
  for (const name of ["where", "andWhere", "addSelect", "orderBy", "addOrderBy", "limit"]) {
    qb[name] = (...args: Array<unknown>) => {
      calls.push([name, args]);
      return qb;
    };
  }
  return { qb, calls };
};

/** A manager whose `save` gives each new account an id, and whose `query` answers by SQL. */
const managerWith = (answer: (sql: string) => unknown, currency = "GBP") => {
  const saved: Array<unknown> = [];
  const m = {
    create: (_entity: unknown, plain: object) => ({ ...plain }),
    save: vi.fn(async (entityOrRow: unknown, rows?: unknown) => {
      if (Array.isArray(rows)) {
        saved.push(...rows);
        return rows.map((r, i) => ({ ...(r as object), id: uuid(i + 1) }));
      }
      // A new batch gets its id and creation time from the database.
      return { id: BATCH_ID, createdAt: NOW, ...(entityOrRow as object) };
    }),
    query: vi.fn(async (sql: string) => answer(sql)),
    count: vi.fn(async () => 0),
    find: vi.fn(async (): Promise<Array<unknown>> => []),
    findOneByOrFail: vi.fn(async () => batchRef.current),
    // The commit reads the person's currency from their profile.
    getRepository: () => ({ findOne: async () => ({ currency }) }),
  };
  const ds = {
    transaction: (work: (em: EntityManager) => unknown) => work(m as unknown as EntityManager),
    manager: m,
  } as unknown as DataSource;
  return { m, ds, saved };
};

const stagedWithGhost = () =>
  baseBatch({
    payload: {
      accounts: [{ ref: "a", name: "Imported saver", type: "Saving" }],
      // "ghost" names no staged account, so its row is an error and is not written.
      balances: [
        { accountRef: "a", month: "2026-10", value: 1000 },
        { accountRef: "ghost", month: "2026-10", value: 5 },
      ],
      chunkKeys: [],
    },
  });

describe("ImportsService", () => {
  beforeEach(() => {
    recordAuditEvent.mockClear();
    newAccountFields.spy?.mockClear();
  });

  describe("commit (AI-9)", () => {
    it("names the staged row and the rule when one account fails the account rules", async () => {
      // Row "m2" asks for a 900-month term; the form's rule allows 1 to 600. The whole commit
      // still stops, but the 400 now says which row and why, and saves nothing.
      batchRef.current = baseBatch({
        payload: {
          accounts: [
            { ref: "m1", name: "First mortgage", type: "Mortgage" },
            { ref: "m2", name: "Second mortgage", type: "Mortgage", details: { termMonths: 900 } },
          ],
          balances: [],
          chunkKeys: [],
        },
      });
      const { ds, saved } = managerWith(() => []);
      const err = await new ImportsService(
        ds,
        CHANGE_HANDLERS_FOR_TESTS,
        ALL_AREAS_ON,
        allowAllPlanService(),
      )
        .commit(OWNER_ID, BATCH_ID, { version: 1 }, NOW)
        .then(
          () => null,
          (error: unknown) => error as BadRequestException,
        );
      expect(err).toBeInstanceOf(BadRequestException);
      expect(err?.getStatus()).toBe(400);
      expect(err?.message).toBe(
        "Imported account in row m2: termMonths must be an integer between 1 and 600, or null",
      );
      expect(saved).toHaveLength(0);
    });

    it("builds each new account through the account form's create rules", async () => {
      batchRef.current = baseBatch({
        payload: {
          accounts: [
            {
              ref: "a",
              name: "Imported mortgage",
              type: "Mortgage",
              details: { interestRate: 4.2, termMonths: 300, repaymentType: "interest-only" },
            },
          ],
          balances: [{ accountRef: "a", month: "2026-10", value: 150_000 }],
          chunkKeys: [],
        },
      });
      const { ds, saved } = managerWith(() => []);
      await new ImportsService(
        ds,
        CHANGE_HANDLERS_FOR_TESTS,
        ALL_AREAS_ON,
        allowAllPlanService(),
      ).commit(OWNER_ID, BATCH_ID, { version: 1 }, NOW);

      expect(saved).toHaveLength(1);
      // The form's rules: a Mortgage is stored negative (150,000 owed is -150,000), held solely
      // with no share, in GBP, plus the staged details and the owner.
      expect(saved[0]).toMatchObject({
        userId: OWNER_ID,
        name: "Imported mortgage",
        type: "Mortgage",
        balance: -150_000,
        currency: "GBP",
        isCurrent: true,
        ownership: "sole",
        sharePercent: null,
        interestRate: 4.2,
        termMonths: 300,
        repaymentType: "interest-only",
      });
      expect(newAccountFields.spy).toHaveBeenCalledTimes(1);
    });

    it("stores a debt negative and leaves an asset positive, both sole in GBP", async () => {
      batchRef.current = baseBatch({
        payload: {
          accounts: [
            { ref: "c", name: "Imported card", type: "Credit Card" },
            { ref: "s", name: "Imported saver", type: "Saving" },
          ],
          balances: [
            { accountRef: "c", month: "2026-10", value: 500 },
            { accountRef: "s", month: "2026-10", value: 1000 },
          ],
          chunkKeys: [],
        },
      });
      const { ds, saved } = managerWith(() => []);
      await new ImportsService(
        ds,
        CHANGE_HANDLERS_FOR_TESTS,
        ALL_AREAS_ON,
        allowAllPlanService(),
      ).commit(OWNER_ID, BATCH_ID, { version: 1 }, NOW);

      // The sign rule: 500 owed on a card is stored as -500; 1,000 saved stays 1,000. The stage
      // schema carries no ownership, so every imported account is sole with no share.
      const byName = Object.fromEntries((saved as Array<{ name: string }>).map((a) => [a.name, a]));
      expect(byName["Imported card"]).toMatchObject({
        balance: -500,
        ownership: "sole",
        sharePercent: null,
        currency: "GBP",
      });
      expect(byName["Imported saver"]).toMatchObject({
        balance: 1000,
        ownership: "sole",
        sharePercent: null,
        currency: "GBP",
      });
      expect(newAccountFields.spy).toHaveBeenCalledTimes(2);
    });

    it("stores a new account in the person's own currency", async () => {
      batchRef.current = stagedWithGhost();
      const { ds, saved } = managerWith(() => [], "EUR");
      await new ImportsService(
        ds,
        CHANGE_HANDLERS_FOR_TESTS,
        ALL_AREAS_ON,
        allowAllPlanService(),
      ).commit(OWNER_ID, BATCH_ID, { version: 1 }, NOW);
      expect(saved[0]).toMatchObject({ name: "Imported saver", currency: "EUR" });
    });
  });

  describe("commit outcomes", () => {
    it("counts a row that names no account as an error and writes the rest", async () => {
      batchRef.current = stagedWithGhost();
      // The database writes the one good row: the new account (first id) for October 2026.
      vi.mocked(writeSnapshotRows).mockResolvedValueOnce([
        { accountId: uuid(1), year: 2026, month: 10 },
      ] as never);
      const { ds } = managerWith(() => []);
      const view = await new ImportsService(
        ds,
        CHANGE_HANDLERS_FOR_TESTS,
        ALL_AREAS_ON,
        allowAllPlanService(),
      ).commit(OWNER_ID, BATCH_ID, { version: 1 }, NOW);
      // The batch had 0 errors when staged; the ghost row adds 1. The good row is new.
      expect(view.counts).toMatchObject({ errors: 1, new: 1, overwrite: 0, skipped: 0 });
      expect(view.skippedManual).toEqual([]);
    });

    it("skips a row the database kept because a protected value appeared after the read", async () => {
      batchRef.current = stagedWithGhost();
      // The conditional upsert wrote nothing: someone saved a value for that month meanwhile.
      vi.mocked(writeSnapshotRows).mockResolvedValueOnce([]);
      const { ds } = managerWith(() => []);
      const view = await new ImportsService(
        ds,
        CHANGE_HANDLERS_FOR_TESTS,
        ALL_AREAS_ON,
        allowAllPlanService(),
      ).commit(OWNER_ID, BATCH_ID, { version: 1 }, NOW);
      expect(view.counts).toMatchObject({ new: 0, overwrite: 0, skipped: 1 });
      expect(view.skippedManual).toEqual(["a:2026-10"]);
    });

    it("answers 409 for an expired batch and marks it expired", async () => {
      // It expired at 11:00, an hour before the commit at 12:00.
      batchRef.current = baseBatch({ expiresAt: new Date("2026-11-14T11:00:00Z") });
      vi.mocked(expireStale).mockClear();
      const { ds, saved } = managerWith(() => []);
      const err = await new ImportsService(
        ds,
        CHANGE_HANDLERS_FOR_TESTS,
        ALL_AREAS_ON,
        allowAllPlanService(),
      )
        .commit(OWNER_ID, BATCH_ID, { version: 1 }, NOW)
        .then(
          () => null,
          (error: unknown) => error,
        );
      expect(err).toBeInstanceOf(ConflictException);
      expect((err as Error).message).toMatch(/expired/);
      expect(expireStale).toHaveBeenCalledWith(expect.anything(), OWNER_ID, NOW);
      expect(saved).toHaveLength(0);
    });

    it("passes an unexpected failure on as it is, not as a 400", async () => {
      batchRef.current = stagedWithGhost();
      const failure = new TypeError("unexpected");
      newAccountFields.spy.mockImplementationOnce(() => {
        throw failure;
      });
      const { ds } = managerWith(() => []);
      await expect(
        new ImportsService(
          ds,
          CHANGE_HANDLERS_FOR_TESTS,
          ALL_AREAS_ON,
          allowAllPlanService(),
        ).commit(OWNER_ID, BATCH_ID, { version: 1 }, NOW),
      ).rejects.toBe(failure);
    });
  });

  describe("stage", () => {
    it("records a value with more than two decimal places as a bad_value error, not a row", async () => {
      const { ds } = managerWith(() => []);
      const view = await new ImportsService(
        ds,
        CHANGE_HANDLERS_FOR_TESTS,
        ALL_AREAS_ON,
        allowAllPlanService(),
      ).stage(
        OWNER_ID,
        {
          idempotencyKey: "stage-key-1",
          accounts: [{ ref: "a", name: "Imported saver", type: "Saving" }],
          // 10.123 has three decimal places; pounds are kept to the penny.
          balances: [{ accountRef: "a", month: "2026-10", value: 10.123 }],
        },
        NOW,
      );
      expect(view.validationErrors).toEqual([{ ref: "a", month: "2026-10", code: "bad_value" }]);
      // One account and no balance rows staged: rows = 1 + 0, staged = 0, errors = 1.
      expect(view.counts).toMatchObject({ staged: 0, errors: 1 });
      expect(view.rows).toBe(1);
    });

    it("stages a later chunk's balance for an overdraft from an earlier chunk below zero", async () => {
      const batch = baseBatch({
        payload: {
          accounts: [
            { ref: "od", name: "Bank overdraft", type: "Current", importedAs: "Overdraft" },
            { ref: "cur", name: "Everyday", type: "Current" },
          ],
          balances: [],
          chunkKeys: [],
        },
        validationErrors: {},
      });
      batchRef.current = batch;
      const { ds } = managerWith(() => []);
      await new ImportsService(
        ds,
        CHANGE_HANDLERS_FOR_TESTS,
        ALL_AREAS_ON,
        allowAllPlanService(),
      ).stage(
        OWNER_ID,
        {
          batchId: BATCH_ID,
          idempotencyKey: "stage-key-2",
          accounts: [],
          balances: [
            { accountRef: "od", month: "2026-10", value: 300 },
            { accountRef: "cur", month: "2026-10", value: 250 },
          ],
        },
        NOW,
      );
      // The open batch is updated in place and saved: its payload holds the staged values.
      expect(batch.payload.balances.map((b) => b.value)).toEqual([-300, 250]);
    });
  });

  describe("preview", () => {
    it("counts a row that names no account as an error and lists only the others", async () => {
      batchRef.current = baseBatch({
        payload: {
          accounts: [{ ref: "a", name: "Imported saver", type: "Saving" }],
          balances: [
            { accountRef: "a", month: "2026-10", value: 1000 },
            { accountRef: "ghost", month: "2026-10", value: 5 },
          ],
          chunkKeys: [],
        },
      });
      const { ds } = managerWith(() => []);
      const view = await new ImportsService(
        ds,
        CHANGE_HANDLERS_FOR_TESTS,
        ALL_AREAS_ON,
        allowAllPlanService(),
      ).preview(OWNER_ID, BATCH_ID, {}, NOW);
      expect(view.totals).toEqual({ new: 1, overwrite: 0, unchanged: 0, needsTick: 0, errors: 1 });
      expect(view.rows.map((r) => r.ref)).toEqual(["a"]);
    });
  });

  it("a commit and an undo keep the household open before they touch anything else", async () => {
    // Deleting shared rows while the other member leaves would leave each waiting for the other.
    const { ds, m } = managerWith(() => []);
    const service = new ImportsService(
      ds,
      CHANGE_HANDLERS_FOR_TESTS,
      ALL_AREAS_ON,
      allowAllPlanService(),
    );
    for (const run of ["commit", "revert"] as const) {
      m.query.mockClear();
      await service[run](OWNER_ID, BATCH_ID).catch(() => undefined);
      expect(m.query.mock.calls[0]?.[0], run).toContain("FOR KEY SHARE OF h");
    }
  });

  describe("listing the caller's batches", () => {
    it("list reads only the caller's 50 newest batches, after marking expired ones", async () => {
      vi.mocked(expireStale).mockClear();
      const { ds, m } = managerWith(() => []);
      m.find.mockResolvedValueOnce([baseBatch({})]);
      const views = await new ImportsService(
        ds,
        CHANGE_HANDLERS_FOR_TESTS,
        ALL_AREAS_ON,
        allowAllPlanService(),
      ).list(OWNER_ID, NOW);
      expect(expireStale).toHaveBeenCalledWith(m, OWNER_ID, NOW);
      expect(m.find).toHaveBeenCalledWith(expect.anything(), {
        where: { userId: OWNER_ID },
        order: { createdAt: "DESC" },
        take: 50,
      });
      expect(views.map((v) => v.batchId)).toEqual([BATCH_ID]);
    });

    it("listPage filters by the caller, newest first with the id as tiebreak, and takes our cursor", async () => {
      const { qb, calls } = pageQueryStub();
      qb.getRawAndEntities = async () => ({ entities: [baseBatch({})], raw: [] });
      const { ds, m } = managerWith(() => []);
      (m as Record<string, unknown>).createQueryBuilder = () => qb;

      // A cursor as the list hands it out: the creation instant and the batch id.
      const cursor = encodeCursor(["2026-11-14T11:00:00.000000", BATCH_ID]);
      const page = await new ImportsService(
        ds,
        CHANGE_HANDLERS_FOR_TESTS,
        ALL_AREAS_ON,
        allowAllPlanService(),
      ).listPage(OWNER_ID, { limit: 10, cursor }, NOW);

      expect(calls).toContainEqual(["where", ["b.userId = :userId", { userId: OWNER_ID }]]);
      expect(calls).toContainEqual(["orderBy", ['"b"."created_at"', "DESC"]]);
      expect(calls).toContainEqual(["addOrderBy", ['"b"."id"', "DESC"]]);
      expect(page.items.map((v) => v.batchId)).toEqual([BATCH_ID]);
      expect(page.nextCursor).toBeNull();
    });

    it("listPage names a saved import's accounts, read only from the caller's own", async () => {
      const { qb } = pageQueryStub();
      const row = { accountId: uuid(1), year: 2026, month: 10, written: 5, prior: null };
      const saved = baseBatch({
        status: "committed",
        revertData: { rows: [row], createdAccountIds: [], balances: [], skippedManual: [] },
      });
      qb.getRawAndEntities = async () => ({ entities: [saved], raw: [] });
      const { ds, m } = managerWith(() => []);
      const find = vi.fn(async (..._args: Array<unknown>) => [{ id: uuid(1), name: "House ISA" }]);
      Object.assign(m, { createQueryBuilder: () => qb, find });
      const page = await new ImportsService(
        ds,
        CHANGE_HANDLERS_FOR_TESTS,
        ALL_AREAS_ON,
        allowAllPlanService(),
      ).listPage(OWNER_ID, { limit: 10 }, NOW);
      expect(page.items[0]?.holds).toEqual({
        accounts: ["House ISA"],
        accountCount: 1,
        from: "2026-10",
        to: "2026-10",
      });
      expect(find.mock.calls[0]?.[1]).toMatchObject({ where: { userId: OWNER_ID } });
    });
  });

  describe("revert (AI-10)", () => {
    it("records an account.deleted audit event for each account it removes", async () => {
      batchRef.current = baseBatch({
        status: "committed",
        payload: { accounts: [], balances: [], chunkKeys: [] },
        revertData: {
          rows: [],
          createdAccountIds: [uuid(1), uuid(2), uuid(3)],
          balances: [],
          skippedManual: [],
        },
      });
      // The third account gained a row since the import, so it stays and is not recorded.
      const { ds, m } = managerWith((sql) =>
        /DELETE FROM "accounts"/.test(sql) ? [{ id: uuid(1) }, { id: uuid(2) }] : [],
      );
      await new ImportsService(
        ds,
        CHANGE_HANDLERS_FOR_TESTS,
        ALL_AREAS_ON,
        allowAllPlanService(),
      ).revert(OWNER_ID, BATCH_ID);

      expect(recordAuditEvent).toHaveBeenCalledTimes(2);
      for (const id of [uuid(1), uuid(2)]) {
        expect(recordAuditEvent).toHaveBeenCalledWith(m, {
          userId: OWNER_ID,
          action: "account.deleted",
          targetId: id,
        });
      }
    });

    it("records nothing when the batch created no accounts", async () => {
      batchRef.current = baseBatch({
        status: "committed",
        revertData: { rows: [], createdAccountIds: [], balances: [], skippedManual: [] },
      });
      const { ds } = managerWith(() => []);
      await new ImportsService(
        ds,
        CHANGE_HANDLERS_FOR_TESTS,
        ALL_AREAS_ON,
        allowAllPlanService(),
      ).revert(OWNER_ID, BATCH_ID);
      expect(recordAuditEvent).not.toHaveBeenCalled();
    });
  });
});
