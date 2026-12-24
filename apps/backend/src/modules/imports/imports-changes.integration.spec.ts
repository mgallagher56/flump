import "reflect-metadata";
import { etagFor } from "@flump/api-contract";
import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import { DataSource } from "typeorm";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { typeOrmOptionsFromEnv } from "../../config/typeorm.options";
import { AuditEvent } from "../../entities/audit-event.entity";
import { ImportBatch } from "../../entities/import-batch.entity";
import { RETENTION_POLICIES, purgeTable } from "../../jobs/retention";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { allowAllPlanService } from "../../testing/billingDeps";
import { caught } from "../../testing/caught";
import { CHANGE_HANDLERS_FOR_TESTS } from "../../testing/change-handlers";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { discoverMigrations } from "../../testing/discoverMigrations";
import { ALL_AREAS_ON } from "../../testing/feature-states";
import { must } from "../../testing/must";
import { ImportsService } from "./imports.service";

// Agent change sets PR A: staging, review, commit and undo of work log changes against real
// Postgres, through the same work log writes as the form. This suite DROPs the public schema:
//   TEST_DATABASE_URL=postgres://postgres:postgres@localhost:55432/flump_e3_test \
//     bunx vitest run src/modules/imports/imports-changes.integration.spec.ts
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const OWNER_ID = "owner-change-sets";
const OTHER_ID = "other-change-sets";
const DAY = 24 * 60 * 60 * 1000;

