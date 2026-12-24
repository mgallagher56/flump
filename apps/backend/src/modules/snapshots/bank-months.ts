import { isBankFilledMonth } from "@flump/finance-engine";
import { ConflictException } from "@nestjs/common";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import { withChangeRefusal } from "../../changes/change-handler";
import { parseRows } from "../../common/parse-rows";
import { londonYearMonth, monthKey } from "./london-date";

/** What the bank month rule reads of an account. */
export interface BankMonthAccount {
  connectionId: string | null;
  /** The first month the bank sync recorded (YYYY-MM), or null when it has recorded none. */
  firstBankMonth: string | null;
}

/**
 * The one place the bank month rule lives (docs/audit/plans/decisions/
 * 2026-12-24-months-before-a-bank-connection.md). On a bank-connected account the past months from
 * the first one the bank recorded come from the bank and are locked. The months before it are the
 * user's own history and are open, and so is the current month on the London calendar, which the
 * account page's Update balance writes (`upsertCurrentMonthHistory` in `account-writes.ts`).
 * `now` is for tests: callers leave it out and read the clock.
 */
export function isBankMonthLocked(month: string, account: BankMonthAccount, now?: Date): boolean {
  const current = monthKey(londonYearMonth(now));
  return (
    account.connectionId !== null &&
    month !== current &&
    isBankFilledMonth(month, current, account.firstBankMonth)
  );
}

/** The bank month rule's refusal inside a write. */
export const bankMonthLockedError = () =>
  withChangeRefusal(
    new ConflictException({
      code: "conflict",
      message: "Past months the bank recorded on a connected account come from the bank.",
    }),
    "bank_month_locked",
  );

const FirstBankMonthRow = z.object({ account_id: z.string(), first: z.string() });

/** The first month the bank sync recorded for each of these accounts that has one, by account id. */
export async function firstBankMonths(
  em: EntityManager,
  userId: string,
  accounts: ReadonlyArray<{ id: string; connectionId?: string | null }>,
): Promise<Map<string, string>> {
  const ids = accounts.flatMap((a) => (a.connectionId ? [a.id] : []));
  if (ids.length === 0) {
    return new Map();
  }
  const rows = parseRows(
    "snapshots.first-bank-months",
    FirstBankMonthRow,
    await em.query(
      `SELECT "account_id", to_char(min(make_date("year", "month", 1)), 'YYYY-MM') AS "first"
         FROM "account_details"
        WHERE "user_id" = $1 AND "account_id" = ANY($2::uuid[]) AND "source" = 'connected'
        GROUP BY "account_id"`,
      [userId, ids],
    ),
  );
  return new Map(rows.map((row) => [row.account_id, row.first]));
}
