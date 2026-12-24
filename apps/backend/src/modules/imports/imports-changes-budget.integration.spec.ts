import "reflect-metadata";
import { etagFor } from "@flump/api-contract";
import type { CreateBudgetEntryChangeRequest } from "@flump/api-contract";
import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import { DataSource } from "typeorm";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { typeOrmOptionsFromEnv } from "../../config/typeorm.options";
import { AuditEvent } from "../../entities/audit-event.entity";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { allowAllPlanService } from "../../testing/billingDeps";
import { caught } from "../../testing/caught";
import { CHANGE_HANDLERS_FOR_TESTS } from "../../testing/change-handlers";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { discoverMigrations } from "../../testing/discoverMigrations";
import { ALL_AREAS_ON } from "../../testing/feature-states";
import { must } from "../../testing/must";
import { createBudgetEntryIn } from "../budget/budget-writes";
import { ImportsService } from "./imports.service";

// Agent change sets PR E: staging, review, commit and undo of budget entry changes against real
// Postgres, through the same budget writes as the form. This suite DROPs the public schema:
//   TEST_DATABASE_URL=postgres://postgres:postgres@localhost:55432/flump_e3_test \
//     bunx vitest run src/modules/imports/imports-changes-budget.integration.spec.ts
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const OWNER_ID = "owner-budget-changes";
const OTHER_ID = "other-budget-changes";

interface EntryRow {
  id: string;
  name: string;
  category: string;
  amount: number;
  ownership: string;
  sharePercent: number | null;
  linkKind: string | null;
  linkAccountId: string | null;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
}

