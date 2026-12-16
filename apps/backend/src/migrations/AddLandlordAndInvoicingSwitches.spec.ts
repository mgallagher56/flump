import type { QueryRunner } from "typeorm";
import { describe, expect, it, vi } from "vite-plus/test";
import {
  AddLandlordAndInvoicingSwitches1797500000000,
  MARK_INTROS_SEEN_SQL,
  TURN_ON_INVOICING_SQL,
  TURN_ON_LANDLORD_SQL,
} from "./AddLandlordAndInvoicingSwitches1797500000000";

/** A query runner whose migrations table records this migration or not. */
function runner(recorded: boolean) {
  const query = vi.fn(async (sql: string) => {
    if (sql.startsWith("SELECT 1 FROM")) {
      return recorded ? [{ "?column?": 1 }] : [];
    }
    if (
      sql === TURN_ON_INVOICING_SQL ||
      sql === TURN_ON_LANDLORD_SQL ||
      sql === MARK_INTROS_SEEN_SQL
    ) {
      return [{ changed: 2 }];
    }
    return [];
  });
  // The migration only calls these; a plain object stands in for TypeORM's far wider runner.
  const qr: QueryRunner = Object.assign(Object.create(null), {
    query,
    hasTable: vi.fn(async () => true),
    connection: { options: {}, driver: { escape: (name: string) => `"${name}"` } },
  });
  return { query, qr };
}

const sqlOf = (query: ReturnType<typeof vi.fn>) => query.mock.calls.map(([sql]) => String(sql));

describe("AddLandlordAndInvoicingSwitches1797500000000", () => {
  it("up takes the lock and a lock timeout, turns on invoicing, then landlord, then marks intros", async () => {
    const { query, qr } = runner(false);
    await new AddLandlordAndInvoicingSwitches1797500000000().up(qr);
    const sql = sqlOf(query);
    expect(sql.slice(0, 4)).toEqual([
      "SET LOCAL statement_timeout = 0",
      "SET LOCAL lock_timeout = 0",
      "SELECT pg_advisory_xact_lock($1)",
      "SET LOCAL lock_timeout = '10s'",
    ]);
    expect(sql.slice(-3)).toEqual([
      TURN_ON_INVOICING_SQL,
      TURN_ON_LANDLORD_SQL,
      MARK_INTROS_SEEN_SQL,
    ]);
  });

  it("invoicing: self-employed or Self Assessment on, and only where it is not there yet", () => {
    expect(TURN_ON_INVOICING_SQL).toContain(
      `WHERE ("employment_type" = 'self-employed' OR 'tax' = ANY(string_to_array(COALESCE("enabled_pages", ''), ',')))`,
    );
    expect(TURN_ON_INVOICING_SQL).toContain(
      `AND NOT ('invoicing' = ANY(string_to_array(COALESCE("enabled_pages", ''), ',')))`,
    );
    expect(TURN_ON_INVOICING_SQL).toContain(`END || ',invoicing'`);
  });

  it("landlord: rental income, a buy to let mortgage or a property let out", () => {
    expect(TURN_ON_LANDLORD_SQL).toContain(`p."has_rental_income" = true`);
    expect(TURN_ON_LANDLORD_SQL).toContain(
      `a."user_id" = p."user_id" AND a."account_subtype" IN ('btl_mortgage', 'rental')`,
    );
    expect(TURN_ON_LANDLORD_SQL).toContain(
      `AND NOT ('landlord' = ANY(string_to_array(COALESCE("enabled_pages", ''), ',')))`,
    );
    expect(TURN_ON_LANDLORD_SQL).toContain(`END || ',landlord'`);
  });

  it("writes a list standing for the defaults out first, and moves the version on", () => {
    for (const sql of [TURN_ON_INVOICING_SQL, TURN_ON_LANDLORD_SQL]) {
      // NULL is the API's default list (no debt); an empty list is the apps' (with debt).
      expect(sql).toContain(
        `WHEN "enabled_pages" IS NULL THEN 'accounts,budget,savings,pension,mortgage'`,
      );
      expect(sql).toContain(`THEN 'accounts,budget,debt,savings,pension,mortgage'`);
      expect(sql).toContain(`"updated_at" = now()`);
    }
  });

  it("reads a list of only retired keys, like an empty one, as the apps' defaults", () => {
    for (const sql of [TURN_ON_INVOICING_SQL, TURN_ON_LANDLORD_SQL, MARK_INTROS_SEEN_SQL]) {
      expect(sql).toContain(
        `WHEN array_remove(array_remove(string_to_array("enabled_pages", ','), ''), 'forecast') = '{}' THEN 'accounts,budget,debt,savings,pension,mortgage'`,
      );
    }
  });

  it("marks intros seen only for set-up profiles, for each switch on after the carry-over", () => {
    expect(MARK_INTROS_SEEN_SQL).toContain(`p."onboarding_completed" = true`);
    expect(MARK_INTROS_SEEN_SQL).toContain(
      `unnest(ARRAY['tax', 'mortgage', 'landlord', 'invoicing']) WITH ORDINALITY`,
    );
    expect(MARK_INTROS_SEEN_SQL).toContain(`NOT (s."key" = ANY(p."intros_seen"))`);
    expect(MARK_INTROS_SEEN_SQL).toContain(`"updated_at" = now()`);
  });

  it("up changes nothing when another instance has already recorded it", async () => {
    const { query, qr } = runner(true);
    await new AddLandlordAndInvoicingSwitches1797500000000().up(qr);
    expect(sqlOf(query)).not.toContain(TURN_ON_INVOICING_SQL);
    expect(sqlOf(query)).not.toContain(TURN_ON_LANDLORD_SQL);
    expect(sqlOf(query)).not.toContain(MARK_INTROS_SEEN_SQL);
  });

  it("down removes nothing: an added key cannot be told from one chosen since", async () => {
    const { query, qr } = runner(false);
    await new AddLandlordAndInvoicingSwitches1797500000000().down(qr);
    expect(query).not.toHaveBeenCalled();
  });
});