interface WorkLogRow {
  id: string;
  date: string;
  description: string;
  hours: number;
  rate: number;
  amount: number;
  createdAt: Date;
  updatedAt: Date;
}

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "agent change sets over the work log (real Postgres)",
  { timeout: 60_000 },
  () => {
    let ds: DataSource;
    let svc: ImportsService;

    beforeEach(async () => {
      assertSafeTestDatabase(must(TEST_DATABASE_URL, "TEST_DATABASE_URL"), process.env);
      const options = typeOrmOptionsFromEnv({
        NODE_ENV: "test",
        DATABASE_URL: TEST_DATABASE_URL,
      });
      if (options.type !== "postgres") {
        throw new Error("the test database is Postgres");
      }
      ds = new DataSource({
        ...options,
        type: "postgres",
        migrations: await discoverMigrations(),
        synchronize: false,
        migrationsRun: false,
      });
      await ds.initialize();
      await ds.query("DROP SCHEMA public CASCADE");
      await ds.query("CREATE SCHEMA public");
      await ds.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
      await ds.runMigrations();
      svc = new ImportsService(ds, CHANGE_HANDLERS_FOR_TESTS, ALL_AREAS_ON, allowAllPlanService());
    });

    afterEach(async () => {
      if (ds?.isInitialized) {
        await ds.destroy();
      }
    });

    const insertEntry = async (
      userId: string,
      description: string,
      hours: number,
      rate: number,
      amount: number,
    ): Promise<WorkLogRow> => {
      const [row] = await ds.query(
        `INSERT INTO work_log_entries (user_id, date, description, hours_worked, hourly_rate, amount, created_at)
         VALUES ($1, '2026-11-20', $2, $3, $4, $5, now() - interval '3 days') RETURNING id`,
        [userId, description, hours, rate, amount],
      );
      return must(await entry(row.id), "inserted entry");
    };

    const entry = async (id: string): Promise<WorkLogRow | undefined> => {
      const rows: Array<WorkLogRow> = await ds.query(
        `SELECT id, date::text AS date, description, hours_worked::float AS hours,
                hourly_rate::float AS rate, amount::float AS amount,
                created_at AS "createdAt", updated_at AS "updatedAt"
         FROM work_log_entries WHERE id = $1`,
        [id],
      );
      return rows[0];
    };

    const entriesOf = async (userId: string): Promise<Array<WorkLogRow>> =>
      ds.query(
        `SELECT id, description, hours_worked::float AS hours, amount::float AS amount
         FROM work_log_entries WHERE user_id = $1 ORDER BY description`,
        [userId],
      );

    /** Someone edits the entry in the app after staging: its version moves on. */
    const editInApp = async (id: string, description: string) => {
      await ds.query(
        `UPDATE work_log_entries SET description = $2, updated_at = updated_at + interval '1 second'
         WHERE id = $1`,
        [id, description],
      );
    };

    const auditActions = async (): Promise<Array<{ action: string; targetId: string | null }>> =>
      (
        await ds.manager.find(AuditEvent, {
          where: { userId: OWNER_ID },
          order: { createdAt: "ASC" },
        })
      ).map((e) => ({ action: e.action, targetId: e.targetId }));

    const batchRow = (id: string) => ds.manager.findOneByOrFail(ImportBatch, { id });

    /** One add, one edit and one delete over two existing entries. */
    const stageMixed = async (now: Date) => {
      const design = await insertEntry(OWNER_ID, "Design work", 3, 50, 150);
      const old = await insertEntry(OWNER_ID, "Old entry", 1, 20, 20);
      const staged = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "change-set-mixed",
          changes: [
            {
              ref: "add-1",
              kind: "work_log",
              action: "add",
              fields: {
                date: "2026-12-01",
                description: "Site visit",
                hoursWorked: 7.5,
                hourlyRate: 42.5,
              },
            },
            {
              ref: "edit-1",
              kind: "work_log",
              action: "edit",
              targetId: design.id,
              version: etagFor(design.updatedAt),
              fields: { hoursWorked: 2.25 },
            },
            { ref: "del-1", kind: "work_log", action: "delete", targetId: old.id },
          ],
        },
        now,
      );
      return { design, old, staged };
    };

    it("previews, then commits an add, an edit and a delete with the form's amounts", async () => {
      const now = new Date();
      const { design, old, staged } = await stageMixed(now);
      expect(staged.changeErrors).toEqual([]);
      expect(staged.counts.changes).toMatchObject({ add: 1, edit: 1, delete: 1 });

      const preview = await svc.preview(OWNER_ID, staged.batchId, {}, now);
      expect(preview.mode).toBe("changes");
      expect(preview.changes.map((c) => [c.ref, c.status, c.title])).toEqual([
        ["add-1", "ready", "Site visit"],
        ["edit-1", "ready", "Design work"],
        ["del-1", "ready", "Old entry"],
      ]);
      const editAmount = preview.changes[1]?.fields.find((f) => f.name === "amount");
      // 2.25 h x £50.00 = £112.50, from £150.00 (3 h x £50.00).
      expect(editAmount).toMatchObject({ before: 150, after: 112.5 });

      const committed = await svc.commit(
        OWNER_ID,
        staged.batchId,
        { version: 1, rows: ["add-1", "edit-1", "del-1"], confirmDeletes: true },
        now,
      );
      expect(committed.status).toBe("committed");
      expect(committed.counts.changes).toEqual({
        add: 1,
        edit: 1,
        delete: 1,
        saved: 3,
        skipped: 0,
        conflicts: 0,
      });

      // 7.5 h x £42.50 = £318.75; the edited entry 2.25 h x £50.00 = £112.50.
      expect(await entriesOf(OWNER_ID)).toEqual([
        { id: design.id, description: "Design work", hours: 2.25, amount: 112.5 },
        { id: expect.any(String), description: "Site visit", hours: 7.5, amount: 318.75 },
      ]);
      expect(await entry(old.id)).toBeUndefined();

      const row = await batchRow(staged.batchId);
      // The staged text is gone; the mode and the undo data stay.
      expect(row.payload.changes).toEqual([]);
      expect(row.payload.mode).toBe("changes");
      expect(row.revertData?.changes?.map((c) => c.action)).toEqual(["add", "edit", "delete"]);
      expect(await auditActions()).toEqual([
        { action: "change_set.committed", targetId: staged.batchId },
      ]);
    });

    it("finishes set-up when it adds a record, and not when it only changes or deletes", async () => {
      const now = new Date();
      await ds.query(`INSERT INTO user_profiles (user_id) VALUES ($1)`, [OWNER_ID]);
      const setUpDone = async (): Promise<boolean | undefined> => {
        const rows: Array<{ done: boolean }> = await ds.query(
          `SELECT onboarding_completed AS done FROM user_profiles WHERE user_id = $1`,
          [OWNER_ID],
        );
        return rows[0]?.done;
      };
      const { design, staged } = await stageMixed(now);
      await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["edit-1"] }, now);
      expect(await setUpDone()).toBe(false);

      const adding = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "change-set-adding",
          changes: [
            {
              ref: "add-2",
              kind: "work_log",
              action: "add",
              fields: {
                date: "2026-12-02",
                description: "Second visit",
                hoursWorked: 1,
                hourlyRate: 40,
              },
            },
          ],
        },
        now,
      );
      await svc.commit(OWNER_ID, adding.batchId, { version: 1, rows: ["add-2"] }, now);
      expect(await setUpDone()).toBe(true);
      expect(await entry(design.id)).toMatchObject({ hours: 2.25 });
    });

    it("skips unticked changes", async () => {
      const now = new Date();
      const { design, staged } = await stageMixed(now);
      const committed = await svc.commit(
        OWNER_ID,
        staged.batchId,
        { version: 1, rows: ["add-1"] },
        now,
      );
      expect(committed.counts.changes).toMatchObject({ saved: 1, skipped: 2 });
      expect(must(await entry(design.id)).hours).toBe(3);
    });

    it("writes nothing when a ticked record changed after staging (409 import_conflict)", async () => {
      const now = new Date();
      const { design, staged } = await stageMixed(now);
      await editInApp(design.id, "Design work (edited)");

      const preview = await svc.preview(OWNER_ID, staged.batchId, {}, now);
      expect(preview.changes[1]).toMatchObject({ status: "conflict", code: "stale_target" });

      const error = await caught(
        svc.commit(
          OWNER_ID,
          staged.batchId,
          { version: 1, rows: ["add-1", "edit-1", "del-1"], confirmDeletes: true },
          now,
        ),
        ConflictException,
      );
      expect(error.getResponse()).toMatchObject({
        code: "import_conflict",
        conflicts: [{ ref: "edit-1", code: "stale_target" }],
      });
      expect((await entriesOf(OWNER_ID)).map((e) => e.description)).toEqual([
        "Design work (edited)",
        "Old entry",
      ]);
      expect((await batchRow(staged.batchId)).status).toBe("staged");
      expect(await auditActions()).toEqual([]);
    });

    it("writes nothing when a ticked delete is not confirmed", async () => {
      const now = new Date();
      const { staged } = await stageMixed(now);
      const error = await caught(
        svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["add-1", "del-1"] }, now),
        BadRequestException,
      );
      expect(error.getResponse()).toMatchObject({
        code: "delete_confirmation_required",
      });
      expect((await entriesOf(OWNER_ID)).map((e) => e.description)).toEqual([
        "Design work",
        "Old entry",
      ]);
      expect((await batchRow(staged.batchId)).status).toBe("staged");
    });

    it("undoes each action: removes the add, puts the edit back, restores the delete as it was", async () => {
      const now = new Date();
      const { design, old, staged } = await stageMixed(now);
      await svc.commit(
        OWNER_ID,
        staged.batchId,
        { version: 1, rows: ["add-1", "edit-1", "del-1"], confirmDeletes: true },
        now,
      );
      const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
      expect(reverted.status).toBe("reverted");
      expect(reverted.revert).toEqual({ restored: 2, removed: 1, kept: 0 });

      expect(await entriesOf(OWNER_ID)).toEqual([
        { id: design.id, description: "Design work", hours: 3, amount: 150 },
        { id: old.id, description: "Old entry", hours: 1, amount: 20 },
      ]);
      // Same id and the original creation time.
      expect(must(await entry(old.id)).createdAt).toEqual(old.createdAt);
      expect((await batchRow(staged.batchId)).revertData?.changes).toEqual([]);
      expect((await auditActions()).map((a) => a.action)).toEqual([
        "change_set.committed",
        "change_set.reverted",
      ]);
    });

    it("keeps records edited after the commit, and undoes the rest", async () => {
      const now = new Date();
      const { design, staged } = await stageMixed(now);
      await svc.commit(
        OWNER_ID,
        staged.batchId,
        { version: 1, rows: ["add-1", "edit-1", "del-1"], confirmDeletes: true },
        now,
      );
      await editInApp(design.id, "Design work (later)");
      const added = must(
        (await entriesOf(OWNER_ID)).find((e) => e.description === "Site visit"),
        "added",
      );
      await editInApp(added.id, "Site visit (later)");

      const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
      expect(reverted.revert).toEqual({ restored: 1, removed: 0, kept: 2 });
      const after = await entriesOf(OWNER_ID);
      expect(after.map((e) => [e.description, e.hours])).toEqual([
        ["Design work (later)", 2.25],
        ["Old entry", 1],
        ["Site visit (later)", 7.5],
      ]);
    });

    it("keeps a delete whose id is in use again", async () => {
      const now = new Date();
      const old = await insertEntry(OWNER_ID, "Old entry", 1, 20, 20);
      const staged = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "change-set-reuse",
          changes: [{ ref: "d", kind: "work_log", action: "delete", targetId: old.id }],
        },
        now,
      );
      await svc.commit(
        OWNER_ID,
        staged.batchId,
        { version: 1, rows: ["d"], confirmDeletes: true },
        now,
      );
      await ds.query(
        `INSERT INTO work_log_entries (id, user_id, date, description, hours_worked, hourly_rate, amount)
         VALUES ($1, $2, '2026-11-21', 'Taken', 1, 1, 1)`,
        [old.id, OWNER_ID],
      );
      const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
      expect(reverted.revert).toEqual({ restored: 0, removed: 0, kept: 1 });
      expect(must(await entry(old.id)).description).toBe("Taken");
    });

    it("puts the stored prior amount back on undo, not hours x rate", async () => {
      const now = new Date();
      // Stored before a rounding rule changed: 3 h x £50.00 would be £150.00, the row holds £149.99.
      const legacy = await insertEntry(OWNER_ID, "Legacy entry", 3, 50, 149.99);
      const staged = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "change-set-amount",
          changes: [
            {
              ref: "e",
              kind: "work_log",
              action: "edit",
              targetId: legacy.id,
              fields: { description: "Renamed entry" },
            },
          ],
        },
        now,
      );
      await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["e"] }, now);
      // Every edit stores hours x rate, as the form does: 3 x £50.00 = £150.00.
      expect(must(await entry(legacy.id))).toMatchObject({
        description: "Renamed entry",
        amount: 150,
      });

      const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
      expect(reverted.revert).toEqual({ restored: 1, removed: 0, kept: 0 });
      expect(must(await entry(legacy.id))).toMatchObject({
        description: "Legacy entry",
        hours: 3,
        rate: 50,
        amount: 149.99,
      });
    });

    it("keeps an add linked since to a live invoice, leaving its version as it was", async () => {
      const now = new Date();
      const staged = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "change-set-invoiced",
          changes: [
            {
              ref: "a",
              kind: "work_log",
              action: "add",
              fields: { date: "2026-12-01", description: "Billed", hoursWorked: 1, hourlyRate: 10 },
            },
          ],
        },
        now,
      );
      await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["a"] }, now);
      const added = must((await entriesOf(OWNER_ID))[0], "added");
      const before = must(await entry(added.id));
      const [invoice] = await ds.query(
        `INSERT INTO invoices (user_id, invoice_number, client_name, issue_date, due_date, status)
         VALUES ($1, 'INV-0001', 'Client', '2026-12-01', '2026-12-31', 'issued') RETURNING id`,
        [OWNER_ID],
      );
      // The invoice claims the entry without moving its version, so only the lock refuses the undo.
      await ds.query(`UPDATE work_log_entries SET invoice_id = $2 WHERE id = $1`, [
        added.id,
        invoice.id,
      ]);
      expect(must(await entry(added.id)).updatedAt).toEqual(before.updatedAt);

      const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
      expect(reverted.revert).toEqual({ restored: 0, removed: 0, kept: 1 });
      // The delete claimed the version before the lock refused it: the savepoint rolled that back.
      expect(must(await entry(added.id)).updatedAt).toEqual(before.updatedAt);
    });

    it("allows the undo until the last millisecond of day 30 and refuses it from then", async () => {
      const committedAt = new Date();
      const stageOne = async (key: string) => {
        const e = await insertEntry(OWNER_ID, `Entry ${key}`, 2, 10, 20);
        const staged = await svc.stageChanges(
          OWNER_ID,
          {
            idempotencyKey: `change-set-${key}`,
            changes: [
              {
                ref: "e",
                kind: "work_log",
                action: "edit",
                targetId: e.id,
                fields: { hoursWorked: 4 },
              },
            ],
          },
          committedAt,
        );
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["e"] }, committedAt);
        return staged.batchId;
      };
      const inside = await stageOne("inside");
      const edge = await stageOne("edge");
      await expect(
        svc.revert(OWNER_ID, inside, new Date(committedAt.getTime() + 30 * DAY - 1)),
      ).resolves.toMatchObject({ status: "reverted", revert: { restored: 1 } });
      await expect(
        svc.revert(OWNER_ID, edge, new Date(committedAt.getTime() + 30 * DAY)),
      ).rejects.toThrow(
        new ConflictException("Changes can be undone for 30 days after they are saved"),
      );
      expect((await batchRow(edge)).status).toBe("committed");
    });

    it("drops staged changes at expiry, lazily and by the retention job", async () => {
      const now = new Date();
      const stage = async (userId: string, key: string) => {
        const e = await insertEntry(userId, "Entry", 2, 10, 20);
        return svc.stageChanges(
          userId,
          {
            idempotencyKey: key,
            changes: [
              {
                ref: "e",
                kind: "work_log",
                action: "edit",
                targetId: e.id,
                fields: { notes: "Private note" },
              },
            ],
          },
          now,
        );
      };
      const lazy = await stage(OWNER_ID, "change-set-lazy");
      // A user who never comes back: only the retention job clears their batch.
      const job = await stage(OTHER_ID, "change-set-job");
      expect((await batchRow(lazy.batchId)).payload.changes).toHaveLength(1);

      const later = new Date(now.getTime() + 8 * DAY);
      await expect(svc.get(OWNER_ID, lazy.batchId, later)).resolves.toMatchObject({
        status: "expired",
      });
      expect((await batchRow(job.batchId)).status).toBe("staged");

      const policy = must(
        RETENTION_POLICIES.find((p) => p.name === "import_batches_staged_expired"),
        "policy",
      );
      expect(await purgeTable(ds, policy, later)).toBe(1);
      for (const id of [lazy.batchId, job.batchId]) {
        const row = await batchRow(id);
        expect(row.status).toBe("expired");
        expect(row.payload).toMatchObject({
          mode: "changes",
          changes: [],
          accounts: [],
          balances: [],
        });
      }
    });

    it("never stages, shows, saves or undoes another user's records or batch", async () => {
      const now = new Date();
      const theirs = await insertEntry(OTHER_ID, "Their entry", 1, 10, 10);
      const staged = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "change-set-idor",
          changes: [
            {
              ref: "e",
              kind: "work_log",
              action: "edit",
              targetId: theirs.id,
              fields: { hoursWorked: 9 },
            },
            { ref: "d", kind: "work_log", action: "delete", targetId: theirs.id },
            {
              ref: "a",
              kind: "work_log",
              action: "add",
              fields: { date: "2026-12-01", description: "Mine", hoursWorked: 1, hourlyRate: 1 },
            },
          ],
        },
        now,
      );
      expect(staged.changeErrors).toEqual([
        { ref: "e", code: "target_not_found" },
        { ref: "d", code: "target_not_found" },
      ]);
      await expect(svc.preview(OTHER_ID, staged.batchId, {}, now)).rejects.toThrow(
        NotFoundException,
      );
      await expect(
        svc.commit(OTHER_ID, staged.batchId, { version: 1, rows: ["a"] }, now),
      ).rejects.toThrow(NotFoundException);
      await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["a"] }, now);
      await expect(svc.revert(OTHER_ID, staged.batchId, now)).rejects.toThrow(NotFoundException);
      expect(must(await entry(theirs.id)).hours).toBe(1);
    });

    it("flags a possible duplicate add and replays a chunk without staging it twice", async () => {
      const now = new Date();
      await insertEntry(OWNER_ID, "Logo design", 2, 40, 80);
      const input = {
        idempotencyKey: "change-set-dup",
        changes: [
          {
            ref: "a",
            kind: "work_log",
            action: "add" as const,
            fields: {
              date: "2026-11-20",
              description: " Logo design ",
              hoursWorked: 2,
              hourlyRate: 40,
            },
          },
        ],
      };
      const first = await svc.stageChanges(OWNER_ID, input, now);
      const replay = await svc.stageChanges(OWNER_ID, input, now);
      expect(replay.batchId).toBe(first.batchId);
      expect(replay.rows).toBe(1);
      const next = await svc.stageChanges(
        OWNER_ID,
        { ...input, idempotencyKey: "change-set-dup-2", batchId: first.batchId },
        now,
      );
      // The same ref in a later chunk is a duplicate, not a second add.
      expect(next.changeErrors).toEqual([{ ref: "a", code: "duplicate_ref" }]);
      expect(next.rows).toBe(1);
      const preview = await svc.preview(OWNER_ID, first.batchId, {}, now);
      expect(preview.changes[0]?.possibleDuplicate).toBe(true);
      // An accounts and balances call on a change set is refused.
      await expect(
        svc.stage(
          OWNER_ID,
          { idempotencyKey: "import-on-cs", batchId: first.batchId, accounts: [], balances: [] },
          now,
        ),
      ).rejects.toThrow(ConflictException);
    });
  },
);
