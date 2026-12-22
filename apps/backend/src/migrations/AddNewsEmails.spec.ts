import type { QueryRunner } from "typeorm";
import { describe, expect, it, vi } from "vite-plus/test";
import { AddNewsEmails1798470000000, NEWS_EMAILS_DOWN_REFUSAL } from "./AddNewsEmails1798470000000";

function runnerWith(state: { tablesExist: boolean; rowsIn: ReadonlyArray<string> }) {
  const query = vi.fn(async (sql: string) => {
    if (sql.includes("to_regclass")) {
      return [{ present: state.tablesExist }];
    }
    if (sql.includes("EXISTS (SELECT 1 FROM")) {
      return [{ found: state.rowsIn.some((table) => sql.includes(`"${table}"`)) }];
    }
    return [];
  });
  // The migration only calls query(); a plain object stands in for TypeORM's far wider runner.
  const runner: QueryRunner = Object.assign(Object.create(null), { query });
  return { runner, sqls: () => query.mock.calls.map(([sql]) => String(sql)) };
}

// What up() makes is proved on real Postgres by authz.news-emails.spec.ts and the entity drift test.
describe("AddNewsEmails1798470000000 down()", () => {
  it("drops both empty tables and the trigger's function, each table locked first", async () => {
    const { sqls, runner } = runnerWith({ tablesExist: true, rowsIn: [] });
    await new AddNewsEmails1798470000000().down(runner);
    expect(sqls().filter((s) => s.startsWith("LOCK TABLE"))).toHaveLength(2);
    expect(sqls().filter((s) => s.startsWith("DROP"))).toEqual([
      'DROP TABLE IF EXISTS "news_subscriptions"',
      'DROP FUNCTION IF EXISTS "flump_queue_resend_contact_deletion"()',
      'DROP TABLE IF EXISTS "resend_contact_deletions"',
    ]);
  });

  it.each([["news_subscriptions"], ["resend_contact_deletions"]])(
    "refuses, dropping nothing, while %s has a row",
    async (table) => {
      const { sqls, runner } = runnerWith({ tablesExist: true, rowsIn: [table] });
      await expect(new AddNewsEmails1798470000000().down(runner)).rejects.toThrow(
        NEWS_EMAILS_DOWN_REFUSAL,
      );
      expect(sqls().filter((s) => s.startsWith("DROP"))).toEqual([]);
    },
  );
});
