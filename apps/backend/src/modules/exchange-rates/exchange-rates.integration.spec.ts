import "reflect-metadata";
import { setTimeout } from "node:timers/promises";
import { EXCHANGE_RATE_CURRENCIES } from "@flump/api-contract";
import { DataSource } from "typeorm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { cliDataSourceOptions } from "../../data-source.options";
import { ExchangeRateDay } from "../../entities/exchange-rate-day.entity";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { discoverMigrations } from "../../testing/discoverMigrations";
import { must } from "../../testing/must";
import { ExchangeRatesService } from "./exchange-rates.service";
import { RatesSourceError } from "./frankfurter.client";

// Same throwaway-database rules as split-costs.integration.spec.ts: this suite DROPs the schema.
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;

const at = (iso: string) => new Date(iso);
const NOW = at("2026-12-22T12:00:00Z");
/** A whole answer: every currency, the pound at 0.86. */
const RATES: Record<string, number> = {
  ...Object.fromEntries(EXCHANGE_RATE_CURRENCIES.map((code) => [code, 1])),
  GBP: 0.86,
};
const HOUR = 60 * 60 * 1000;
const later = (hours: number) => new Date(NOW.getTime() + hours * HOUR);

describe.skipIf(resolveDbTestMode(process.env) === "skip")("exchange rates (real Postgres)", () => {
  let ds: DataSource;
  let service: ExchangeRatesService;
  const ratesOn = vi.fn<(day: string) => Promise<Record<string, number>>>();

  beforeAll(async () => {
    assertSafeTestDatabase(must(TEST_DATABASE_URL, "TEST_DATABASE_URL"), process.env);
    ds = new DataSource({
      ...cliDataSourceOptions({ NODE_ENV: "test", DATABASE_URL: TEST_DATABASE_URL }),
      migrations: await discoverMigrations(),
      synchronize: false,
      migrationsRun: false,
    });
    await ds.initialize();
    await ds.query("DROP SCHEMA public CASCADE");
    await ds.query("CREATE SCHEMA public");
    await ds.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
    await ds.runMigrations();
  });

  beforeEach(async () => {
    await ds.query(`DELETE FROM "exchange_rate_days"`);
    ratesOn.mockReset().mockResolvedValue(RATES);
    service = new ExchangeRatesService(ds, { ratesOn });
  });

  afterAll(async () => {
    await ds?.destroy();
  });

  it("asks for a past day once, ever, and then answers from what it kept", async () => {
    const first = await service.ratesFor("2026-12-10", NOW);
    expect(first).toEqual({ day: "2026-12-10", rates: RATES });
    const afresh = new ExchangeRatesService(ds, { ratesOn });
    expect(await afresh.ratesFor("2026-12-10", later(24 * 90))).toEqual(first);
    expect(ratesOn.mock.calls).toEqual([["2026-12-10"]]);
  });

  it("asks again for today every six hours, as rates are published through the day", async () => {
    await service.ratesFor("2026-12-22", NOW);
    await service.ratesFor("2026-12-22", later(5.9));
    expect(ratesOn).toHaveBeenCalledTimes(1);
    ratesOn.mockResolvedValue({ ...RATES, GBP: 0.87 });
    expect((await service.ratesFor("2026-12-22", later(6))).rates).toEqual({ ...RATES, GBP: 0.87 });
    expect(ratesOn).toHaveBeenCalledTimes(2);
  });

  it("asks again for a day until it has been over for two days", async () => {
    // 20 December: read just before it settles, then as it does.
    const settles = at("2026-12-23T00:00:00Z").getTime();
    await service.ratesFor("2026-12-20", new Date(settles - 1));
    await service.ratesFor("2026-12-20", new Date(settles + 7 * HOUR));
    expect(ratesOn).toHaveBeenCalledTimes(2);
    await service.ratesFor("2026-12-20", new Date(settles + 1000 * HOUR));
    expect(ratesOn).toHaveBeenCalledTimes(2);
  });

  it("asks again for a day with a currency missing, and keeps the rates it has", async () => {
    const { USD: _, ...missing } = RATES;
    ratesOn.mockResolvedValue(missing);
    await service.ratesFor("2026-12-10", NOW);
    ratesOn.mockResolvedValue({ EUR: 1, USD: 1.08 });
    expect((await service.ratesFor("2026-12-10", later(6))).rates).toEqual({ ...RATES, USD: 1.08 });
    await service.ratesFor("2026-12-10", later(24));
    expect(ratesOn).toHaveBeenCalledTimes(2);
  });

  it("answers with rates it could not keep", async () => {
    await ds.query(
      `ALTER TABLE "exchange_rate_days" ADD CONSTRAINT "full" CHECK (false) NOT VALID`,
    );
    const answer = await service.ratesFor("2026-12-10", NOW);
    await ds.query(`ALTER TABLE "exchange_rate_days" DROP CONSTRAINT "full"`);
    expect(answer).toEqual({ day: "2026-12-10", rates: RATES });
  });

  it("asks for four days at once at most", async () => {
    const days = Array.from({ length: 9 }, (_, i) => `2026-12-1${i}`);
    let release: (rates: Record<string, number>) => void = vi.fn();
    const slow = new Promise<Record<string, number>>((resolve) => {
      release = resolve;
    });
    ratesOn.mockReturnValue(slow);
    let without = 0;
    const answers = days.map(async (day) => {
      const { rates } = await service.ratesFor(day, NOW);
      without += rates === null ? 1 : 0;
    });
    await vi.waitFor(() => expect(without).toBe(5));
    expect(ratesOn).toHaveBeenCalledTimes(4);
    release(RATES);
    await Promise.all(answers);
    expect(without).toBe(5);
  });

  it("a day ahead is today, on the London clock", async () => {
    expect((await service.ratesFor("2027-01-09", NOW)).day).toBe("2026-12-22");
    // 11:30 at night on 30 June in UTC is already 1 July in London.
    const summer = at("2026-06-30T23:30:00Z");
    expect((await service.ratesFor("2026-07-01", summer)).day).toBe("2026-07-01");
  });

  it("goes back 366 days and no further, asking nobody", async () => {
    expect((await service.ratesFor("2025-12-21", NOW)).day).toBe("2025-12-21");
    expect(await service.ratesFor("2025-12-20", NOW)).toEqual({ day: null, rates: null });
    expect(ratesOn.mock.calls).toEqual([["2025-12-21"]]);
  });

  it("everyone who needs a day at once waits on one request", async () => {
    const days = ds.getRepository(ExchangeRateDay);
    const read = days.findOneBy.bind(days);
    let reads = 0;
    const slower = vi.spyOn(days, "findOneBy").mockImplementation(async (where) => {
      reads += 1;
      const isLater = reads > 1;
      const row = await read(where);
      // A later read that began before the answer was kept, and ends after it.
      await setTimeout(isLater ? 200 : 0);
      return row;
    });
    await Promise.all([1, 2, 3].map(() => service.ratesFor("2026-12-10", NOW)));
    slower.mockRestore();
    expect(ratesOn).toHaveBeenCalledTimes(1);
  });

  it("with the source down, uses what it has for the day, or a day in the week before", async () => {
    await service.ratesFor("2026-12-22", NOW);
    ratesOn.mockRejectedValue(new RatesSourceError("status 503"));
    // Today's, though it is due to be asked for again.
    expect((await service.ratesFor("2026-12-22", later(7))).day).toBe("2026-12-22");
    expect((await service.ratesFor("2026-12-29", later(24 * 7))).day).toBe("2026-12-22");
    expect(await service.ratesFor("2026-12-30", later(24 * 8))).toEqual({ day: null, rates: null });
  });

  it("after a failure leaves the source alone for a minute, whatever the day", async () => {
    ratesOn.mockRejectedValue(new Error("anything"));
    expect(await service.ratesFor("2026-12-10", NOW)).toEqual({ day: null, rates: null });
    await service.ratesFor("2026-12-11", new Date(NOW.getTime() + 59_999));
    expect(ratesOn).toHaveBeenCalledTimes(1);
    ratesOn.mockResolvedValue(RATES);
    expect((await service.ratesFor("2026-12-11", new Date(NOW.getTime() + 60_000))).day).toBe(
      "2026-12-11",
    );
  });
});
