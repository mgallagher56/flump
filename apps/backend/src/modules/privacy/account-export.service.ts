import { ACCOUNT_EXPORT_SCHEMA_VERSION, ACCOUNT_EXPORT_SECTIONS } from "@flump/api-contract";
import type { AccountExportKey, ViewAccessKind, ViewAccessPartKey } from "@flump/api-contract";
import { decryptReceiptData, isEncryptedToken } from "@flump/banking/server";
import { getUkCalendarDate, moneyFormat } from "@flump/format";
import { withDisplayCurrency } from "@flump/format/server";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { DataSource } from "typeorm";
import type { EntityManager, FindOptionsOrder } from "typeorm";
import { z } from "zod";
import { recordAuditEvent } from "../../audit/audit-events";
import { parseRows } from "../../common/parse-rows";
import { personCurrency } from "../../common/person-currency";
import { SplitPerson } from "../../entities/split-person.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import { ViewAccess } from "../../entities/view-access.entity";
import { RECEIPT_OBJECT_STORE } from "../../receipts/receipt-object-store";
import type { ReceiptObjectStore } from "../../receipts/receipt-object-store";
import { getReceiptObject } from "../../receipts/receipt-objects";
import { sniffReceiptMime } from "../../security/receipt-validation";
import { formatCsvRow, sanitizeCsvFormula } from "./csv-export";
import { splitCostsNotes } from "./split-costs-notes";
import { revertDataForExport } from "./undo-data-names";
import { withoutWriteFence } from "./user-data-lock";
import { rowsOfUser, USER_DATA_REGISTRY } from "./user-data-registry";
import type { UserDataTable } from "./user-data-registry";

/** Plain-English notes written into every export. */
const EXPORT_NOTES: ReadonlyArray<string> = [
  "This file holds every record Flump stores about you, one section per table.",
  "Money is a number in your own currency (the currency in your profile); dates are YYYY-MM-DD; times are ISO 8601 in UTC.",
  "Percentages are numbers where 5 means 5%. Pension contribution rates keep up to four decimal places, so a rate worked out from an amount a month is exact to the penny.",
  "Left out on purpose: secrets (bank access and refresh tokens, AI connection token hashes), browser retry keys and keyed hashes that mean nothing outside Flump.",
  "Your login details, such as your email address, are held by our sign-in provider, WorkOS, and are not in this file.",
];

/**
 * The most characters one spreadsheet cell holds (Excel's limit; it spills a longer one over the
 * rows below). A longer value is left out of the spreadsheet and named, never cut short.
 */
const SPREADSHEET_CELL_MAX = 32_767;
const TOO_LONG_FOR_SPREADSHEET = "Too long for a spreadsheet. The JSON file has it.";
const RECEIPT_IN_JSON_FILE = "Receipt file. The JSON file has it.";
const SPREADSHEET_NOTE =
  "This spreadsheet leaves out your receipt files and any entry too long for one cell. The JSON file has them.";
/** So spreadsheet apps read the pound sign and names with accents as UTF-8. */
const BYTE_ORDER_MARK = "\uFEFF";

/** Overall time an export may take, client included, before it is aborted. */
const EXPORT_DEADLINE_MS = 2 * 60_000;
/** One page query may take this long. */
const EXPORT_STATEMENT_TIMEOUT_MS = 30_000;
/** The connection may sit idle in the export transaction (waiting on the client) this long. */
const EXPORT_IDLE_IN_TRANSACTION_TIMEOUT_MS = 60_000;
/**
 * Receipt files in object storage are streamed after the read transaction ends, so they hold no
 * database connection, under a deadline of their own from that point. A full 250 MiB allowance is
 * about 334 MiB as base64: 10 minutes needs about 0.6 MB/s from the client, and with the database
 * part it stays under Railway's 15-minute request limit.
 */
const EXPORT_RECEIPTS_DEADLINE_MS = 10 * 60_000;

export class ExportDeadlineError extends Error {
  constructor() {
    super("export deadline exceeded");
    this.name = "ExportDeadlineError";
  }
}

/** Receives each chunk of the document; resolves once the chunk may be followed by the next. */
export type ExportWriter = (chunk: string) => Promise<void>;

/** `YYYY-MM-DD` (UTC) for the download's file name. */
export function exportFileName(now: Date): string {
  return `flump-export-${now.toISOString().slice(0, 10)}.json`;
}

