import "reflect-metadata";
import { ErrorResponse, ExchangeRatesResponse } from "@flump/api-contract";
import { getUkCalendarDate } from "@flump/finance-engine";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { FeatureStatesService } from "../../src/features/feature-states.service";
import { resolveDbTestMode } from "../../src/testing/dbTestMode";
import { parseBody } from "../support/parse-body";
import { bootAuthzHarness, truncateAll } from "./support";
import type { AuthzHarness } from "./support";

// Migrations run on boot; see support.ts.
vi.mock("../../src/config/typeorm.options", async (importOriginal) =>
  (await import("./support.js")).withMigrations(await importOriginal()),
);

/**
 * Exchange rates, real AppModule on real Postgres. Nobody owns a rate, so there is no other
 * person's to reach: no session gets 401, everyone signed in gets the same answer, and it is
 * closed while Group expenses is.
 */
const dbMode = resolveDbTestMode(process.env);

describe.skipIf(dbMode === "skip")("authz: exchange rates (real Postgres)", () => {
  let h: AuthzHarness;
  const day = getUkCalendarDate(new Date());
  const rates = { EUR: 1, GBP: 0.86 };
  const read = (date: string, token?: string) => h.call("get", `/exchange-rates/${date}`, token);

  const setArea = async (state: "on" | "off") => {
    await h.dataSource.query(
      `INSERT INTO "feature_states" ("key", "state") VALUES ('splitCosts', $1)
       ON CONFLICT ("key") DO UPDATE SET "state" = EXCLUDED."state"`,
      [state],
    );
    h.app.get(FeatureStatesService).forget();
  };

  beforeAll(async () => {
    h = await bootAuthzHarness();
  }, 60_000);

  beforeEach(async () => {
    await truncateAll(h.dataSource);
    await h.resetRateLimits();
    await setArea("on");
    // Kept already, so no test here asks the source.
    await h.dataSource.query(
      `INSERT INTO "exchange_rate_days" ("day", "rates", "fetched_at") VALUES ($1, $2, now())
       ON CONFLICT ("day") DO NOTHING`,
      [day, rates],
    );
  });

  afterAll(async () => {
    if (h) {
      await h.dataSource.query(`DELETE FROM "feature_states"`);
      h.app.get(FeatureStatesService).forget();
    }
    await h?.close();
  });

  it("no, expired and dev-bypass tokens get 401", async () => {
    for (const token of [undefined, h.tokens.expired, h.tokens.dev]) {
      expect((await read(day, token)).status).toBe(401);
    }
  });

  it("is the same for everyone signed in", async () => {
    for (const token of [h.tokens.a, h.tokens.b]) {
      const res = await read(day, token);
      expect(res.status).toBe(200);
      expect(parseBody(ExchangeRatesResponse, res.body)).toEqual({ day, rates });
    }
  });

  it("refuses a day that is not one, before anything is asked for", async () => {
    for (const date of ["yesterday", "2026-02-30", "2026-12"]) {
      expect((await read(date, h.tokens.a)).status, date).toBe(400);
    }
  });

  it("is closed while Group expenses is", async () => {
    await setArea("off");
    const res = await read(day, h.tokens.a);
    expect(res.status).toBe(404);
    expect(parseBody(ErrorResponse, res.body).code).toBe("feature_disabled");
  });
});
