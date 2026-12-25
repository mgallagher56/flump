import { DataSource } from "typeorm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vite-plus/test";
import { AddSignInCodes1798530000000 } from "../../migrations/AddSignInCodes1798530000000";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { SignInCodesStore } from "./sign-in-codes.store";

const soon = () => new Date(Date.now() + 60_000);
const past = () => new Date(Date.now() - 1000);

// Runs only this table's migration. Drops the public schema, so a throwaway database only.
describe.skipIf(resolveDbTestMode(process.env) === "skip")("sign_in_codes (real Postgres)", () => {
  let ds: DataSource;
  let store: SignInCodesStore;

  beforeAll(async () => {
    const url = process.env.TEST_DATABASE_URL ?? "";
    assertSafeTestDatabase(url, process.env);
    ds = new DataSource({
      type: "postgres",
      url,
      migrations: [AddSignInCodes1798530000000],
      synchronize: false,
      migrationsRun: false,
    });
    await ds.initialize();
    await ds.query("DROP SCHEMA public CASCADE");
    await ds.query("CREATE SCHEMA public");
    await ds.runMigrations();
    store = new SignInCodesStore(ds);
  });

  afterAll(async () => {
    await ds?.destroy();
  });

  beforeEach(async () => {
    await ds.query('DELETE FROM "sign_in_codes"');
  });

  it("gives back a code's digest and attempt under its own ticket only, until it runs out", async () => {
    const live = { ticketId: "live", digest: "digest-1", attempt: "radar-1" };
    await store.save(live, soon());
    await store.save({ ticketId: "old", digest: "digest-2", attempt: null }, past());
    expect(await store.find("live")).toEqual(live);
    expect(await store.find("old")).toBeNull();
    expect(await store.find("other")).toBeNull();
  });

  it("clears codes that have run out when it saves the next one", async () => {
    await store.save({ ticketId: "live", digest: "digest-1", attempt: null }, soon());
    await store.save({ ticketId: "old", digest: "digest-2", attempt: null }, past());
    await store.save({ ticketId: "next", digest: "digest-3", attempt: null }, soon());
    const rows: Array<{ ticket_id: string }> = await ds.query(
      `SELECT "ticket_id" FROM "sign_in_codes" ORDER BY "ticket_id"`,
    );
    expect(rows.map((row) => row.ticket_id)).toEqual(["live", "next"]);
  });

  it("lets a code be used once, however many ask at the same time", async () => {
    await store.save({ ticketId: "once", digest: "digest-4", attempt: null }, soon());
    const uses = await Promise.all(Array.from({ length: 6 }, () => store.use("once")));
    expect(uses.filter(Boolean)).toHaveLength(1);
    expect(await store.find("once")).toBeNull();
  });

  it("the migration goes back and forward again", async () => {
    await ds.undoLastMigration();
    await expect(store.find("live")).rejects.toThrow();
    await ds.runMigrations();
    expect(await store.find("live")).toBeNull();
  });
});