/** `YYYY-MM-DD` (UTC) for the CSV download's file name. */
export function csvExportFileName(now: Date, section?: AccountExportKey): string {
  const date = now.toISOString().slice(0, 10);
  return section ? `flump-export-${section}-${date}.csv` : `flump-export-${date}.csv`;
}

/** Type guard for an export section key from query parameters. */
export function isAccountExportKey(value: string): value is AccountExportKey {
  return Object.hasOwn(ACCOUNT_EXPORT_SECTIONS, value);
}

/**
 * The sections with receipt files in object storage, written last: `taxRecords` is left open when
 * the read transaction ends, for the rows whose files are fetched after it, and `businessPayments`
 * follows whole (see writeExport).
 */
const RECEIPT_KEYS: ReadonlyArray<AccountExportKey> = ["taxRecords", "businessPayments"];

/** The data sections' keys, in document order: the contract's order, then those with receipts. */
const EXPORT_KEYS: ReadonlyArray<AccountExportKey> = [
  ...Object.keys(ACCOUNT_EXPORT_SECTIONS).filter(
    (key): key is AccountExportKey =>
      Object.hasOwn(ACCOUNT_EXPORT_SECTIONS, key) &&
      !RECEIPT_KEYS.some((receiptKey) => receiptKey === key),
  ),
  ...RECEIPT_KEYS,
];

/** One row as the export writes it: column name to value, already shaped by `exportRow`. */
type ExportRow = Record<string, unknown>;

/**
 * A row whose receipt file is in object storage: the row itself is read in the snapshot, its file
 * fetched and written after the read transaction ends, so a slow bucket never holds a connection.
 */
interface PendingReceiptRow {
  row: ExportRow;
  key: string;
  recordId: string;
}

/** A section read in the snapshot and written after it: its rows, then those with a file to fetch. */
interface HeldSection {
  rows: Array<ExportRow>;
  pending: Array<PendingReceiptRow>;
}

/**
 * Each export section is either data the person gave or that Flump holds about their money, or
 * bookkeeping Flump keeps about the account itself (the audit trail, idempotency keys, consent
 * and terms records, a bank sign-in in progress). Only data counts as "something to
 * export" for the terms screen; the export itself still writes every
 * section. A `Record` over every key, so a new section does not compile until it is classified.
 */
export const EXPORT_SECTION_KIND: Record<AccountExportKey, "data" | "bookkeeping"> = {
  profile: "data",
  retirementPlan: "data",
  accounts: "data",
  accountDetails: "data",
  accountGoals: "data",
  transactions: "data",
  bankConnections: "data",
  bankOAuthStates: "bookkeeping",
  budgetEntries: "data",
  taxRecords: "data",
  snapshotCheckins: "data",
  importBatches: "data",
  mcpTokens: "data",
  agentAuditEvents: "data",
  idempotencyKeys: "bookkeeping",
  auditEvents: "bookkeeping",
  consents: "bookkeeping",
  termsAcceptances: "bookkeeping",
  invoicingSettings: "data",
  workLogEntries: "data",
  invoices: "data",
  feedbackReports: "data",
  billingCustomer: "bookkeeping",
  entitlementGrants: "bookkeeping",
  payHours: "data",
  payHistory: "data",
  workTimers: "data",
  businessCosts: "data",
  businessPayments: "data",
  businesses: "data",
  plans: "data",
  askAnswers: "data",
  askUsage: "bookkeeping",
  receiptReads: "bookkeeping",
  legalNotices: "bookkeeping",
  checkInReminderConsent: "bookkeeping",
  checkInReminderSends: "bookkeeping",
  newsEmails: "bookkeeping",
  aiDataAccess: "bookkeeping",
  mcpOAuthConnections: "data",
};

/**
 * Writes the caller's data export (BE-04, finding H9) as one JSON document, streamed: the envelope
 * first, then each table a page at a time, so no table is ever held in memory whole. Only the
 * caller's rows, and only each table's allow-listed columns (see the registry), are read.
 *
 * The reads run in one REPEATABLE READ, READ ONLY transaction, so the document is a consistent
 * snapshot even while the person keeps using the app. Receipt files in object storage are the one
 * exception: the snapshot notes each record's key, and the files are fetched and written once the
 * transaction has ended (`taxRecords` is the last section for that reason), so a bucket never holds
 * a database connection and a full receipt allowance fits its own deadline.
 */
@Injectable()
export class AccountExportService {
  private readonly logger = new Logger(AccountExportService.name);

