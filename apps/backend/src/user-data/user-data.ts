import { Raw } from "typeorm";
import type { DataSource, EntityManager, FindOptionsWhere, ObjectLiteral } from "typeorm";

/**
 * What a product tells the shared server about its tables, so that account deletion, the data
 * export and the write fence (modules/privacy) work without knowing them. The composition root
 * passes one `UserData` to `UserDataModule.forRoot`.
 */

/** A column's value as TypeORM reads it, or as the export writes it. */
export type StoredValue =
  | string
  | number
  | boolean
  | Date
  | null
  | undefined
  | ReadonlyArray<StoredValue>
  | { readonly [key: string]: StoredValue };

/** One row as the export writes it: column name to value. */
export type ExportRow = Record<string, StoredValue>;

/** Row counts per table, for audit events. Counts only, never values. */
export type RemovedCounts = Record<string, number>;

/**
 * What "reset all financial data" does to a table (BE-04, M-PRIV1).
 * - `financial-clear`: every row of the user's is deleted (for the profile: the financial fields
 *   are set back to their defaults and the row stays).
 * - `revoke`: the rows are credentials; deleting them revokes them.
 * - `keep`: the rows survive a reset. Account deletion still removes them.
 */
type ResetHandling = {
  kind: "financial-clear" | "revoke" | "keep";
  reason: string;
};

type Columns<E> = ReadonlyArray<keyof E & string>;

/**
 * An export field that is not stored but computed from a stored column of the same row, so the
 * export document keeps a field the API contract promises after its column was dropped.
 */
interface DerivedExportColumn<E> {
  /** The stored column it is computed from; read even when it is not itself exported. */
  from: keyof E & string;
  /** Turns the stored value into the exported one. */
  compute: (stored: unknown) => string | null;
  /** Why the field is derived rather than stored. */
  reason: string;
}

/** One table of a user's data. `D` names its derived export fields, if any, and `K` its section. */
export interface UserDataTable<
  E extends ObjectLiteral = ObjectLiteral,
  D extends string = string,
  K extends string = string,
> {
  entity: new () => E;
  /** Key in the export document and in the audit counts (`removed`). */
  key: K;
  /**
   * Set when the rows belong to a business and not to a person, so the table has no `userId`: the
   * column that names the business. Its owner is then the user. Every read and delete goes through
   * `rowsOfUser`, which knows both kinds.
   */
  businessColumn?: keyof E & string;
  /**
   * Account deletion removes every row that is the user's. Always true: it is here so the
   * coverage test can read one explicit decision per table.
   */
  deleteOnErasure: true;
  export: {
    /** `object`: at most one row, exported as an object or null. `rows`: an array. */
    shape: "object" | "rows";
    /**
     * Allow-list of properties written to the export, in this order: stored columns, and the
     * names in `derived`.
     */
    columns: ReadonlyArray<(keyof E & string) | NoInfer<D>>;
    /** Export fields computed from a stored column instead of read from one of their own. */
    derived?: Readonly<Record<D, DerivedExportColumn<E>>>;
    /** Properties deliberately left out, each with the reason. With `columns`, covers every column. */
    excluded: Partial<Record<keyof E & string, string>>;
    /** Stable order for paging. */
    orderBy: Columns<E>;
    /** Rows read per page. Small where a row can be large (receipts are up to 5 MB). */
    batchSize: number;
    /**
     * `data`: something the person gave, or that is held about them. `bookkeeping`: what the
     * product keeps about the account itself (audit trail, consents, retry keys). Only `data`
     * counts as "something to export" for the terms screen; the export writes both.
     */
    holds: "data" | "bookkeeping";
    /** Turns a stored value into the exported one, where the two differ, by exported column. */
    exported?: Partial<
      Record<keyof E & string, (stored: StoredValue, row: ExportRow) => StoredValue>
    >;
    /**
     * Set when a row can have a file in object storage, under its `receiptKey` column. The file is
     * exported as `receiptData`. These sections come last in the document (AccountExportService).
     */
    receiptFiles?: true;
  };
  reset: ResetHandling;
  /**
   * Where each column sits in the value map (docs/system/value-map.yaml), for the "One home per
   * value" check (scripts/check-value-map.ts). Either every column is tied to the id of the fact it
   * holds or listed as holding no fact, with the reason; or the whole table holds no fact about the
   * user. user-data-registry.spec.ts checks that every column is covered exactly once.
   */
  valueMap: ValueMapTie<E>;
}

/** A column's place in the value map: the id of the fact it holds, or why it holds none. */
type ValueMapTie<E> =
  | {
      facts: Partial<Record<keyof E & string, string>>;
      notFacts: Partial<Record<keyof E & string, string>>;
    }
  | {
      noUserFacts: string;
      /** Every column, listed so that a new column on the table still has to be placed. */
      columns: ReadonlyArray<keyof E & string>;
    };

/**
 * A table that links to a user but is not a section of the export document (the sections are fixed
 * by the API contract): the household and Split costs tables. Erasure, export and reset are each decided
 * here and applied explicitly by account deletion and the export; user-data-registry.spec.ts and
 * the real-Postgres coverage test hold them to the same column-by-column rules as the registry.
 */
