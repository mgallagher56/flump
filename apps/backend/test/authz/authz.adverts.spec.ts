import "reflect-metadata";
import { AdvertReportResponse, AdvertResponse } from "@flump/api-contract";
import { ADVERTS } from "@flump/product/adverts";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { resolveDbTestMode } from "../../src/testing/dbTestMode";
import { parseBody } from "../support/parse-body";
import { ROUTE_MATRIX } from "./matrix";
import { bootAuthzHarness, sansRequestId, truncateAll, USER_A, USER_B } from "./support";
import type { AuthzHarness } from "./support";

// Migrations run on boot; see support.ts.
vi.mock("../../src/config/typeorm.options", async (importOriginal) =>
  (await import("./support.js")).withMigrations(await importOriginal()),
);

const dbMode = resolveDbTestMode(process.env);
const [advert] = ADVERTS;
const accepted = { advert, accepted: true };

/** The advert that brought somebody to their account, on the real AppModule and real Postgres. */
describe.skipIf(dbMode === "skip")("authz: adverts (real Postgres)", () => {
  let h: AuthzHarness;
  const exercised = new Set<string>();
  const ran = (key: string, kind: "authn" | "idor" = "idor") => exercised.add(`${key}:${kind}`);

  beforeAll(async () => {
    h = await bootAuthzHarness({ env: { BETA_ADMIN_USER_IDS: USER_A } });
  }, 60_000);

  afterAll(async () => {
    const expected = Object.entries(ROUTE_MATRIX)
      .filter(([, row]) => row.spec === "adverts")
      .flatMap(([key]) => [`${key}:authn`, `${key}:idor`])
      .sort();
    expect([...exercised].sort()).toEqual(expected);
    await h?.close();
  });

  // Leaves each person with one agreement to the terms, as somebody has right after signing up.
  beforeEach(async () => {
    await truncateAll(h.dataSource);
    await h.resetRateLimits();
  });

  const rows = () =>
    h.dataSource.query(
      `SELECT "user_id", "advert", "accepted" FROM "sign_up_adverts" ORDER BY "user_id"`,
    );
  const read = async (token: string) =>
    parseBody(AdvertResponse, (await h.call("get", "/advert", token)).body).advert;

  it.each([
    ["GET /advert", "get", "/advert", undefined],
    ["PUT /advert", "put", "/advert", accepted],
    ["DELETE /advert", "delete", "/advert", undefined],
    ["GET /beta/admin/adverts", "get", "/beta/admin/adverts", undefined],
  ] as const)(
    "%s: no, expired and dev-bypass tokens get 401, nothing written",
    async (key, method, path, body) => {
      for (const token of [undefined, h.tokens.expired, h.tokens.dev]) {
        expect((await h.call(method, path, token, body)).status).toBe(401);
      }
      expect(await rows()).toEqual([]);
      ran(key, "authn");
    },
  );

  it("one person's advert is theirs alone to save, read and take away", async () => {
    const saved = await h.call("put", "/advert", h.tokens.a, accepted);
    expect([saved.status, saved.body]).toEqual([200, { advert }]);
    expect(await read(h.tokens.b)).toBeNull();
    ran("GET /advert");

    expect(
      (await h.call("put", "/advert", h.tokens.b, { ...accepted, userId: USER_A })).status,
    ).toBe(400);
    await h.call("put", "/advert", h.tokens.b, { advert, accepted: false });
    expect(await rows()).toEqual([
      { user_id: USER_A, advert, accepted: true },
      { user_id: USER_B, advert, accepted: false },
    ]);
    ran("PUT /advert");

    const removed = await h.call("delete", "/advert", h.tokens.b);
    expect([removed.status, removed.body]).toEqual([200, { advert: null }]);
    expect(await read(h.tokens.a)).toBe(advert);
    expect(await read(h.tokens.b)).toBeNull();
    ran("DELETE /advert");
  });

  it("keeps the first answer when the save is sent again", async () => {
    await h.call("put", "/advert", h.tokens.a, accepted);
    await h.call("put", "/advert", h.tokens.a, { advert, accepted: false });
    expect(await rows()).toEqual([{ user_id: USER_A, advert, accepted: true }]);
  });

  it("saves nothing for a name that is not one of our adverts'", async () => {
    const res = await h.call("put", "/advert", h.tokens.a, { advert: "alex", accepted: true });
    expect([res.status, res.body]).toEqual([200, { advert: null }]);
    expect(await rows()).toEqual([]);
  });

  it("saves nothing for an account that was there before", async () => {
    await h.dataSource.query(
      `INSERT INTO "terms_acceptances" ("user_id", "terms_version", "privacy_notice_version")
       VALUES ($1, '0.1', '0.1')`,
      [USER_A],
    );
    const res = await h.call("put", "/advert", h.tokens.a, accepted);
    expect([res.status, res.body]).toEqual([200, { advert: null }]);
    expect(await rows()).toEqual([]);
  });

  it("counts what each advert brought, for an admin only", async () => {
    const refused = await h.call("get", "/beta/admin/adverts", h.tokens.b);
    expect(refused.status).toBe(404);
    expect(sansRequestId(refused.body)).toEqual(
      sansRequestId((await h.call("get", "/beta/nothing/adverts", h.tokens.b)).body),
    );

    // Five from one advert: finished and paying, finished and lapsed, given the plan by hand,
    // ended early, and only just signed up. One from an advert no longer listed.
    const people = ["paying", "lapsed", "given", "ended", "new", "other"];
    for (const who of people) {
      await h.dataSource.query(
        `INSERT INTO "sign_up_adverts" ("user_id", "advert", "accepted") VALUES ($1, $2, true)`,
        [who, who === "other" ? "an-older-advert" : advert],
      );
    }
    for (const who of ["paying", "lapsed"]) {
      await h.dataSource.query(
        `INSERT INTO "user_profiles" ("user_id", "onboarding_completed") VALUES ($1, true)`,
        [who],
      );
    }
    const grant = (who: string, source: string, plan: string, status: string, ends: string) =>
      h.dataSource.query(
        `INSERT INTO "entitlement_grants"
           ("user_id", "source", "plan", "provider_ref", "status", "current_period_end")
         VALUES ($1::varchar, $2::varchar, $3, $1::text || $2::text, $4, $5)`,
        [who, source, plan, status, ends],
      );
    await grant("paying", "stripe", "monthly", "active", "2099-01-01");
    await grant("paying", "app_store", "monthly", "active", "2099-01-01");
    await grant("lapsed", "stripe", "monthly", "active", "2020-01-01");
    await grant("given", "manual", "manual", "active", "2099-01-01");
    await grant("ended", "play", "annual", "ended", "2099-01-01");

    const res = await h.call("get", "/beta/admin/adverts", h.tokens.a);
    expect(res.status).toBe(200);
    expect(parseBody(AdvertReportResponse, res.body)).toEqual({
      adverts: [
        { advert, accounts: 5, setUps: 2, paying: 1 },
        { advert: "an-older-advert", accounts: 1, setUps: 0, paying: 0 },
      ],
    });
    ran("GET /beta/admin/adverts");
  });
});
