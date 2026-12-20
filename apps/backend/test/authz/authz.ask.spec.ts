import "reflect-metadata";
import { AskResponse, AskStatusResponse, CreateMcpTokenResponse } from "@flump/api-contract";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { FeatureStatesService } from "../../src/features/feature-states.service";
import { ASK_MODEL_SOURCE } from "../../src/modules/ask/ask-model.client";
import type { AskModelClient } from "../../src/modules/ask/ask-model.client";
import { resolveDbTestMode } from "../../src/testing/dbTestMode";
import { parseBody } from "../support/parse-body";
import { ROUTE_MATRIX } from "./matrix";
import { bootAuthzHarness, shareWithAi, truncateAll, USER_A, USER_B } from "./support";
import type { AuthzHarness } from "./support";

// Migrations run on boot; see support.ts.
vi.mock("../../src/config/typeorm.options", async (importOriginal) =>
  (await import("./support.js")).withMigrations(await importOriginal()),
);

/**
 * In-app AI questions, real AppModule on real Postgres, with a fake model that must never be
 * called here (every question below stops before the model). Covers authentication on every route,
 * the refusal of an AI connection token, the `ask` flag, the opt-in and that one person's opt-in
 * and saved answers are theirs alone.
 */
const dbMode = resolveDbTestMode(process.env);

// Built at runtime: a literal assigned to an env variable reads as a secret to the scanner.
const FAKE_KEY = ["sk", "ant", "authz"].join("-");

describe.skipIf(dbMode === "skip")("authz: AI questions (real Postgres)", () => {
  let h: AuthzHarness;
  const model: AskModelClient = {
    answer: vi.fn(() => Promise.reject(new Error("the model must not be called"))),
    review: vi.fn(() => Promise.reject(new Error("the model must not be called"))),
  };
  const exercised = new Set<string>();
  const ran = (key: string, kind: "authn" | "idor" = "idor") => exercised.add(`${key}:${kind}`);

  beforeAll(async () => {
    h = await bootAuthzHarness({
      env: { ASK_ENABLED: "true", ANTHROPIC_API_KEY: FAKE_KEY },
      overrides: (b) => b.overrideProvider(ASK_MODEL_SOURCE).useValue({ current: () => model }),
    });
  }, 60_000);

  afterAll(async () => {
    const expected = Object.entries(ROUTE_MATRIX)
      .filter(([, row]) => row.status === "covered" && row.spec === "ask")
      .flatMap(([key]) => [`${key}:authn`, `${key}:idor`])
      .sort();
    expect([...exercised].sort()).toEqual(expected);
    expect(model.answer).not.toHaveBeenCalled();
    await h?.close();
  });

  const setAsk = async (state: "off" | "testers" | "on") => {
    await h.dataSource.query(
      `INSERT INTO "feature_states" ("key", "state") VALUES ('ask', $1)
       ON CONFLICT ("key") DO UPDATE SET "state" = EXCLUDED."state"`,
      [state],
    );
    h.app.get(FeatureStatesService).forget();
  };

  beforeEach(async () => {
    await truncateAll(h.dataSource);
    await shareWithAi(h.dataSource, [USER_A, USER_B]);
    await h.resetRateLimits();
    await setAsk("on");
  });

  const routes = [
    { key: "POST /ask", method: "post", path: "/ask", body: { questionId: "budget-improve" } },
    { key: "GET /ask/status", method: "get", path: "/ask/status" },
    { key: "PUT /me/ask-consent", method: "put", path: "/me/ask-consent", body: { enabled: true } },
  ] as const;

  const consentRows = async () =>
    Number(
      (
        await h.dataSource.query(
          `SELECT count(*)::int AS n FROM consents WHERE kind = 'ai_answers'`,
        )
      )[0].n,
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
      expect(await consentRows()).toBe(0);
      ran(route.key, "authn");
    },
  );

  it("one person's opt-in and status are theirs alone", async () => {
    const on = await h.call("put", "/me/ask-consent", h.tokens.a, { enabled: true });
    expect(on.status).toBe(200);
    expect(parseBody(AskStatusResponse, on.body)).toMatchObject({ enabled: true, optedIn: true });
    ran("PUT /me/ask-consent");

    const b = await h.call("get", "/ask/status", h.tokens.b);
    expect(b.status).toBe(200);
    // Testers before launch: plus is not enforced, so everyone has the 30 a month.
    expect(parseBody(AskStatusResponse, b.body)).toMatchObject({
      enabled: true,
      optedIn: false,
      used: 0,
      limit: 30,
    });
    ran("GET /ask/status");

    // B has not opted in: refused before any figure is read.
    const refused = await h.call("post", "/ask", h.tokens.b, { questionId: "budget-improve" });
    expect(refused.status).toBe(403);
    expect(refused.body).toMatchObject({ code: "ask_consent_required" });
    // A has, and with nothing saved the question stops at the missing figures, free.
    const asked = await h.call("post", "/ask", h.tokens.a, { questionId: "budget-improve" });
    expect(asked.status).toBe(200);
    const body = parseBody(AskResponse, asked.body);
    expect(body.status).toBe("missing");
    ran("POST /ask");
    const usage = await h.dataSource.query(`SELECT count(*)::int AS n FROM ask_usage`);
    expect(usage[0].n).toBe(0);
  });

  it("answers 404 feature_disabled to asking while the flag is off, and still lets a person opt out", async () => {
    await h.call("put", "/me/ask-consent", h.tokens.a, { enabled: true });
    await setAsk("off");
    const asked = await h.call("post", "/ask", h.tokens.a, { questionId: "budget-improve" });
    expect(asked.status).toBe(404);
    expect(asked.body).toMatchObject({ code: "feature_disabled" });
    const on = await h.call("put", "/me/ask-consent", h.tokens.b, { enabled: true });
    expect(on.status).toBe(404);

    const off = await h.call("put", "/me/ask-consent", h.tokens.a, { enabled: false });
    expect(off.status).toBe(200);
    expect(parseBody(AskStatusResponse, off.body)).toMatchObject({
      enabled: false,
      optedIn: false,
    });
  });

  it("refuses a body with figures in it or an unknown question", async () => {
    await h.call("put", "/me/ask-consent", h.tokens.a, { enabled: true });
    for (const body of [
      { questionId: "budget-improve", figures: { takeHome: 1 } },
      { questionId: "anything" },
    ]) {
      const res = await h.call("post", "/ask", h.tokens.a, body);
      expect(res.status).toBe(400);
    }
  });
});
