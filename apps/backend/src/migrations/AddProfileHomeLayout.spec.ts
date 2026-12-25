import type { QueryRunner } from "typeorm";
import { describe, expect, it, vi } from "vite-plus/test";
import { AddProfileHomeLayout1799010000000 } from "./AddProfileHomeLayout1799010000000";

async function sqlOf(direction: "up" | "down"): Promise<Array<string>> {
  const query = vi.fn(async (_sql: string) => []);
  // The migration only calls query(); a plain object stands in for TypeORM's far wider runner.
  const runner: QueryRunner = Object.assign(Object.create(null), { query });
  await new AddProfileHomeLayout1799010000000()[direction](runner);
  return query.mock.calls.map(([sql]) => sql);
}

describe("AddProfileHomeLayout1799010000000", () => {
  it("up adds one nullable column with no default, under the migration lock", async () => {
    const sql = await sqlOf("up");
    expect(sql[0]).toBe("SET LOCAL statement_timeout = 0");
    expect(sql.at(-1)).toBe(
      'ALTER TABLE "user_profiles" ADD COLUMN IF NOT EXISTS "home_layout" jsonb',
    );
  });

  it("down drops it", async () => {
    expect((await sqlOf("down")).at(-1)).toBe(
      'ALTER TABLE "user_profiles" DROP COLUMN IF EXISTS "home_layout"',
    );
  });
});
