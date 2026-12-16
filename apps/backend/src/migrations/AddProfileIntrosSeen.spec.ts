import type { QueryRunner } from "typeorm";
import { describe, expect, it, vi } from "vite-plus/test";
import { AddProfileIntrosSeen1797400200000 } from "./AddProfileIntrosSeen1797400200000";

function runner() {
  const query = vi.fn(async () => []);
  // The migration only calls query(); a plain object stands in for TypeORM's far wider runner.
  const qr: QueryRunner = Object.assign(Object.create(null), { query });
  return { query, runner: qr };
}

const sqlOf = (query: ReturnType<typeof vi.fn>) => query.mock.calls.map(([sql]) => String(sql));

describe("AddProfileIntrosSeen1797400200000", () => {
  it("up adds a text[] that defaults to empty, under the migration lock", async () => {
    const { query, runner: qr } = runner();
    await new AddProfileIntrosSeen1797400200000().up(qr);
    const sql = sqlOf(query);
    expect(sql[0]).toBe("SET LOCAL statement_timeout = 0");
    expect(sql.slice(3)).toEqual([
      `ALTER TABLE "user_profiles" ADD COLUMN IF NOT EXISTS "intros_seen" text[] NOT NULL DEFAULT '{}'`,
    ]);
  });

  it("down drops the column, under the migration lock", async () => {
    const { query, runner: qr } = runner();
    await new AddProfileIntrosSeen1797400200000().down(qr);
    const sql = sqlOf(query);
    expect(sql[0]).toBe("SET LOCAL statement_timeout = 0");
    expect(sql.slice(3)).toEqual([
      'ALTER TABLE "user_profiles" DROP COLUMN IF EXISTS "intros_seen"',
    ]);
  });
});
