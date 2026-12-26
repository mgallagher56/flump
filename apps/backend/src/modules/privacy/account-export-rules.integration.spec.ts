import { createHash, randomUUID } from "node:crypto";
import "reflect-metadata";
import { AccountExportDocument } from "@flump/api-contract";
import { encryptReceiptBytes, encryptReceiptData } from "@flump/banking/server";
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
import { Account } from "../../entities/account.entity";
import { BudgetEntry } from "../../entities/budget-entry.entity";
import { ImportBatch } from "../../entities/import-batch.entity";
import { TaxRecord } from "../../entities/tax-record.entity";
import { FLUMP_USER_DATA } from "../../product/flump-user-data";
import { InMemoryReceiptObjectStore, newReceiptKey } from "../../receipts/receipt-object-store";
import { writeName } from "../../security/name-cipher";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { at, must } from "../../testing/must";
import { AccountExportService } from "./account-export.service";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const PERSON = ["user", "export", String(Date.now())].join("_");
const OTHER = `${PERSON}_other`;
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const HOUSEHOLD = uuid(1);
const GENERAL_NOTES = 5;

const JOINED = "Household: you joined a household on 2026-11-02.";
const NOT_SHARING = [
  JOINED,
  "Household retirement: you do not share your retirement estimate with your household.",
  "Household Child Benefit charge: you do not let your household compare your income.",
  "Household budget: you do not share the housing line Budget adds from your saved rent or mortgage.",
];

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "account export contents (real Postgres)",
  () => {
    let ds: DataSource;
    let receipts: InMemoryReceiptObjectStore;
    let exporter: AccountExportService;

    const exported = async () => {
      const chunks: Array<string> = [];
      await exporter.writeExport(PERSON, async (chunk) => {
        chunks.push(chunk);
      });
      return AccountExportDocument.parse(JSON.parse(chunks.join("")));
    };

    const spreadsheet = async () => {
      const chunks: Array<string> = [];
      await exporter.writeCsvExport(PERSON, async (chunk) => {
        chunks.push(chunk);
      });
      return chunks.join("");
    };

    const personalNotes = async () => must((await exported()).notes, "notes").slice(GENERAL_NOTES);

    const joinHousehold = async (
      answers: {
        target?: string | null;
        higherSlot?: number | null;
        workedOutAt?: string | null;
        shares?: boolean;
      } = {},
    ) => {
      const { target = null, higherSlot = null, workedOutAt = null, shares = false } = answers;
      await ds.query(
        `INSERT INTO households (id, retirement_target_yearly_gbp, income_comparison_higher_slot,
           income_comparison_worked_out_at) VALUES ($1, $2, $3, $4)`,
        [HOUSEHOLD, target, higherSlot, workedOutAt],
      );
      await ds.query(
        `INSERT INTO household_members (household_id, user_id, slot, shares_joint_summary,
           shares_retirement_estimate, shares_income_comparison, shares_housing_line, joined_at)
         VALUES ($1, $2, 1, false, $4, $4, $4, '2026-11-02T10:00:00Z'),
                ($1, $3, 2, false, NOT $4, NOT $4, NOT $4, '2026-11-03T10:00:00Z')`,
        [HOUSEHOLD, PERSON, OTHER, shares],
      );
    };

    const addAccount = (id: string, userId = PERSON) =>
      ds.getRepository(Account).save(
        ds.getRepository(Account).create({
          id,
          userId,
          name: "Saver",
          type: "Saving",
          balance: 10,
        }),
      );

    const addTaxRecord = (n: number, fields: Partial<TaxRecord> = {}) =>
      ds.getRepository(TaxRecord).save(
        ds.getRepository(TaxRecord).create({
          id: uuid(n),
          userId: PERSON,
          type: "expense",
          source: "self-employed",
          category: "office",
          name: `Record ${n}`,
          amount: 99,
          date: "2026-05-01",
          ...fields,
        }),
      );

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
        "households",
        "household_invitations",
        "plus_members",
        "plus_invitations",
        "accounts",
        "budget_entries",
        "tax_records",
        "import_batches",
      ]) {
        await ds.query(`DELETE FROM "${table}"`);
      }
      receipts = new InMemoryReceiptObjectStore();
      exporter = new AccountExportService(ds, receipts, FLUMP_USER_DATA);
    });

    afterEach(() => {
      vi.restoreAllMocks();
      vi.unstubAllEnvs();
    });

    afterAll(async () => {
      if (ds?.isInitialized) {
        await ds.destroy();
      }
    });

    it("adds no personal note for someone with nothing shared", async () => {
      expect(await personalNotes()).toEqual([]);
    });

    it("says what a household member does not share, and nothing not yet answered", async () => {
      await joinHousehold();
      expect(await personalNotes()).toEqual(NOT_SHARING);
    });

    it("gives the person's own kept retirement figures, with no date and not the other's (G4)", async () => {
      await joinHousehold();
      await ds.query(
        `UPDATE household_members SET retirement_estimate_at = '2026-12-05T10:00:00Z',
           retirement_estimate = jsonb_build_object('currentAge', CASE WHEN user_id = $1 THEN 46 ELSE 51 END)`,
        [PERSON],
      );
      const notes = await personalNotes();
      expect(notes).toContain(
        'Household retirement figures: the figures of yours kept for the household view are {"currentAge":46}.',
      );
      expect(notes.join(" ")).not.toMatch(/2026-12-05|51/);
    });

    it("says everything a member shares, with ids in order, and their open link", async () => {
      await joinHousehold({
        target: "41250.50",
        higherSlot: 1,
        workedOutAt: "2026-11-04T10:00:00Z",
        shares: true,
      });
      for (const n of [13, 11, 12]) {
        await addAccount(uuid(n));
        await ds.query(
          `INSERT INTO household_shared_accounts (household_id, account_id, user_id, shares_from, includes_past)
           VALUES ($1, $2, $3, '2026-10-01', $4)`,
          [HOUSEHOLD, uuid(n), PERSON, n === 12],
        );
      }
      for (const n of [23, 21, 22]) {
        await ds.getRepository(BudgetEntry).insert({
          id: uuid(n),
          userId: PERSON,
          category: "housing",
          name: `Line ${n}`,
          amount: 5,
        });
        await ds.query(
          `INSERT INTO household_shared_budget_entries (household_id, budget_entry_id, user_id) VALUES ($1, $2, $3)`,
          [HOUSEHOLD, uuid(n), PERSON],
        );
      }
      await addAccount(uuid(14), OTHER);
      await ds.query(
        `INSERT INTO household_shared_accounts (household_id, account_id, user_id) VALUES ($1, $2, $3)`,
        [HOUSEHOLD, uuid(14), OTHER],
      );
      await ds.query(
        `INSERT INTO household_invitations (token_hash, inviter_user_id, expires_at)
         VALUES ($1, $2, '2026-11-20T10:00:00Z'), ($3, $4, '2026-11-25T10:00:00Z')`,
        [
          createHash("sha256").update(PERSON).digest("hex"),
          PERSON,
          createHash("sha256").update(OTHER).digest("hex"),
          OTHER,
        ],
      );
      expect(await personalNotes()).toEqual([
        JOINED,
        "Household retirement: you share your retirement estimate with your household.",
        "Household Child Benefit charge: you let your household compare your income with the other member's.",
        "Household budget: you share the housing line Budget adds from your saved rent or mortgage.",
        "Household Child Benefit charge answer: Flump's last answer was that your income was the higher one.",
        "Household retirement target: your household's yearly retirement income target is £41,250.50.",
        "Household invitation link: you have an open link that stops working on 2026-11-20.",
        `Household sharing: you share these accounts of yours with your household, by account id: ${uuid(11)} (balances from 2026-10), ${uuid(12)} (past balances included), ${uuid(13)} (balances from 2026-10).`,
        `Household budget: you share these budget lines of yours with your household, by line id: ${uuid(21)}, ${uuid(22)}, ${uuid(23)}.`,
      ]);
    });

    it.each([
      [
        "the other member's was higher",
        2,
        "Household Child Benefit charge answer: Flump's last answer was that the other member's income was the higher one.",
      ],
      [
        "the two were equal",
        null,
        "Household Child Benefit charge answer: Flump's last answer was that your incomes were equal.",
      ],
    ])("says the last income answer when %s", async (_case, higherSlot, note) => {
      await joinHousehold({ higherSlot, workedOutAt: "2026-11-04T10:00:00Z" });
      expect(await personalNotes()).toEqual([...NOT_SHARING, note]);
    });

    it("says each side of a plan for two, with an end date only where there is one", async () => {
      await ds.query(
        `INSERT INTO plus_members (member_user_id, payer_user_id, joined_at, ends_at)
         VALUES ($1, $2, '2026-11-07T10:00:00Z', '2026-12-08T10:00:00Z'),
                ($2, $3, '2026-11-06T10:00:00Z', NULL)`,
        [OTHER, PERSON, `${PERSON}_payer`],
      );
      await ds.query(
        `INSERT INTO plus_invitations (payer_user_id, token_hash, expires_at)
         VALUES ($1, $2, '2026-11-21T10:00:00Z')`,
        [PERSON, createHash("sha256").update(PERSON).digest("hex")],
      );
      expect(await personalNotes()).toEqual([
        "Flump Plus for two: you joined a plan somebody else pays for on 2026-11-06.",
        "Flump Plus for two: a second person joined your plan on 2026-11-07. That ends on 2026-12-08.",
        "Flump Plus for two: your open link for a second person stops working on 2026-11-21.",
      ]);
    });

    it("dates a note by the day in the UK, also just after midnight in summer", async () => {
      await ds.query(
        `INSERT INTO plus_members (member_user_id, payer_user_id, joined_at) VALUES ($1, $2, '2026-07-15T23:30:00Z')`,
        [PERSON, `${PERSON}_payer`],
      );
      expect(await personalNotes()).toEqual([
        "Flump Plus for two: you joined a plan somebody else pays for on 2026-07-16.",
      ]);
    });

    it("leaves out an account saved while the export is being written", async () => {
      await addAccount(uuid(31));
      const chunks: Array<string> = [];
      await exporter.writeExport(PERSON, async (chunk) => {
        if (chunks.length === 0) {
          await addAccount(uuid(32));
        }
        chunks.push(chunk);
      });
      const { accounts } = AccountExportDocument.parse(JSON.parse(chunks.join("")));
      expect(accounts.map((account) => account.id)).toEqual([uuid(31)]);
      expect(await ds.getRepository(Account).countBy({ userId: PERSON })).toBe(2);
    });

    it("reads in a transaction that cannot write", async () => {
      const query = vi.spyOn(EntityManager.prototype, "query");
      await exported();
      expect(query.mock.calls[0]).toEqual(["SET TRANSACTION READ ONLY"]);
    });

    it("exports a record's own text as typed, even when it looks like a sealed file", async () => {
      const sealed = encryptReceiptData("data:application/pdf;base64,JVBERg==", uuid(41));
      await addTaxRecord(41, { notes: sealed });
      const { taxRecords } = await exported();
      expect(taxRecords).toMatchObject([{ id: uuid(41), notes: sealed, receiptData: null }]);
    });

    it("exports a stored file of no allowed type as null", async () => {
      vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
      const key = newReceiptKey();
      const text = Buffer.from("just some words");
      await receipts.put(key, encryptReceiptBytes(text, uuid(42)));
      await addTaxRecord(42, {
        receiptKey: key,
        receiptSize: text.length,
        receiptFilename: "note.pdf",
        receiptMimeType: "application/pdf",
      });
      expect((await exported()).taxRecords).toMatchObject([{ id: uuid(42), receiptData: null }]);
    });

    it("names a receipt in the spreadsheet only where the record has one", async () => {
      await addTaxRecord(43);
      await addTaxRecord(44, {
        receiptFilename: "desk.png",
        receiptMimeType: "image/png",
        receiptData: "data:image/png;base64,AAAA",
      });
      const rows = (await spreadsheet()).split("\r\n");
      const says = (n: number) =>
        must(
          rows.find((row) => row.startsWith(uuid(n))),
          `row ${n}`,
        ).includes("Receipt file. The JSON file has it.");
      expect([says(43), says(44)]).toEqual([false, true]);
    });

    it("reads the names in a change set's undo data only, never in what was sent", async () => {
      vi.stubEnv("NAME_ENCRYPTION_MODE", "write");
      vi.stubEnv("NAME_ENCRYPTION_KEYS", "");
      vi.stubEnv("NAME_ENCRYPTION_KEY", "e".repeat(40));
      const label = writeName("account_goals", "label", uuid(51), "Holiday");
      const oldName = writeName("accounts", "name", uuid(52), "Easy saver");
      const changes = (name: string | null, renamed: string | null) => [
        { kind: "account", action: "edit", snapshot: { storedName: renamed }, targetId: uuid(52) },
        { kind: "savings_goal", action: "delete", snapshot: { id: uuid(51), label: name } },
        {
          kind: "savings_goal",
          action: "edit",
          snapshot: { storedLabel: name },
          targetId: uuid(51),
        },
      ];
      const id = randomUUID();
      await ds.query(
        `INSERT INTO import_batches (id, user_id, idempotency_key, status, payload, counts,
           validation_errors, revert_data, expires_at)
         VALUES ($1, $2, 'undo', 'committed', $3, '{}', '{}', $3, '2026-12-30T10:00:00Z')`,
        [id, PERSON, JSON.stringify({ changes: changes(label, oldName) })],
      );
      expect(await ds.getRepository(ImportBatch).countBy({ id })).toBe(1);
      const chunks: Array<string> = [];
      await exporter.writeCsvExport(
        PERSON,
        async (chunk) => {
          chunks.push(chunk);
        },
        { section: "importBatches" },
      );
      const row = at(chunks, 1);
      const cell = (name: string | null, renamed: string | null) =>
        `"${JSON.stringify({ changes: changes(name, renamed) }).replaceAll('"', '""')}"`;
      expect(row).toContain(`,${cell(label, oldName)},`);
      expect(row).toContain(`,${cell("Holiday", "Easy saver")},`);
    });
  },
);
