import type { QueryRunner } from "typeorm";
import { describe, expect, it, vi } from "vite-plus/test";
import {
  AddProfileYearStartMonth1798600000000,
  YEAR_START_MONTH_CONSTRAINT,
} from "./AddProfileYearStartMonth1798600000000";

function runner() {
  const query = vi.fn(async () => []);
  return { query, runner: { query } as unknown as QueryRunner };
}

const sqlOf = (query: ReturnType<typeof vi.fn>) => query.mock.calls.map(([sql]) => String(sql));

describe("AddProfileYearStartMonth1798600000000", () => {
  it("up adds a nullable smallint with a 1 to 12 CHECK, under the migration lock", async () => {
    const { query, runner: qr } = runner();
    await new AddProfileYearStartMonth1798600000000().up(qr);
    const sql = sqlOf(query);
    expect(sql[0]).toBe("SET LOCAL statement_timeout = 0");
    expect(sql).toContain(
      'ALTER TABLE "user_profiles" ADD COLUMN IF NOT EXISTS "year_start_month" smallint',
    );
    const drop = sql.indexOf(
      `ALTER TABLE "user_profiles" DROP CONSTRAINT IF EXISTS "${YEAR_START_MONTH_CONSTRAINT}"`,
    );
    const add = sql.indexOf(
      `ALTER TABLE "user_profiles" ADD CONSTRAINT "${YEAR_START_MONTH_CONSTRAINT}" CHECK ("year_start_month" BETWEEN 1 AND 12)`,
    );
    // Dropped first so a re-run does not fail on an existing constraint, then added validated.
    expect(drop).toBeGreaterThan(0);
    expect(add).toBeGreaterThan(drop);
    expect(sql.some((s) => s.includes("NOT VALID") || s.includes("VALIDATE CONSTRAINT"))).toBe(
      false,
    );
  });

  it("down drops the constraint before the column", async () => {
    const { query, runner: qr } = runner();
    await new AddProfileYearStartMonth1798600000000().down(qr);
    const sql = sqlOf(query);
    const constraint = sql.findIndex((s) =>
      s.includes(`DROP CONSTRAINT IF EXISTS "${YEAR_START_MONTH_CONSTRAINT}"`),
    );
    const column = sql.indexOf(
      'ALTER TABLE "user_profiles" DROP COLUMN IF EXISTS "year_start_month"',
    );
    expect(constraint).toBeGreaterThan(0);
    expect(column).toBeGreaterThan(constraint);
  });
});
