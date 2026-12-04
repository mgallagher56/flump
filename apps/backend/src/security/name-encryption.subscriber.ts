import { randomUUID } from "node:crypto";
import { EventSubscriber } from "typeorm";
import type {
  EntitySubscriberInterface,
  InsertEvent,
  LoadEvent,
  ObjectLiteral,
  UpdateEvent,
} from "typeorm";
import {
  isNameTable,
  NAME_COLUMNS,
  NameCipherError,
  nameEncryptionMode,
  readName,
  writeName,
} from "./name-cipher";
import type { NameColumn, NameTable } from "./name-cipher";

/** The part of TypeORM's EntityMetadata the subscriber reads. */
export interface NameEntityMetadata {
  tableName: string;
  findColumnWithDatabaseName(name: string): { propertyName: string } | undefined;
}

interface ProtectedColumn {
  table: NameTable;
  column: NameColumn<NameTable>;
  property: string;
}

/** Plaintext of the protected column, kept while its ciphertext is written, then put back. */
const pendingPlain = new WeakMap<ObjectLiteral, { property: string; plain: string }>();

function protectedColumn(metadata: NameEntityMetadata | undefined): ProtectedColumn | null {
  if (!metadata) {
    return null;
  }
  const table = metadata.tableName;
  if (!isNameTable(table)) {
    return null;
  }
  const column = NAME_COLUMNS[table];
  const property = metadata.findColumnWithDatabaseName(column)?.propertyName ?? column;
  return { table, column, property };
}

/** The string at `property`; anything else (absent, null, a number) is undefined. */
function textAt(entity: ObjectLiteral, property: string): string | undefined {
  const value: unknown = entity[property];
  return typeof value === "string" ? value : undefined;
}

function idOf(...rows: Array<ObjectLiteral | undefined>): string | undefined {
  for (const row of rows) {
    const id = row ? textAt(row, "id") : undefined;
    if (id) {
      return id;
    }
  }
  return undefined;
}

function encryptInPlace(row: ObjectLiteral, target: ProtectedColumn, id: string | undefined): void {
  const value = textAt(row, target.property);
  if (value === undefined) {
    return;
  }
  // writeName keeps "" and a value already encrypted for this row as they are.
  pendingPlain.set(row, { property: target.property, plain: value });
  row[target.property] = writeName(target.table, target.column, id, value);
}

/** afterLoad: decrypts the protected column in place. Throws on undecryptable ciphertext. */
export function decryptLoadedName(
  metadata: NameEntityMetadata | undefined,
  entity: ObjectLiteral,
): void {
  const target = protectedColumn(metadata);
  if (!target) {
    return;
  }
  const value = textAt(entity, target.property);
  if (value === undefined) {
    return;
  }
  // readName returns the value unchanged when the mode is off.
  entity[target.property] = readName(target.table, target.column, idOf(entity), value);
}

/** beforeInsert: gives the row its id first, then encrypts under it. */
export function encryptInsertedName(
  metadata: NameEntityMetadata | undefined,
  entity: ObjectLiteral | undefined,
): void {
  const target = protectedColumn(metadata);
  if (!target || !entity || nameEncryptionMode(process.env) === "off") {
    return;
  }
  if (!idOf(entity)) {
    entity.id = randomUUID();
  }
  encryptInPlace(entity, target, idOf(entity));
}

/**
 * beforeUpdate: encrypts under the entity's id, or the loaded row's, where writeName also refuses
 * ciphertext that does not decrypt under that row. A values-only update (a query builder or
 * `repo.update`, which TypeORM 1.1.3 passes with no id) that sets a non-empty protected value is
 * refused whatever the value: without the row id its AAD cannot be checked, so a value copied from
 * another row would be stored unverified. Such a write uses `save` or raw SQL with writeName.
 */
export function encryptUpdatedName(
  metadata: NameEntityMetadata | undefined,
  entity: ObjectLiteral | undefined,
  databaseEntity: ObjectLiteral | undefined,
): void {
  const target = protectedColumn(metadata);
  if (!target || !entity || nameEncryptionMode(process.env) === "off") {
    return;
  }
  const id = idOf(entity, databaseEntity);
  const value = textAt(entity, target.property);
  if (id === undefined && value !== undefined && value !== "") {
    throw new NameCipherError(
      "missing_id",
      `${target.table}.${target.column} is updated without its row id; use save, or raw SQL with writeName.`,
    );
  }
  encryptInPlace(entity, target, id);
}

/** afterInsert and afterUpdate: puts the plaintext back on the in-memory entity. */
export function restorePlainName(entity: ObjectLiteral | undefined): void {
  if (!entity) {
    return;
  }
  const pending = pendingPlain.get(entity);
  if (pending) {
    entity[pending.property] = pending.plain;
    pendingPlain.delete(entity);
  }
}

/**
 * Encrypts and decrypts the user-typed names (E36 H4) on every TypeORM entity path: `accounts.name`,
 * `account_goals.label` and `mcp_tokens.name`. A column transformer cannot do this, since it sees
 * the value and not the row id the AAD binds.
 *
 * - afterLoad decrypts (find, findOne, query builder getMany, relations).
 * - beforeInsert gives the row its id first (`id ??= randomUUID()`), then encrypts.
 * - beforeUpdate encrypts; a values-only update of a protected column is refused.
 * - afterInsert and afterUpdate put the plaintext back on the in-memory entity, which services
 *   return.
 *
 * With NAME_ENCRYPTION_MODE unset it does nothing at all. Raw SQL is not seen here: each raw write
 * site calls writeName itself.
 */
@EventSubscriber()
export class NameEncryptionSubscriber implements EntitySubscriberInterface<ObjectLiteral> {
  afterLoad(entity: ObjectLiteral, event?: LoadEvent<ObjectLiteral>): void {
    decryptLoadedName(event?.metadata, entity);
  }

  beforeInsert(event: InsertEvent<ObjectLiteral>): void {
    encryptInsertedName(event.metadata, event.entity);
  }

  beforeUpdate(event: UpdateEvent<ObjectLiteral>): void {
    encryptUpdatedName(event.metadata, event.entity, event.databaseEntity);
  }

  afterInsert(event: InsertEvent<ObjectLiteral>): void {
    restorePlainName(event.entity);
  }

  afterUpdate(event: UpdateEvent<ObjectLiteral>): void {
    restorePlainName(event.entity);
  }
}
