import { FEATURE_REVIEW_STEPS } from "@flump/api-contract";
import type { QueryRunner } from "typeorm";
import { describe, expect, it, vi } from "vite-plus/test";
import {
  FeatureReviews1797300000000,
  FEATURE_REVIEWS_DOWN_REFUSAL,
} from "./FeatureReviews1797300000000";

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

describe("FeatureReviews1797300000000", () => {
  it("up() creates the table with the step check and the key index, and adds no rows", async () => {
    const { query, runner } = runnerWith({ tableExists: false, hasRows: false });

    await new FeatureReviews1797300000000().up(runner);

    const sqls = sqlOf(query);
    const create = sqls.find((s) => s.includes('CREATE TABLE IF NOT EXISTS "feature_reviews"'));
    expect(create).toContain(`"id" uuid NOT NULL DEFAULT gen_random_uuid()`);
    expect(create).toContain(`"feature_key" character varying(64) NOT NULL`);
    expect(create).toContain(`"checked_by" character varying(80) NOT NULL`);
    expect(create).toContain(`"checked_on" date NOT NULL`);
    expect(create).toContain(`"link" character varying(500),`);
    expect(create).toContain(`"note" character varying(500),`);
    expect(create).toContain(`"created_at" timestamptz NOT NULL DEFAULT now()`);
    expect(create).toContain(
      `CHECK ("step" IN ('walkThrough', 'automatedTests', 'accessibility', 'copy', 'signOff', 'phoneOffline', 'testerWeek'))`,
    );
    expect(create).toContain(`PRIMARY KEY ("id")`);
    expect(sqls).toContain(
      `CREATE INDEX IF NOT EXISTS "IDX_feature_reviews_feature_key" ON "feature_reviews" ("feature_key")`,
    );
    expect(sqls.some((s) => s.includes("INSERT"))).toBe(false);
  });

  it("the step check lists exactly the contract's review steps", async () => {
    const { query, runner } = runnerWith({ tableExists: false, hasRows: false });
    await new FeatureReviews1797300000000().up(runner);
    const create = sqlOf(query).find((s) => s.includes("CREATE TABLE")) ?? "";
    const listed = /"step" IN \(([^)]*)\)/.exec(create)?.[1] ?? "";
    expect(listed.split(", ").map((s) => s.replaceAll("'", ""))).toEqual([...FEATURE_REVIEW_STEPS]);
  });

  it("down() drops an empty table", async () => {
    const { query, runner } = runnerWith({ tableExists: true, hasRows: false });

    await new FeatureReviews1797300000000().down(runner);

    const sqls = sqlOf(query);
    expect(sqls).toContain(`LOCK TABLE "feature_reviews" IN ACCESS EXCLUSIVE MODE`);
    expect(sqls.at(-1)).toBe(`DROP TABLE IF EXISTS "feature_reviews"`);
  });

  it("down() refuses, dropping nothing, while any review is recorded", async () => {
    const { query, runner } = runnerWith({ tableExists: true, hasRows: true });

    await expect(new FeatureReviews1797300000000().down(runner)).rejects.toThrow(
      FEATURE_REVIEWS_DOWN_REFUSAL,
    );
    expect(sqlOf(query).filter((s) => s.includes("DROP"))).toEqual([]);
  });

  it("down() is a no-op drop when the table was never made", async () => {
    const { query, runner } = runnerWith({ tableExists: false, hasRows: true });

    await new FeatureReviews1797300000000().down(runner);

    expect(sqlOf(query).some((s) => s.includes("LOCK TABLE"))).toBe(false);
    expect(sqlOf(query).at(-1)).toBe(`DROP TABLE IF EXISTS "feature_reviews"`);
  });
});
