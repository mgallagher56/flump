import { decryptReceiptBytes, encryptReceiptBytes } from "@flump/banking/server";
import type { EntityManager } from "typeorm";
import { newReceiptKey } from "./receipt-object-store";
import type { ReceiptObjectStore } from "./receipt-object-store";

/**
 * How long a new object waits before the clean-up deletes it when its upload never saved the key
 * on the record (the process stopped, the save failed, the account was erased meanwhile). Far
 * longer than an upload takes, so a slow upload is never deleted under it.
 */
export const UNCLAIMED_RECEIPT_GRACE_MS = 60 * 60 * 1000;

type Queryable = Pick<EntityManager, "query">;

/** A key queued for deletion at `dueAt` unless its upload claims it first. */
export interface ReceiptReservation {
  key: string;
  dueAt: Date;
}

/**
 * The upload's queue entry was gone or changed when it came to claim it: the clean-up leased it
 * (and may have deleted the object already) or the upload was abandoned. The save must not happen.
 */
export class ReceiptReservationLostError extends Error {
  override readonly name = "ReceiptReservationLostError";
  constructor() {
    super("The receipt upload's reservation was no longer there to claim");
  }
}

/**
 * Picks a new object key and queues it for deletion an hour from now, in its own statement
 * (committed before the object exists). The transaction that saves the key on its record removes
 * the entry (`claimReceiptKey`); if that never happens, the clean-up deletes the object.
 */
export async function reserveReceiptKey(
  db: Queryable,
  now: Date = new Date(),
): Promise<ReceiptReservation> {
  const reservation = {
    key: newReceiptKey(),
    dueAt: new Date(now.getTime() + UNCLAIMED_RECEIPT_GRACE_MS),
  };
  await db.query(
    `INSERT INTO "receipt_object_deletions" ("object_key", "due_at") VALUES ($1, $2)`,
    [reservation.key, reservation.dueAt],
  );
  return reservation;
}

/**
 * Inside the transaction that saves the key on its record: removes the queue entry, so the object
 * is kept. Only the entry exactly as reserved counts: one the clean-up has leased (a new `due_at`)
 * or that is gone may already have lost its object, so this throws ReceiptReservationLostError and
 * the caller's transaction rolls back.
 */
export async function claimReceiptKey(
  manager: Queryable,
  reservation: ReceiptReservation,
): Promise<void> {
  const [, claimed]: [unknown, number] = await manager.query(
    `DELETE FROM "receipt_object_deletions" WHERE "object_key" = $1 AND "due_at" = $2
     RETURNING "object_key"`,
    [reservation.key, reservation.dueAt],
  );
  if (claimed !== 1) {
    throw new ReceiptReservationLostError();
  }
}

/** An upload that will not save its key: its object is due for deletion now. Never throws. */
export async function abandonReceiptKey(db: Queryable, key: string): Promise<void> {
  await db
    .query(`UPDATE "receipt_object_deletions" SET "due_at" = now() WHERE "object_key" = $1`, [key])
    .catch(() => undefined);
}

/** Encrypts a receipt's bytes for its record and writes them under `key`. */
export async function putReceiptObject(
  store: ReceiptObjectStore,
  key: string,
  recordId: string,
  bytes: Uint8Array,
): Promise<void> {
  await store.put(key, encryptReceiptBytes(bytes, recordId));
}

/**
 * The decrypted file stored under `key` for this record, or null when there is no object or it
 * does not decrypt for this record (another record's object, a wrong key, damage). A store failure
 * (the bucket down or timing out) is thrown, never turned into null: the file may well be there.
 */
export async function getReceiptObject(
  store: ReceiptObjectStore,
  key: string,
  recordId: string,
): Promise<Buffer | null> {
  const sealed = await store.get(key);
  if (!sealed) {
    return null;
  }
  try {
    return decryptReceiptBytes(sealed, recordId);
  } catch {
    return null;
  }
}
