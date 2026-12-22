import { randomBytes, randomUUID } from "node:crypto";
import {
  ACCOUNT_EXPORT_SECTIONS,
  AccountExportDocument,
  AccountExportEntitlementGrant,
} from "@flump/api-contract";
import { encryptReceiptBytes, encryptReceiptData } from "@flump/banking/server";
import { Logger } from "@nestjs/common";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { z } from "zod";
import { arrayField, parseBody, stringField } from "../../../test/support/parse-body";
import { AuditEvent } from "../../entities/audit-event.entity";
import { InMemoryReceiptObjectStore } from "../../receipts/receipt-object-store";
import { writeName } from "../../security/name-cipher";
import {
  AccountExportService,
  csvExportFileName,
  ExportDeadlineError,
  isAccountExportKey,
} from "./account-export.service";

function createMockDataSource(options: {
  rowsByEntity?: Record<string, Array<Record<string, unknown>>>;
  auditInsertImpl?: () => Promise<unknown>;
}) {
  const events: Array<string> = [];
  const auditInsert = vi.fn(async () => {
    events.push("audit:user.exported");
    if (options.auditInsertImpl) {
      return options.auditInsertImpl();
    }
    return { identifiers: [{ id: "audit-1" }] };
  });
  const manager = {
    getRepository: (entity: { name: string }) => {
      const rows = options.rowsByEntity?.[entity.name] ?? [];
      const base = {
        findOne: vi.fn(async () => rows[0] ?? null),
        find: vi.fn(async ({ skip = 0, take = rows.length } = {}) => rows.slice(skip, skip + take)),
      };
      if (entity === AuditEvent || entity.name === "AuditEvent") {
        return { ...base, insert: auditInsert };
      }
      return base;
    },
    query: vi.fn(async () => []),
  };
  const dataSource = {
    manager,
    transaction: vi.fn(
      async (
        isolationOrCb: string | ((m: typeof manager) => Promise<unknown>),
        cb?: (m: typeof manager) => Promise<void>,
      ) => {
        // The audit row's own transaction (no isolation level) is not the export's.
        if (typeof isolationOrCb === "function") {
          return isolationOrCb(manager);
        }
        events.push("tx:start");
        await cb?.(manager);
        events.push("tx:end");
      },
    ),
  };
  return { dataSource, events, auditInsert };
}

/** The service over a mock data source: the one cast, since the mock is not a full DataSource. */
const exportService = (
  dataSource: ReturnType<typeof createMockDataSource>["dataSource"],
  receiptStore: InMemoryReceiptObjectStore = new InMemoryReceiptObjectStore(),
) => new AccountExportService(dataSource as never, receiptStore);

