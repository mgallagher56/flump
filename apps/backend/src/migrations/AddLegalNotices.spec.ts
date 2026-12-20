import type { QueryRunner } from "typeorm";
import { describe, expect, it, vi } from "vite-plus/test";
import {
  AddLegalNotices1797800000000,
  LEGAL_NOTICES_DOWN_REFUSAL,
} from "./AddLegalNotices1797800000000";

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

describe("AddLegalNotices1797800000000", () => {
  it("up() creates the table keyed by user, document and version, with the document check", async () => {
    const { query, runner } = runnerWith({ tableExists: false, hasRows: false });

    await new AddLegalNotices1797800000000().up(runner);

    const create = sqlOf(query).find((s) =>
      s.includes('CREATE TABLE IF NOT EXISTS "legal_notices"'),
    );
    expect(create).toContain(`"claimed_at" timestamptz NOT NULL DEFAULT now()`);
    expect(create).toContain(`"sent_at" timestamptz,`);
    expect(create).toContain(`CHECK ("skipped_reason" IN ('no_address', 'address_rejected'))`);
    expect(create).toContain(`CHECK ("sent_at" IS NULL OR "skipped_reason" IS NULL)`);
    expect(create).toContain(`PRIMARY KEY ("user_id", "document", "version")`);
    expect(create).toContain(`CHECK ("document" IN ('terms', 'privacy'))`);
  });

  it("down() drops an empty table", async () => {
    const { query, runner } = runnerWith({ tableExists: true, hasRows: false });

    await new AddLegalNotices1797800000000().down(runner);

    const sqls = sqlOf(query);
    expect(sqls).toContain(`LOCK TABLE "legal_notices" IN ACCESS EXCLUSIVE MODE`);
    expect(sqls.at(-1)).toBe(`DROP TABLE IF EXISTS "legal_notices"`);
  });

  it("down() refuses, dropping nothing, while any notice is recorded", async () => {
    const { query, runner } = runnerWith({ tableExists: true, hasRows: true });

    await expect(new AddLegalNotices1797800000000().down(runner)).rejects.toThrow(
      LEGAL_NOTICES_DOWN_REFUSAL,
    );
    expect(sqlOf(query).filter((s) => s.includes("DROP"))).toEqual([]);
  });
});