  constructor(
    private readonly dataSource: DataSource,
    @Inject(RECEIPT_OBJECT_STORE) private readonly receiptStore: ReceiptObjectStore,
  ) {}

  async writeExport(
    userId: string,
    rawWrite: ExportWriter,
    now: Date = new Date(),
    deadlineMs: number = EXPORT_DEADLINE_MS,
    receiptsDeadlineMs: number = EXPORT_RECEIPTS_DEADLINE_MS,
  ): Promise<void> {
    const byKey = this.registryByKey();
    const write = this.withDeadline(rawWrite, deadlineMs);
    const pending: Array<PendingReceiptRow> = [];
    const payments: HeldSection = { rows: [], pending: [] };
    let first = true;
    await this.runReadOnlyExport(userId, async (manager) => {
      const head = {
        schemaVersion: ACCOUNT_EXPORT_SCHEMA_VERSION,
        exportedAt: now.toISOString(),
        userId,
        notes: await exportNotes(manager, userId),
      };
      // The envelope without its closing brace, then each section appended to it.
      await write(JSON.stringify(head).slice(0, -1));
      for (const key of EXPORT_KEYS) {
        const table = byKey.get(key);
        if (!table) {
          throw new Error(`export section ${key} has no registry table`);
        }
        if (key === "businessPayments") {
          await this.holdSection(manager, table, userId, payments);
          continue;
        }
        await write(`,${JSON.stringify(key)}:`);
        if (key !== "taxRecords") {
          await this.writeSection(manager, table, userId, write, pending);
          continue;
        }
        // Left open for the rows whose files come after the transaction.
        await write("[");
        await this.forEachExportRow(manager, table, userId, pending, async (row) => {
          await write(`${first ? "" : ","}${JSON.stringify(row)}`);
          first = false;
        });
      }
    });
    const late = this.withDeadline(rawWrite, receiptsDeadlineMs);
    await this.forEachPendingReceipt(pending, async (row) => {
      await late(`${first ? "" : ","}${JSON.stringify(row)}`);
      first = false;
    });
    await late('],"businessPayments":[');
    first = true;
    await this.forEachHeldRow(payments, async (row) => {
      await late(`${first ? "" : ","}${JSON.stringify(row)}`);
      first = false;
    });
    await late("]}");
  }

  /**
   * Streams the caller's data export as RFC 4180 CSV with formula-injection protection. When
   * `section` is specified, writes a single table with its header row; when omitted, writes the
   * spreadsheet the apps offer: the same notes as the JSON document, then every section in
   * `EXPORT_KEYS` order. A spreadsheet cell cannot hold a file, so there a receipt (and any other
   * value too long for a cell) is replaced by words that send the person to the JSON file. Writes
   * the `user.exported` audit row before the first byte.
   */
  async writeCsvExport(
    userId: string,
    rawWrite: ExportWriter,
    options: { section?: AccountExportKey; deadlineMs?: number; receiptsDeadlineMs?: number } = {},
  ): Promise<void> {
    const byKey = this.registryByKey();
    const {
      section,
      deadlineMs = EXPORT_DEADLINE_MS,
      receiptsDeadlineMs = EXPORT_RECEIPTS_DEADLINE_MS,
    } = options;
    if (section && !byKey.has(section)) {
      throw new Error(`export section ${section} has no registry table`);
    }
    const write = this.withDeadline(rawWrite, deadlineMs);
    const pending: Array<PendingReceiptRow> = [];
    await this.runReadOnlyExport(userId, async (manager) => {
      if (section) {
        const table = byKey.get(section);
        if (!table) {
          throw new Error(`export section ${section} has no registry table`);
        }
        await this.writeCsvSection(manager, table, userId, write, pending);
        return;
      }
      await write(`${BYTE_ORDER_MARK}${formatCsvRow(["section", "notes"])}`);
      for (const note of [SPREADSHEET_NOTE, ...(await exportNotes(manager, userId))]) {
        await write(formatCsvRow([note]));
      }
      for (const key of EXPORT_KEYS) {
        const table = byKey.get(key);
        if (!table) {
          throw new Error(`export section ${key} has no registry table`);
        }
        await write(`\r\n${formatCsvRow(["section", key])}`);
        // No file is fetched from object storage: a spreadsheet has nowhere to put it.
        const withFile: Array<PendingReceiptRow> = [];
        await this.writeCsvSection(manager, table, userId, write, withFile, spreadsheetRow);
        for (const { row } of withFile) {
          const cells = spreadsheetRow({ ...row, receiptData: RECEIPT_IN_JSON_FILE });
          await write(formatCsvRow(table.export.columns.map((c) => cells[c])));
        }
      }
      // Unlike cut JSON, a cut CSV still opens: this row shows that the file arrived whole.
      await write(`\r\n${formatCsvRow(["section", "end of file"])}`);
    });
    const columns = section && byKey.get(section)?.export.columns;
    if (columns && pending.length > 0) {
      const late = this.withDeadline(rawWrite, receiptsDeadlineMs);
      await this.forEachPendingReceipt(pending, async (row) => {
        await late(formatCsvRow(columns.map((c) => row[c])));
      });
    }
  }

