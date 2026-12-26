import type { QueryRunner } from "typeorm";
import { describe, expect, it, vi } from "vite-plus/test";
import { AddPlusEmails1799410000000, PLUS_EMAILS_DOWN_REFUSAL } from "./AddPlusEmails1799410000000";

function runnerWith(state: { present: boolean; found: boolean }) {
  const query = vi.fn(async (sql: string) => {
    if (sql.includes("to_regclass")) {
      return [{ present: state.present }];
    }
    return sql.includes("EXISTS (SELECT 1 FROM") ? [{ found: state.found }] : [];
  });
  const runner: QueryRunner = Object.assign(Object.create(null), { query });
  return { runner, sql: () => query.mock.calls.map(([sql]) => String(sql)).join("\n") };
}

describe("AddPlusEmails1799410000000", () => {
  it("up() keys the table so that nobody gets the same email twice", async () => {
    const { runner, sql } = runnerWith({ present: false, found: false });
    await new AddPlusEmails1799410000000().up(runner);
    expect(sql()).toContain(`PRIMARY KEY ("provider_ref", "kind", "about_at")`);
  });

  it("down() refuses to drop the record of what was sent", async () => {
    const { runner, sql } = runnerWith({ present: true, found: true });
    await expect(new AddPlusEmails1799410000000().down(runner)).rejects.toThrow(
      PLUS_EMAILS_DOWN_REFUSAL,
    );
    expect(sql()).not.toContain("DROP TABLE");
  });

  it.each([
    [{ present: true, found: false }, true],
    [{ present: false, found: false }, false],
  ])("down() with %o drops the table: %s", async (state, dropped) => {
    const { runner, sql } = runnerWith(state);
    await new AddPlusEmails1799410000000().down(runner);
    expect(sql().includes(`DROP TABLE "plus_emails"`)).toBe(dropped);
  });
});
