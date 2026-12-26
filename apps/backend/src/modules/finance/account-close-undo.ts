import { ACCOUNT_DETAIL_SOURCES, IsoDate, Uuid } from "@flump/api-contract";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import type { MovedRecord } from "../../changes/change-handler";
import { parseRows } from "../../common/parse-rows";
import type { Account } from "../../entities/account.entity";
import { londonYearMonth } from "../snapshots/london-date";
import { updateAccountIn } from "./account-writes";

const NumericText = z.string().regex(/^-?\d{1,12}(\.\d{1,2})?$/);

const MonthRow = z.strictObject({
  id: z.number().int().positive(),
  value: NumericText,
  asOfDate: IsoDate,
  source: z.enum(ACCOUNT_DETAIL_SOURCES),
  importBatchId: Uuid.nullable(),
});

const LineRow = z.strictObject({
  id: Uuid,
  linkKind: z.string().max(32),
  amount: NumericText,
  category: z.string().max(100),
});

export const CloseUndo = z.strictObject({
  balance: NumericText,
  monthlyContribution: NumericText.nullable(),
  monthId: z.number().int().positive(),
  month: MonthRow.nullable(),
  line: LineRow.nullable(),
});
export type CloseUndo = z.infer<typeof CloseUndo>;

const AccountAmounts = z.object({
  balance: NumericText,
  monthlyContribution: NumericText.nullable(),
});
const Versioned = { updatedAt: z.date() };

const withoutVersion = <T extends { updatedAt: Date }>({ updatedAt: _version, ...row }: T) => row;

async function monthOf(em: EntityManager, userId: string, id: string) {
  const { year, month } = londonYearMonth();
  const [row] = parseRows(
    "account-close.month",
    MonthRow.extend(Versioned),
    await em.query(
      `SELECT "id", "value"::text AS "value", "as_of_date"::text AS "asOfDate", "source",
              "import_batch_id" AS "importBatchId", "updated_at" AS "updatedAt"
         FROM "account_details"
        WHERE "account_id" = $1 AND "user_id" = $2 AND "year" = $3 AND "month" = $4`,
      [id, userId, year, month],
    ),
  );
  return row;
}

async function lineOf(em: EntityManager, userId: string, id: string) {
  const [row] = parseRows(
    "account-close.line",
    LineRow.extend(Versioned),
    await em.query(
      `SELECT "id", "link_kind" AS "linkKind", "amount"::text AS "amount",
              "category", "updated_at" AS "updatedAt"
         FROM "budget_entries" WHERE "link_account_id" = $1 AND "user_id" = $2`,
      [id, userId],
    ),
  );
  return row;
}

async function lineVersion(em: EntityManager, userId: string, lineId: string) {
  const [row] = parseRows(
    "account-close.line-version",
    z.object(Versioned),
    await em.query(
      `SELECT "updated_at" AS "updatedAt" FROM "budget_entries" WHERE "id" = $1 AND "user_id" = $2`,
      [lineId, userId],
    ),
  );
  return row;
}

export async function closeAccountForChangeIn(
  em: EntityManager,
  userId: string,
  id: string,
  expected: Date,
): Promise<{ saved: Account; undo: CloseUndo; moved: Array<MovedRecord> }> {
  const [amounts] = parseRows(
    "account-close.amounts",
    AccountAmounts,
    await em.query(
      `SELECT "balance"::text AS "balance", "monthly_contribution"::text AS "monthlyContribution"
         FROM "accounts" WHERE "id" = $1 AND "user_id" = $2`,
      [id, userId],
    ),
  );
  const monthBefore = await monthOf(em, userId, id);
  const lineBefore = await lineOf(em, userId, id);
  const saved = await updateAccountIn(em, userId, id, { closed: true }, expected);
  const monthAfter = await monthOf(em, userId, id);
  const lineAfter = lineBefore ? await lineVersion(em, userId, lineBefore.id) : undefined;
  if (!amounts || !monthAfter) {
    throw new Error("A closed account has a balance and a value for the month it closed in");
  }
  const moved: Array<MovedRecord> = [];
  if (monthBefore) {
    moved.push({
      kind: "balance",
      id: String(monthBefore.id),
      from: monthBefore.updatedAt,
      to: monthAfter.updatedAt,
    });
  }
  if (lineBefore && lineAfter) {
    moved.push({
      kind: "budget_entry",
      id: lineBefore.id,
      from: lineBefore.updatedAt,
      to: lineAfter.updatedAt,
    });
  }
  return {
    saved,
    moved,
    undo: {
      ...amounts,
      monthId: monthAfter.id,
      month: monthBefore ? withoutVersion(monthBefore) : null,
      line: lineBefore ? withoutVersion(lineBefore) : null,
    },
  };
}

export async function undoCloseIn(
  em: EntityManager,
  userId: string,
  id: string,
  undo: CloseUndo,
): Promise<void> {
  const { month, line, monthId } = undo;
  if (month) {
    await em.query(
      `UPDATE "account_details"
          SET "value" = $3::numeric, "as_of_date" = $4, "source" = $5,
              "import_batch_id" = (SELECT b."id" FROM "import_batches" b WHERE b."id" = $6),
              "updated_at" = now()
        WHERE "id" = $1 AND "user_id" = $2`,
      [monthId, userId, month.value, month.asOfDate, month.source, month.importBatchId],
    );
  } else {
    await em.query(`DELETE FROM "account_details" WHERE "id" = $1 AND "user_id" = $2`, [
      monthId,
      userId,
    ]);
  }
  if (line) {
    await em.query(
      `UPDATE "budget_entries"
          SET "link_kind" = $3, "link_account_id" = $4, "amount" = $5::numeric, "updated_at" = now()
        WHERE "id" = $1 AND "user_id" = $2 AND "link_account_id" IS NULL AND "amount" = 0
          AND ("link_kind" IS NULL OR "link_kind" = $3) AND "category" = $6 AND NOT "is_income"
          AND "ownership" = 'sole' AND "amount_changes" = '[]'::jsonb AND "due_months" = '[]'::jsonb
          AND NOT "one_off"`,
      [line.id, userId, line.linkKind, id, line.amount, line.category],
    );
  }
  await em.query(
    `UPDATE "accounts"
        SET "closed_on" = NULL, "balance" = $3::numeric, "monthly_contribution" = $4::numeric,
            "updated_at" = now()
      WHERE "id" = $1 AND "user_id" = $2`,
    [id, userId, undo.balance, undo.monthlyContribution],
  );
}