describe("AccountExportService CSV export (E19 portability)", () => {
  it("formats CSV filenames and validates section keys", () => {
    const now = new Date("2026-11-16T09:00:00.000Z");
    expect(csvExportFileName(now)).toBe("flump-export-2026-11-16.csv");
    expect(csvExportFileName(now, "accounts")).toBe("flump-export-accounts-2026-11-16.csv");
    expect(isAccountExportKey("accounts")).toBe(true);
    expect(isAccountExportKey("transactions")).toBe(true);
    expect(isAccountExportKey("notASection")).toBe(false);
    expect(isAccountExportKey("__proto__")).toBe(false);
  });

  it("writes the user.exported audit row before the first CSV byte", async () => {
    const { dataSource, events } = createMockDataSource({
      rowsByEntity: {
        Account: [
          {
            id: "acc-1",
            name: '=HYPERLINK("http://evil","Current")',
            type: "Current",
            balance: "1200.50",
          },
        ],
      },
    });
    const service = exportService(dataSource);
    const chunks: Array<string> = [];

    await service.writeCsvExport(
      "user-1",
      async (chunk) => {
        events.push(`write:${chunks.length}`);
        chunks.push(chunk);
      },
      { section: "accounts" },
    );

    expect(events[0]).toBe("audit:user.exported");
    expect(events[1]).toBe("tx:start");
    expect(events[2]).toBe("write:0");
    const csv = chunks.join("");
    expect(csv.startsWith("id,name,type,balance")).toBe(true);
    expect(csv).toContain('"\'=HYPERLINK(""http://evil"",""Current"")"');
  });

  it("writes nothing if the user.exported audit insert fails", async () => {
    const { dataSource } = createMockDataSource({
      auditInsertImpl: () => Promise.reject(new Error("audit insert failed")),
    });
    const service = exportService(dataSource);
    const write = vi.fn(async () => undefined);

    await expect(service.writeCsvExport("user-1", write, { section: "accounts" })).rejects.toThrow(
      "audit insert failed",
    );
    expect(write).not.toHaveBeenCalled();
  });

  it("streams every ACCOUNT_EXPORT_SECTIONS table when section is omitted", async () => {
    const { dataSource } = createMockDataSource({
      rowsByEntity: {
        UserProfile: [{ userId: "user-1", currency: "GBP", country: "GB" }],
        Transaction: [
          {
            id: "tx-1",
            accountId: "acc-1",
            amount: -42.5,
            description: "+cmd|' /C calc'!A0",
            category: "Food, Drink",
            timestamp: new Date("2026-11-16T08:00:00.000Z"),
          },
        ],
      },
    });
    const service = exportService(dataSource);
    const chunks: Array<string> = [];

    await service.writeCsvExport("user-1", async (chunk) => {
      chunks.push(chunk);
    });

    const csv = chunks.join("");
    for (const key of Object.keys(ACCOUNT_EXPORT_SECTIONS)) {
      expect(csv).toContain(`section,${key}\r\n`);
    }
    expect(csv).toContain("'+cmd|' /C calc'!A0");
    expect(csv).toContain('"Food, Drink"');
    expect(csv).toContain("2026-11-16T08:00:00.000Z");
  });

  it("starts the whole spreadsheet with a byte order mark and the JSON document's notes", async () => {
    const json: Array<string> = [];
    await exportService(createMockDataSource({}).dataSource).writeExport("user-1", async (c) => {
      json.push(c);
    });
    const notes = z.object({ notes: z.array(z.string()) }).parse(JSON.parse(json.join(""))).notes;
    const chunks: Array<string> = [];
    await exportService(createMockDataSource({}).dataSource).writeCsvExport("user-1", async (c) => {
      chunks.push(c);
    });
    const csv = chunks.join("");
    expect(csv.startsWith("\uFEFFsection,notes\r\n")).toBe(true);
    const notesPart = csv.slice(0, csv.indexOf("section,profile"));
    expect(notes.length).toBeGreaterThan(4);
    for (const note of notes) {
      expect(notesPart.replaceAll('""', '"')).toContain(note);
    }
    expect(notesPart).toContain("This spreadsheet leaves out your receipt files");
  });

  it("keeps a value that just fits a spreadsheet cell and names one that does not", async () => {
    // Excel's limit is 32,767 characters in a cell.
    const fits = "a".repeat(32_767);
    const tooLong = "b".repeat(32_768);
    const { dataSource } = createMockDataSource({
      rowsByEntity: {
        Transaction: [
          { id: "tx-1", description: fits },
          { id: "tx-2", description: tooLong },
          // One under the limit, until the quote that stops it running as a formula is added.
          { id: "tx-3", description: `=${"c".repeat(32_766)}` },
        ],
        ImportBatch: [
          { id: "batch-1", payload: ["d".repeat(32_768)] },
          { id: "batch-2", payload: ["short"] },
        ],
      },
    });
    const chunks: Array<string> = [];
    await exportService(dataSource).writeCsvExport("user-1", async (c) => {
      chunks.push(c);
    });
    const rows = chunks.join("").split("\r\n");
    expect(rows.find((r) => r.startsWith("tx-1"))).toContain(fits);
    const second = rows.find((r) => r.startsWith("tx-2"));
    expect(second).toContain("Too long for a spreadsheet. The JSON file has it.");
    expect(second).not.toContain("bbb");
    expect(rows.find((r) => r.startsWith("tx-3"))).not.toContain("ccc");
    // A structured value is measured as the text it is written as.
    expect(rows.find((r) => r.startsWith("batch-1"))).toContain("Too long for a spreadsheet.");
    expect(rows.find((r) => r.startsWith("batch-1"))).not.toContain("ddd");
    expect(rows.find((r) => r.startsWith("batch-2"))).toContain('"[""short""]"');
    expect(rows.slice(-3)).toEqual(["", "section,end of file", ""]);
  });

  it("writes nothing once the overall deadline has already passed", async () => {
    // The clock is pinned, so a 0 ms deadline is exactly reached (0 ms left) at the first write:
    // that counts as missed, even for a client that would accept the chunk at once.
    vi.useFakeTimers({ now: new Date("2026-11-20T09:00:00.000Z"), toFake: ["Date"] });
    try {
      const { dataSource } = createMockDataSource({});
      const service = exportService(dataSource);
      const write = vi.fn(async () => undefined);
      await expect(
        service.writeCsvExport("user-1", write, { section: "accounts", deadlineMs: 0 }),
      ).rejects.toBeInstanceOf(ExportDeadlineError);
      expect(write).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("aborts with ExportDeadlineError when the client writer stalls", async () => {
    const { dataSource } = createMockDataSource({});
    const service = exportService(dataSource);

    await expect(
      service.writeCsvExport("user-1", () => new Promise(() => {}), {
        section: "accounts",
        deadlineMs: 10,
      }),
    ).rejects.toBeInstanceOf(ExportDeadlineError);
  });
});

describe("AccountExportService receipts (SEC-D, L4)", () => {
  const RECORD_ID = "00000000-0000-4000-8000-0000000000ab";
  const plaintext = `data:application/pdf;base64,${Buffer.from("%PDF-1.4\n").toString("base64")}`;
  const ciphertext = encryptReceiptData(plaintext, RECORD_ID);
  const taxRow = () => ({
    id: RECORD_ID,
    name: "Receipt",
    receiptFilename: "r.pdf",
    receiptMimeType: "application/pdf",
    receiptData: ciphertext,
  });

  it("writes the decrypted receipt into the CSV, never the ciphertext envelope", async () => {
    const { dataSource } = createMockDataSource({ rowsByEntity: { TaxRecord: [taxRow()] } });
    const service = exportService(dataSource);
    const chunks: Array<string> = [];

    await service.writeCsvExport(
      "user-1",
      async (chunk) => {
        chunks.push(chunk);
      },
      { section: "taxRecords" },
    );

    const csv = chunks.join("");
    expect(csv).toContain(plaintext);
    expect(csv).not.toContain(ciphertext);
    expect(csv).not.toMatch(/v\d+:[0-9a-f]{24}:/);
  });

  it("the whole spreadsheet names a receipt but never holds the file", async () => {
    const { dataSource } = createMockDataSource({ rowsByEntity: { TaxRecord: [taxRow()] } });
    const chunks: Array<string> = [];
    await exportService(dataSource).writeCsvExport("user-1", async (chunk) => {
      chunks.push(chunk);
    });
    const csv = chunks.join("");
    expect(csv).toContain("Receipt file. The JSON file has it.");
    expect(csv).toContain("r.pdf");
    expect(csv).not.toContain("base64");
    expect(csv).not.toContain(ciphertext);
  });

  it("shapes JSON and CSV rows the same way", async () => {
    const { dataSource } = createMockDataSource({ rowsByEntity: { TaxRecord: [taxRow()] } });
    const service = exportService(dataSource);
    const json: Array<string> = [];
    await service.writeExport("user-1", async (chunk) => {
      json.push(chunk);
    });
    // The mock rows are partial, so the strict export schema would refuse them: read the one field.
    const [first] = arrayField(JSON.parse(json.join("")), "taxRecords");
    expect(stringField(first, "receiptData")).toBe(plaintext);
  });
});

/** The i-th opaque receipt key. */
const keyOf = (i: number) => `receipts/${i.toString(16).padStart(32, "0")}`;

describe("AccountExportService receipts in object storage", () => {
  const RECORD_ID = "00000000-0000-4000-8000-0000000000ac";
  const KEY = `receipts/${"5a".repeat(16)}`;
  const PDF = Buffer.from("%PDF-1.7\nstored");
  const row = () => ({
    id: RECORD_ID,
    name: "Receipt",
    receiptFilename: "r.pdf",
    receiptMimeType: "application/pdf",
    receiptData: null,
    receiptKey: KEY,
    receiptSize: PDF.length,
  });
  const exportJson = async (store: InMemoryReceiptObjectStore) => {
    const { dataSource } = createMockDataSource({ rowsByEntity: { TaxRecord: [row()] } });
    const json: Array<string> = [];
    await exportService(dataSource, store).writeExport("user-1", async (chunk) => {
      json.push(chunk);
    });
    return { text: json.join(""), first: arrayField(JSON.parse(json.join("")), "taxRecords")[0] };
  };

  it("exports the file as the data URL it always was, never the key, size or ciphertext", async () => {
    const store = new InMemoryReceiptObjectStore();
    await store.put(KEY, encryptReceiptBytes(PDF, RECORD_ID));
    const { text, first } = await exportJson(store);
    expect(stringField(first, "receiptData")).toBe(
      `data:application/pdf;base64,${PDF.toString("base64")}`,
    );
    expect(text).not.toContain(KEY);
    expect(text).not.toContain("receiptKey");
    expect(text).not.toContain("receiptSize");
  });

  it("exports null for a missing object or one sealed for another record, and still finishes", async () => {
    const warn = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    const missing = await exportJson(new InMemoryReceiptObjectStore());
    expect(missing.first).toMatchObject({ receiptData: null });
    const swapped = new InMemoryReceiptObjectStore();
    await swapped.put(KEY, encryptReceiptBytes(PDF, "another-record"));
    const other = await exportJson(swapped);
    expect(other.first).toMatchObject({ receiptData: null });
    // Each is logged once, with no key or record id in the line.
    const line = "export: a receipt object was missing or unreadable; exported as null";
    expect(warn.mock.calls.map((call) => String(call[0]))).toEqual([line, line]);
    warn.mockRestore();
  });

  it("aborts the export when the bucket fails, rather than export the file as null", async () => {
    const store = new InMemoryReceiptObjectStore();
    store.get = async () => {
      throw new Error("bucket unavailable");
    };
    const { dataSource } = createMockDataSource({ rowsByEntity: { TaxRecord: [row()] } });
    await expect(
      exportService(dataSource, store).writeExport("user-1", async () => undefined),
    ).rejects.toThrow("bucket unavailable");
    await expect(
      exportService(dataSource, store).writeCsvExport("user-1", async () => undefined, {
        section: "taxRecords",
      }),
    ).rejects.toThrow("bucket unavailable");
  });

  describe("a user with many receipts", () => {
    // 300 records, each file taking 1 s (fake clock) to fetch: 300 s in all, well past the 2-minute
    // database deadline, inside the 10-minute receipts one. Each file is fetched only after the read
    // transaction has ended, so none of it holds a database connection.
    const COUNT = 300;
    const ids = Array.from(
      { length: COUNT },
      (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
    );
    const rows = ids.map((id, i) => ({ ...row(), id, receiptKey: keyOf(i) }));

    const setUp = async () => {
      vi.useFakeTimers({ toFake: ["Date"] });
      const store = new InMemoryReceiptObjectStore();
      for (const [i, id] of ids.entries()) {
        await store.put(keyOf(i), encryptReceiptBytes(PDF, id));
      }
      const { dataSource, events } = createMockDataSource({ rowsByEntity: { TaxRecord: rows } });
      const get = store.get.bind(store);
      store.get = async (key) => {
        events.push("get");
        vi.setSystemTime(Date.now() + 1000);
        return get(key);
      };
      return { service: exportService(dataSource, store), events };
    };

    afterEach(() => {
      vi.useRealTimers();
    });

    it("exports every file in JSON, fetched after the transaction, within its own deadline", async () => {
      const { service, events } = await setUp();
      const chunks: Array<string> = [];
      await service.writeExport("user-1", async (chunk) => {
        chunks.push(chunk);
      });
      const records = arrayField(JSON.parse(chunks.join("")), "taxRecords");
      const dataUrl = `data:application/pdf;base64,${PDF.toString("base64")}`;
      expect(records.map((r) => stringField(r, "receiptData"))).toEqual(
        Array.from({ length: COUNT }, () => dataUrl),
      );
      expect(records.map((r) => stringField(r, "id"))).toEqual(ids);
      expect(events.filter((e) => e === "get")).toHaveLength(COUNT);
      expect(events.indexOf("tx:end")).toBeLessThan(events.indexOf("get"));
    });

    it("exports every file in the CSV too, after the transaction", async () => {
      const { service, events } = await setUp();
      const chunks: Array<string> = [];
      await service.writeCsvExport(
        "user-1",
        async (chunk) => {
          chunks.push(chunk);
        },
        { section: "taxRecords" },
      );
      const csv = chunks.join("");
      expect(csv.split(`data:application/pdf;base64,${PDF.toString("base64")}`)).toHaveLength(
        COUNT + 1,
      );
      expect(events.indexOf("tx:end")).toBeLessThan(events.indexOf("get"));
    });

    it("lists every stored receipt's record in the whole spreadsheet without fetching a file", async () => {
      const { service, events } = await setUp();
      const chunks: Array<string> = [];
      await service.writeCsvExport("user-1", async (chunk) => {
        chunks.push(chunk);
      });
      const csv = chunks.join("");
      const taxSection = csv.slice(csv.indexOf("section,taxRecords")).split("\r\n\r\n")[0] ?? "";
      const taxRows = taxSection.split("\r\n").slice(2);
      expect(taxRows.map((r) => r.split(",")[0])).toEqual(ids);
      expect(taxRows.filter((r) => r.includes("Receipt file. The JSON file has it."))).toHaveLength(
        COUNT,
      );
      expect(events).not.toContain("get");
    });
  });
});

describe("AccountExportService change-set undo data", () => {
  const ACCOUNT_ID = "00000000-0000-4000-8000-0000000000a1";
  const GOAL_ID = "00000000-0000-4000-8000-0000000000b1";
  const OTHER_GOAL_ID = "00000000-0000-4000-8000-0000000000b2";

  it("writes the names an account or goal delete kept for its undo as plain text, as the accounts and goals sections do", async () => {
    vi.stubEnv("NAME_ENCRYPTION_MODE", "write");
    vi.stubEnv("NAME_ENCRYPTION_KEYS", "");
    vi.stubEnv("NAME_ENCRYPTION_KEY", "e".repeat(40));
    try {
      const batch = {
        id: "00000000-0000-4000-8000-0000000000c1",
        status: "committed",
        revertData: {
          rows: [],
          createdAccountIds: [],
          balances: [],
          skippedManual: [],
          changes: [
            {
              ref: "d",
              kind: "account",
              action: "delete",
              targetId: ACCOUNT_ID,
              writtenEtag: null,
              snapshot: {
                account: {
                  id: ACCOUNT_ID,
                  name: writeName("accounts", "name", ACCOUNT_ID, "Rainy day"),
                },
                goals: [
                  {
                    id: GOAL_ID,
                    label: writeName("account_goals", "label", GOAL_ID, "Holiday"),
                  },
                  { id: OTHER_GOAL_ID, label: null },
                ],
              },
            },
            {
              ref: "g",
              kind: "savings_goal",
              action: "delete",
              targetId: OTHER_GOAL_ID,
              writtenEtag: null,
              snapshot: {
                id: OTHER_GOAL_ID,
                label: writeName("account_goals", "label", OTHER_GOAL_ID, "New car"),
              },
            },
          ],
        },
      };
      const { dataSource } = createMockDataSource({ rowsByEntity: { ImportBatch: [batch] } });
      const json: Array<string> = [];
      await exportService(dataSource).writeExport("user-1", async (chunk) => {
        json.push(chunk);
      });
      const text = json.join("");
      expect(text).not.toMatch(/v\d+:[0-9a-f]{24}:/);
      const [first] = arrayField(JSON.parse(text), "importBatches");
      expect(first).toMatchObject({
        revertData: {
          changes: [
            {
              snapshot: {
                account: { id: ACCOUNT_ID, name: "Rainy day" },
                goals: [
                  { id: GOAL_ID, label: "Holiday" },
                  { id: OTHER_GOAL_ID, label: null },
                ],
              },
            },
            { snapshot: { id: OTHER_GOAL_ID, label: "New car" } },
          ],
        },
      });
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe("AccountExportService JSON envelope", () => {
  it("opens with the schema version, the time, the user and plain-English notes", async () => {
    const { dataSource } = createMockDataSource({});
    const service = exportService(dataSource);
    const json: Array<string> = [];
    const now = new Date("2026-11-20T09:30:00.000Z");
    await service.writeExport(
      "user-1",
      async (chunk) => {
        json.push(chunk);
      },
      now,
    );
    const doc = parseBody(AccountExportDocument, JSON.parse(json.join("")));
    expect(doc.exportedAt).toBe("2026-11-20T09:30:00.000Z");
    expect(doc.userId).toBe("user-1");
    // The notes tell the person what the file holds and what is left out (secrets, the login held
    // by WorkOS), so there is at least one, and none of them is blank.
    const notes = doc.notes ?? [];
    expect(notes.length).toBeGreaterThan(0);
    for (const note of notes) {
      expect(note).toMatch(/\w+ \w+/);
    }
  });

  it("notes the person's beta membership and each invite link they used, with dates", async () => {
    const { dataSource } = createMockDataSource({});
    dataSource.manager.query.mockImplementation((async (sql: string) => {
      if (sql.includes('FROM "beta_members"')) {
        return [
          {
            added_at: new Date("2026-10-01T08:00:00.000Z"),
            removed_at: new Date("2026-11-10T17:00:00.000Z"),
          },
        ];
      }
      if (sql.includes('FROM "beta_invites"')) {
        return [
          { label: null, redeemed_at: new Date("2026-09-15T12:00:00.000Z") },
          { label: "Book club", redeemed_at: new Date("2026-10-01T08:00:00.000Z") },
        ];
      }
      return [];
    }) as never);
    const service = exportService(dataSource);
    const json: Array<string> = [];
    await service.writeExport(
      "user-1",
      async (chunk) => {
        json.push(chunk);
      },
      new Date("2026-11-20T09:30:00.000Z"),
    );
    const { notes } = parseBody(AccountExportDocument, JSON.parse(json.join("")));
    // Dates are the UTC calendar day of each stored time, written YYYY-MM-DD.
    expect(notes).toContain(
      "Beta access: you joined the beta on 2026-10-01 and your access was removed on 2026-11-10.",
    );
    expect(notes).toContain("Beta invite link: you used it on 2026-09-15. It had no label.");
    expect(notes).toContain(
      'Beta invite link: you used it on 2026-10-01. Its label was "Book club".',
    );
  });
});

const cells = (line = "") => line.split(",");

const budgetRow = (over: Record<string, unknown>) => ({
  id: "00000000-0000-4000-8000-0000000000b1",
  category: "income",
  name: "Pay",
  amount: 0,
  frequency: "monthly",
  isIncome: true,
  linkKind: null,
  ...over,
});

describe("AccountExportService linked budget lines", () => {
  it("exports a linked line with no amount and its link kind, and an ordinary line as stored", async () => {
    const { dataSource } = createMockDataSource({
      rowsByEntity: {
        BudgetEntry: [
          budgetRow({ linkKind: "take_home" }),
          budgetRow({ id: "00000000-0000-4000-8000-0000000000b2", name: "Bonus", amount: 120 }),
        ],
      },
    });
    const service = exportService(dataSource);
    const json: Array<string> = [];
    await service.writeExport("user-1", async (chunk) => {
      json.push(chunk);
    });
    // The mock rows are partial, so the strict export schema would refuse them: read the rows.
    const budgetEntries = arrayField(JSON.parse(json.join("")), "budgetEntries");
    expect(budgetEntries[0]).toMatchObject({ amount: null, linkKind: "take_home" });
    expect(budgetEntries[1]).toMatchObject({ amount: 120, linkKind: null });

    const csv: Array<string> = [];
    await service.writeCsvExport(
      "user-1",
      async (chunk) => {
        csv.push(chunk);
      },
      { section: "budgetEntries" },
    );
    const [header, linked] = csv.join("").split(/\r?\n/);
    const amountAt = cells(header).indexOf("amount");
    expect(cells(linked)[amountAt]).toBe("");
    expect(cells(linked)[cells(header).indexOf("linkKind")]).toBe("take_home");
  });
});

describe("AccountExportService bank connections (E36 D2)", () => {
  it("exports institutionName derived from institutionId and never selects a dropped column", async () => {
    const { dataSource } = createMockDataSource({
      rowsByEntity: {
        BankConnection: [
          {
            id: "00000000-0000-4000-8000-0000000000c1",
            institutionId: "monzo",
            status: "connected",
          },
          { id: "00000000-0000-4000-8000-0000000000c2", institutionId: "acme", status: "error" },
        ],
      },
    });
    const finds: Array<{ select?: Record<string, boolean> }> = [];
    const getRepository = dataSource.manager.getRepository;
    dataSource.manager.getRepository = (entity: { name: string }) => {
      const repo = getRepository(entity);
      if (entity.name !== "BankConnection") {
        return repo;
      }
      return {
        ...repo,
        find: vi.fn(
          async (opts: { select?: Record<string, boolean>; skip?: number; take?: number } = {}) => {
            finds.push(opts);
            return repo.find(opts);
          },
        ),
      };
    };
    const service = exportService(dataSource);
    const json: Array<string> = [];
    await service.writeExport("user-1", async (chunk) => {
      json.push(chunk);
    });
    const rows = arrayField(JSON.parse(json.join("")), "bankConnections");
    expect(rows[0]).toMatchObject({ institutionId: "monzo", institutionName: "Monzo Bank" });
    expect(rows[1]).toMatchObject({ institutionId: "acme", institutionName: "acme" });
    // The column is gone: selecting it would make TypeORM fail on a real database.
    expect(Object.keys(finds[0]?.select ?? {})).not.toContain("institutionName");
    expect(finds[0]?.select).toMatchObject({ institutionId: true });

    const csv: Array<string> = [];
    await service.writeCsvExport(
      "user-1",
      async (chunk) => {
        csv.push(chunk);
      },
      { section: "bankConnections" },
    );
    const [header, first] = csv.join("").split(/\r?\n/);
    expect(cells(first)[cells(header).indexOf("institutionName")]).toBe("Monzo Bank");
  });

  it("exports an admin manual entitlement grant cleanly against the export contract", async () => {
    const userId = `user_${randomBytes(6).toString("hex")}`;
    const grantId = randomUUID();
    const writtenAt = new Date("2026-12-17T10:00:00.000Z");
    const { dataSource } = createMockDataSource({
      rowsByEntity: {
        EntitlementGrant: [
          {
            id: grantId,
            userId,
            source: "manual",
            plan: "manual",
            providerRef: `admin:${userId}`,
            status: "active",
            currentPeriodEnd: null,
            endedReason: null,
            people: 1,
            purchasedAt: null,
            createdAt: writtenAt,
            updatedAt: writtenAt,
          },
        ],
      },
    });
    const service = exportService(dataSource);
    const json: Array<string> = [];
    await service.writeExport(userId, async (chunk) => {
      json.push(chunk);
    });
    const grants = arrayField(JSON.parse(json.join("")), "entitlementGrants");
    expect(grants).toHaveLength(1);
    expect(AccountExportEntitlementGrant.parse(grants[0])).toEqual({
      id: grantId,
      source: "manual",
      plan: "manual",
      providerRef: `admin:${userId}`,
      status: "active",
      currentPeriodEnd: null,
      endedReason: null,
      people: 1,
      purchasedAt: null,
      createdAt: "2026-12-17T10:00:00.000Z",
      updatedAt: "2026-12-17T10:00:00.000Z",
    });
  });
});
