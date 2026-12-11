import { decryptReceiptBytes, encryptReceiptBytes } from "@flump/banking/server";
import type { EntityManager } from "typeorm";
import { ReceiptObjectDeletion } from "../entities/receipt-object-deletion.entity";
import { newReceiptKey } from "./receipt-object-store";
import type { ReceiptObjectStore } from "./receipt-object-store";

/**
 * How long a new object waits before the clean-up deletes it when its upload never saved the key
 * on the record (the process stopped, the save failed, the account was erased meanwhile). Far
 * longer than an upload takes, so a slow upload is never deleted under it.
 */
export const UNCLAIMED_RECEIPT_GRACE_MS = 60 * 60 * 1000;

type Queryable = Pick<EntityManager, "query">;

/**
 * Picks a new object key and queues it for deletion an hour from now, in its own statement
 * (committed before the object exists). The transaction that saves the key on its record removes
 * the entry (`claimReceiptKey`); if that never happens, the clean-up deletes the object.
 */
export async function reserveReceiptKey(db: Queryable, now: Date = new Date()): Promise<string> {
  const key = newReceiptKey();
  await db.query(
    `INSERT INTO "receipt_object_deletions" ("object_key", "due_at") VALUES ($1, $2)`,
    [key, new Date(now.getTime() + UNCLAIMED_RECEIPT_GRACE_MS)],
  );
  return key;
}

/** Inside the transaction that saves `key` on its record: the object is kept. */
export async function claimReceiptKey(manager: EntityManager, key: string): Promise<void> {
  await manager.getRepository(ReceiptObjectDeletion).delete({ objectKey: key });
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
 * The decrypted file stored under `key` for this record, or null when there is no object. Throws
 * when the object does not decrypt for this record (another record's object, a wrong key, damage).
 */
export async function getReceiptObject(
  store: ReceiptObjectStore,
  key: string,
  recordId: string,
): Promise<Buffer | null> {
  const sealed = await store.get(key);
  return sealed ? decryptReceiptBytes(sealed, recordId) : null;
}