/** A line's stored columns but its id and times (storedLines). */
interface StoredLine {
  name: string;
  category: string;
  amount: number;
  frequency: string;
  isIncome: boolean;
  isPrimaryIncome: boolean;
  isEssential: boolean;
  notes: string | null;
  ownership: string;
  sharePercent: number | null;
  linkKind: string | null;
  linkAccountId: string | null;
  isDefault: boolean;
}

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "agent change sets over budget entries (real Postgres)",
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

    const entry = async (id: string): Promise<EntryRow | undefined> => {
      const rows: Array<EntryRow> = await ds.query(
        `SELECT id, name, category, amount::float AS amount, ownership,
                share_percent AS "sharePercent", link_kind AS "linkKind",
                link_account_id AS "linkAccountId", is_default AS "isDefault",
                created_at AS "createdAt", updated_at AS "updatedAt"
         FROM budget_entries WHERE id = $1`,
        [id],
      );
      return rows[0];
    };

    const insertEntry = async (
      userId: string,
      over: {
        name: string;
        category?: string;
        amount?: number;
        isIncome?: boolean;
        linkKind?: string;
        linkAccountId?: string;
        isDefault?: boolean;
      },
    ): Promise<EntryRow> => {
      const [row]: Array<{ id: string }> = await ds.query(
        `INSERT INTO budget_entries (user_id, category, name, amount, is_income, link_kind, link_account_id, is_default, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now() - interval '3 days') RETURNING id`,
        [
          userId,
          over.category ?? "bills",
          over.name,
          over.amount ?? 0,
          over.isIncome ?? false,
          over.linkKind ?? null,
          over.linkAccountId ?? null,
          over.isDefault ?? false,
        ],
      );
      return must(await entry(must(row, "inserted row").id), "inserted entry");
    };

    const insertAccount = async (userId: string): Promise<string> => {
      const [row]: Array<{ id: string }> = await ds.query(
        `INSERT INTO accounts (user_id, name, type, balance, currency)
         VALUES ($1, 'Easy saver', 'Saving', 1000, 'GBP') RETURNING id`,
        [userId],
      );
      return must(row, "inserted account").id;
    };

    const namesOf = async (userId: string): Promise<Array<string>> => {
      const rows: Array<{ name: string }> = await ds.query(
        `SELECT name FROM budget_entries WHERE user_id = $1 ORDER BY name`,
        [userId],
      );
      return rows.map((r) => r.name);
    };

    const auditActions = async (): Promise<Array<string>> =>
      (await ds.manager.find(AuditEvent, { where: { userId: OWNER_ID } })).map((e) => e.action);

    /** One add, one edit and one delete over two existing entries (one of them a default). */
    const stageMixed = async (now: Date) => {
      const energy = await insertEntry(OWNER_ID, { name: "Energy", amount: 120, isDefault: true });
      const gym = await insertEntry(OWNER_ID, { name: "Gym", amount: 35, category: "leisure" });
      const staged = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "budget-changes-mixed",
          changes: [
            {
              ref: "add-1",
              kind: "budget_entry",
              action: "add",
              fields: { name: "Groceries", category: "living", amount: 410.25, ownership: "joint" },
            },
            {
              ref: "edit-1",
              kind: "budget_entry",
              action: "edit",
              targetId: energy.id,
              version: etagFor(energy.updatedAt),
              fields: { amount: 135.5 },
            },
            { ref: "del-1", kind: "budget_entry", action: "delete", targetId: gym.id },
          ],
        },
        now,
      );
      return { energy, gym, staged };
    };

    const commitAll = (batchId: string, now: Date) =>
      svc.commit(
        OWNER_ID,
        batchId,
        { version: 1, rows: ["add-1", "edit-1", "del-1"], confirmDeletes: true },
        now,
      );

    it("previews, then commits an add, an edit and a delete through the form's rules", async () => {
      const now = new Date();
      const { energy, gym, staged } = await stageMixed(now);
      expect(staged.changeErrors).toEqual([]);
      const preview = await svc.preview(OWNER_ID, staged.batchId, {}, now);
      expect(preview.changes.map((c) => [c.ref, c.status, c.title])).toEqual([
        ["add-1", "ready", "Groceries"],
        ["edit-1", "ready", "Energy"],
        ["del-1", "ready", "Gym"],
      ]);
      expect(preview.changes[1]?.fields).toEqual([
        { name: "amount", before: 120, after: 135.5, format: "money" },
      ]);

      const committed = await commitAll(staged.batchId, now);
      expect(committed.counts.changes).toMatchObject({ saved: 3, skipped: 0 });
      expect(must(await entry(energy.id))).toMatchObject({ amount: 135.5, isDefault: true });
      expect(await entry(gym.id)).toBeUndefined();
      const [added] = await ds.query(
        `SELECT amount::float AS amount, ownership, share_percent AS "sharePercent",
                is_primary_income AS "isPrimaryIncome"
         FROM budget_entries WHERE user_id = $1 AND name = 'Groceries'`,
        [OWNER_ID],
      );
      // A joint line saved without a share stores 50, as the form does.
      expect(added).toEqual({
        amount: 410.25,
        ownership: "joint",
        sharePercent: 50,
        isPrimaryIncome: false,
      });
      expect(await auditActions()).toEqual(["change_set.committed"]);
    });

    it("writes nothing when a ticked entry changed after staging (409 import_conflict)", async () => {
      const now = new Date();
      const { energy, staged } = await stageMixed(now);
      await ds.query(
        `UPDATE budget_entries SET name = 'Energy (edited)', updated_at = updated_at + interval '1 second' WHERE id = $1`,
        [energy.id],
      );
      const error = await caught(commitAll(staged.batchId, now), ConflictException);
      expect(error.getResponse()).toMatchObject({
        code: "import_conflict",
        conflicts: [{ ref: "edit-1", code: "stale_target" }],
      });
      expect(await namesOf(OWNER_ID)).toEqual(["Energy (edited)", "Gym"]);
    });

    it("writes nothing when a ticked delete is not confirmed", async () => {
      const now = new Date();
      const { staged } = await stageMixed(now);
      const error = await caught(
        svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["add-1", "del-1"] }, now),
        BadRequestException,
      );
      expect(error.getResponse()).toMatchObject({ code: "delete_confirmation_required" });
      expect(await namesOf(OWNER_ID)).toEqual(["Energy", "Gym"]);
    });

    it("undoes each action, and restores a delete with its id, creation time and own account link", async () => {
      const now = new Date();
      const saver = await insertAccount(OWNER_ID);
      const saving = await insertEntry(OWNER_ID, {
        name: "Saver",
        category: "savings",
        linkKind: "savings",
        linkAccountId: saver,
      });
      const { energy, staged } = await stageMixed(now);
      await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "budget-changes-linked",
          batchId: staged.batchId,
          changes: [{ ref: "del-2", kind: "budget_entry", action: "delete", targetId: saving.id }],
        },
        now,
      );
      await svc.commit(
        OWNER_ID,
        staged.batchId,
        { version: 2, rows: ["add-1", "edit-1", "del-1", "del-2"], confirmDeletes: true },
        now,
      );
      const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
      expect(reverted.revert).toEqual({ restored: 3, removed: 1, kept: 0 });
      expect(await namesOf(OWNER_ID)).toEqual(["Energy", "Gym", "Saver"]);
      expect(must(await entry(energy.id))).toMatchObject({ amount: 120, isDefault: true });
      const restored = must(await entry(saving.id));
      expect(restored).toMatchObject({ linkKind: "savings", linkAccountId: saver });
      expect(restored.createdAt).toEqual(saving.createdAt);
      expect(await auditActions()).toEqual(["change_set.committed", "change_set.reverted"]);
    });

    it("puts back a name saved before the 64 character limit", async () => {
      const now = new Date();
      const old = "x".repeat(80);
      const line = await insertEntry(OWNER_ID, { name: old, category: "living" });
      const staged = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "budget-changes-long-name",
          changes: [
            {
              ref: "a",
              kind: "budget_entry",
              action: "edit",
              targetId: line.id,
              fields: { name: "Rent" },
            },
          ],
        },
        now,
      );
      await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["a"] }, now);
      expect(must(await entry(line.id)).name).toBe("Rent");

      const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
      expect(reverted.revert).toEqual({ restored: 1, removed: 0, kept: 0 });
      expect(must(await entry(line.id)).name).toBe(old);
    });

    it("restores a deleted line's account only when it is still the user's own", async () => {
      const now = new Date();
      const gone = await insertAccount(OWNER_ID);
      const moved = await insertAccount(OWNER_ID);
      const a = await insertEntry(OWNER_ID, {
        name: "Saver A",
        category: "savings",
        linkKind: "savings",
        linkAccountId: gone,
      });
      const b = await insertEntry(OWNER_ID, {
        name: "Saver B",
        category: "savings",
        linkKind: "savings",
        linkAccountId: moved,
      });
      const staged = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "budget-changes-links",
          changes: [
            { ref: "a", kind: "budget_entry", action: "delete", targetId: a.id },
            { ref: "b", kind: "budget_entry", action: "delete", targetId: b.id },
          ],
        },
        now,
      );
      await svc.commit(
        OWNER_ID,
        staged.batchId,
        { version: 1, rows: ["a", "b"], confirmDeletes: true },
        now,
      );
      await ds.query(`DELETE FROM accounts WHERE id = $1`, [gone]);
      await ds.query(`UPDATE accounts SET user_id = $2 WHERE id = $1`, [moved, OTHER_ID]);

      const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
      expect(reverted.revert).toEqual({ restored: 2, removed: 0, kept: 0 });
      // Restored as savings lines that read "Not set", as after their account is deleted.
      expect(must(await entry(a.id))).toMatchObject({ linkKind: "savings", linkAccountId: null });
      expect(must(await entry(b.id))).toMatchObject({ linkKind: "savings", linkAccountId: null });
    });

    it("undoes a delete and a link with the line's dates as they were", async () => {
      const now = new Date();
      const nursery = await insertEntry(OWNER_ID, { name: "Nursery", amount: 600 });
      const rent = await insertEntry(OWNER_ID, { name: "Rent", category: "housing", amount: 900 });
      await ds.query(
        `UPDATE budget_entries
            SET start_month = '2027-01', end_month = '2028-08',
                amount_changes = CASE name WHEN 'Nursery'
                  THEN '[{"month":"2027-09","amount":500}]'::jsonb ELSE '[]'::jsonb END
          WHERE user_id = $1`,
        [OWNER_ID],
      );
      const dates = (): Promise<Array<{ name: string; amount: number }>> =>
        ds.query(
          `SELECT name, amount::float AS amount, link_kind, start_month, end_month, amount_changes
             FROM budget_entries WHERE user_id = $1 ORDER BY name`,
          [OWNER_ID],
        );
      const before = await dates();
      const staged = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "budget-changes-dates",
          changes: [
            { ref: "d", kind: "budget_entry", action: "delete", targetId: nursery.id },
            {
              ref: "l",
              kind: "budget_entry",
              action: "edit",
              targetId: rent.id,
              fields: { linkKind: "housing" },
            },
          ],
        },
        now,
      );
      expect(staged.changeErrors).toEqual([]);
      await svc.commit(
        OWNER_ID,
        staged.batchId,
        { version: 1, rows: ["d", "l"], confirmDeletes: true },
        now,
      );
      expect(await dates()).toEqual([
        {
          name: "Rent",
          amount: 0,
          link_kind: "housing",
          start_month: "2027-01",
          end_month: "2028-08",
          amount_changes: [],
        },
      ]);
      const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
      expect(reverted.revert).toEqual({ restored: 2, removed: 0, kept: 0 });
      expect(await dates()).toEqual(before);
    });

    it("undoes an unlink by putting the line's own account back", async () => {
      const now = new Date();
      const saver = await insertAccount(OWNER_ID);
      const saving = await insertEntry(OWNER_ID, {
        name: "Saver",
        category: "savings",
        linkKind: "savings",
        linkAccountId: saver,
      });
      const staged = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "budget-changes-unlink",
          changes: [
            {
              ref: "u",
              kind: "budget_entry",
              action: "edit",
              targetId: saving.id,
              fields: { linkKind: null, amount: 200 },
            },
          ],
        },
        now,
      );
      expect(staged.changeErrors).toEqual([]);
      await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["u"] }, now);
      // Unlinking drops the account, as the form does.
      expect(must(await entry(saving.id))).toMatchObject({
        linkKind: null,
        linkAccountId: null,
        amount: 200,
      });
      const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
      expect(reverted.revert).toEqual({ restored: 1, removed: 0, kept: 0 });
      // A linked line stores 0: its figure comes from the account.
      expect(must(await entry(saving.id))).toMatchObject({
        linkKind: "savings",
        linkAccountId: saver,
        amount: 0,
      });
    });

    it("undoes an unlink with no account when the account has gone, as a restored delete does", async () => {
      const now = new Date();
      const saver = await insertAccount(OWNER_ID);
      const saving = await insertEntry(OWNER_ID, {
        name: "Saver",
        category: "savings",
        linkKind: "savings",
        linkAccountId: saver,
      });
      const staged = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "budget-changes-unlink-gone",
          changes: [
            {
              ref: "u",
              kind: "budget_entry",
              action: "edit",
              targetId: saving.id,
              fields: { linkKind: null, amount: 200 },
            },
          ],
        },
        now,
      );
      await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["u"] }, now);
      await ds.query(`DELETE FROM accounts WHERE id = $1`, [saver]);
      const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
      expect(reverted.revert).toEqual({ restored: 1, removed: 0, kept: 0 });
      // The line is a savings line again, reading "Not set", with the stored 0 of a linked line.
      expect(must(await entry(saving.id))).toMatchObject({
        linkKind: "savings",
        linkAccountId: null,
        amount: 0,
        ownership: "sole",
        sharePercent: null,
      });
    });

    it("undoes joint 30% made sole back to joint 30%", async () => {
      const now = new Date();
      const rent = await insertEntry(OWNER_ID, { name: "Rent", category: "housing", amount: 900 });
      await ds.query(
        `UPDATE budget_entries SET ownership = 'joint', share_percent = 30 WHERE id = $1`,
        [rent.id],
      );
      const staged = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "budget-changes-share-undo",
          changes: [
            {
              ref: "s",
              kind: "budget_entry",
              action: "edit",
              targetId: rent.id,
              fields: { ownership: "sole" },
            },
          ],
        },
        now,
      );
      expect(staged.changeErrors).toEqual([]);
      await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["s"] }, now);
      expect(must(await entry(rent.id))).toMatchObject({ ownership: "sole", sharePercent: null });
      const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
      expect(reverted.revert).toEqual({ restored: 1, removed: 0, kept: 0 });
      // Not 50%, the share a joint line without one would get.
      expect(must(await entry(rent.id))).toMatchObject({ ownership: "joint", sharePercent: 30 });
    });

    it("stages 5,000 changes within a generous bound", { timeout: 120_000 }, async () => {
      const now = new Date();
      // 2,500 existing lines to edit, and 2,500 adds: the most one batch takes (MAX_IMPORT_ROWS).
      const existing: Array<{ id: string; updatedAt: Date }> = await ds.query(
        `INSERT INTO budget_entries (user_id, category, name, amount)
         SELECT $1, 'bills', 'Line ' || n, n FROM generate_series(1, 2500) AS n
         RETURNING id, updated_at AS "updatedAt"`,
        [OWNER_ID],
      );
      const changes = [
        ...existing.map((row, i) => ({
          ref: `e${i}`,
          kind: "budget_entry",
          action: "edit" as const,
          targetId: row.id,
          version: etagFor(row.updatedAt),
          fields: { amount: i + 0.5, ownership: "joint" as const, sharePercent: 40 },
        })),
        ...existing.map((_row, i) => ({
          ref: `a${i}`,
          kind: "budget_entry",
          action: "add" as const,
          fields: { name: `New ${i}`, category: "living", amount: i + 1 },
        })),
      ];
      const started = performance.now();
      const staged = await svc.stageChanges(
        OWNER_ID,
        { idempotencyKey: "budget-changes-5000", changes },
        now,
      );
      const elapsed = performance.now() - started;
      expect(staged.changeErrors).toEqual([]);
      expect(staged.counts.changes).toMatchObject({ add: 2500, edit: 2500, delete: 0 });
      // Measured on a dev container (10 Dec 2026): about 1.4 s, against about 8.5 s when every row
      // ran its domain write in a savepoint. 6 s gives a slower CI runner four times the headroom
      // and still fails if the per-row savepoint comes back.
      expect(elapsed).toBeLessThan(6000);
    });

    it("keeps entries changed after the commit, and undoes the rest", async () => {
      const now = new Date();
      const { energy, staged } = await stageMixed(now);
      await commitAll(staged.batchId, now);
      await ds.query(
        `UPDATE budget_entries SET name = name || ' (later)', updated_at = updated_at + interval '1 second'
         WHERE user_id = $1`,
        [OWNER_ID],
      );
      const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
      expect(reverted.revert).toEqual({ restored: 1, removed: 0, kept: 2 });
      expect(must(await entry(energy.id))).toMatchObject({
        name: "Energy (later)",
        amount: 135.5,
      });
      expect(await namesOf(OWNER_ID)).toEqual(["Energy (later)", "Groceries (later)", "Gym"]);
    });

    it("refuses at staging what the form refuses, writing nothing", async () => {
      const now = new Date();
      const takeHome = await insertEntry(OWNER_ID, {
        name: "Take-home pay",
        category: "income",
        isIncome: true,
        linkKind: "take_home",
      });
      const energy = await insertEntry(OWNER_ID, { name: "Energy", amount: 120 });
      const staged = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "budget-changes-refused",
          changes: [
            // Another line already uses the take-home pay.
            {
              ref: "th",
              kind: "budget_entry",
              action: "add",
              fields: {
                name: "Salary",
                category: "income",
                amount: 0,
                isIncome: true,
                linkKind: "take_home",
              },
            },
            // Only an income line can use the take-home pay.
            {
              ref: "spend",
              kind: "budget_entry",
              action: "edit",
              targetId: energy.id,
              fields: { linkKind: "take_home" },
            },
            // 100% of a joint line is a sole line.
            {
              ref: "full",
              kind: "budget_entry",
              action: "edit",
              targetId: energy.id,
              fields: { ownership: "joint", sharePercent: 100 },
            },
            // An account link and the old title alias are not agent fields.
            {
              ref: "acct",
              kind: "budget_entry",
              action: "edit",
              targetId: energy.id,
              fields: { linkAccountId: energy.id },
            },
            {
              ref: "save",
              kind: "budget_entry",
              action: "add",
              fields: { name: "Saver", category: "savings", amount: 0, linkKind: "savings" },
            },
            // A linked line takes its amount from the take-home pay.
            {
              ref: "amt",
              kind: "budget_entry",
              action: "edit",
              targetId: takeHome.id,
              fields: { amount: 2100 },
            },
          ],
        },
        now,
      );
      expect(staged.changeErrors).toEqual([
        { ref: "th", code: "invalid_fields" },
        { ref: "spend", code: "invalid_fields" },
        { ref: "full", code: "invalid_fields" },
        { ref: "acct", code: "unknown_field" },
        { ref: "save", code: "invalid_fields", field: "linkKind" },
        { ref: "amt", code: "invalid_fields", field: "amount" },
      ]);
      expect(await namesOf(OWNER_ID)).toEqual(["Energy", "Take-home pay"]);
      expect(must(await entry(energy.id)).updatedAt).toEqual(energy.updatedAt);
      expect(must(await entry(takeHome.id)).updatedAt).toEqual(takeHome.updatedAt);
    });

    it("keeps a deleted take-home line when another line took the take-home pay since", async () => {
      const now = new Date();
      const takeHome = await insertEntry(OWNER_ID, {
        name: "Take-home pay",
        category: "income",
        isIncome: true,
        linkKind: "take_home",
      });
      const staged = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "budget-changes-take-home",
          changes: [{ ref: "d", kind: "budget_entry", action: "delete", targetId: takeHome.id }],
        },
        now,
      );
      await svc.commit(
        OWNER_ID,
        staged.batchId,
        { version: 1, rows: ["d"], confirmDeletes: true },
        now,
      );
      await insertEntry(OWNER_ID, {
        name: "New take-home",
        category: "income",
        isIncome: true,
        linkKind: "take_home",
      });
      const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
      expect(reverted.revert).toEqual({ restored: 0, removed: 0, kept: 1 });
      expect(await entry(takeHome.id)).toBeUndefined();
    });

    it("flags a possible duplicate add by category, income flag and name", async () => {
      const now = new Date();
      await insertEntry(OWNER_ID, { name: "Energy", amount: 120 });
      const staged = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "budget-changes-dup",
          changes: [
            {
              ref: "same",
              kind: "budget_entry",
              action: "add",
              fields: { name: " energy ", category: "bills", amount: 99 },
            },
            {
              ref: "other",
              kind: "budget_entry",
              action: "add",
              fields: { name: "Energy", category: "living", amount: 120 },
            },
          ],
        },
        now,
      );
      const preview = await svc.preview(OWNER_ID, staged.batchId, {}, now);
      expect(preview.changes.map((c) => [c.ref, c.possibleDuplicate])).toEqual([
        ["same", true],
        ["other", false],
      ]);
    });

    /** Every stored column of the user's lines but the id and times, by name. */
    const storedLines = async (userId: string): Promise<Array<StoredLine>> =>
      ds.query(
        `SELECT name, category, amount::float AS amount, frequency, is_income AS "isIncome",
                is_primary_income AS "isPrimaryIncome", is_essential AS "isEssential", notes,
                ownership, share_percent AS "sharePercent", link_kind AS "linkKind",
                link_account_id AS "linkAccountId", is_default AS "isDefault"
           FROM budget_entries WHERE user_id = $1 ORDER BY name`,
        [userId],
      );

    /** Lines of every shape an agent can add: defaults, a joint line, savings, income, a link. */
    const batchBodies: Array<CreateBudgetEntryChangeRequest> = [
      { name: "Energy", category: "bills", amount: 120 },
      { name: "Rent share", category: "housing", amount: 900, ownership: "joint" },
      { name: "Saver", category: "savings", amount: 200 },
      { name: "Gym", category: "living", amount: 300, frequency: "annual", notes: " Yearly " },
      { name: "Bonus", category: "income", amount: 1000, isIncome: true, isEssential: false },
      { name: "Pay", category: "income", amount: 2500, isIncome: true, linkKind: "take_home" },
    ];

    it("saves a batch of adds as the form saves each line", async () => {
      const now = new Date();
      const staged = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "budget-changes-batch",
          changes: batchBodies.map((fields, i) => ({
            ref: `a${i}`,
            kind: "budget_entry" as const,
            action: "add" as const,
            fields,
          })),
        },
        now,
      );
      expect(staged.changeErrors).toEqual([]);
      await svc.commit(
        OWNER_ID,
        staged.batchId,
        { version: 1, rows: batchBodies.map((_, i) => `a${i}`) },
        now,
      );
      // The same bodies through the form's one-line write, for another user.
      for (const body of batchBodies) {
        await createBudgetEntryIn(ds.manager, OTHER_ID, body);
      }
      const batched = await storedLines(OWNER_ID);
      expect(batched).toEqual(await storedLines(OTHER_ID));
      // By hand: a joint line with no share is 50% (as on accounts); a savings line is not
      // essential unless marked; a line using the take-home pay stores amount 0 and sole.
      expect(batched.find((l) => l.name === "Rent share")).toMatchObject({
        ownership: "joint",
        sharePercent: 50,
        isEssential: true,
      });
      expect(batched.find((l) => l.name === "Saver")).toMatchObject({
        isEssential: false,
      });
      expect(batched.find((l) => l.name === "Pay")).toMatchObject({
        amount: 0,
        linkKind: "take_home",
        ownership: "sole",
      });
    });

    it("refuses a batch whose second take-home line the form would refuse, naming it", async () => {
      const now = new Date();
      const income = { category: "income", amount: 0, isIncome: true, linkKind: "take_home" };
      const staged = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "budget-changes-two-take-home",
          changes: [
            { ref: "plain", kind: "budget_entry", action: "add", fields: batchBodies[0] },
            {
              ref: "pay-1",
              kind: "budget_entry",
              action: "add",
              fields: { ...income, name: "Pay" },
            },
            {
              ref: "pay-2",
              kind: "budget_entry",
              action: "add",
              fields: { ...income, name: "Wage" },
            },
          ],
        },
        now,
      );
      // Each is checked alone at staging, so both stage; the commit saves them in order.
      expect(staged.changeErrors).toEqual([]);
      const error = await caught(
        svc.commit(
          OWNER_ID,
          staged.batchId,
          { version: 1, rows: ["plain", "pay-1", "pay-2"] },
          now,
        ),
        ConflictException,
      );
      expect(error.getResponse()).toMatchObject({
        code: "import_conflict",
        conflicts: [{ ref: "pay-2" }],
      });
      expect(await namesOf(OWNER_ID)).toEqual([]);
    });

    it("undoes a batch of adds, keeping the lines changed or deleted since", async () => {
      const now = new Date();
      const staged = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "budget-changes-batch-undo",
          changes: batchBodies.map((fields, i) => ({
            ref: `a${i}`,
            kind: "budget_entry" as const,
            action: "add" as const,
            fields,
          })),
        },
        now,
      );
      await svc.commit(
        OWNER_ID,
        staged.batchId,
        { version: 1, rows: batchBodies.map((_, i) => `a${i}`) },
        now,
      );
      await ds.query(
        `UPDATE budget_entries SET amount = 130, updated_at = updated_at + interval '1 second'
          WHERE user_id = $1 AND name = 'Energy'`,
        [OWNER_ID],
      );
      await ds.query(`DELETE FROM budget_entries WHERE user_id = $1 AND name = 'Gym'`, [OWNER_ID]);
      const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
      // Six adds: Energy saved since and Gym deleted since are kept; the other four removed.
      expect(reverted.revert).toEqual({ restored: 0, removed: 4, kept: 2 });
      expect(await namesOf(OWNER_ID)).toEqual(["Energy"]);
    });

    it("never stages, shows, saves or undoes another user's entries or batch", async () => {
      const now = new Date();
      const theirs = await insertEntry(OTHER_ID, { name: "Their rent", amount: 900 });
      const staged = await svc.stageChanges(
        OWNER_ID,
        {
          idempotencyKey: "budget-changes-idor",
          changes: [
            {
              ref: "e",
              kind: "budget_entry",
              action: "edit",
              targetId: theirs.id,
              fields: { amount: 1 },
            },
            { ref: "d", kind: "budget_entry", action: "delete", targetId: theirs.id },
            {
              ref: "a",
              kind: "budget_entry",
              action: "add",
              fields: { name: "Mine", category: "bills", amount: 1 },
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
      expect(must(await entry(theirs.id)).amount).toBe(900);
    });
  },
);
