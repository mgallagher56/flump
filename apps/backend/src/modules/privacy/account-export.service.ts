import { PRODUCT } from "@flump/product";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { DataSource } from "typeorm";
import type { EntityManager, FindOptionsOrder } from "typeorm";
import { recordAuditEvent } from "../../audit/audit-events";
import { RECEIPT_OBJECT_STORE } from "../../receipts/receipt-object-store";
import type { ReceiptObjectStore } from "../../receipts/receipt-object-store";
import { getReceiptObject } from "../../receipts/receipt-objects";
import { sniffReceiptMime } from "../../security/receipt-validation";
import { rowsOfUser, USER_DATA } from "../../user-data/user-data";
import type { ExportRow, UserData, UserDataTable } from "../../user-data/user-data";
import { formatCsvRow, sanitizeCsvFormula } from "./csv-export";
import { withoutWriteFence } from "./user-data-lock";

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
  return `${PRODUCT.fileSlug}-export-${now.toISOString().slice(0, 10)}.json`;
}

/** `YYYY-MM-DD` (UTC) for the CSV download's file name. */
export function csvExportFileName(now: Date, section?: string): string {
  const date = now.toISOString().slice(0, 10);
  return section
    ? `${PRODUCT.fileSlug}-export-${section}-${date}.csv`
    : `${PRODUCT.fileSlug}-export-${date}.csv`;
}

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
  table: UserDataTable;
  rows: Array<ExportRow>;
  pending: Array<PendingReceiptRow>;
}

/**
 * Writes the caller's data export (BE-04, finding H9) as one JSON document, streamed: the envelope
 * first, then each table a page at a time, so no table is ever held in memory whole. Only the
 * caller's rows, and only each table's allow-listed columns (see the registry), are read.
 *
 * The reads run in one REPEATABLE READ, READ ONLY transaction, so the document is a consistent
 * snapshot even while the person keeps using the app. Receipt files in object storage are the one
 * exception: the snapshot notes each record's key, and the files are fetched and written once the
 * transaction has ended (sections with files come last for that reason), so a bucket never holds
 * a database connection and a full receipt allowance fits its own deadline.
 */
@Injectable()
export class AccountExportService {
  private readonly logger = new Logger(AccountExportService.name);

  constructor(
    private readonly dataSource: DataSource,
    @Inject(RECEIPT_OBJECT_STORE) private readonly receiptStore: ReceiptObjectStore,
    @Inject(USER_DATA) private readonly userData: UserData,
  ) {}

  async writeExport(
    userId: string,
    rawWrite: ExportWriter,
    now: Date = new Date(),
    deadlineMs: number = EXPORT_DEADLINE_MS,
    receiptsDeadlineMs: number = EXPORT_RECEIPTS_DEADLINE_MS,
  ): Promise<void> {
    const tables = this.tablesInOrder();
    // Written after the read transaction, with their files: the first is left open when it ends,
    // for its rows with a file, and the rest are held whole.
    const [streamed, ...heldTables] = tables.filter((t) => t.export.receiptFiles);
    const held = heldTables.map((table): HeldSection => ({ table, rows: [], pending: [] }));
    const write = this.withDeadline(rawWrite, deadlineMs);
    const pending: Array<PendingReceiptRow> = [];
    let first = true;
    await this.runReadOnlyExport(userId, async (manager) => {
      const head = {
        schemaVersion: this.userData.export.schemaVersion,
        exportedAt: now.toISOString(),
        userId,
        notes: await this.userData.export.notes(manager, userId),
      };
      // The envelope without its closing brace, then each section appended to it.
      await write(JSON.stringify(head).slice(0, -1));
      for (const table of tables.filter((t) => !t.export.receiptFiles)) {
        await write(`,${JSON.stringify(table.key)}:`);
        await this.writeSection(manager, table, userId, write, pending);
      }
      if (streamed) {
        await write(`,${JSON.stringify(streamed.key)}:[`);
        await this.forEachExportRow(manager, streamed, userId, pending, async (row) => {
          await write(`${first ? "" : ","}${JSON.stringify(row)}`);
          first = false;
        });
      }
      for (const section of held) {
        await this.forEachExportRow(
          manager,
          section.table,
          userId,
          section.pending,
          async (row) => {
            section.rows.push(row);
          },
        );
      }
    });
    const late = this.withDeadline(rawWrite, receiptsDeadlineMs);
    const lateRow = async (row: ExportRow) => {
      await late(`${first ? "" : ","}${JSON.stringify(row)}`);
      first = false;
    };
    await this.forEachPendingReceipt(pending, lateRow);
    if (streamed) {
      await late("]");
    }
    for (const section of held) {
      await late(`,${JSON.stringify(section.table.key)}:[`);
      first = true;
      await this.forEachHeldRow(section, lateRow);
      await late("]");
    }
    await late("}");
  }

