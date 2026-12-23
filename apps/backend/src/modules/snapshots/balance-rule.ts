import type { EntityManager } from "typeorm";

/**
 * Decision 8 option A (system audit slice 4; CH-2, L68): an account's balance today is its newest
 * recorded month. After any write or delete of history rows, this moves `accounts.balance` to the
 * value of the newest `account_details` row of each listed account, in the caller's transaction.
 *
 * - A write to the current month moves the balance, as before.
 * - A write to a past month moves it only when no newer month is recorded (correcting the latest
 *   month after it ends), and never when a newer month exists.
 * - An account with no history rows keeps its balance.
 * - A closed account stays at £0, whatever its months hold.
 *
 * A mortgage or loan with a rate and a regular payment is not projected here: the check-in works
 * its figure forward from this newest record ("Calculated", `calculateCheckInBalance`), which it
 * can only do while the balance equals that record.
 *
 * Only the caller's own accounts are written. The account rows are locked first, in id order, and
 * the newest record is read by the next statement, whose snapshot starts after the lock is held:
 * a concurrent write of a newer month either commits before that read (and is seen) or waits for
 * this transaction and then sets the balance itself, so the balance never lands on an older
 * month. Returns nothing.
 *
 * `options.locked`: the caller already holds every listed account's row lock in this transaction
 * (a change-set write locks its account first), so the lock is not taken again.
 */
export async function syncBalancesToNewestRecord(
  manager: Pick<EntityManager, "query">,
  userId: string,
  accountIds: ReadonlyArray<string>,
  options: { locked?: boolean } = {},
): Promise<void> {
  const ids = [...new Set(accountIds)];
  if (ids.length === 0) {
    return;
  }
  if (options.locked !== true) {
    await manager.query(
      `SELECT "id" FROM "accounts" WHERE "user_id" = $1 AND "id" = ANY($2::uuid[]) ORDER BY "id" FOR UPDATE`,
      [userId, ids],
    );
  }
  await manager.query(
    `UPDATE "accounts" a
        SET "balance" = d."value", "updated_at" = now()
       FROM (SELECT DISTINCT ON ("account_id") "account_id", "value"
               FROM "account_details"
              WHERE "account_id" = ANY($2::uuid[])
              ORDER BY "account_id", "year" DESC, "month" DESC) d
      WHERE a."id" = d."account_id" AND a."user_id" = $1 AND a."closed_on" IS NULL
        AND a."balance" IS DISTINCT FROM d."value"`,
    [userId, ids],
  );
}

/** A money value as numeric(12, 2) text holds it, to the penny. */
const moneyText = (value: number | string): string => Number(value).toFixed(2);

/**
 * One account's balance and recorded months, in memory, as a run of change-set writes moves them
 * one after another (balance-batch-writes.ts): the rule above (`follow`), worked out row by row
 * without a query a row, so each row's undo keeps the balance before and after it exactly as the
 * one-row writes read it. The batch writes the months, then the balance it ends at.
 */
export class BalanceTrail {
  /** The recorded months, by `year * 12 + month - 1`, with their values as stored (text). */
  private readonly months = new Map<number, string>();
  /** The balance as stored, to the penny. */
  balance: string;
  /** Whether any step moved the balance (the account's version moves with it). */
  moved = false;

  constructor(
    balance: number | string,
    months: Iterable<{ year: number; month: number; value: string }>,
    /** A closed account stays at £0: no step moves its balance. */
    private readonly closed = false,
  ) {
    this.balance = moneyText(balance);
    for (const row of months) {
      this.months.set(BalanceTrail.key(row.year, row.month), row.value);
    }
  }

  private static key(year: number, month: number): number {
    return year * 12 + month - 1;
  }

  has(year: number, month: number): boolean {
    return this.months.has(BalanceTrail.key(year, month));
  }

  get hasMonths(): boolean {
    return this.months.size > 0;
  }

  /** Records a month's value (an add, an edit or a put-back). */
  set(year: number, month: number, value: number | string): void {
    this.months.set(BalanceTrail.key(year, month), moneyText(value));
  }

  remove(year: number, month: number): void {
    this.months.delete(BalanceTrail.key(year, month));
  }

  /** syncBalancesToNewestRecord: the balance follows the newest month; none left keeps it. */
  follow(): void {
    let newest: number | null = null;
    for (const key of this.months.keys()) {
      if (newest === null || key > newest) {
        newest = key;
      }
    }
    const value = newest === null ? undefined : this.months.get(newest);
    if (value !== undefined) {
      this.setBalance(value);
    }
  }

  /** Sets the balance, as `SET "balance" = ... WHERE "balance" IS DISTINCT FROM ...` would. */
  setBalance(value: number | string): void {
    if (!this.closed && Number(value) !== Number(this.balance)) {
      this.balance = moneyText(value);
      this.moved = true;
    }
  }
}
