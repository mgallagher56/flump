import "reflect-metadata";
import {
  CHECK_IN_REMINDER_CONSENT,
  CheckInRemindersResponse,
  CreateMcpTokenResponse,
} from "@flump/api-contract";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { InMemoryMailer, MAILER } from "../../src/mail/mailer";
import { resolveDbTestMode } from "../../src/testing/dbTestMode";
import { must } from "../../src/testing/must";
import { parseBody } from "../support/parse-body";
import { ROUTE_MATRIX } from "./matrix";
import { bootAuthzHarness, shareWithAi, truncateAll, USER_A, USER_B } from "./support";
import type { AuthzHarness } from "./support";

// Migrations run on boot; see support.ts.
vi.mock("../../src/config/typeorm.options", async (importOriginal) =>
  (await import("./support.js")).withMigrations(await importOriginal()),
);

/**
 * Check-in reminder emails, real AppModule on real Postgres with an in-memory mailer: sign-in on
 * the switch's routes, one person's consent theirs alone, the public unsubscribe answering 204
 * whatever the token, and the switch closed while the owner's switch is off.
 */
const dbMode = resolveDbTestMode(process.env);

describe.skipIf(dbMode === "skip")("authz: check-in reminders (real Postgres)", () => {
  let h: AuthzHarness;
  const exercised = new Set<string>();
  const ran = (key: string, kind: "authn" | "idor" = "idor") => exercised.add(`${key}:${kind}`);

  beforeAll(async () => {
    h = await bootAuthzHarness({
      env: { CHECK_IN_REMINDERS_ENABLED: "true", WEB_ORIGIN: "https://app.example.invalid" },
      overrides: (b) => b.overrideProvider(MAILER).useValue(new InMemoryMailer()),
    });
  }, 60_000);

  afterAll(async () => {
    const expected = Object.entries(ROUTE_MATRIX)
      .filter(([, row]) => row.status === "covered" && row.spec === "check-in-reminders")
      .flatMap(([key]) => [`${key}:authn`, `${key}:idor`])
      .concat(["POST /check-in-reminders/unsubscribe:public"])
      .sort();
    expect([...exercised].sort()).toEqual(expected);
    await h?.close();
  });

  beforeEach(async () => {
    await truncateAll(h.dataSource);
    // Minting an AI connection needs at least one data set shared with AI.
    await shareWithAi(h.dataSource, [USER_A, USER_B]);
    await h.resetRateLimits();
    process.env.CHECK_IN_REMINDERS_ENABLED = "true";
  });

  const optIn = { optedIn: true, consentVersion: CHECK_IN_REMINDER_CONSENT.version };
  const routes = [
    { key: "GET /check-in-reminders", method: "get", path: "/check-in-reminders" },
    { key: "PUT /check-in-reminders", method: "put", path: "/check-in-reminders", body: optIn },
  ] as const;

  const consentRows = async (): Promise<
    Array<{
      user_id: string;
      opted_in: boolean;
      opt_out_source: string | null;
      token: string | null;
    }>
  > =>
    h.dataSource.query(
      `SELECT "user_id", "opted_in", "opt_out_source", "unsubscribe_token" AS "token"
       FROM "check_in_reminder_consents" ORDER BY "user_id"`,
    );

  it.each(routes.map((r) => [r.key, r] as const))(
    "%s: no, expired and dev-bypass tokens and an AI connection token get 401, nothing written",
    async (_key, route) => {
      const minted = await h.call("post", "/mcp-tokens", h.tokens.a, {
        name: "agent",
        expiryDays: 30,
      });
      expect(minted.status).toBe(201);
      const pat = parseBody(CreateMcpTokenResponse, minted.body).rawToken;
      for (const token of [undefined, h.tokens.expired, h.tokens.dev, pat]) {
        const res = await h.call(
          route.method,
          route.path,
          token,
          "body" in route ? route.body : undefined,
        );
        expect(res.status, route.key).toBe(401);
      }
      expect(await consentRows()).toEqual([]);
      ran(route.key, "authn");
    },
  );

  it("one person's consent is theirs alone, and a body naming another user changes nobody else", async () => {
    const on = await h.call("put", "/check-in-reminders", h.tokens.a, optIn);
    expect(on.status).toBe(200);
    expect(parseBody(CheckInRemindersResponse, on.body)).toEqual({
      available: true,
      optedIn: true,
    });
    const probe = await h.call("put", "/check-in-reminders", h.tokens.b, {
      optedIn: false,
      userId: USER_A,
    });
    expect(probe.status).toBe(400);
    ran("PUT /check-in-reminders");

    const b = await h.call("get", "/check-in-reminders", h.tokens.b);
    expect(parseBody(CheckInRemindersResponse, b.body)).toEqual({
      available: true,
      optedIn: false,
    });
    ran("GET /check-in-reminders");

    const offB = await h.call("put", "/check-in-reminders", h.tokens.b, { optedIn: false });
    expect(offB.status).toBe(200);
    const rows = await consentRows();
    expect(rows.map((r) => [r.user_id, r.opted_in])).toEqual([[USER_A, true]]);
    expect(rows[0]?.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it("refuses to turn on while the owner's switch is off (409) and for an old wording (409), and always lets a person turn off", async () => {
    const stale = await h.call("put", "/check-in-reminders", h.tokens.a, {
      optedIn: true,
      consentVersion: "check-in-reminders-0",
    });
    expect(stale.status).toBe(409);
    expect(stale.body).toMatchObject({ code: "consent_outdated" });
    const noVersion = await h.call("put", "/check-in-reminders", h.tokens.a, { optedIn: true });
    expect(noVersion.status).toBe(400);

    await h.call("put", "/check-in-reminders", h.tokens.a, optIn);
    process.env.CHECK_IN_REMINDERS_ENABLED = "false";
    const closed = await h.call("put", "/check-in-reminders", h.tokens.b, optIn);
    expect(closed.status).toBe(409);
    expect(closed.body).toMatchObject({ code: "reminders_unavailable" });
    const read = await h.call("get", "/check-in-reminders", h.tokens.a);
    expect(parseBody(CheckInRemindersResponse, read.body)).toEqual({
      available: false,
      optedIn: true,
    });

    const off = await h.call("put", "/check-in-reminders", h.tokens.a, { optedIn: false });
    expect(off.status).toBe(200);
    expect(parseBody(CheckInRemindersResponse, off.body)).toEqual({
      available: false,
      optedIn: false,
    });
    expect((await consentRows())[0]).toMatchObject({ opted_in: false, opt_out_source: "settings" });
  });

  it("the public unsubscribe answers 204 with no sign-in, turning off only the token's owner", async () => {
    await h.call("put", "/check-in-reminders", h.tokens.a, optIn);
    await h.call("put", "/check-in-reminders", h.tokens.b, optIn);
    const tokenA = (await consentRows()).find((r) => r.user_id === USER_A)?.token ?? "";
    expect(tokenA).not.toBe("");

    // A token nobody holds: the same 204, nothing changes.
    const unknown = await h.call("post", "/check-in-reminders/unsubscribe", undefined, {
      token: ["no", "such", "token"].join("-"),
    });
    expect(unknown.status).toBe(204);
    expect((await consentRows()).map((r) => r.opted_in)).toEqual([true, true]);

    const res = await h.call("post", "/check-in-reminders/unsubscribe", undefined, {
      token: tokenA,
    });
    expect(res.status).toBe(204);
    expect(res.text).toBe("");
    const rows = await consentRows();
    expect(rows.map((r) => [r.user_id, r.opted_in, r.opt_out_source])).toEqual([
      [USER_A, false, "email_link"],
      [USER_B, true, null],
    ]);
    // A second click is harmless and keeps the first opt-out's source.
    expect(
      (await h.call("post", "/check-in-reminders/unsubscribe", undefined, { token: tokenA }))
        .status,
    ).toBe(204);

    // Turning on again keeps the token, so the link in an email already sent still works.
    await h.call("put", "/check-in-reminders", h.tokens.a, optIn);
    const again = (await consentRows()).find((r) => r.user_id === USER_A);
    expect(again).toMatchObject({ opted_in: true, opt_out_source: null, token: tokenA });
    await h.call("post", "/check-in-reminders/unsubscribe", undefined, { token: tokenA });
    expect((await consentRows()).find((r) => r.user_id === USER_A)).toMatchObject({
      opted_in: false,
      opt_out_source: "email_link",
    });
    exercised.add("POST /check-in-reminders/unsubscribe:public");
  });

  it("a repeat opt-in changes nothing; off then on records a new consent time and keeps the token", async () => {
    const consent = async () =>
      (
        await h.dataSource.query<
          Array<{ consented_at: Date; opted_out_at: Date | null; token: string; version: string }>
        >(
          `SELECT "consented_at", "opted_out_at", "unsubscribe_token" AS "token",
             "consent_version" AS "version"
           FROM "check_in_reminder_consents" WHERE "user_id" = $1`,
          [USER_A],
        )
      )[0];
    await h.call("put", "/check-in-reminders", h.tokens.a, optIn);
    // Backdate the consent, so a rewrite would show.
    await h.dataSource.query(
      `UPDATE "check_in_reminder_consents" SET "consented_at" = '2026-01-01T00:00:00Z' WHERE "user_id" = $1`,
      [USER_A],
    );
    const first = await consent();

    const repeat = await h.call("put", "/check-in-reminders", h.tokens.a, optIn);
    expect(repeat.status).toBe(200);
    expect(await consent()).toEqual(first);

    await h.call("put", "/check-in-reminders", h.tokens.a, { optedIn: false });
    expect((await consent())?.opted_out_at).not.toBeNull();
    await h.call("put", "/check-in-reminders", h.tokens.a, optIn);
    const back = await consent();
    expect(back?.token).toBe(first?.token);
    expect(back?.opted_out_at).toBeNull();
    expect(back?.version).toBe(CHECK_IN_REMINDER_CONSENT.version);
    expect(back?.consented_at.getTime()).toBeGreaterThan(must(first).consented_at.getTime());
  });
});
