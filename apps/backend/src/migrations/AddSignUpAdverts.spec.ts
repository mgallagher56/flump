import type { QueryRunner } from "typeorm";
import { describe, expect, it, vi } from "vite-plus/test";
import {
  AddSignUpAdverts1799040000000,
  SIGN_UP_ADVERTS_DOWN_REFUSAL,
} from "./AddSignUpAdverts1799040000000";

function runnerWith(state: { present: boolean; found: boolean }) {
  const query = vi.fn(async (sql: string) => {
    if (sql.includes("to_regclass")) {
      return [{ present: state.present }];
    }
    return sql.includes("EXISTS (SELECT 1 FROM") ? [{ found: state.found }] : [];
  });
  const runner: QueryRunner = Object.assign(Object.create(null), { query });
  return {
    runner,
    dropped: () => query.mock.calls.map(([sql]) => String(sql)).filter((s) => s.startsWith("DROP")),
  };
}

// What up() makes is proved on real Postgres by authz.adverts.spec.ts and the entity drift test.
describe("AddSignUpAdverts1799040000000 down()", () => {
  it("drops the empty table", async () => {
    const { runner, dropped } = runnerWith({ present: true, found: false });
    await new AddSignUpAdverts1799040000000().down(runner);
    expect(dropped()).toEqual(['DROP TABLE "sign_up_adverts"']);
  });

  it("does nothing when the table is not there", async () => {
    const { runner, dropped } = runnerWith({ present: false, found: false });
    await new AddSignUpAdverts1799040000000().down(runner);
    expect(dropped()).toEqual([]);
  });

  it("refuses, dropping nothing, while somebody's advert is saved", async () => {
    const { runner, dropped } = runnerWith({ present: true, found: true });
    await expect(new AddSignUpAdverts1799040000000().down(runner)).rejects.toThrow(
      SIGN_UP_ADVERTS_DOWN_REFUSAL,
    );
    expect(dropped()).toEqual([]);
  });
});