  /**
   * Whether the caller has any row in a "data" section (EXPORT_SECTION_KIND), read from the same
   * registry tables the export walks. Every data section is checked, without stopping at the first
   * hit, so the time taken says nothing about which section holds data. No audit row (nothing is
   * exported), and only the caller's own rows.
   */
  async hasExportableData(userId: string): Promise<boolean> {
    const tables = USER_DATA_REGISTRY.filter((t) => EXPORT_SECTION_KIND[t.key] === "data");
    // Plain reads by user id, one at a time so a page load holds one pool connection, and no
    // transaction: a yes or no needs no consistent snapshot, and nothing here can write.
    // Split costs groups are in the export's notes, not a section, and count as data all the same.
    let found = await this.dataSource
      .getRepository(SplitPerson)
      .exists({ where: { memberUserId: userId } });
    for (const table of tables) {
      const repo = this.dataSource.getRepository(table.entity);
      if (await repo.exists({ where: rowsOfUser(table, userId) })) {
        found = true;
      }
    }
    return found;
  }

  private registryByKey(): Map<AccountExportKey, UserDataTable> {
    return new Map<AccountExportKey, UserDataTable>(USER_DATA_REGISTRY.map((t) => [t.key, t]));
  }

  private withDeadline(rawWrite: ExportWriter, deadlineMs: number): ExportWriter {
    // A slow (or stalled) client must not hold a pool connection inside an open transaction: every
    // write is raced against one overall deadline, and missing it aborts the export, which rolls
    // the transaction back and frees the connection. The caller then cuts the response.
    const deadline = Date.now() + deadlineMs;
    return async (chunk) => {
      const left = deadline - Date.now();
      if (left <= 0) {
        throw new ExportDeadlineError();
      }
      let timer: NodeJS.Timeout | undefined;
      try {
        await Promise.race([
          rawWrite(chunk),
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new ExportDeadlineError()), left);
          }),
        ]);
      } finally {
        clearTimeout(timer);
      }
    };
  }

  private async runReadOnlyExport(
    userId: string,
    fn: (manager: EntityManager) => Promise<void>,
  ): Promise<void> {
    // N3: the audit row is written BEFORE the first byte of the export, on its own connection (the
    // export transaction below is read only). If the insert fails, this throws before anything has
    // been written to the response, so the caller answers with the standard error. So an export is
    // never delivered without a record. The reverse can happen: a record may exist for an export
    // that then failed mid-stream.
    // In a transaction of its own, so a signed-in request's insert takes the write fence.
    await this.dataSource.transaction((manager) =>
      recordAuditEvent(manager, { userId, action: "user.exported" }),
    );
    // Outside the write fence: the fence needs READ COMMITTED, and this transaction is read only.
    await withoutWriteFence(() =>
      this.dataSource.transaction("REPEATABLE READ", async (manager) => {
        await manager.query("SET TRANSACTION READ ONLY");
        // Server-side backstops, scoped to this transaction only.
        await manager.query(`SET LOCAL statement_timeout = ${EXPORT_STATEMENT_TIMEOUT_MS}`);
        await manager.query(
          `SET LOCAL idle_in_transaction_session_timeout = ${EXPORT_IDLE_IN_TRANSACTION_TIMEOUT_MS}`,
        );
        await fn(manager);
      }),
    );
  }

  /**
   * Reads the caller's rows of one table, a page at a time, and hands each one to `onRow` already
   * shaped by `exportRow` (the single place JSON and CSV get their values from). An `object` table
   * yields at most one row.
   */
  private async forEachExportRow(
    manager: EntityManager,
    table: UserDataTable,
    userId: string,
    pending: Array<PendingReceiptRow>,
    onRow: (row: ExportRow) => Promise<void>,
  ): Promise<void> {
    const { orderBy, batchSize, shape } = table.export;
    const repo = manager.getRepository(table.entity);
    const where = rowsOfUser(table, userId);
    const select: Record<string, boolean> = Object.fromEntries(
      storedExportColumns(table).map((c) => [c, true]),
    );
    // A receipt file is read from object storage by its key (not itself exported).
    const hasReceipts = RECEIPT_KEYS.includes(table.key);
    if (hasReceipts) {
      select.receiptKey = true;
    }
    // A row with a stored object waits in `pending` for its file; every other row goes now.
    const emit = async (row: ExportRow) => {
      const shaped = exportRow(table, row);
      const { receiptKey: key, id: recordId } = row;
      if (hasReceipts && typeof key === "string" && typeof recordId === "string") {
        pending.push({ row: shaped, key, recordId });
        return;
      }
      await onRow(shaped);
    };
    const order = Object.fromEntries(orderBy.map((c) => [c, "ASC"])) as FindOptionsOrder<never>;

    if (shape === "object") {
      const row = await repo.findOne({ where, select, order });
      if (row) {
        await emit(row);
      }
      return;
    }

    for (let skip = 0; ; skip += batchSize) {
      const rows = await repo.find({ where, select, order, skip, take: batchSize });
      for (const row of rows) {
        await emit(row);
      }
      if (rows.length < batchSize) {
        break;
      }
    }
  }

  /**
   * After the read transaction: each pending row with its receipt file, one at a time (one
   * file in memory at once), in the order they were read.
   */
  private async forEachPendingReceipt(
    pending: ReadonlyArray<PendingReceiptRow>,
    onRow: (row: ExportRow) => Promise<void>,
  ): Promise<void> {
    for (const { row, key, recordId } of pending) {
      await onRow({ ...row, receiptData: await this.storedReceiptData(key, recordId) });
    }
  }

  /**
   * A row's receipt file from object storage, decrypted for that row, as the base64 data
   * URL the export's `receiptData` has always carried. An object that is missing, does not decrypt
   * for this row or is of no allowed type gives null and is logged (no ids): the file is gone or
   * damaged for good, and the rest of the export still reaches the person. A bucket that fails or
   * times out is thrown, so the export aborts rather than arrive looking complete without files.
   */
  private async storedReceiptData(key: string, recordId: string): Promise<string | null> {
    const bytes = await getReceiptObject(this.receiptStore, key, recordId);
    const mime = bytes ? sniffReceiptMime(bytes) : null;
    if (!bytes || !mime) {
      this.logger.warn("export: a receipt object was missing or unreadable; exported as null");
      return null;
    }
    return `data:${mime};base64,${bytes.toString("base64")}`;
  }

  /** Reads a section in the snapshot, to be written once the read transaction has ended. */
  private async holdSection(
    manager: EntityManager,
    table: UserDataTable,
    userId: string,
    { rows, pending }: HeldSection,
  ): Promise<void> {
    await this.forEachExportRow(manager, table, userId, pending, async (row) => {
      rows.push(row);
    });
  }

  private async forEachHeldRow(
    { rows, pending }: HeldSection,
    onRow: (row: ExportRow) => Promise<void>,
  ): Promise<void> {
    for (const row of rows) {
      await onRow(row);
    }
    await this.forEachPendingReceipt(pending, onRow);
  }

  private async writeSection(
    manager: EntityManager,
    table: UserDataTable,
    userId: string,
    write: ExportWriter,
    pending: Array<PendingReceiptRow>,
  ): Promise<void> {
    if (table.export.shape === "object") {
      let found = false;
      await this.forEachExportRow(manager, table, userId, pending, async (row) => {
        found = true;
        await write(JSON.stringify(row));
      });
      if (!found) {
        await write("null");
      }
      return;
    }

    await write("[");
    let first = true;
    await this.forEachExportRow(manager, table, userId, pending, async (row) => {
      await write(`${first ? "" : ","}${JSON.stringify(row)}`);
      first = false;
    });
    await write("]");
  }

  private async writeCsvSection(
    manager: EntityManager,
    table: UserDataTable,
    userId: string,
    write: ExportWriter,
    pending: Array<PendingReceiptRow>,
    toCells: (row: ExportRow) => ExportRow = (row) => row,
  ): Promise<void> {
    const { columns } = table.export;
    await write(formatCsvRow(columns));
    await this.forEachExportRow(manager, table, userId, pending, async (row) => {
      const cells = toCells(row);
      await write(formatCsvRow(columns.map((c) => cells[c])));
    });
  }
}

