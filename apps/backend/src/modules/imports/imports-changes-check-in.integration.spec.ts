import "reflect-metadata";
import { etagFor } from "@flump/api-contract";
import { DataSource } from "typeorm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { resetToMigrated } from "../../../test/support/migratedDatabase";
import { typeOrmOptionsFromEnv } from "../../config/typeorm.options";
import { AccountDetail } from "../../entities/account-detail.entity";
import { Account } from "../../entities/account.entity";
import { BankConnection } from "../../entities/bank-connection.entity";
import { SnapshotCheckin } from "../../entities/snapshot-checkin.entity";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { allowAllPlanService } from "../../testing/billingDeps";
import { CHANGE_HANDLERS_FOR_TESTS } from "../../testing/change-handlers";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { ALL_AREAS_ON } from "../../testing/feature-states";
import { must } from "../../testing/must";
import { londonYearMonth, monthKey } from "../snapshots/london-date";
import { SnapshotsService } from "../snapshots/snapshots.service";
import { ImportsService } from "./imports.service";
import type { StageChangesInput } from "./imports.types";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const SAM = "sam-check-in-changes";
const CURRENT = "00000000-0000-4000-8000-000000000a01";
const LOAN = "00000000-0000-4000-8000-000000000a02";
const PRIYAS = "00000000-0000-4000-8000-000000000a03";
const OLD = new Date("2026-01-01T09:00:00.000Z");

type Change = StageChangesInput["changes"][number];

const balance = (ref: string, accountId: string, month: string, value: number): Change => ({
  ref,
  kind: "balance",
  action: "add",
  fields: { accountId, month, value },
});
const checkIn = (ref: string, month: string): Change => ({
  ref,
  kind: "check_in",
  action: "add",
  fields: { month },
});

