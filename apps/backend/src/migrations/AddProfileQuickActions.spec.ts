import type { QueryRunner } from "typeorm";
import { describe, expect, it, vi } from "vite-plus/test";
import {
  AddProfileQuickActions1797000000000,
  QUICK_ACTIONS_CONSTRAINT,
} from "./AddProfileQuickActions1797000000000";

function runner() {
  const query = vi.fn(async () => []);
  // The migration only calls query(); a plain object stands in for TypeORM's far wider runner.
  const qr: QueryRunner = Object.assign(Object.create(null), { query });
  return { query, runner: qr };
}

const sqlOf = (query: ReturnType<typeof vi.fn>) => query.mock.calls.map(([sql]) => String(sql));

describe("AddProfileQuickActions1797000000000", () => {
  it("up adds a nullable text[] with no default and an at-most-four CHECK, under the migration lock", async () => {
    const { query, runner: qr } = runner();
    await new AddProfileQuickActions1797000000000().up(qr);
    const sql = sqlOf(query);
    expect(sql[0]).toBe("SET LOCAL statement_timeout = 0");
    // No DEFAULT and no NOT NULL, so the add is metadata-only.
    expect(sql).toContain(
      'ALTER TABLE "user_profiles" ADD COLUMN IF NOT EXISTS "quick_actions" text[]',
    );
    const drop = sql.indexOf(
      `ALTER TABLE "user_profiles" DROP CONSTRAINT IF EXISTS "${QUICK_ACTIONS_CONSTRAINT}"`,
    );
    const add = sql.indexOf(
      `ALTER TABLE "user_profiles" ADD CONSTRAINT "${QUICK_ACTIONS_CONSTRAINT}" CHECK (cardinality("quick_actions") <= 4)`,
    );
    // Dropped first so a re-run does not fail on an existing constraint, then added validated.
    expect(drop).toBeGreaterThan(0);
    expect(add).toBeGreaterThan(drop);
    expect(sql.some((s) => /DEFAULT|NOT NULL/.test(s))).toBe(false);
  });

  it("down drops the constraint before the column", async () => {
    const { query, runner: qr } = runner();
    await new AddProfileQuickActions1797000000000().down(qr);
    const sql = sqlOf(query);
    const constraint = sql.findIndex((s) =>
      s.includes(`DROP CONSTRAINT IF EXISTS "${QUICK_ACTIONS_CONSTRAINT}"`),
    );
    const column = sql.indexOf('ALTER TABLE "user_profiles" DROP COLUMN IF EXISTS "quick_actions"');
    expect(constraint).toBeGreaterThan(0);
    expect(column).toBeGreaterThan(constraint);
  });
});
