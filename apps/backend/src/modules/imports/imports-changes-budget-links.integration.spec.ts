import "reflect-metadata";
import { DataSource } from "typeorm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vite-plus/test";
import { resetToMigrated } from "../../../test/support/migratedDatabase";
import { typeOrmOptionsFromEnv } from "../../config/typeorm.options";
import { Account } from "../../entities/account.entity";
import { BudgetEntry } from "../../entities/budget-entry.entity";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { allowAllPlanService } from "../../testing/billingDeps";
import { CHANGE_HANDLERS_FOR_TESTS } from "../../testing/change-handlers";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { ALL_AREAS_ON, FakeFeatureStates } from "../../testing/feature-states";
import { must } from "../../testing/must";
import { ImportsService } from "./imports.service";
import type { ImportPreviewView, StageChangesInput } from "./imports.service";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const PERSON = "budget-links-person";
const STRANGER = "budget-links-stranger";
const NOW = new Date("2026-11-14T12:00:00.000Z");

type Change = StageChangesInput["changes"][number];

type Fields = NonNullable<Change["fields"]>;

const add = (ref: string, linkAccountId: string, fields: Fields = {}): Change => ({
  ref,
  kind: "budget_entry",
  action: "add",
  fields: {
    name: `Line ${ref}`,
    category: "savings",
    amount: 0,
    linkKind: "savings",
    linkAccountId,
    ...fields,
  },
});
const edit = (ref: string, kind: string, targetId: string, fields?: Fields): Change => ({
  ref,
  kind,
  action: fields ? "edit" : "delete",
  targetId,
  ...(fields && { fields }),
});
const field = (change: ImportPreviewView["changes"][number] | undefined, name: string) =>
  change?.fields.find((f) => f.name === name);

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "agent changes that link a budget line to an account (real Postgres)",
  { timeout: 60_000 },
  () => {
    let ds: DataSource;
    let svc: ImportsService;
    let keys = 0;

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
      svc = new ImportsService(ds, CHANGE_HANDLERS_FOR_TESTS, ALL_AREAS_ON, allowAllPlanService());
    });

    beforeEach(async () => {
      await resetToMigrated(ds);
    });

    afterAll(async () => {
      if (ds?.isInitialized) {
        await ds.destroy();
      }
    });

    const addAccount = async (name: string, type: Account["type"] = "Saving", userId = PERSON) => {
      const { identifiers } = await ds.getRepository(Account).insert({
        userId,
        name,
        type,
        balance: type === "Credit Card" ? -1000 : 1000,
        currency: "GBP",
        monthlyContribution: 150,
      });
      return String(must(identifiers[0]).id);
    };
    const close = (id: string) =>
      ds
        .getRepository(Account)
        .update({ id }, { closedOn: "2026-11-01", balance: 0, monthlyContribution: null });
    const addLine = async (fields: Partial<BudgetEntry>) => {
      const { identifiers } = await ds.getRepository(BudgetEntry).insert({
        userId: PERSON,
        name: "Rainy day",
        category: "savings",
        amount: 0,
        isEssential: false,
        ...fields,
      });
      return String(must(identifiers[0]).id);
    };
    const saved = (id: string) => ds.getRepository(BudgetEntry).findOneByOrFail({ id });

    const stage = (changes: Array<Change>, batchId?: string) =>
      svc.stageChanges(
        PERSON,
        { idempotencyKey: `budget-links-${++keys}`, changes, ...(batchId && { batchId }) },
        NOW,
      );
    const commit = async (batchId: string, rows: Array<string>) => {
      const { version, parts } = await svc.preview(PERSON, batchId, {}, NOW);
      return svc.commit(PERSON, batchId, { version, parts, rows, confirmDeletes: true }, NOW);
    };
    const reviewed = async (batchId: string) =>
      (await svc.preview(PERSON, batchId, {}, NOW)).changes;
    it("adds a savings line and a debt line, shown by the accounts' names, and undoes both", async () => {
      const saver = await addAccount("Easy saver");
      const card = await addAccount("Blue card", "Credit Card");
      const { batchId, changeErrors } = await stage([
        add("s", saver),
        add("d", card, { category: "Debt", linkKind: "debt" }),
      ]);
      expect(changeErrors).toEqual([]);

      const rows = await reviewed(batchId);
      expect(rows.map((r) => [r.status, field(r, "linkAccountId")?.after])).toEqual([
        ["ready", "Easy saver"],
        ["ready", "Blue card"],
      ]);
      expect(JSON.stringify(rows)).not.toContain(saver);

      await commit(batchId, ["s", "d"]);
      const lines = await ds.getRepository(BudgetEntry).find({ order: { name: "ASC" } });
      expect(lines.map((l) => [l.category, l.linkKind, l.linkAccountId, Number(l.amount)])).toEqual(
        [
          ["debt", "debt", card, 0],
          ["savings", "savings", saver, 0],
        ],
      );

      expect((await svc.revert(PERSON, batchId, NOW)).revert).toMatchObject({ removed: 2 });
      expect(await ds.getRepository(BudgetEntry).count()).toBe(0);
    });

    const appliedAndUndone = async (line: string, fields: Fields) => {
      const before = await saved(line);
      const { batchId, changeErrors } = await stage([edit("e", "budget_entry", line, fields)]);
      expect(changeErrors).toEqual([]);
      const [row] = await reviewed(batchId);
      await commit(batchId, ["e"]);
      const after = await saved(line);
      await svc.revert(PERSON, batchId, NOW);
      const undone = await saved(line);
      undone.updatedAt = before.updatedAt;
      expect(undone).toEqual(before);
      return { shown: field(row, "linkAccountId"), after };
    };

    it("links a typed line, moves it or unlinks it, each undone exactly", async () => {
      const first = await addAccount("First saver");
      const second = await addAccount("Second saver");
      const typed = await addLine({ amount: 200, ownership: "joint", sharePercent: 40 });
      const linked = await addLine({ linkKind: "savings", linkAccountId: first });

      const link = await appliedAndUndone(typed, { linkKind: "savings", linkAccountId: second });
      expect(link.shown).toMatchObject({ before: null, after: "Second saver" });
      expect(link.after).toMatchObject({ linkAccountId: second, ownership: "sole" });
      expect(Number(link.after.amount)).toBe(0);

      const move = await appliedAndUndone(linked, { linkKind: "savings", linkAccountId: second });
      expect(move.shown).toMatchObject({ before: "First saver", after: "Second saver" });
      expect(move.after).toMatchObject({ linkAccountId: second });

      const unlink = await appliedAndUndone(linked, { linkKind: null, amount: 75 });
      expect(unlink.shown).toMatchObject({ before: "First saver", after: null });
      expect(unlink.after).toMatchObject({ linkKind: null, linkAccountId: null });
      expect(Number(unlink.after.amount)).toBe(75);
    });

    it("sets, moves and ends a line's dates, each undone exactly", async () => {
      const plain = await addLine({ amount: 40, frequency: "annual" });
      const once = {
        frequency: "annual",
        oneOff: true,
        startMonth: "2027-01",
        endMonth: "2027-06",
      };
      const { after: oneOff } = await appliedAndUndone(plain, { ...once, amount: 600 });
      expect(oneOff).toMatchObject(once);
      const { after: due } = await appliedAndUndone(plain, { dueMonths: [9, 3], paymentDay: 5 });
      expect(due).toMatchObject({ dueMonths: [3, 9], paymentDay: 5 });

      const saver = await addAccount("Saver");
      const dated = await addLine({
        amount: 40,
        frequency: "monthly",
        startMonth: "2026-01",
        endMonth: "2028-01",
        amountChanges: [{ month: "2027-01", amount: 50 }],
        paymentDay: 14,
      });
      const { after: linked } = await appliedAndUndone(dated, {
        linkKind: "savings",
        linkAccountId: saver,
        amountChanges: [],
      });
      expect(linked).toMatchObject({ amountChanges: [], startMonth: "2026-01", paymentDay: 14 });
      const { after: weekly } = await appliedAndUndone(dated, {
        frequency: "weekly",
        amount: 10,
        amountChanges: [],
        paymentDay: null,
      });
      expect(weekly).toMatchObject({ frequency: "weekly", amountChanges: [], paymentDay: null });
    });

    it("takes an edit of later amounts alone, and says no change only when they are the same", async () => {
      const line = await addLine({ amount: 40, amountChanges: [{ month: "2027-01", amount: 50 }] });
      const send = (amountChanges: Array<{ month: string; amount: number }>) =>
        stage([edit("e", "budget_entry", line, { amountChanges })]);
      const same = await send([{ amount: 50, month: "2027-01" }]);
      expect(same.changeErrors).toEqual([{ ref: "e", code: "no_change" }]);
      const { after } = await appliedAndUndone(line, {
        amountChanges: [{ month: "2027-01", amount: 60 }],
      });
      expect(after.amountChanges).toEqual([{ month: "2027-01", amount: 60 }]);
    });

    it("refuses a date whose area is off, when staged and when saved", async () => {
      const datesOff = new ImportsService(
        ds,
        CHANGE_HANDLERS_FOR_TESTS,
        new FakeFeatureStates(new Set(["yearlyBills"])),
        allowAllPlanService(),
      );
      const line = await addLine({
        frequency: "annual",
        amount: 600,
        oneOff: true,
        startMonth: "2027-01",
        endMonth: "2027-06",
      });
      const changes = [edit("e", "budget_entry", line, { endMonth: "2027-12" })];
      const closed = { response: { code: "feature_disabled" } };
      await expect(
        datesOff.stageChanges(PERSON, { idempotencyKey: "dates-off", changes }, NOW),
      ).rejects.toMatchObject(closed);
      const { batchId } = await stage(changes);
      const { version, parts } = await svc.preview(PERSON, batchId, {}, NOW);
      await expect(
        datesOff.commit(PERSON, batchId, { version, parts, rows: ["e"] }, NOW),
      ).rejects.toMatchObject(closed);
      expect((await saved(line)).endMonth).toBe("2027-06");
    });

    it("puts a payment date back on a line whose account closed before the undo", async () => {
      const first = await addAccount("First saver");
      const line = await addLine({
        linkKind: "savings",
        linkAccountId: first,
        frequency: "weekly",
        paymentDay: 14,
      });
      const { batchId } = await stage([
        edit("e", "budget_entry", line, {
          linkKind: null,
          amount: 20,
          frequency: "monthly",
          paymentDay: null,
        }),
      ]);
      await commit(batchId, ["e"]);
      await close(first);
      await svc.revert(PERSON, batchId, NOW);
      expect(await saved(line)).toMatchObject({
        linkKind: "savings",
        linkAccountId: null,
        frequency: "weekly",
        paymentDay: 14,
      });
    });

    it("refuses an account that is not theirs, closed, of the wrong type or already used", async () => {
      const theirs = await addAccount("Not mine", "Saving", STRANGER);
      const closed = await addAccount("Old saver");
      await close(closed);
      const card = await addAccount("Blue card", "Credit Card");
      const used = await addAccount("Used saver");
      await addLine({ linkKind: "savings", linkAccountId: used });
      const free = await addAccount("Free saver");

      const { changeErrors } = await stage([
        add("theirs", theirs),
        add("closed", closed),
        add("card", card),
        add("used", used),
        add("category", free, { category: "bills" }),
        add("one", free),
        add("two", free),
      ]);
      const cannot = { code: "account_not_countable", field: "linkAccountId" };
      expect(changeErrors).toEqual([
        { ref: "theirs", ...cannot },
        { ref: "closed", ...cannot },
        { ref: "card", ...cannot },
        { ref: "used", code: "locked", field: "linkAccountId" },
        { ref: "category", code: "invalid_fields" },
        { ref: "two", code: "locked", field: "linkAccountId" },
      ]);
    });

    it("refuses a link beside a change that deletes, closes or retypes its account", async () => {
      const saver = await addAccount("Easy saver");
      const other = await addAccount("Other saver");
      const third = await addAccount("Third saver");
      const { batchId, changeErrors } = await stage([
        edit("del", "account", saver),
        add("on-deleted", saver),
        edit("close", "account", other, { closed: true }),
        add("on-closed", other),
        edit("type", "account", third, { type: "Current" }),
        add("on-retyped", third),
      ]);
      expect(changeErrors).toEqual([
        { ref: "on-deleted", code: "deleted_in_set" },
        { ref: "on-closed", code: "deleted_in_set" },
        { ref: "on-retyped", code: "retyped_in_set", field: "linkAccountId" },
      ]);
      expect(await reviewed(batchId)).toHaveLength(3);
    });

    it("says at review, and refuses to save, when the account was closed or used since", async () => {
      const closed = await addAccount("Easy saver");
      const used = await addAccount("Other saver");
      const { batchId } = await stage([add("a", closed), add("b", used)]);
      await close(closed);
      await addLine({ linkKind: "savings", linkAccountId: used });

      expect((await reviewed(batchId)).map((r) => [r.status, r.code])).toEqual([
        ["conflict", "account_not_countable"],
        ["conflict", "locked"],
      ]);
      await expect(commit(batchId, ["a", "b"])).rejects.toMatchObject({ status: 409 });
      expect(await ds.getRepository(BudgetEntry).count()).toBe(1);
    });

    it("links a line to an account added in the same import, and undoes both", async () => {
      const { batchId } = await svc.stage(
        PERSON,
        {
          idempotencyKey: `budget-links-${++keys}`,
          accounts: [{ ref: "new", name: "New saver", type: "Saving" }],
          balances: [{ accountRef: "new", month: "2026-10", value: 500 }],
        },
        NOW,
      );
      expect((await stage([add("a", "ref:new")], batchId)).changeErrors).toEqual([]);
      const [row] = await reviewed(batchId);
      expect(row).toMatchObject({ status: "ready", accountRefs: ["new"] });
      expect(field(row, "linkAccountId")?.after).toBe("New saver");

      await commit(batchId, ["a"]);
      const account = await ds.getRepository(Account).findOneByOrFail({ name: "New saver" });
      expect(await ds.getRepository(BudgetEntry).findOneByOrFail({})).toMatchObject({
        linkKind: "savings",
        linkAccountId: account.id,
      });
      await svc.revert(PERSON, batchId, NOW);
      expect(await ds.getRepository(BudgetEntry).count()).toBe(0);
      expect(await ds.getRepository(Account).count()).toBe(0);
    });

    it.each([
      { linkKind: null, amount: 75 },
      { linkKind: "savings", linkAccountId: "next" },
    ])("tells only the review that $linkKind leaves an account the set retypes", async (fields) => {
      const old = await addAccount("Old saver");
      const next = await addAccount("Next saver");
      const line = await addLine({ linkKind: "savings", linkAccountId: old });
      const { batchId, changeErrors } = await stage([
        edit("type", "account", old, { type: "Current" }),
        edit("move", "budget_entry", line, {
          ...fields,
          ...("linkAccountId" in fields && { linkAccountId: next }),
        }),
      ]);
      expect(changeErrors).toEqual([]);
      expect((await reviewed(batchId)).map((r) => [r.status, r.code])).toEqual([
        ["ready", undefined],
        ["conflict", "retyped_in_set"],
      ]);
      await expect(commit(batchId, ["type", "move"])).rejects.toMatchObject({ status: 409 });
      await commit(batchId, ["move"]);
      await svc.revert(PERSON, batchId, NOW);
      expect(await saved(line)).toMatchObject({ linkKind: "savings", linkAccountId: old });
    });

    it("moves a line off an account the same set closes, and undoes both", async () => {
      const old = await addAccount("Old saver");
      const next = await addAccount("Next saver");
      const line = await addLine({ linkKind: "savings", linkAccountId: old });
      const { batchId, changeErrors } = await stage([
        edit("close", "account", old, { closed: true }),
        edit("move", "budget_entry", line, { linkKind: "savings", linkAccountId: next }),
      ]);
      expect(changeErrors).toEqual([]);
      await commit(batchId, ["close", "move"]);
      expect(await saved(line)).toMatchObject({ linkKind: "savings", linkAccountId: next });

      await svc.revert(PERSON, batchId, NOW);
      expect(await saved(line)).toMatchObject({ linkKind: "savings", linkAccountId: old });
    });
  },
);