/** The notes every whole export starts with: what the file is, then what no section holds. */
async function exportNotes(manager: EntityManager, userId: string): Promise<Array<string>> {
  return [
    ...EXPORT_NOTES,
    ...(await withDisplayCurrency(
      await personCurrency(manager.getRepository(UserProfile), userId),
      () => householdNotes(manager, userId),
    )),
    ...(await splitCostsNotes(manager, userId)),
    ...(await plusSharingNotes(manager, userId)),
    ...(await viewAccessNotes(manager, userId)),
  ];
}

/** An export row with every value a spreadsheet cell cannot hold replaced by where to find it. */
function spreadsheetRow(row: ExportRow): ExportRow {
  return Object.fromEntries(
    Object.entries(row).map(([column, value]) => {
      if (column === "receiptData" && value !== null) {
        return [column, RECEIPT_IN_JSON_FILE];
      }
      const text = typeof value === "object" && value !== null ? JSON.stringify(value) : value;
      return [
        column,
        typeof text === "string" && sanitizeCsvFormula(text).length > SPREADSHEET_CELL_MAX
          ? TOO_LONG_FOR_SPREADSHEET
          : value,
      ];
    }),
  );
}

const day = (value: Date): string => value.toISOString().slice(0, 10);

/** Row shapes of the note queries below, as `pg` returns them (timestamps as Date). */
const HouseholdMemberRow = z.object({
  joined_at: z.date(),
  shares_retirement_estimate: z.boolean(),
  shares_income_comparison: z.boolean(),
  shares_housing_line: z.boolean(),
  retirement_estimate: z.unknown(),
  slot: z.number(),
  retirement_target_yearly_gbp: z.string().nullable(),
  income_comparison_higher_slot: z.number().nullable(),
  income_comparison_worked_out_at: z.date().nullable(),
});
const POUNDS = () => moneyFormat(2);
const HouseholdInvitationRow = z.object({ expires_at: z.date() });
const HouseholdSharedAccountRow = z.object({
  account_id: z.string(),
  shares_from: z.string(),
  includes_past: z.boolean(),
});
const HouseholdSharedBudgetEntryRow = z.object({ budget_entry_id: z.string() });
const HouseholdAccountMatchRow = z.object({ account_id: z.string() });

