import type { QueryRunner } from "typeorm";
import { describe, expect, it, vi } from "vite-plus/test";
import {
  AddCheckInReminders1797800200000,
  CHECK_IN_REMINDERS_DOWN_REFUSAL,
} from "./AddCheckInReminders1797800200000";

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
  return { query, runner };
}

const sqlOf = (query: { mock: { calls: Array<[string]> } }) =>
  query.mock.calls.map(([sql]) => String(sql));

describe("AddCheckInReminders1797800200000", () => {
  it("up() creates the consent table keyed by user, with the opt-out source check and the unique token index", async () => {
    const { query, runner } = runnerWith({ tablesExist: false, rowsIn: [] });

    await new AddCheckInReminders1797800200000().up(runner);

    const sqls = sqlOf(query);
    const consents = sqls.find((s) =>
      s.includes('CREATE TABLE IF NOT EXISTS "check_in_reminder_consents"'),
    );
    expect(consents).toContain(`"opted_in" boolean NOT NULL DEFAULT false`);
    expect(consents).toContain(`"unsubscribe_token" text,`);
    expect(consents).toContain(`PRIMARY KEY ("user_id")`);
    expect(consents).toContain(`CHECK ("opt_out_source" IN ('settings', 'email_link'))`);
    const index = sqls.find((s) => s.includes("UQ_check_in_reminder_consents_token"));
    expect(index).toContain("CREATE UNIQUE INDEX");
    expect(index).toContain(`("unsubscribe_token")`);
  });

  it("up() creates the sends table, one row per user and month, with the month and outcome checks", async () => {
    const { query, runner } = runnerWith({ tablesExist: false, rowsIn: [] });

    await new AddCheckInReminders1797800200000().up(runner);

    const sends = sqlOf(query).find((s) =>
      s.includes('CREATE TABLE IF NOT EXISTS "check_in_reminder_sends"'),
    );
    expect(sends).toContain(`"month" character(7) NOT NULL`);
    expect(sends).toContain(`"claimed_at" timestamptz NOT NULL DEFAULT now()`);
    expect(sends).toContain(`PRIMARY KEY ("user_id", "month")`);
    expect(sends).toContain(`CHECK ("month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$')`);
    expect(sends).toContain(`CHECK ("outcome" IN ('sent', 'no_address', 'address_rejected'))`);
  });

  it("down() drops both empty tables, each locked first", async () => {
    const { query, runner } = runnerWith({ tablesExist: true, rowsIn: [] });

    await new AddCheckInReminders1797800200000().down(runner);

    const sqls = sqlOf(query);
    expect(sqls).toContain(`LOCK TABLE "check_in_reminder_consents" IN ACCESS EXCLUSIVE MODE`);
    expect(sqls).toContain(`LOCK TABLE "check_in_reminder_sends" IN ACCESS EXCLUSIVE MODE`);
    expect(sqls.filter((s) => s.startsWith("DROP TABLE"))).toEqual([
      `DROP TABLE IF EXISTS "check_in_reminder_sends"`,
      `DROP TABLE IF EXISTS "check_in_reminder_consents"`,
    ]);
  });

  it.each([["check_in_reminder_consents"], ["check_in_reminder_sends"]])(
    "down() refuses, dropping nothing, while %s has a row",
    async (table) => {
      const { query, runner } = runnerWith({ tablesExist: true, rowsIn: [table] });

      await expect(new AddCheckInReminders1797800200000().down(runner)).rejects.toThrow(
        CHECK_IN_REMINDERS_DOWN_REFUSAL,
      );
      expect(sqlOf(query).filter((s) => s.includes("DROP"))).toEqual([]);
    },
  );
});
