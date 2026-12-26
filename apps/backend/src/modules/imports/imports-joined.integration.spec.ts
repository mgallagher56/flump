import "reflect-metadata";
import { etagFor } from "@flump/api-contract";
import type { ImportMatchChoice } from "@flump/api-contract";
import { DataSource } from "typeorm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { cliDataSourceOptions } from "../../data-source.options";
import { AccountDetail } from "../../entities/account-detail.entity";
import { Account } from "../../entities/account.entity";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { allowAllPlanService } from "../../testing/billingDeps";
import { CHANGE_HANDLERS_FOR_TESTS } from "../../testing/change-handlers";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { discoverMigrations } from "../../testing/discoverMigrations";
import { ALL_AREAS_ON } from "../../testing/feature-states";
import { must } from "../../testing/must";
import { updateProfileIn } from "../profile/profile-writes";
import { ImportsService } from "./imports.service";
import type { CommitImportInput, StageChangesInput, StageImportInput } from "./imports.service";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const PERSON = ["user", "joined", String(Date.now())].join("_");
const NOW = new Date("2026-11-14T12:00:00.000Z");
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

type Changes = StageChangesInput["changes"];
type Accounts = StageImportInput["accounts"];

const saver = { ref: "saver", name: "Rainy day", type: "Saving" };
const isa = { ref: "isa", name: "Cash ISA", type: "Saving" };
const at = (accountRef: string, month: string, value: number) => ({ accountRef, month, value });
const goalOn = (accountId: string, ref = "goal") => ({
  ref,
  kind: "savings_goal",
  action: "add" as const,
  fields: { accountId, targetAmount: 9000 },
});
const line = (ref: string, name: string, amount: number, more: object = {}) => ({
  ref,
  kind: "budget_entry",
  action: "add" as const,
  fields: { name, category: "living", amount, ...more },
});
const pay = (ref: string, name: string, amount: number) =>
  line(ref, name, amount, { category: "income", isIncome: true });

