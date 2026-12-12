import type { QueryRunner } from "typeorm";
import { describe, expect, it, vi } from "vite-plus/test";
import {
  FeatureStates1797200000000,
  FEATURE_STATES_DOWN_REFUSAL,
} from "./FeatureStates1797200000000";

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

describe("FeatureStates1797200000000", () => {
  it("up() creates the table with the state check and adds no rows", async () => {
    const { query, runner } = runnerWith({ tableExists: false, hasRows: false });

    await new FeatureStates1797200000000().up(runner);

    const sqls = sqlOf(query);
    const create = sqls.find((s) => s.includes('CREATE TABLE IF NOT EXISTS "feature_states"'));
    expect(create).toContain(`"key" character varying(64) NOT NULL`);
    expect(create).toContain(`"updated_at" timestamptz NOT NULL DEFAULT now()`);
    expect(create).toContain(`CHECK ("state" IN ('off', 'testers', 'on'))`);
    expect(create).toContain(`PRIMARY KEY ("key")`);
    // No row: every area keeps its default, so the migration changes nothing for anyone.
    expect(sqls.some((s) => s.includes("INSERT"))).toBe(false);
  });

  it("down() drops an empty table", async () => {
    const { query, runner } = runnerWith({ tableExists: true, hasRows: false });

    await new FeatureStates1797200000000().down(runner);

    const sqls = sqlOf(query);
    expect(sqls).toContain(`LOCK TABLE "feature_states" IN ACCESS EXCLUSIVE MODE`);
    expect(sqls.at(-1)).toBe(`DROP TABLE IF EXISTS "feature_states"`);
  });

  it("down() refuses, dropping nothing, while any state is set", async () => {
    const { query, runner } = runnerWith({ tableExists: true, hasRows: true });

    await expect(new FeatureStates1797200000000().down(runner)).rejects.toThrow(
      FEATURE_STATES_DOWN_REFUSAL,
    );
    expect(sqlOf(query).filter((s) => s.includes("DROP"))).toEqual([]);
  });

  it("down() is a no-op drop when the table was never made", async () => {
    const { query, runner } = runnerWith({ tableExists: false, hasRows: true });

    await new FeatureStates1797200000000().down(runner);

    expect(sqlOf(query).some((s) => s.includes("LOCK TABLE"))).toBe(false);
    expect(sqlOf(query).at(-1)).toBe(`DROP TABLE IF EXISTS "feature_states"`);
  });
});
