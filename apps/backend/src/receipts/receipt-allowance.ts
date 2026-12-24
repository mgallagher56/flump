import { RECEIPT_ALLOWANCE_BYTES, RECEIPT_ERROR_CODES } from "@flump/api-contract";
import { ConflictException } from "@nestjs/common";
import type { EntityManager } from "typeorm";

type Queryable = Pick<EntityManager, "query">;

/**
 * One receipt upload per person at a time, whatever it is for (a tax record or a business
 * payment), until the transaction ends: two at once cannot both fit under the allowance or the
 * plan limit. Taken before the row's own lock on every path, so two uploads never hold one each
 * and wait on the other.
 */
export async function lockReceiptUploads(em: Queryable, userId: string): Promise<void> {
  await em.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`tax_receipts:${userId}`]);
}

/**
 * Bytes of receipt files the person keeps on tax records and on their business's payments,
 * other than `exceptId`. Receipts still in the legacy `receipt_data` column have no size and count as nothing
 * until the move job stores them.
 */
async function receiptBytesUsed(em: Queryable, userId: string, exceptId: string): Promise<number> {
  const [row] = await em.query<Array<{ used: string }>>(
    `SELECT COALESCE(SUM("receipt_size"), 0)::bigint AS "used" FROM (
       SELECT "receipt_size" FROM "tax_records"
       WHERE "user_id" = $1 AND "receipt_key" IS NOT NULL AND "id" <> $2::uuid
       UNION ALL
       SELECT "receipt_size" FROM "business_payments"
       WHERE "business_id" IN (SELECT "id" FROM "businesses" WHERE "user_id" = $1)
         AND "receipt_key" IS NOT NULL AND "id" <> $2::uuid
     ) AS "receipts"`,
    [userId, exceptId],
  );
  return Number(row?.used ?? 0);
}

/**
 * Refuses a receipt of `size` bytes on row `id` when it would take the person past
 * RECEIPT_ALLOWANCE_BYTES. The row's own current receipt does not count: it is replaced.
 */
export async function assertReceiptAllowance(
  em: Queryable,
  userId: string,
  id: string,
  size: number,
): Promise<void> {
  if ((await receiptBytesUsed(em, userId, id)) + size > RECEIPT_ALLOWANCE_BYTES) {
    throw new ConflictException({
      code: RECEIPT_ERROR_CODES.allowanceFull,
      message: "This file would take you past your receipt space.",
    });
  }
}