const changed = { status: 409, response: { code: "import_changed" } };

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "one import of accounts, balances and changes (real Postgres)",
  { timeout: 60_000 },
  () => {
    let ds: DataSource;
    let svc: ImportsService;

    const stage = async (
      accounts: Accounts,
      balances: StageImportInput["balances"],
      changes: Changes,
      key = "accounts-part",
    ) => {
      const first = await svc.stage(PERSON, { idempotencyKey: key, accounts, balances }, NOW);
      if (changes.length === 0) {
        return first;
      }
      return svc.stageChanges(
        PERSON,
        { idempotencyKey: "changes-part", batchId: first.batchId, changes },
        NOW,
      );
    };
    const preview = (id: string, input: Parameters<ImportsService["preview"]>[2] = {}) =>
      svc.preview(PERSON, id, input, NOW);
    const commit = async (id: string, input: CommitImportInput = {}) => {
      const { version, parts, changes } = await preview(id);
      return svc.commit(
        PERSON,
        id,
        {
          version,
          parts,
          ...(changes.length > 0 && { rows: changes.map((c) => c.ref) }),
          ...input,
        },
        NOW,
      );
    };
    const choose = async (
      id: string,
      choices: Record<string, ImportMatchChoice>,
      input: CommitImportInput = {},
    ) => {
      const { matches } = await preview(id);
      return commit(id, {
        confirmDeletes: true,
        ...input,
        matches: matches.map(({ id: matchId, version }) => ({
          id: matchId,
          choice: choices[matchId] ?? "both",
          version,
        })),
      });
    };

    const addAccount = async (n: number, fields: Partial<Account>, month?: number) => {
      await ds.getRepository(Account).insert({ id: uuid(n), userId: PERSON, ...fields });
      if (month !== undefined) {
        await addMonth(n, month, Number(fields.balance));
      }
    };
    const profileSavedAt = async () => {
      const [row] = await ds.query<Array<{ updated_at: Date }>>(
        `SELECT updated_at FROM user_profiles`,
      );
      return must(row).updated_at;
    };
    const addMonth = (n: number, month: number, value: number) =>
      ds.getRepository(AccountDetail).insert({
        accountId: uuid(n),
        userId: PERSON,
        year: 2026,
        month,
        value,
        asOfDate: `2026-${String(month).padStart(2, "0")}-05`,
        source: "manual",
      });
    const addProfile = (fields: Record<string, string | number | null> = {}) => {
      const columns = Object.keys(fields);
      return ds.query(
        `INSERT INTO user_profiles (user_id, currency${columns.map((c) => `, ${c}`).join("")})
         VALUES ($1, 'GBP'${columns.map((_, i) => `, $${i + 2}`).join("")})`,
        [PERSON, ...Object.values(fields)],
      );
    };
    const addLine = (name: string, category: string, amount: number, linkKind: string | null) =>
      ds.query(
        `INSERT INTO budget_entries (user_id, name, category, amount, is_income, link_kind)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [PERSON, name, category, amount, category === "income", linkKind],
      );

    const accounts = async () =>
      (await ds.getRepository(Account).find({ order: { name: "ASC" } })).map((a) => [
        a.name,
        Number(a.balance),
      ]);
    const budget = async () =>
      (
        await ds.query<Array<{ name: string; amount: string }>>(
          `SELECT name, amount FROM budget_entries ORDER BY name`,
        )
      ).map((row) => [row.name, Number(row.amount)]);
    const pays = async () =>
      ds.query<Array<{ kind: string }>>(
        `SELECT start_month, kind, amount FROM pay_history ORDER BY amount`,
      );
    const everything = async () => {
      const tables = ["accounts", "account_details", "account_goals", "budget_entries"];
      const rows = await Promise.all(
        tables.map((table) =>
          ds.query<Array<{ row: object }>>(
            `SELECT to_jsonb(t) - 'updated_at' - 'recorded_at' - 'created_at' AS row FROM "${table}" t ORDER BY id`,
          ),
        ),
      );
      const [profile] = await ds.query<Array<{ row: unknown }>>(
        `SELECT to_jsonb(p) - 'updated_at' - 'onboarding_completed_at' - 'onboarding_completed' AS row FROM user_profiles p`,
      );
      return { rows, profile };
    };

    beforeAll(async () => {
      assertSafeTestDatabase(must(TEST_DATABASE_URL, "TEST_DATABASE_URL"), process.env);
      ds = new DataSource({
        ...cliDataSourceOptions({ NODE_ENV: "test", DATABASE_URL: TEST_DATABASE_URL }),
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

    beforeEach(async () => {
      for (const table of [
        "account_goals",
        "budget_entries",
        "account_details",
        "accounts",
        "import_batches",
        "retirement_plans",
        "user_profiles",
      ]) {
        await ds.query(`DELETE FROM "${table}"`);
      }
    });

    afterAll(async () => {
      if (ds?.isInitialized) {
        await ds.destroy();
      }
    });

    it("counts a new account as already had only when its own months do not say when it began", async () => {
      const { batchId } = await stage(
        [saver, isa],
        [at("saver", "2026-10", 500), at("isa", "2026-09", 100), at("isa", "2026-10", 200)],
        [],
      );
      await commit(batchId);
      expect(
        await ds.query(`SELECT "name", "held_before" FROM "accounts" ORDER BY "name"`),
      ).toMatchObject([{ held_before: false }, { held_before: true }]);
    });

    describe("adding complete accounts", () => {
      const home = {
        ref: "home",
        name: "Our home",
        type: "Property",
        details: { accountSubtype: "home", ownership: "joint", sharePercent: 60 },
      } as const;
      const periods = [
        { startDate: "2026-01-01", endDate: "2026-06-30", ratePct: 5.1 },
        { startDate: "2024-01-01", endDate: "2025-12-31", ratePct: 2.5 },
      ];
      const loan = {
        ref: "loan",
        name: "Our mortgage",
        type: "Mortgage",
        details: { propertyRef: "home", ratePeriods: periods, heldBefore: false },
      } as const;

      it("saves every detail and the property a mortgage is on, and undoes them together", async () => {
        const { batchId } = await stage(
          [
            loan,
            home,
            {
              ref: "sam",
              name: "For Sam",
              type: "Saving",
              details: { accountSubtype: "junior_isa" },
            },
            {
              ref: "uni",
              name: "Uni",
              type: "Student Loan",
              details: { studentLoanPlan: "PLAN_2" },
            },
          ],
          [at("home", "2026-10", 300_000), at("loan", "2026-10", 200_000)],
          [],
        );
        await commit(batchId);
        const saved = new Map(
          (await ds.getRepository(Account).find()).map((row) => [row.name, row]),
        );
        const property = must(saved.get("Our home"));
        expect(property).toMatchObject({
          accountSubtype: "home",
          ownership: "joint",
          sharePercent: 60,
          linkedAccountId: null,
        });
        expect(saved.get("Our mortgage")).toMatchObject({
          linkedAccountId: property.id,
          heldBefore: false,
          // Earliest first, as the form stores them.
          ratePeriods: [periods[1], periods[0]],
        });
        expect(saved.get("For Sam")).toMatchObject({
          accountSubtype: "junior_isa",
          childMoney: true,
        });
        expect(saved.get("Uni")).toMatchObject({ studentLoanPlan: "PLAN_2" });

        await svc.revert(PERSON, batchId, NOW);
        expect(await accounts()).toEqual([]);
      });

      it("undoes a balance over one from an import cleared away since", async () => {
        await addAccount(1, { name: "Saver", type: "Saving", balance: 0 });
        const first = await stage([saver], [at("saver", "2026-10", 100)], []);
        await commit(first.batchId, { accountMap: { saver: uuid(1) } });
        const second = await stage([saver], [at("saver", "2026-10", 250)], [], "second-part");
        await commit(second.batchId, { accountMap: { saver: uuid(1) } });
        await ds.query(`DELETE FROM import_batches WHERE id = $1`, [first.batchId]);
        await svc.revert(PERSON, second.batchId, NOW);
        expect(
          await ds.query(`SELECT value::float, import_batch_id AS batch FROM account_details`),
        ).toEqual([{ value: 100, batch: null }]);
      });

      it("gives the profile a new student loan's plan, and undo takes it back", async () => {
        await addProfile();
        const plans = async () => {
          const [row]: Array<{ plans: string | null }> = await ds.query(
            `SELECT student_loan_plans AS plans FROM user_profiles WHERE user_id = $1`,
            [PERSON],
          );
          return row?.plans;
        };
        const uni = {
          ref: "uni",
          name: "Uni",
          type: "Student Loan" as const,
          details: { studentLoanPlan: "PLAN_2" as const },
        };
        const { batchId } = await stage([uni], [], []);
        await commit(batchId);
        expect(await plans()).toBe("PLAN_2");
        await svc.revert(PERSON, batchId, NOW);
        expect(await plans()).toBeNull();

        const first = await stage([uni], [], [], "first-loan");
        await commit(first.batchId);
        const second = await stage([{ ...uni, name: "Second degree" }], [], [], "second-loan");
        await commit(second.batchId);
        await svc.revert(PERSON, first.batchId, NOW);
        // The second loan is still on it.
        expect(await plans()).toBe("PLAN_2");
      });

      it("refuses to put a mortgage on a saved property the set closes", async () => {
        await addAccount(1, { name: "Home", type: "Property", balance: 300_000 });
        const [flat] = await ds.getRepository(Account).find();
        const { batchId } = await stage(
          [home, loan],
          [],
          [
            {
              ref: "shut",
              kind: "account",
              action: "edit",
              targetId: uuid(1),
              version: etagFor(must(flat).updatedAt),
              fields: { closed: true },
            },
          ],
        );
        await expect(
          commit(batchId, { accountMap: { home: uuid(1), loan: null } }),
        ).rejects.toMatchObject({
          response: { conflicts: [{ ref: "shut", code: "deleted_in_set" }] },
        });
      });

      it("links a mortgage to the saved property its ref is matched to", async () => {
        await addAccount(1, { name: "Home", type: "Property", balance: 300_000 });
        const { batchId } = await stage([home, loan], [at("loan", "2026-10", 200_000)], []);
        await commit(batchId, { accountMap: { home: uuid(1), loan: null } });
        const mortgage = await ds.getRepository(Account).findOneBy({ name: "Our mortgage" });
        expect(mortgage?.linkedAccountId).toBe(uuid(1));
      });

      it("puts a saved mortgage on a property the same import adds", async () => {
        await addAccount(2, { name: "Loan", type: "Mortgage", balance: -200_000 });
        const [row] = await ds.getRepository(Account).find();
        const { batchId, changeErrors } = await stage(
          [home],
          [at("home", "2026-10", 300_000)],
          [
            {
              ref: "link",
              kind: "account",
              action: "edit",
              targetId: uuid(2),
              version: etagFor(must(row).updatedAt),
              fields: { linkedAccountId: "ref:home" },
            },
          ],
        );
        expect(changeErrors).toEqual([]);
        const { changes } = await preview(batchId);
        expect(changes[0]).toMatchObject({
          status: "ready",
          accountRefs: ["home"],
          fields: [{ name: "linkedAccountId", before: null, after: "Our home" }],
        });
        await commit(batchId);
        const saved = await ds.getRepository(Account).find();
        const property = must(saved.find((a) => a.type === "Property"));
        expect(saved.find((a) => a.id === uuid(2))?.linkedAccountId).toBe(property.id);
        await svc.revert(PERSON, batchId, NOW);
        const left = await ds.getRepository(Account).find();
        expect(left.map((a) => [a.id, a.linkedAccountId])).toEqual([[uuid(2), null]]);
      });

      it("saves a mortgage unlinked when its property is left out", async () => {
        const { batchId } = await stage([home, loan], [], []);
        await commit(batchId, { leaveOutAccounts: ["home"] });
        const rows = await ds.getRepository(Account).find();
        expect(rows.map((row) => [row.name, row.linkedAccountId])).toEqual([
          ["Our mortgage", null],
        ]);
      });

      const refusals: Array<[string, Accounts, RegExp]> = [
        [
          "a property ref that names no property",
          [{ ...loan, details: { propertyRef: "saver" } }, saver],
          /propertyRef of loan must be the ref of a Property account/,
        ],
        [
          "a property ref on a saver",
          [home, { ...saver, details: { propertyRef: "home" } }],
          /propertyRef applies to Mortgage accounts only/,
        ],
        [
          "a kind of another type",
          [{ ...saver, details: { accountSubtype: "home" } }],
          /accountSubtype home does not apply to a Saving account/,
        ],
        [
          "a joint ISA",
          [{ ...isa, details: { accountSubtype: "cash_isa", ownership: "joint" } }],
          /cannot be held jointly/,
        ],
        [
          "a share with no joint ownership",
          [{ ...saver, details: { sharePercent: 40 } }],
          /sharePercent needs ownership joint/,
        ],
        [
          "a plan on another debt",
          [{ ref: "l", name: "Car", type: "Loan", details: { studentLoanPlan: "PLAN_1" } }],
          /studentLoanPlan applies to Student Loan accounts only/,
        ],
        [
          "a rate out of range",
          [{ ...saver, details: { interestRate: 101 } }],
          /account details: interestRate/,
        ],
      ];
      it.each(refusals)("refuses %s before anything is staged", async (_what, refused, message) => {
        await expect(stage(refused, [], [])).rejects.toThrow(message);
        expect(await svc.list(PERSON, NOW)).toEqual([]);
      });
    });

    describe("saving both parts", () => {
      it("saves accounts, balances and changes together, and undoes them together", async () => {
        await addProfile();
        await addAccount(1, { name: "Old saver", type: "Saving", balance: 70 }, 10);
        const before = await everything();
        const { batchId, parts } = await stage(
          [saver],
          [at("saver", "2026-09", 400), at("saver", "2026-10", 500)],
          [line("food", "Groceries", 320), goalOn("ref:saver")],
        );
        expect(parts).toEqual(["accounts", "changes"]);

        const shown = await preview(batchId);
        expect(shown.changes.map((c) => [c.ref, c.status, c.accountRefs])).toEqual([
          ["food", "ready", []],
          ["goal", "ready", ["saver"]],
        ]);
        expect(await everything()).toEqual(before);

        const saved = await commit(batchId);
        expect(saved.counts).toMatchObject({
          accounts: 1,
          new: 2,
          changes: { saved: 2, skipped: 0 },
        });
        expect(await accounts()).toEqual([
          ["Old saver", 70],
          ["Rainy day", 500],
        ]);
        expect(await budget()).toEqual([["Groceries", 320]]);
        const goals = await ds.query<Array<{ name: string }>>(
          `SELECT a.name FROM account_goals g JOIN accounts a ON a.id = g.account_id`,
        );
        expect(goals).toEqual([{ name: "Rainy day" }]);

        await svc.revert(PERSON, batchId, NOW);
        expect(await everything()).toEqual(before);
      });

      it("refuses a save from an app that showed one part only", async () => {
        const { batchId } = await stage([saver], [], [line("food", "Groceries", 320)]);
        const { version } = await preview(batchId);
        for (const input of [
          { version },
          { version, rows: ["food"] },
          { version, parts: ["accounts" as const] },
        ]) {
          await expect(svc.commit(PERSON, batchId, input, NOW)).rejects.toMatchObject(changed);
        }
        expect(await accounts()).toEqual([]);
        expect(await budget()).toEqual([]);
      });

      it("writes no account and no balance when a change can no longer be saved", async () => {
        await addAccount(1, { name: "Cash ISA", type: "Saving", balance: 100 }, 10);
        await addLine("Gym", "living", 30, null);
        const [gym] = await ds.query<Array<{ id: string }>>(`SELECT id FROM budget_entries`);
        const { batchId } = await stage(
          [saver, isa],
          [at("saver", "2026-10", 500), at("isa", "2026-09", 90)],
          [{ ref: "gym", kind: "budget_entry", action: "delete", targetId: must(gym).id }],
        );
        await ds.query(
          `UPDATE budget_entries SET amount = 35, updated_at = clock_timestamp() + interval '5 ms'`,
        );
        const before = await everything();
        await expect(
          commit(batchId, { accountMap: { isa: uuid(1) }, confirmDeletes: true }),
        ).rejects.toMatchObject({
          response: { code: "import_conflict", conflicts: [{ ref: "gym", code: "stale_target" }] },
        });
        expect(await everything()).toEqual(before);
      });

      it("refuses a goal whose account the person left out", async () => {
        const { batchId } = await stage([saver, isa], [], [goalOn("ref:saver")]);
        await expect(commit(batchId, { leaveOutAccounts: ["saver"] })).rejects.toMatchObject({
          response: {
            code: "import_conflict",
            conflicts: [{ ref: "goal", code: "requires_change" }],
          },
        });
        expect(await accounts()).toEqual([]);
        await commit(batchId, { leaveOutAccounts: ["saver"], rows: [] });
        expect(await accounts()).toEqual([["Cash ISA", 0]]);
      });

      it("puts the goal on the account the person matched the new one to", async () => {
        await addAccount(1, { name: "My savings", type: "Saving", balance: 100 }, 10);
        const { batchId } = await stage(
          [saver],
          [at("saver", "2026-09", 90)],
          [goalOn("ref:saver")],
        );
        await commit(batchId, { accountMap: { saver: uuid(1) } });
        const goals = await ds.query<Array<{ account_id: string }>>(
          `SELECT account_id FROM account_goals`,
        );
        expect(goals).toEqual([{ account_id: uuid(1) }]);
        expect(await accounts()).toEqual([["My savings", 100]]);
      });

      it("saves a month's balance and an edit of the same account", async () => {
        await addAccount(1, { name: "Cash ISA", type: "Saving", balance: 100 }, 9);
        const account = await ds.getRepository(Account).findOneByOrFail({ id: uuid(1) });
        const { batchId } = await stage(
          [isa],
          [at("isa", "2026-11", 150)],
          [
            {
              ref: "rate",
              kind: "account",
              action: "edit",
              targetId: account.id,
              fields: { interestRate: 4.1 },
            },
          ],
        );
        await commit(batchId, { accountMap: { isa: uuid(1) } });
        const after = await ds.getRepository(Account).findOneByOrFail({ id: uuid(1) });
        expect([Number(after.balance), Number(after.interestRate)]).toEqual([150, 4.1]);
        await svc.revert(PERSON, batchId, NOW);
        const undone = await ds.getRepository(Account).findOneByOrFail({ id: uuid(1) });
        expect([Number(undone.balance), undone.interestRate]).toEqual([100, null]);
      });
    });

    const setUpCash = () =>
      addAccount(1, { name: "Cash and emergency savings", type: "Saving", balance: 900 }, 11);
    const savings = () =>
      stage([saver, isa], [at("saver", "2026-10", 300), at("isa", "2026-10", 650)], []);

    describe("figures set-up already saved", () => {
      it("offers one set-up total against every account the file splits it into", async () => {
        await setUpCash();
        const { batchId } = await savings();
        const shown = await preview(batchId);
        expect(shown.matches).toEqual([
          {
            id: "cash",
            area: "accounts",
            name: "Cash and emergency savings",
            value: 900,
            rows: [
              { part: "accounts", ref: "saver", name: "Rainy day", value: 300 },
              { part: "accounts", ref: "isa", name: "Cash ISA", value: 650 },
            ],
            choices: ["file", "saved", "both"],
            suggested: "file",
            deletes: "account",
            choice: "both",
            version: expect.any(String),
          },
        ]);
        expect(shown.netWorth).toEqual({ now: 900, after: 1850 });
        const worth = async (cash: ImportMatchChoice) =>
          (await preview(batchId, { matches: { cash } })).netWorth?.after;
        expect(await worth("file")).toBe(950);
        expect(await worth("saved")).toBe(900);
        expect(await worth("both")).toBe(1850);
        const other = await preview(batchId, { matches: { pension: "file", cash: "saved" } });
        expect(other.matches.map((match) => [match.id, match.choice])).toEqual([["cash", "saved"]]);
      });

      it.each([
        [
          "file",
          [
            ["Cash ISA", 650],
            ["Rainy day", 300],
          ],
        ],
        ["saved", [["Cash and emergency savings", 900]]],
        [
          "both",
          [
            ["Cash ISA", 650],
            ["Cash and emergency savings", 900],
            ["Rainy day", 300],
          ],
        ],
      ] as const)("saves the choice %s, and undoes it", async (cash, expected) => {
        await setUpCash();
        const before = await everything();
        const { batchId } = await savings();
        await choose(batchId, { cash });
        const saved = await accounts();
        expect(saved).toHaveLength(expected.length);
        expect(saved).toEqual(expect.arrayContaining(expected.map((row) => [...row])));
        await svc.revert(PERSON, batchId, NOW);
        expect(await everything()).toEqual(before);
      });

      it("will not replace a total that holds a second month", async () => {
        await setUpCash();
        await addMonth(1, 10, 880);
        const { batchId } = await savings();
        const [match] = (await preview(batchId)).matches;
        expect(match).toMatchObject({ choices: ["saved", "both"], suggested: "saved" });
        await expect(choose(batchId, { cash: "file" })).rejects.toMatchObject(changed);
        expect(await accounts()).toEqual([["Cash and emergency savings", 900]]);
      });

      it.each([
        [
          "a savings goal",
          `INSERT INTO account_goals (account_id, user_id, target_amount) VALUES ('${uuid(1)}', '${PERSON}', 5000)`,
        ],
        ["the tax pot", `UPDATE user_profiles SET tax_pot_account_id = '${uuid(1)}'`],
        [
          "a breathing room choice",
          `UPDATE user_profiles SET breathing_room_excluded_account_ids = ARRAY['${uuid(1)}']`,
        ],
        [
          "a budget line",
          `INSERT INTO budget_entries (user_id, name, category, amount, is_income, link_kind, link_account_id)
           VALUES ('${PERSON}', 'Into savings', 'savings', 50, false, 'savings', '${uuid(1)}')`,
        ],
        [
          "a household share",
          `WITH home AS (INSERT INTO households DEFAULT VALUES RETURNING id)
           INSERT INTO household_shared_accounts (household_id, account_id, user_id)
           SELECT id, '${uuid(1)}', '${PERSON}' FROM home`,
        ],
        [
          "a bank transaction",
          `INSERT INTO transactions (account_id, user_id, amount, description, category)
           VALUES ('${uuid(1)}', '${PERSON}', 5, 'Interest', 'income')`,
        ],
        [
          "a tax record",
          `INSERT INTO tax_records (user_id, type, source, category, name, amount, date, account_id)
           VALUES ('${PERSON}', 'income', 'savings', 'interest', 'Interest', 5, '2026-05-01', '${uuid(1)}')`,
        ],
        [
          "the retirement plan",
          `INSERT INTO retirement_plans (user_id, excluded_account_ids)
           VALUES ('${PERSON}', '["${uuid(1)}"]')`,
        ],
        [
          "another account",
          `INSERT INTO accounts (id, user_id, name, type, balance, linked_account_id)
           VALUES ('${uuid(2)}', '${PERSON}', 'Pot', 'Current', 1, '${uuid(1)}')`,
        ],
      ])("will not replace a total named by %s", async (_what, sql) => {
        await addProfile();
        await setUpCash();
        const { batchId } = await savings();
        const [free] = (await preview(batchId)).matches;
        expect(free?.suggested).toBe("file");
        await ds.query(sql);
        const [match] = (await preview(batchId)).matches;
        expect(match).toMatchObject({ choices: ["saved", "both"], suggested: "saved" });
        expect(match?.version).not.toBe(free?.version);
      });

      it("leaves alone a record the same import edits, and keeps one a goal in it names", async () => {
        await addProfile();
        await setUpCash();
        await addLine("Monthly Take-Home Income", "income", 2400, null);
        const [income] = await ds.query<Array<{ id: string; updated_at: Date }>>(
          `SELECT id, updated_at FROM budget_entries`,
        );
        const { batchId } = await stage(
          [saver],
          [at("saver", "2026-10", 300)],
          [
            {
              ref: "raise",
              kind: "budget_entry",
              action: "edit",
              targetId: must(income).id,
              version: etagFor(must(income).updated_at),
              fields: { amount: 2500 },
            },
            pay("extra", "Overtime pay", 100),
            {
              ref: "goal",
              kind: "savings_goal",
              action: "add",
              fields: { accountId: uuid(1), targetAmount: 5000 },
            },
          ],
        );
        const { matches } = await preview(batchId);
        expect(matches.map((m) => [m.id, m.choices])).toEqual([["cash", ["saved", "both"]]]);
        await choose(batchId, { cash: "saved" });
        expect(await budget()).toEqual([
          ["Monthly Take-Home Income", 2500],
          ["Overtime pay", 100],
        ]);
      });

      it("matches no account the file gives no balance for", async () => {
        await setUpCash();
        const { batchId } = await stage([saver], [], []);
        expect((await preview(batchId)).matches).toEqual([]);
      });

      it("gives no net worth when a file account goes to one already saved", async () => {
        await setUpCash();
        await addAccount(2, { name: "Old ISA", type: "Saving", balance: 40 }, 11);
        const { batchId } = await savings();
        const accountMap = { isa: uuid(2) };
        expect((await preview(batchId, { accountMap })).netWorth).toBeNull();
        expect((await preview(batchId)).netWorth).not.toBeNull();
      });

      it("can be undone for 30 days, and says it holds changes", async () => {
        await setUpCash();
        const { batchId } = await savings();
        const saved = await choose(batchId, { cash: "file" });
        expect(saved.parts).toEqual(["accounts", "changes"]);
      });

      it("refuses a choice made on a total that has changed since", async () => {
        await setUpCash();
        const { batchId } = await savings();
        const { matches } = await preview(batchId);
        await ds.query(
          `UPDATE accounts SET balance = 950, updated_at = clock_timestamp() + interval '5 ms'`,
        );
        await expect(
          commit(batchId, {
            matches: [{ id: "cash", choice: "file", version: must(matches[0]).version }],
          }),
        ).rejects.toMatchObject(changed);
        expect(await accounts()).toEqual([["Cash and emergency savings", 950]]);
      });

      it("refuses a mortgage choice once an earlier month is typed in", async () => {
        await addAccount(
          1,
          { name: "Residential Mortgage", type: "Mortgage", balance: -200_000 },
          11,
        );
        const { batchId } = await stage(
          [{ ref: "home", name: "Bank mortgage", type: "Mortgage" }],
          [at("home", "2026-10", 199_000)],
          [],
        );
        const { matches } = await preview(batchId);
        expect(matches[0]?.suggested).toBe("file");
        await addMonth(1, 10, -200_500);
        await expect(
          commit(batchId, {
            matches: [{ id: "mortgage", choice: "file", version: must(matches[0]).version }],
          }),
        ).rejects.toMatchObject(changed);
        expect((await preview(batchId)).matches[0]?.choices).toEqual(["saved", "both"]);
      });

      it("keeps the total when the person leaves out every row that would replace it", async () => {
        await setUpCash();
        const { batchId } = await savings();
        await choose(batchId, { cash: "file" }, { leaveOutAccounts: ["saver", "isa"] });
        expect(await accounts()).toEqual([["Cash and emergency savings", 900]]);
      });

      it("fills in the set-up mortgage in place, with the file's months and details", async () => {
        await addAccount(
          1,
          { name: "Residential Mortgage", type: "Mortgage", balance: -200_000 },
          11,
        );
        const before = await everything();
        const { batchId } = await stage(
          [
            { ref: "let", name: "Flat to let", type: "Mortgage" },
            {
              ref: "home",
              name: "Bank mortgage",
              type: "Mortgage",
              details: { interestRate: 4.2, termMonths: 300 },
            },
          ],
          [
            at("let", "2026-10", 90_000),
            at("home", "2026-09", 199_500),
            at("home", "2026-10", 199_000),
          ],
          [],
        );
        const [match] = (await preview(batchId)).matches;
        expect(match).toMatchObject({ rows: [{ ref: "home" }], deletes: "balance" });
        await expect(
          choose(batchId, { mortgage: "file" }, { confirmDeletes: undefined }),
        ).rejects.toMatchObject({ response: { code: "delete_confirmation_required" } });
        await choose(batchId, { mortgage: "file" });
        expect(await accounts()).toEqual([
          ["Flat to let", -90_000],
          ["Residential Mortgage", -199_000],
        ]);
        const home = await ds.getRepository(Account).findOneByOrFail({ id: uuid(1) });
        expect([Number(home.interestRate), home.termMonths]).toEqual([4.2, 300]);
        await svc.revert(PERSON, batchId, NOW);
        expect(await everything()).toEqual(before);
      });

      it("needs no delete confirmation when the file reaches the month set-up saved", async () => {
        await addAccount(
          1,
          { name: "Residential Mortgage", type: "Mortgage", balance: -200_000 },
          10,
        );
        const { batchId } = await stage(
          [{ ref: "home", name: "Bank mortgage", type: "Mortgage" }],
          [at("home", "2026-10", 199_000)],
          [],
        );
        expect((await preview(batchId)).matches[0]?.deletes).toBeNull();
        await choose(batchId, { mortgage: "file" }, { confirmDeletes: undefined });
        expect(await accounts()).toEqual([["Residential Mortgage", -199_000]]);
      });

      it("puts back no figure the save had cleared once the profile has changed", async () => {
        await addProfile({ housing_status: "renting", monthly_housing_cost: 900 });
        const { batchId } = await stage(
          [],
          [],
          [
            {
              ref: "me",
              kind: "profile_finance",
              action: "edit",
              version: etagFor(await profileSavedAt()),
              fields: { monthlyHousingCost: null },
            },
          ],
        );
        await commit(batchId);
        await ds.query(
          `UPDATE user_profiles SET housing_status = 'own_outright',
             updated_at = now() + interval '1 second'`,
        );
        await svc.revert(PERSON, batchId, NOW);
        const [profile] = await ds.query<Array<object>>(
          `SELECT housing_status, monthly_housing_cost FROM user_profiles`,
        );
        expect(profile).toEqual({ housing_status: "own_outright", monthly_housing_cost: null });
      });

      it("will not replace a budget line the retirement plan treats in its own way", async () => {
        await addLine("General living and outgoings", "living", 700, null);
        const { batchId } = await stage([], [], [line("food", "Food", 300)]);
        const plan = (status: string) =>
          ds.query(
            `INSERT INTO retirement_plans (user_id, target)
             SELECT '${PERSON}', jsonb_build_object('kind', 'budget', 'lineSettings',
               jsonb_build_array(jsonb_build_object('budgetEntryId', b.id, 'status', '${status}')))
             FROM budget_entries b`,
          );
        await plan("continues");
        expect((await preview(batchId)).matches[0]?.suggested).toBe("file");
        await ds.query(`DELETE FROM retirement_plans`);
        await plan("stops");
        expect((await preview(batchId)).matches[0]?.choices).toEqual(["saved", "both"]);
      });

      it("takes no figure from a pay line that follows the profile", async () => {
        await addProfile();
        await addLine("Monthly Take-Home Income", "income", 2400, null);
        const linked = { category: "income", isIncome: true, linkKind: "take_home" };
        const { batchId } = await stage([], [], [line("pay", "Salary", 0, linked)]);
        expect((await preview(batchId)).matches).toEqual([]);
      });

      it("does not suggest that a lone income of another name is the person's pay", async () => {
        await addLine("Monthly Take-Home Income", "income", 2400, null);
        const { batchId } = await stage([], [], [pay("cb", "Child Benefit", 110)]);
        expect((await preview(batchId)).matches[0]).toMatchObject({
          id: "take_home",
          choices: ["file", "saved", "both"],
          suggested: "saved",
        });
      });

      it("deletes a set-up record only once the person has confirmed the delete", async () => {
        await setUpCash();
        const { batchId } = await savings();
        await expect(
          choose(batchId, { cash: "file" }, { confirmDeletes: undefined }),
        ).rejects.toMatchObject({ response: { code: "delete_confirmation_required" } });
        expect(await accounts()).toEqual([["Cash and emergency savings", 900]]);
        await choose(batchId, { cash: "both" }, { confirmDeletes: undefined });
      });

      it("refuses a save that leaves out a match found since", async () => {
        const { batchId } = await savings();
        await setUpCash();
        await expect(commit(batchId, { matches: [] })).rejects.toMatchObject(changed);
        expect(await accounts()).toEqual([["Cash and emergency savings", 900]]);
      });

      it("looks again once the accounts are locked", async () => {
        await setUpCash();
        const { batchId } = await savings();
        const other = ds.createQueryRunner();
        await other.startTransaction();
        await other.query(
          `INSERT INTO account_goals (account_id, user_id, target_amount) VALUES ('${uuid(1)}', '${PERSON}', 5000)`,
        );
        const saving = choose(batchId, { cash: "file" }).catch((error: unknown) => error);
        await vi.waitFor(async () => {
          const waiting = await ds.query<Array<object>>(
            `SELECT 1 FROM pg_stat_activity
             WHERE datname = current_database() AND wait_event_type = 'Lock'`,
          );
          expect(waiting).toHaveLength(1);
        });
        await other.commitTransaction();
        await other.release();
        expect(await saving).toMatchObject(changed);
        expect(await accounts()).toEqual([["Cash and emergency savings", 900]]);
      });

      it("counts changes it refused even when it refused every one", async () => {
        const { batchId } = await stage(
          [saver],
          [at("saver", "2026-10", 300)],
          [
            {
              ref: "gone",
              kind: "budget_entry",
              action: "delete",
              targetId: uuid(9),
              version: etagFor(NOW),
            },
          ],
        );
        const shown = await preview(batchId);
        expect([shown.parts, shown.totals.errors]).toEqual([["accounts"], 1]);
      });

      it("will not replace a budget line shared with a household", async () => {
        await addLine("General living and outgoings", "living", 700, null);
        const { batchId } = await stage([], [], [line("food", "Food", 300)]);
        expect((await preview(batchId)).matches[0]?.suggested).toBe("file");
        await ds.query(
          `WITH home AS (INSERT INTO households DEFAULT VALUES RETURNING id)
           INSERT INTO household_shared_budget_entries (household_id, budget_entry_id, user_id)
           SELECT home.id, b.id, '${PERSON}' FROM home, budget_entries b`,
        );
        const [match] = (await preview(batchId)).matches;
        expect(match).toMatchObject({ id: "living", choices: ["saved", "both"] });
        await expect(choose(batchId, { living: "file" })).rejects.toMatchObject(changed);
      });

      it("replaces the set-up budget lines and the profile figures that copy them", async () => {
        await addProfile({
          monthly_take_home: 2400,
          housing_status: "renting",
          monthly_housing_cost: 900,
          monthly_other_outgoings: 700,
        });
        await addLine("Monthly Take-Home Income", "income", 2400, null);
        await addLine("Rent Payment", "housing", 900, "housing");
        await addLine("General living and outgoings", "living", 700, null);
        const before = await everything();
        const { batchId } = await stage(
          [saver],
          [],
          [
            pay("pay", "Salary", 2500),
            line("rent", "Rent", 950, { category: "housing" }),
            line("food", "Groceries", 320),
            // £520 a year is £43.33 a month: 520 / 12.
            line("car", "Car insurance", 520, { frequency: "annual" }),
          ],
        );
        const { matches } = await preview(batchId);
        expect(matches.map((m) => [m.id, m.value, m.rows.map((r) => [r.ref, r.value])])).toEqual([
          ["take_home", 2400, [["pay", 2500]]],
          ["housing", 900, [["rent", 950]]],
          [
            "living",
            700,
            [
              ["food", 320],
              ["car", 43.33],
            ],
          ],
        ]);
        const { counts } = await choose(batchId, {
          take_home: "file",
          housing: "file",
          living: "file",
        });
        expect(counts.changes).toMatchObject({ saved: 4, skipped: 0 });
        expect((await budget()).map(([name]) => name)).toEqual([
          "Car insurance",
          "Groceries",
          "Rent Payment",
          "Salary",
        ]);
        const [profile] = await ds.query<Array<Record<string, string>>>(
          `SELECT monthly_take_home, monthly_housing_cost, monthly_other_outgoings
           FROM user_profiles`,
        );
        expect(Object.values(must(profile)).map(Number)).toEqual([2500, 950, 363.33]);
        await svc.revert(PERSON, batchId, NOW);
        expect(await everything()).toEqual(before);
      });

      it("undoes the profile figures it wrote though the profile has changed since", async () => {
        await addProfile({
          housing_status: "renting",
          monthly_housing_cost: 900,
          monthly_other_outgoings: 700,
        });
        await addLine("Rent Payment", "housing", 900, "housing");
        await addLine("General living and outgoings", "living", 700, null);
        const { batchId } = await stage(
          [],
          [],
          [line("rent", "Rent", 950, { category: "housing" }), line("food", "Food", 320)],
        );
        await choose(batchId, { housing: "file", living: "file" });
        await ds.query(
          `UPDATE user_profiles SET pension_percent = 7, monthly_other_outgoings = 333,
             updated_at = now() + interval '1 second'`,
        );
        await svc.revert(PERSON, batchId, NOW);
        const [profile] = await ds.query<Array<Record<string, string>>>(
          `SELECT monthly_housing_cost, monthly_other_outgoings, pension_percent
           FROM user_profiles`,
        );
        expect(Object.values(must(profile)).map(Number)).toEqual([900, 333, 7]);
      });

      it.each([false, true])(
        "puts the pay history back too (profile changed: %s)",
        async (moved) => {
          await addProfile({ monthly_take_home: 2400 });
          await addLine("Monthly Take-Home Income", "income", 2400, null);
          const { batchId } = await stage([], [], [pay("pay", "Salary", 2500)]);
          await choose(batchId, { take_home: "file" });
          expect(await pays()).toHaveLength(1);
          if (moved) {
            await ds.query(
              `UPDATE user_profiles SET pension_percent = 7, updated_at = now() + interval '1 second'`,
            );
          }
          await svc.revert(PERSON, batchId, NOW);
          expect(await pays()).toEqual([]);
        },
      );

      it("keeps the pay history of a salary saved since", async () => {
        await addProfile({ monthly_take_home: 2400 });
        await addLine("Monthly Take-Home Income", "income", 2400, null);
        const { batchId } = await stage([], [], [pay("pay", "Salary", 2500)]);
        await choose(batchId, { take_home: "file" });
        await ds.transaction((em) =>
          updateProfileIn(em, PERSON, { annualSalary: 40_000, monthlyTakeHome: 2500 }),
        );
        const saved = await pays();
        expect(saved.map((row) => row.kind)).toContain("salary");
        await ds.query(`UPDATE user_profiles SET updated_at = now() + interval '1 second'`);
        await svc.revert(PERSON, batchId, NOW);
        expect(await pays()).toEqual(saved);
      });

      it("leaves the housing figure to an edit of it in the same import", async () => {
        await addProfile({ housing_status: "renting", monthly_housing_cost: 900 });
        await addLine("Rent Payment", "housing", 900, "housing");
        const { batchId } = await stage(
          [],
          [],
          [
            line("rent", "Rent", 950, { category: "housing" }),
            {
              ref: "me",
              kind: "profile_finance",
              action: "edit",
              version: etagFor(await profileSavedAt()),
              fields: { monthlyHousingCost: 1200 },
            },
          ],
        );
        expect((await preview(batchId)).matches[0]?.choices).toEqual(["saved", "both"]);
      });
    });
  },
);
