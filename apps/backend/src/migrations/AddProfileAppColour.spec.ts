import type { QueryRunner } from "typeorm";
import { describe, expect, it, vi } from "vite-plus/test";
import { AddProfileAppColour1798900200000 } from "./AddProfileAppColour1798900200000";

async function sqlOf(direction: "up" | "down"): Promise<Array<string>> {
  const query = vi.fn(async (_sql: string) => []);
  // The migration only calls query(); a plain object stands in for TypeORM's far wider runner.
  const runner: QueryRunner = Object.assign(Object.create(null), { query });
  await new AddProfileAppColour1798900200000()[direction](runner);
  return query.mock.calls.map(([sql]) => sql);
}

describe("AddProfileAppColour1798900200000", () => {
  it("up adds the column as nullable, under the migration lock", async () => {
    const sql = await sqlOf("up");
    expect(sql[0]).toBe("SET LOCAL statement_timeout = 0");
    expect(sql.at(-1)).toBe(
      'ALTER TABLE "user_profiles" ADD COLUMN IF NOT EXISTS "app_colour" text',
    );
  });

  it("down drops it", async () => {
    expect((await sqlOf("down")).at(-1)).toBe(
      'ALTER TABLE "user_profiles" DROP COLUMN IF EXISTS "app_colour"',
    );
  });
});
