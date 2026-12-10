import "reflect-metadata";
import { etagFor } from "@flump/api-contract";
import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import { DataSource } from "typeorm";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { typeOrmOptionsFromEnv } from "../../config/typeorm.options";
import { AuditEvent } from "../../entities/audit-event.entity";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { caught } from "../../testing/caught";
import { CHANGE_HANDLERS_FOR_TESTS } from "../../testing/change-handlers";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { discoverMigrations } from "../../testing/discoverMigrations";
import { must } from "../../testing/must";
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
      svc = new ImportsService(ds, CHANGE_HANDLERS_FOR_TESTS);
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
        { rows: ["add-1", "edit-1", "del-1"], confirmDeletes: true },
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
        svc.commit(OWNER_ID, staged.batchId, { rows: ["add-1", "del-1"] }, now),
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
        { rows: ["add-1", "edit-1", "del-1", "del-2"], confirmDeletes: true },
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
      await svc.commit(OWNER_ID, staged.batchId, { rows: ["a", "b"], confirmDeletes: true }, now);
      await ds.query(`DELETE FROM accounts WHERE id = $1`, [gone]);
      await ds.query(`UPDATE accounts SET user_id = $2 WHERE id = $1`, [moved, OTHER_ID]);

      const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
      expect(reverted.revert).toEqual({ restored: 2, removed: 0, kept: 0 });
      // Restored as savings lines that read "Not set", as after their account is deleted.
      expect(must(await entry(a.id))).toMatchObject({ linkKind: "savings", linkAccountId: null });
      expect(must(await entry(b.id))).toMatchObject({ linkKind: "savings", linkAccountId: null });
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
      await svc.commit(OWNER_ID, staged.batchId, { rows: ["u"] }, now);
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
      await svc.commit(OWNER_ID, staged.batchId, { rows: ["d"], confirmDeletes: true }, now);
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
      await expect(svc.commit(OTHER_ID, staged.batchId, { rows: ["a"] }, now)).rejects.toThrow(
        NotFoundException,
      );
      await svc.commit(OWNER_ID, staged.batchId, { rows: ["a"] }, now);
      await expect(svc.revert(OTHER_ID, staged.batchId, now)).rejects.toThrow(NotFoundException);
      expect(must(await entry(theirs.id)).amount).toBe(900);
    });
  },
);