export interface UserLinkedTable<E extends ObjectLiteral = ObjectLiteral> {
  entity: new () => E;
  /** The one column that holds the user's id. */
  userColumn: keyof E & string;
  /**
   * For a row that names two people (who pays for whose Flump Plus): the column with the other
   * one's id. Erasing either person deletes the row, so only with `delete-rows`, unless
   * `keptWithoutSecond` says otherwise.
   */
  secondUserColumn?: keyof E & string;
  /**
   * The row is the first person's own record and stays when the second is erased: which function
   * takes the second person out of it, and why it stays.
   */
  keptWithoutSecond?: string;
  /**
   * `delete-rows`: the rows are the user's; erasure deletes them. `blank-column`: the rows are not
   * the user's (a shared group's); erasure sets `userColumn` to null and keeps the row.
   */
  erasure: "delete-rows" | "blank-column";
  export: {
    /** Where the user's link appears in the export instead of a section of its own. */
    via: string;
    /** Properties described there. */
    columns: Columns<E>;
    /** Properties deliberately left out, each with the reason. With `columns`, covers every column. */
    excluded: Partial<Record<keyof E & string, string>>;
  };
  reset: ResetHandling;
  valueMap: ValueMapTie<E>;
}

/**
 * Checks an entry against its own entity's columns, then widens it for the shared list. One name
 * for both kinds, so scripts/check-value-map.ts reads every `table({ entity, valueMap })` entry.
 */
export function table<E extends ObjectLiteral, K extends string, D extends string = never>(
  t: UserDataTable<E, D, K>,
): UserDataTable<ObjectLiteral, string, K>;
export function table<E extends ObjectLiteral>(t: UserLinkedTable<E>): UserLinkedTable;
export function table<T>(t: T): T {
  return t;
}

const inBusinessOwnedByUser = (column: string) =>
  `${column} IN (SELECT "id" FROM "businesses" WHERE "user_id" = :businessOwner)`;

/**
 * The rows of `t` that are the user's: how account deletion, the reset and the export pick
 * them, whether the table names the user or a business.
 */
export function rowsOfUser(
  t: Pick<UserDataTable, "businessColumn">,
  userId: string,
): FindOptionsWhere<ObjectLiteral> {
  if (!t.businessColumn) {
    return { userId };
  }
  return { [t.businessColumn]: Raw(inBusinessOwnedByUser, { businessOwner: userId }) };
}

/** Why a user id column is left out of a section. */
export const GIVEN_ONCE = "the same for every row; given once as the document's userId";

/** Reasons for columns that hold no fact about the user, shared by the valueMap entries. */
export const ROW_ID = "the row's own id";
export const OWNER = "the owner of the row";
export const WRITTEN_AT = "when the row was written, kept by the database";

/**
 * Something an erasure does besides deleting the rows of each table, such as leaving a group that
 * stays for the others in it. Runs in the erasure's transaction, twice, so it is safe to repeat.
 */
export interface ErasureStep {
  /** Names the step's own log line, `account_deleted_<name>`. */
  name: string;
  /** Returns what the log line counts, empty for no line. Never an id, a name or a value. */
  run(manager: EntityManager, userId: string): Promise<Readonly<Record<string, number>>>;
}

/** Everything a product declares about the data it holds on a person. */
export interface UserData {
  /** One entry per section of the export, in deletion order: children before parents. */
  tables: ReadonlyArray<UserDataTable>;
  /** The tables that link to a person and are not a section of the export. */
  linkedTables: ReadonlyArray<UserLinkedTable>;
  /**
   * Tables with no entity that reference one of `tables`, each erased by an ON DELETE CASCADE from
   * that parent (a table name), with the reason they are not exported.
   */
  cascadeOnlyTables: Readonly<Record<string, { parent: string; reason: string }>>;
  export: {
    schemaVersion: number;
    /** The document's section keys, in order. Each has one entry in `tables`. */
    sections: ReadonlyArray<string>;
    /** What the file is, and what no section holds, read inside the export's snapshot. */
    notes(manager: EntityManager, userId: string): Promise<Array<string>>;
    /** Whether the notes hold something of the person's that no section does. */
    holdsMore(dataSource: DataSource, userId: string): Promise<boolean>;
  };
  erasure: {
    assertAllowed(manager: Pick<EntityManager, "query">, userId: string): Promise<void>;
    /** Before any table is swept, in this order. */
    beforeTables: ReadonlyArray<ErasureStep>;
    /** After the tables, and before the linked tables, in this order. */
    afterTables: ReadonlyArray<ErasureStep>;
    /**
     * Rows that hang off the person's own rows but could carry another user id, removed before the
     * tables are swept. Returns the counts by table key.
     */
    removeStrays(manager: EntityManager, userId: string): Promise<RemovedCounts>;
  };
}

/** The DI token of the product's `UserData`. */
export const USER_DATA = Symbol("USER_DATA");

/**
 * What the product does with outside services before an erasure deletes its own copy, such as
 * revoking consent at a bank. Called outside the transaction. A failure never blocks the erasure.
 */
export interface BeforeErasure {
  run(userId: string): Promise<void>;
}

/** The DI token of the product's `BeforeErasure`. */
export const BEFORE_ERASURE = "BEFORE_ERASURE";
