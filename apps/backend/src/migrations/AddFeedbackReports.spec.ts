import type { QueryRunner } from "typeorm";
import { describe, expect, it, vi } from "vite-plus/test";
import {
  AddFeedbackReports1797010000000,
  FEEDBACK_DOWN_REFUSAL,
} from "./AddFeedbackReports1797010000000";

function runnerWith(state: { tableExists: boolean; hasRows: boolean }) {
  const query = vi.fn(async (sql: string) => {
    if (sql.includes("to_regclass")) {
      return [{ present: state.tableExists }];
    }
    if (sql.includes("EXISTS (SELECT 1 FROM")) {
      return [{ found: state.hasRows }];
    }
    return [];
  });
  // The migration only calls query(); a plain object stands in for TypeORM's far wider runner.
  const runner: QueryRunner = Object.assign(Object.create(null), { query });
  return { query, runner };
}

const sqlOf = (query: { mock: { calls: Array<[string]> } }) =>
  query.mock.calls.map(([sql]) => String(sql));

describe("AddFeedbackReports1797010000000", () => {
  it("up() creates the table with timestamptz columns, the value check and both indexes", async () => {
    const { query, runner } = runnerWith({ tableExists: false, hasRows: false });

    await new AddFeedbackReports1797010000000().up(runner);

    const sqls = sqlOf(query);
    const create = sqls.find((s) => s.includes('CREATE TABLE IF NOT EXISTS "feedback_reports"'));
    expect(create).toContain(`"created_at" timestamptz NOT NULL DEFAULT now()`);
    expect(create).toContain(`"updated_at" timestamptz NOT NULL DEFAULT now()`);
    expect(create).toContain(`"status" character varying(16) NOT NULL DEFAULT 'new'`);
    expect(create).toContain(`char_length("message") BETWEEN 1 AND 4000`);
    expect(create).toContain(`"kind" IN ('bug', 'problem', 'idea')`);
    expect(create).toContain(`"platform" IN ('web', 'ios', 'android')`);
    expect(create).toContain(`"status" IN ('new', 'accepted', 'dismissed')`);
    expect(sqls.filter((s) => s.includes("CREATE INDEX IF NOT EXISTS"))).toEqual([
      `CREATE INDEX IF NOT EXISTS "IDX_feedback_reports_user_created" ON "feedback_reports" ("user_id", "created_at")`,
      `CREATE INDEX IF NOT EXISTS "IDX_feedback_reports_created_at" ON "feedback_reports" ("created_at")`,
    ]);
  });

  it("down() drops an empty table", async () => {
    const { query, runner } = runnerWith({ tableExists: true, hasRows: false });

    await new AddFeedbackReports1797010000000().down(runner);

    const sqls = sqlOf(query);
    expect(sqls).toContain(`LOCK TABLE "feedback_reports" IN ACCESS EXCLUSIVE MODE`);
    expect(sqls.at(-1)).toBe(`DROP TABLE IF EXISTS "feedback_reports"`);
  });

  it("down() refuses, dropping nothing, while any report exists", async () => {
    const { query, runner } = runnerWith({ tableExists: true, hasRows: true });

    await expect(new AddFeedbackReports1797010000000().down(runner)).rejects.toThrow(
      FEEDBACK_DOWN_REFUSAL,
    );
    expect(sqlOf(query).filter((s) => s.includes("DROP"))).toEqual([]);
  });

  it("down() is a no-op drop when the table was never made", async () => {
    const { query, runner } = runnerWith({ tableExists: false, hasRows: true });

    await new AddFeedbackReports1797010000000().down(runner);

    expect(sqlOf(query).some((s) => s.includes("LOCK TABLE"))).toBe(false);
    expect(sqlOf(query).at(-1)).toBe(`DROP TABLE IF EXISTS "feedback_reports"`);
  });
});