const editAccount = (ref: string, targetId: string, closed: boolean): Change => ({
  ref,
  kind: "account",
  action: "edit",
  targetId,
  version: etagFor(OLD),
  fields: { closed },
});

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "a check-in finished from a change set (real Postgres)",
  { timeout: 60_000 },
  () => {
    let ds: DataSource;
    let svc: ImportsService;
    let sets = 0;
    const now = londonYearMonth();
    const month = monthKey(now);

    beforeAll(async () => {
      assertSafeTestDatabase(must(TEST_DATABASE_URL, "TEST_DATABASE_URL"), process.env);
      const options = typeOrmOptionsFromEnv({ NODE_ENV: "test", DATABASE_URL: TEST_DATABASE_URL });
      if (options.type !== "postgres") {
        throw new Error("the test database is Postgres");
      }
      ds = new DataSource({
        ...options,
        type: "postgres",
        migrations: [],
        synchronize: false,
        migrationsRun: false,
      });
      await ds.initialize();
      await resetToMigrated(ds);
      svc = new ImportsService(ds, CHANGE_HANDLERS_FOR_TESTS, ALL_AREAS_ON, allowAllPlanService());
    });

    beforeEach(async () => {
      await ds.query(`DELETE FROM "import_batches"`);
      await ds.query(`DELETE FROM "snapshot_checkins"`);
      await ds.query(`DELETE FROM "accounts"`);
      await ds.getRepository(Account).insert([
        { id: CURRENT, userId: SAM, name: "Current", type: "Current", balance: 100 },
        { id: LOAN, userId: SAM, name: "Loan", type: "Loan", balance: -500 },
        { id: PRIYAS, userId: "priya-check-in", name: "Current", type: "Current", balance: 1 },
      ]);
    });

    afterAll(async () => {
      if (ds?.isInitialized) {
        await ds.destroy();
      }
    });

    const stage = (changes: Array<Change>) => {
      sets += 1;
      return svc.stageChanges(SAM, { idempotencyKey: `check-in-key-${sets}`, changes });
    };
    const review = async (batchId: string) =>
      must((await svc.preview(SAM, batchId, {}, new Date())).changes, "changes");
    const save = (batchId: string, rows: Array<string>) =>
      svc.commit(SAM, batchId, { version: 1, rows }, new Date());
    const finished = () =>
      ds.getRepository(SnapshotCheckin).find({ where: { userId: SAM }, order: { month: "ASC" } });
    const saveBalance = (accountId: string, over: Partial<AccountDetail> = {}) =>
      ds.getRepository(AccountDetail).insert({
        accountId,
        userId: SAM,
        ...now,
        value: 100,
        asOfDate: `${month}-01`,
        source: "manual",
        updatedAt: OLD,
        ...over,
      });

    it("saves the balances and finishes the check-in, and an undo takes back both", async () => {
      const staged = await stage([
        balance("b1", CURRENT, month, 120),
        balance("b2", LOAN, month, -450),
        checkIn("c1", month),
      ]);
      expect(staged.changeErrors).toEqual([]);
      const rows = await review(staged.batchId);
      expect(rows.find((r) => r.ref === "c1")).toMatchObject({
        status: "ready",
        requires: ["b1", "b2"],
        title: expect.stringMatching(/^Check-in for [A-Z][a-z]+ \d{4}$/),
      });
      await save(staged.batchId, ["b1", "b2", "c1"]);
      const [row] = await finished();
      expect(row).toMatchObject({ month, completedAt: expect.any(Date) });
      expect(await new SnapshotsService(ds).latestCompletedMonth(SAM)).toBe(month);

      await svc.revert(SAM, staged.batchId, new Date());
      expect(await finished()).toEqual([]);
      expect(await ds.getRepository(AccountDetail).countBy({ userId: SAM })).toBe(0);
    });

    it("an undo leaves a check-in the person had started as started", async () => {
      await ds.getRepository(SnapshotCheckin).insert({ userId: SAM, month, completedAt: null });
      await saveBalance(CURRENT);
      const staged = await stage([balance("b1", LOAN, month, -450), checkIn("c1", month)]);
      await save(staged.batchId, ["b1", "c1"]);
      expect((await finished())[0]?.completedAt).toBeInstanceOf(Date);
      await svc.revert(SAM, staged.batchId, new Date());
      expect(await finished()).toMatchObject([{ month, completedAt: null }]);
    });

    it("is refused while an account has no balance, and leaves out closed and other people's accounts", async () => {
      const lacking = await stage([balance("b1", CURRENT, month, 120), checkIn("c1", month)]);
      expect(lacking.changeErrors).toEqual([{ ref: "c1", code: "balances_missing" }]);

      await ds.getRepository(Account).update(LOAN, { balance: 0, closedOn: `${month}-01` });
      const closed = await stage([balance("b1", CURRENT, month, 120), checkIn("c1", month)]);
      expect(closed.changeErrors).toEqual([]);
    });

    it("leaves out an account a bank fills in", async () => {
      const { identifiers } = await ds
        .getRepository(BankConnection)
        .insert({ userId: SAM, institutionId: "test-bank" });
      await ds
        .getRepository(Account)
        .update(LOAN, { connectionId: String(must(identifiers[0], "connection").id) });
      const staged = await stage([balance("b1", CURRENT, month, 120), checkIn("c1", month)]);
      expect(staged.changeErrors).toEqual([]);
    });

    it("needs a balance for an account the set opens again, in either order", async () => {
      await ds
        .getRepository(Account)
        .update(LOAN, { balance: 0, closedOn: "2026-01-02", updatedAt: OLD });
      const before = await stage([
        editAccount("o1", LOAN, false),
        balance("b1", CURRENT, month, 120),
        checkIn("c1", month),
      ]);
      expect(before.changeErrors).toEqual([{ ref: "c1", code: "balances_missing" }]);
      const after = await stage([
        balance("b1", CURRENT, month, 120),
        checkIn("c1", month),
        editAccount("o1", LOAN, false),
      ]);
      expect((await review(after.batchId)).find((r) => r.ref === "c1")).toMatchObject({
        status: "conflict",
        code: "balances_missing",
      });
      await expect(save(after.batchId, ["o1", "b1", "c1"])).rejects.toMatchObject({ status: 409 });
      expect(await finished()).toEqual([]);
    });

    it("needs no balance for an account the set closes, and is saved only with the closing", async () => {
      await ds.getRepository(Account).update(LOAN, { updatedAt: OLD });
      const staged = await stage([
        editAccount("x1", LOAN, true),
        balance("b1", CURRENT, month, 120),
        checkIn("c1", month),
      ]);
      expect(staged.changeErrors).toEqual([]);
      expect((await review(staged.batchId)).find((r) => r.ref === "c1")?.requires).toEqual([
        "b1",
        "x1",
      ]);
      await expect(save(staged.batchId, ["b1", "c1"])).rejects.toMatchObject({ status: 409 });
      await save(staged.batchId, ["x1", "b1", "c1"]);
      expect(await finished()).toHaveLength(1);
    });

    it("is kept apart from accounts an import adds, whichever came first", async () => {
      const importNew = (batchId?: string) => {
        sets += 1;
        return svc.stage(
          SAM,
          {
            ...(batchId !== undefined && { batchId }),
            idempotencyKey: `check-in-key-${sets}`,
            accounts: [{ ref: "new", name: "New", type: "Saving" }],
            balances: [{ accountRef: "new", month: "2025-06", value: 5 }],
          },
          new Date(),
        );
      };
      const imported = await importNew();
      sets += 1;
      const joined = await svc.stageChanges(
        SAM,
        {
          batchId: imported.batchId,
          idempotencyKey: `check-in-key-${sets}`,
          changes: [
            balance("b1", CURRENT, month, 120),
            balance("b2", LOAN, month, -450),
            checkIn("c1", month),
          ],
        },
        new Date(),
      );
      expect(joined.changeErrors).toEqual([{ ref: "c1", code: "separate_change" }]);

      const staged = await stage([
        balance("b1", CURRENT, month, 120),
        balance("b2", LOAN, month, -450),
        checkIn("c1", month),
      ]);
      await importNew(staged.batchId);
      expect((await review(staged.batchId)).find((r) => r.ref === "c1")).toMatchObject({
        status: "conflict",
        code: "separate_change",
      });
    });

    it("can still be saved after its month has ended", async () => {
      vi.useFakeTimers({ now: new Date("2026-11-30T20:00:00Z"), toFake: ["Date"] });
      try {
        const staged = await stage([
          balance("b1", CURRENT, "2026-11", 120),
          balance("b2", LOAN, "2026-11", -450),
          checkIn("c1", "2026-11"),
        ]);
        expect(staged.changeErrors).toEqual([]);
        vi.setSystemTime(new Date("2026-12-01T08:00:00Z"));
        await save(staged.batchId, ["b1", "b2", "c1"]);
      } finally {
        vi.useRealTimers();
      }
      expect(await finished()).toMatchObject([{ month: "2026-11" }]);
    });

    it("counts a balance the set deletes as missing", async () => {
      await saveBalance(LOAN, { value: -500 });
      await saveBalance(CURRENT);
      const row = await ds.getRepository(AccountDetail).findOneByOrFail({ accountId: CURRENT });
      const staged = await stage([
        {
          ref: "d1",
          kind: "balance",
          action: "delete",
          targetId: String(row.id),
          version: etagFor(OLD),
        },
        checkIn("c1", month),
      ]);
      expect(staged.changeErrors).toEqual([{ ref: "c1", code: "balances_missing" }]);
    });

    it("cannot be saved without the balances it was reviewed with", async () => {
      const staged = await stage([
        balance("b1", CURRENT, month, 120),
        balance("b2", LOAN, month, -450),
        checkIn("c1", month),
      ]);
      await expect(save(staged.batchId, ["b1", "c1"])).rejects.toMatchObject({
        response: {
          conflicts: [
            { ref: "c1", code: "balances_missing" },
            { ref: "c1", code: "requires_change" },
          ],
        },
      });
      expect(await finished()).toEqual([]);
      await save(staged.batchId, ["b1", "b2"]);
      expect(await finished()).toEqual([]);
    });

    it("can no longer be saved when an account was added after it was prepared", async () => {
      await saveBalance(CURRENT);
      const staged = await stage([balance("b1", LOAN, month, -450), checkIn("c1", month)]);
      await ds
        .getRepository(Account)
        .insert({ userId: SAM, name: "New", type: "Saving", balance: 5 });
      const rows = await review(staged.batchId);
      expect(rows.find((r) => r.ref === "c1")).toMatchObject({
        status: "conflict",
        code: "balances_missing",
      });
    });

    it("takes this month only, once, and not when it is finished already", async () => {
      await saveBalance(CURRENT);
      await saveBalance(LOAN, { value: -500 });
      const staged = await stage([
        checkIn("past", "2025-06"),
        checkIn("c1", month),
        checkIn("c2", month),
      ]);
      expect(staged.changeErrors).toEqual([
        { ref: "past", code: "invalid_fields", field: "month" },
        { ref: "c2", code: "no_change" },
      ]);
      await save(staged.batchId, ["c1"]);
      const again = await stage([checkIn("c1", month)]);
      expect(again.changeErrors).toEqual([{ ref: "c1", code: "no_change" }]);
    });

    it("an undo keeps a check-in finished again since", async () => {
      await saveBalance(CURRENT);
      await saveBalance(LOAN, { value: -500 });
      const staged = await stage([checkIn("c1", month)]);
      await save(staged.batchId, ["c1"]);
      await ds
        .getRepository(SnapshotCheckin)
        .update({ userId: SAM, month }, { completedAt: new Date("2027-01-01T00:00:00Z") });
      await svc.revert(SAM, staged.batchId, new Date());
      expect(await finished()).toHaveLength(1);
    });
  },
);