  /**
   * Streams the caller's data export as RFC 4180 CSV with formula-injection protection. When
   * `section` is specified, writes a single table with its header row; when omitted, writes the
   * spreadsheet the apps offer: the same notes as the JSON document, then every section in
   * document order. A spreadsheet cell cannot hold a file, so there a receipt (and any other
   * value too long for a cell) is replaced by words that send the person to the JSON file. Writes
   * the `user.exported` audit row before the first byte.
   */
  async writeCsvExport(
    userId: string,
    rawWrite: ExportWriter,
    options: { section?: string; deadlineMs?: number; receiptsDeadlineMs?: number } = {},
  ): Promise<void> {
    const {
      section,
      deadlineMs = EXPORT_DEADLINE_MS,
      receiptsDeadlineMs = EXPORT_RECEIPTS_DEADLINE_MS,
    } = options;
    const sectionTable = section === undefined ? undefined : this.tableOf(section);
    const write = this.withDeadline(rawWrite, deadlineMs);
    const pending: Array<PendingReceiptRow> = [];
    await this.runReadOnlyExport(userId, async (manager) => {
      if (sectionTable) {
        await this.writeCsvSection(manager, sectionTable, userId, write, pending);
        return;
      }
      await write(`${BYTE_ORDER_MARK}${formatCsvRow(["section", "notes"])}`);
      for (const note of [
        SPREADSHEET_NOTE,
        ...(await this.userData.export.notes(manager, userId)),
      ]) {
        await write(formatCsvRow([note]));
      }
      for (const table of this.tablesInOrder()) {
        await write(`\r\n${formatCsvRow(["section", table.key])}`);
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
    const columns = sectionTable?.export.columns;
    if (columns && pending.length > 0) {
      const late = this.withDeadline(rawWrite, receiptsDeadlineMs);
      await this.forEachPendingReceipt(pending, async (row) => {
        await late(formatCsvRow(columns.map((c) => row[c])));
      });
    }
  }

  /**
   * Whether the caller has any row in a section that `holds` data, read from the same
   * registry tables the export walks. Every data section is checked, without stopping at the first
   * hit, so the time taken says nothing about which section holds data. No audit row (nothing is
   * exported), and only the caller's own rows.
   */
  async hasExportableData(userId: string): Promise<boolean> {
    const tables = this.userData.tables.filter((t) => t.export.holds === "data");
    // Plain reads by user id, one at a time so a page load holds one pool connection, and no
    // transaction: a yes or no needs no consistent snapshot, and nothing here can write.
    let found = await this.userData.export.holdsMore(this.dataSource, userId);
    for (const table of tables) {
      const repo = this.dataSource.getRepository(table.entity);
      if (await repo.exists({ where: rowsOfUser(table, userId) })) {
        found = true;
      }
    }
    return found;
  }

  private tableOf(key: string): UserDataTable {
    const table = this.userData.tables.find((t) => t.key === key);
    if (!table) {
      throw new Error(`export section ${key} has no registry table`);
    }
    return table;
  }

  /** The document's sections in order: the declared order, with those that have files last. */
  private tablesInOrder(): Array<UserDataTable> {
    const tables = this.userData.export.sections.map((key) => this.tableOf(key));
    return [
      ...tables.filter((t) => !t.export.receiptFiles),
      ...tables.filter((t) => t.export.receiptFiles),
    ];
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
    const hasReceipts = table.export.receiptFiles === true;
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

/**
 * One export row: the table's allow-listed columns in order, derived fields computed, values the
 * table reads differently from how it stores them (`exported`: a decrypted receipt, the names in
 * undo data), and missing values as null.
 */
function exportRow(table: UserDataTable, row: ExportRow): ExportRow {
  const { derived = {}, exported = {}, columns } = table.export;
  return Object.fromEntries(
    columns.map((c) => {
      // A field with no column of its own (E36 D2): computed from the stored one it names.
      const rule = Object.hasOwn(derived, c) ? derived[c] : undefined;
      if (rule) {
        return [c, rule.compute(row[rule.from])];
      }
      const read = Object.hasOwn(exported, c) ? exported[c] : undefined;
      return [c, (read ? read(row[c], row) : row[c]) ?? null];
    }),
  );
}