/**
 * The stored columns an export reads: the exported ones that are not derived, plus each column a
 * derived field is computed from. A derived name is never selected, since it has no column.
 */
function storedExportColumns(table: UserDataTable): Array<string> {
  const derived = table.export.derived ?? {};
  const stored = table.export.columns.filter((c) => !Object.hasOwn(derived, c));
  const sources = Object.values(derived).map((d) => d.from);
  return [...new Set([...stored, ...sources])];
}

function jsonOrStoredText(text: string): z.core.util.JSONType {
  try {
    return z.json().parse(JSON.parse(text));
  } catch {
    return text;
  }
}

/**
 * One export row: the table's allow-listed columns in order, derived fields computed, missing
 * values as null, and a tax
 * record's encrypted receipt decrypted (SEC-D, L4) and the names in a change set's undo data read
 * as the accounts and goals sections read them, so neither the JSON nor the CSV ever carries the
 * ciphertext envelope.
 */
function exportRow(table: UserDataTable, row: ExportRow): ExportRow {
  const derived = table.export.derived ?? {};
  return Object.fromEntries(
    table.export.columns.map((c) => {
      const val = row[c];
      // A field with no column of its own (E36 D2): computed from the stored one it names.
      const rule = Object.hasOwn(derived, c) ? derived[c] : undefined;
      if (rule) {
        return [c, rule.compute(row[rule.from])];
      }
      if (
        table.key === "taxRecords" &&
        c === "receiptData" &&
        typeof val === "string" &&
        isEncryptedToken(val) &&
        typeof row.id === "string"
      ) {
        return [c, decryptReceiptData(val, row.id)];
      }
      // The names a change set's undo data keeps as stored, read as the other sections read them.
      if (table.key === "importBatches" && c === "revertData") {
        const stored = z.json().safeParse(val ?? null);
        return [c, stored.success ? revertDataForExport(stored.data) : (val ?? null)];
      }
      if (table.key === "plans" && c === "changes" && typeof val === "string") {
        return [c, jsonOrStoredText(val)];
      }
      // A budget line linked to a saved fact stores no amount of its own: its stored 0 is never
      // a figure, so the export says so with null. The fact itself is in the profile section.
      if (table.key === "budgetEntries" && c === "amount" && row.linkKind) {
        return [c, null];
      }
      return [c, val ?? null];
    }),
  );
}

