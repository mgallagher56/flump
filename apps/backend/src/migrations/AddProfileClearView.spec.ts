import type { QueryRunner } from "typeorm";
import { describe, expect, it, vi } from "vite-plus/test";
import { AddProfileClearView1798800000000 } from "./AddProfileClearView1798800000000";

async function sqlOf(direction: "up" | "down"): Promise<Array<string>> {
  const query = vi.fn(async (_sql: string) => []);
  // The migration only calls query(); a plain object stands in for TypeORM's far wider runner.
  const runner: QueryRunner = Object.assign(Object.create(null), { query });
  await new AddProfileClearView1798800000000()[direction](runner);
  return query.mock.calls.map(([sql]) => sql);
}

describe("AddProfileClearView1798800000000", () => {
  it("up adds the column with a constant default, false, under the migration lock", async () => {
    const sql = await sqlOf("up");
    expect(sql[0]).toBe("SET LOCAL statement_timeout = 0");
    expect(sql.at(-1)).toBe(
      'ALTER TABLE "user_profiles" ADD COLUMN IF NOT EXISTS "clear_view" boolean NOT NULL DEFAULT false',
    );
  });

  it("down drops it", async () => {
    expect((await sqlOf("down")).at(-1)).toBe(
      'ALTER TABLE "user_profiles" DROP COLUMN IF EXISTS "clear_view"',
    );
  });
});