/**
 * Flump Plus for two (`plus_members`, `plus_invitations`) as notes, from the person's own side only:
 * never who the other person is.
 */
async function plusSharingNotes(manager: EntityManager, userId: string): Promise<Array<string>> {
  const places = parseRows(
    "export.plus-members",
    z.object({ pays: z.boolean(), joined_at: z.date(), ends_at: z.date().nullable() }),
    await manager.query(
      `SELECT "payer_user_id" = $1 AS "pays", "joined_at", "ends_at" FROM "plus_members"
       WHERE "payer_user_id" = $1 OR "member_user_id" = $1 ORDER BY 1`,
      [userId],
    ),
  );
  const links = parseRows(
    "export.plus-invitations",
    z.object({ expires_at: z.date() }),
    await manager.query(`SELECT "expires_at" FROM "plus_invitations" WHERE "payer_user_id" = $1`, [
      userId,
    ]),
  );
  return [
    ...places.map((p) => {
      const ends = p.ends_at ? ` That ends on ${day(p.ends_at)}.` : "";
      return p.pays
        ? `Flump Plus for two: a second person joined your plan on ${day(p.joined_at)}.${ends}`
        : `Flump Plus for two: you joined a plan somebody else pays for on ${day(p.joined_at)}.${ends}`;
    }),
    ...links.map(
      (l) =>
        `Flump Plus for two: your open link for a second person stops working on ${day(l.expires_at)}.`,
    ),
  ];
}

const PART_NAMES: Record<ViewAccessPartKey, string> = {
  pay: "pay and pension",
  accounts: "accounts and debts",
  budget: "budget",
};
const VIEWER_NAMES: Record<ViewAccessKind, string> = {
  accountant: "accountant",
  adviser: "adviser",
  other: "someone else",
};

/**
 * View-only access (USER_LINKED_TABLES). For access the person gave, everything they chose and when
 * it was used. For access they were given, who they are to the other person and the dates: never who
 * that person is, what they shared or any figure of theirs, which are that person's own data.
 */
async function viewAccessNotes(manager: EntityManager, userId: string): Promise<Array<string>> {
  const rows = await manager.getRepository(ViewAccess).find({
    where: [{ giverUserId: userId }, { viewerUserId: userId }],
    order: { createdAt: "ASC", id: "ASC" },
  });
  return rows.map((row) => {
    const looked =
      row.firstLookedOn && row.lastLookedOn
        ? ` First looked on ${row.firstLookedOn} and last on ${row.lastLookedOn}.`
        : "";
    if (row.giverUserId !== userId) {
      // The same words whether it is open, ran out, or was stopped: a viewer is never told that the
      // other person stopped it.
      return `View-only access: on ${getUkCalendarDate(row.createdAt)} you were given access to look at somebody's finances, as their ${row.kind === "other" ? "chosen viewer" : VIEWER_NAMES[row.kind]}, until ${row.endsOn} at the latest.${looked}`;
    }
    const ends = row.endedOn ? `It ended on ${row.endedOn}.` : `The last day is ${row.endsOn}.`;
    const shown = [
      ...row.parts.map((part) => PART_NAMES[part]),
      ...row.taxYears.map((year) => `Self Assessment records for ${year}`),
    ].join(", ");
    const link = row.linkExpiresAt
      ? ` The link has not been opened and stops working on ${getUkCalendarDate(row.linkExpiresAt)}.`
      : "";
    return `View-only access: on ${getUkCalendarDate(row.createdAt)} you gave access to ${row.email ?? "an address since removed"} (${VIEWER_NAMES[row.kind]}), to see: ${shown}. ${ends}${link}${looked}`;
  });
}

/**
 * The household tables (E34 C3, C4 and C6, USER_LINKED_TABLES) as notes: whether the person is in a
 * household, since when, their own sharing choices (their retirement estimate,
 * the income comparison for the Child Benefit charge, and the ids of their own accounts they
 * share), the household's retirement target (the household's own figure, set by either member, with
 * no word of who set it), the household's last answer to whose income is higher, from the person's
 * own side but with no date: the date it was worked out is often the day the other member opened
 * the pay rise page, so it would show the other person's activity (G4). And when their
 * open invitation link stops working. Never the other person's
 * id, name or items: only rows whose user_id is the person's own are read. Nothing is written for a
 * person with no row. Only the columns the registry lists for export are read.
 */
async function householdNotes(manager: EntityManager, userId: string): Promise<Array<string>> {
  const notes: Array<string> = [];
  const members = parseRows(
    "export.household-members",
    HouseholdMemberRow,
    await manager.query(
      `SELECT m."joined_at", m."shares_retirement_estimate", m."shares_income_comparison",
              m."shares_housing_line", m."retirement_estimate", m."slot", h."retirement_target_yearly_gbp",
              h."income_comparison_higher_slot", h."income_comparison_worked_out_at"
       FROM "household_members" m
       JOIN "households" h ON h."id" = m."household_id"
       WHERE m."user_id" = $1`,
      [userId],
    ),
  );
  for (const m of members) {
    notes.push(
      `Household: you joined a household on ${day(m.joined_at)}.`,
      m.shares_retirement_estimate
        ? "Household retirement: you share your retirement estimate with your household."
        : "Household retirement: you do not share your retirement estimate with your household.",
      m.shares_income_comparison
        ? "Household Child Benefit charge: you let your household compare your income with the other member's."
        : "Household Child Benefit charge: you do not let your household compare your income.",
      m.shares_housing_line
        ? "Household budget: you share the housing line Budget adds from your saved rent or mortgage."
        : "Household budget: you do not share the housing line Budget adds from your saved rent or mortgage.",
    );
    // The figures alone, never when they were worked out (G4), as with the answer below.
    if (m.retirement_estimate) {
      notes.push(
        `Household retirement figures: the figures of yours kept for the household view are ${JSON.stringify(m.retirement_estimate)}.`,
      );
    }
    // Whether an answer is stored, never when: the date would show the other member's activity (G4).
    if (m.income_comparison_worked_out_at !== null) {
      const higher = m.income_comparison_higher_slot;
      notes.push(
        higher === null
          ? "Household Child Benefit charge answer: Flump's last answer was that your incomes were equal."
          : higher === m.slot
            ? "Household Child Benefit charge answer: Flump's last answer was that your income was the higher one."
            : "Household Child Benefit charge answer: Flump's last answer was that the other member's income was the higher one.",
      );
    }
    if (m.retirement_target_yearly_gbp !== null) {
      notes.push(
        `Household retirement target: your household's yearly retirement income target is ${POUNDS().format(Number(m.retirement_target_yearly_gbp))}.`,
      );
    }
  }
  const invitations = parseRows(
    "export.household-invitations",
    HouseholdInvitationRow,
    await manager.query(
      `SELECT "expires_at" FROM "household_invitations" WHERE "inviter_user_id" = $1`,
      [userId],
    ),
  );
  for (const i of invitations) {
    notes.push(
      `Household invitation link: you have an open link that stops working on ${day(i.expires_at)}.`,
    );
  }
  const shared = parseRows(
    "export.household-shared-accounts",
    HouseholdSharedAccountRow,
    await manager.query(
      `SELECT "account_id", to_char("shares_from", 'YYYY-MM') AS "shares_from", "includes_past"
       FROM "household_shared_accounts" WHERE "user_id" = $1 ORDER BY "account_id"`,
      [userId],
    ),
  );
  if (shared.length > 0) {
    notes.push(
      `Household sharing: you share these accounts of yours with your household, by account id: ${shared
        .map(
          (s) =>
            `${s.account_id} (${s.includes_past ? "past balances included" : `balances from ${s.shares_from}`})`,
        )
        .join(", ")}.`,
    );
  }
  const lines = parseRows(
    "export.household-shared-budget-entries",
    HouseholdSharedBudgetEntryRow,
    await manager.query(
      `SELECT "budget_entry_id" FROM "household_shared_budget_entries"
       WHERE "user_id" = $1 ORDER BY "budget_entry_id"`,
      [userId],
    ),
  );
  if (lines.length > 0) {
    notes.push(
      `Household budget: you share these budget lines of yours with your household, by line id: ${lines.map((l) => l.budget_entry_id).join(", ")}.`,
    );
  }
  const matches = parseRows(
    "export.household-account-matches",
    HouseholdAccountMatchRow,
    await manager.query(
      `SELECT "account_id" FROM "household_account_matches"
       WHERE "user_id" = $1 ORDER BY "account_id"`,
      [userId],
    ),
  );
  if (matches.length > 0) {
    notes.push(
      `Household check-in: you matched these accounts of yours to one shared in your household, by account id: ${matches.map((x) => x.account_id).join(", ")}.`,
    );
  }
  return notes;
}
