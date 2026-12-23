import "reflect-metadata";
import { randomBytes } from "node:crypto";
import {
  AcceptPlusInvitationResponse,
  CreatePlusInvitationResponse,
  EntitlementsResponse,
  PlusInvitationPreviewResponse,
  PlusSharingResponse,
} from "@flump/api-contract";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { hashInviteToken } from "../../src/common/invite-token";
import { EntitlementGrant } from "../../src/entities/entitlement-grant.entity";
import { FeatureStatesService } from "../../src/features/feature-states.service";
import { AccountDeletionService } from "../../src/modules/privacy/account-deletion.service";
import { resolveDbTestMode } from "../../src/testing/dbTestMode";
import { seedTermsAcceptance } from "../../src/testing/seedTermsAcceptance";
import { parseBody } from "../support/parse-body";
import { ROUTE_MATRIX } from "./matrix";
import { bootAuthzHarness, truncateAll, USER_A, USER_B } from "./support";
import type { AuthzHarness, HttpMethod } from "./support";

// Migrations run on boot; see support.ts.
vi.mock("../../src/config/typeorm.options", async (importOriginal) =>
  (await import("./support.js")).withMigrations(await importOriginal()),
);

/**
 * Flump Plus for two, real AppModule on real Postgres: A pays, B is the second person and C is
 * anybody else. Nothing either person reads may hold the other's id.
 */
const dbMode = resolveDbTestMode(process.env);
const USER_C = "user_C";
const DAY = 86_400_000;

const ROUTES = {
  get: ["get", "/plus-sharing"],
  create: ["post", "/plus-sharing/invitations"],
  cancel: ["delete", "/plus-sharing/invitations"],
  preview: ["post", "/plus-sharing/invitations/preview"],
  accept: ["post", "/plus-sharing/invitations/accept"],
  remove: ["post", "/plus-sharing/remove"],
  leave: ["post", "/plus-sharing/leave"],
} as const satisfies Record<string, readonly [HttpMethod, string]>;

describe.skipIf(dbMode === "skip")("authz: Flump Plus for two (real Postgres)", () => {
  let h: AuthzHarness;
  let c = "";
  const exercised = new Set<string>();

  const run = async (route: keyof typeof ROUTES, token?: string, body?: object) => {
    const [method, path] = ROUTES[route];
    exercised.add(`${method.toUpperCase()} ${path}`);
    const res = await h.call(method, path, token, body);
    // Whatever the answer, it never names anybody.
    expect(res.text).not.toMatch(/user_[ABC]/);
    return res;
  };
  const refused = async (res: ReturnType<typeof run>, status: number, code: string) => {
    const { status: got, body } = await res;
    expect({ status: got, code: body.code }).toEqual({ status, code });
  };

  const setFeature = async (key: string, state: "off" | "on") => {
    await h.dataSource.query(
      `INSERT INTO "feature_states" ("key", "state") VALUES ($1, $2)
       ON CONFLICT ("key") DO UPDATE SET "state" = EXCLUDED."state"`,
      [key, state],
    );
    h.app.get(FeatureStatesService).forget();
  };

  const planEnd = new Date(Math.floor(Date.now() / 1000) * 1000 + 200 * DAY);
  const pay = (userId: string, people: 1 | 2 = 2) =>
    h.dataSource.getRepository(EntitlementGrant).insert({
      userId,
      source: "stripe",
      plan: "annual",
      providerRef: `sub_${randomBytes(6).toString("hex")}`,
      status: "active",
      currentPeriodEnd: planEnd,
      endedReason: null,
      people,
    });
  const sharing = async (token: string) =>
    parseBody(PlusSharingResponse, (await run("get", token)).body);
  const plusOf = async (token: string) =>
    parseBody(EntitlementsResponse, (await h.call("get", "/me/entitlements", token)).body);
  const newLink = async (token = h.tokens.a) => {
    const res = await run("create", token);
    expect(res.status).toBe(201);
    return parseBody(CreatePlusInvitationResponse, res.body).token;
  };
  const join = async (token: string, link: string) => {
    const res = await run("accept", token, { token: link });
    expect(res.status).toBe(200);
    expect(parseBody(AcceptPlusInvitationResponse, res.body)).toEqual({ status: "joined" });
  };

  const NO_PLUS = { plus: false, until: null, source: null, shared: false };
  const SHARED_PLUS = { plus: true, until: planEnd.toISOString(), source: null, shared: true };

  beforeAll(async () => {
    h = await bootAuthzHarness();
    c = await h.signIn(USER_C);
  }, 60_000);

  afterAll(async () => {
    const mine = Object.entries(ROUTE_MATRIX)
      .filter(([, row]) => row.spec === "plus-sharing")
      .map(([key]) => key)
      .sort();
    expect([...exercised].sort()).toEqual(mine);
    await h?.close();
  });

  beforeEach(async () => {
    await truncateAll(h.dataSource);
    await seedTermsAcceptance(h.dataSource, [USER_C]);
    h.app.get(AccountDeletionService).clearErasedCache();
    await h.resetRateLimits();
    await setFeature("plus", "on");
    await setFeature("plusForTwo", "on");
  });

  it("needs a session on every route", async () => {
    for (const [method, path] of Object.values(ROUTES)) {
      expect((await h.call(method, path)).status, path).toBe(401);
    }
  });

  it("with the switch off nobody can join, but everyone can see, cancel, remove and leave", async () => {
    await pay(USER_A);
    const link = await newLink();
    await join(h.tokens.b, link);
    await setFeature("plusForTwo", "off");
    await refused(run("create", h.tokens.a), 404, "feature_disabled");
    await refused(run("preview", c, { token: link }), 404, "feature_disabled");
    await refused(run("accept", c, { token: link }), 404, "feature_disabled");
    // B keeps what A pays for, and either can still end it.
    expect(await plusOf(h.tokens.b)).toEqual(SHARED_PLUS);
    expect((await sharing(h.tokens.a)).secondPerson).not.toBeNull();
    expect((await run("cancel", h.tokens.a)).status).toBe(200);
    expect((await run("remove", h.tokens.a)).status).toBe(200);
    expect((await run("leave", h.tokens.b)).status).toBe(200);
    expect(await plusOf(h.tokens.b)).toEqual(NO_PLUS);
  });

  it("gives the second person Plus from the payer's plan, and tells neither who the other is", async () => {
    await pay(USER_A);
    const link = await newLink();
    const [stored] = await h.dataSource.query(`SELECT * FROM "plus_invitations"`);
    expect(stored.token_hash).toBe(hashInviteToken(link));
    expect(JSON.stringify(stored)).not.toContain(link);

    const preview = await run("preview", h.tokens.b, { token: link });
    expect(preview.status).toBe(200);
    expect(parseBody(PlusInvitationPreviewResponse, preview.body)).toEqual({ hasOwnPlus: false });
    // Looking does not use it up.
    await join(h.tokens.b, link);

    expect(await plusOf(h.tokens.b)).toEqual(SHARED_PLUS);
    expect(await plusOf(h.tokens.a)).toMatchObject({ source: "stripe", shared: false });
    expect(await sharing(h.tokens.a)).toEqual({
      paysForTwo: true,
      canMoveTo: [],
      secondPerson: { joinedAt: expect.any(String), endsAt: null },
      invitation: null,
      paidForByOther: null,
    });
    expect(await sharing(h.tokens.b)).toEqual({
      paysForTwo: false,
      canMoveTo: [],
      secondPerson: null,
      invitation: null,
      paidForByOther: { endsAt: null },
    });
    // Nothing is copied to B: no grant of their own.
    expect(
      await h.dataSource.query(`SELECT 1 FROM "entitlement_grants" WHERE "user_id" = $1`, [USER_B]),
    ).toEqual([]);
  });

  it("a link works once, for one person, and only the newest one", async () => {
    await pay(USER_A);
    const old = await newLink();
    const link = await newLink();
    await refused(run("accept", h.tokens.b, { token: old }), 410, "invite_unusable");
    await join(h.tokens.b, link);
    await refused(run("accept", c, { token: link }), 410, "invite_unusable");
    await refused(run("preview", c, { token: link }), 410, "invite_unusable");
    await refused(run("create", h.tokens.a), 409, "second_person_already_joined");
    await refused(run("accept", h.tokens.b, { token: link }), 409, "already_on_plan_for_two");
  });

  it("two people racing for one link: one gets it", async () => {
    await pay(USER_A);
    const link = await newLink();
    const answers = await Promise.all([
      run("accept", h.tokens.b, { token: link }),
      run("accept", c, { token: link }),
    ]);
    expect(new Set(answers.map((r) => r.status))).toEqual(new Set([200, 410]));
    expect(await h.dataSource.query(`SELECT 1 AS n FROM "plus_members"`)).toHaveLength(1);
  });

  it("refuses the payer's own, an expired, a cancelled and a made-up link the same way", async () => {
    await pay(USER_A);
    await refused(run("accept", h.tokens.a, { token: await newLink() }), 410, "invite_unusable");
    const expired = await newLink();
    await h.dataSource.query(`UPDATE "plus_invitations" SET "expires_at" = now()`);
    await refused(run("accept", h.tokens.b, { token: expired }), 410, "invite_unusable");
    expect((await sharing(h.tokens.a)).invitation).toBeNull();
    const cancelled = await newLink();
    expect((await sharing(h.tokens.a)).invitation).not.toBeNull();
    expect((await run("cancel", h.tokens.a)).status).toBe(200);
    await refused(run("accept", h.tokens.b, { token: cancelled }), 410, "invite_unusable");
    await h.resetRateLimits();
    const madeUp = randomBytes(32).toString("base64url");
    await refused(run("preview", h.tokens.b, { token: madeUp }), 410, "invite_unusable");
    expect((await run("accept", h.tokens.b, { token: "short" })).status).toBe(400);
  });

  it("only somebody paying for two can make a link, and it stops working with their plan", async () => {
    await refused(run("create", h.tokens.a), 409, "not_paying_for_two");
    await pay(USER_A, 1);
    // A year paid through Stripe can move to the year for two.
    expect((await sharing(h.tokens.a)).canMoveTo).toEqual(["annual"]);
    await refused(run("create", h.tokens.a), 409, "not_paying_for_two");
    await h.dataSource.query(`UPDATE "entitlement_grants" SET "people" = 2`);
    const link = await newLink();
    await h.dataSource.query(`UPDATE "entitlement_grants" SET "status" = 'ended'`);
    await refused(run("preview", h.tokens.b, { token: link }), 410, "invite_unusable");
    await refused(run("accept", h.tokens.b, { token: link }), 410, "invite_unusable");
    // Being refused did not use it up.
    await h.dataSource.query(`UPDATE "entitlement_grants" SET "status" = 'active'`);
    await join(h.tokens.b, link);
  });

  it("the second person's Plus follows the payer's plan, with nothing to update", async () => {
    await pay(USER_A);
    await join(h.tokens.b, await newLink());
    // Refunded, disputed or cancelled: over for both at once.
    await h.dataSource.query(`UPDATE "entitlement_grants" SET "status" = 'ended'`);
    expect(await plusOf(h.tokens.b)).toEqual(NO_PLUS);
    expect((await sharing(h.tokens.b)).paidForByOther).toBeNull();
    // Paid again: back for both.
    await h.dataSource.query(`UPDATE "entitlement_grants" SET "status" = 'active'`);
    expect(await plusOf(h.tokens.b)).toEqual(SHARED_PLUS);
    // Moved to the plan for one: only the payer has Plus.
    await h.dataSource.query(`UPDATE "entitlement_grants" SET "people" = 1`);
    expect((await plusOf(h.tokens.a)).plus).toBe(true);
    expect(await plusOf(h.tokens.b)).toEqual(NO_PLUS);
    // So B can join somebody else's plan.
    await pay(USER_C);
    await join(h.tokens.b, await newLink(c));
    expect(await plusOf(h.tokens.b)).toEqual(SHARED_PLUS);
  });

  it("a removed person keeps Plus for 14 days, and the place is taken until then", async () => {
    await pay(USER_A);
    await join(h.tokens.b, await newLink());
    const before = Date.now();
    expect((await run("remove", h.tokens.a)).status).toBe(200);
    const endsAt = (await sharing(h.tokens.b)).paidForByOther?.endsAt ?? "";
    // 14 * 86 400 000 = 1 209 600 000 ms, within a minute of the call.
    expect(Math.abs(Date.parse(endsAt) - before - 1_209_600_000)).toBeLessThan(60_000);
    expect(await plusOf(h.tokens.b)).toEqual({ ...SHARED_PLUS, until: endsAt });
    expect((await sharing(h.tokens.a)).secondPerson?.endsAt).toBe(endsAt);
    // Asking again does not move the date, and nobody else can take the place yet.
    await run("remove", h.tokens.a);
    expect((await sharing(h.tokens.a)).secondPerson?.endsAt).toBe(endsAt);
    await refused(run("create", h.tokens.a), 409, "second_person_already_joined");

    await h.dataSource.query(`UPDATE "plus_members" SET "ends_at" = now()`);
    expect(await plusOf(h.tokens.b)).toEqual(NO_PLUS);
    expect((await sharing(h.tokens.a)).secondPerson).toBeNull();
    await join(c, await newLink());
    expect(await plusOf(c)).toEqual(SHARED_PLUS);
  });

  it("leaving ends it at once and frees the place; it does nothing to anybody else's", async () => {
    await pay(USER_A);
    await join(h.tokens.b, await newLink());
    // Neither the payer leaving nor a stranger removing or leaving touches B's place.
    await run("leave", h.tokens.a);
    await run("remove", c);
    await run("leave", c);
    await run("remove", h.tokens.b);
    expect(await plusOf(h.tokens.b)).toEqual(SHARED_PLUS);
    expect((await run("leave", h.tokens.b)).status).toBe(200);
    expect(await plusOf(h.tokens.b)).toEqual(NO_PLUS);
    expect((await sharing(h.tokens.a)).secondPerson).toBeNull();
    await newLink();
  });

  it("a person with Plus of their own can join, keeps their own first, and falls back to the shared one", async () => {
    await pay(USER_A);
    await pay(USER_B, 1);
    const link = await newLink();
    const preview = await run("preview", h.tokens.b, { token: link });
    expect(parseBody(PlusInvitationPreviewResponse, preview.body)).toEqual({ hasOwnPlus: true });
    await join(h.tokens.b, link);
    expect(await plusOf(h.tokens.b)).toMatchObject({ source: "stripe", shared: false });
    await h.dataSource.query(`DELETE FROM "entitlement_grants" WHERE "user_id" = $1`, [USER_B]);
    expect(await plusOf(h.tokens.b)).toEqual(SHARED_PLUS);
  });

  it("deleting the payer's account ends the second person's Plus and nothing else of theirs", async () => {
    await pay(USER_A);
    await join(h.tokens.b, await newLink());
    const erased = await h.call("delete", "/user-profile", h.tokens.a, { confirmation: "DELETE" });
    expect(erased.status).toBe(200);
    expect(await plusOf(h.tokens.b)).toEqual(NO_PLUS);
    expect(await h.dataSource.query(`SELECT 1 FROM "plus_members"`)).toEqual([]);
    expect(await h.dataSource.query(`SELECT 1 FROM "plus_invitations"`)).toEqual([]);
    expect((await h.call("get", "/user-profile", h.tokens.b)).status).toBe(200);
  });

  it("deleting the second person's account frees the place and leaves the payer's plan alone", async () => {
    await pay(USER_A);
    await join(h.tokens.b, await newLink());
    const erased = await h.call("delete", "/user-profile", h.tokens.b, { confirmation: "DELETE" });
    expect(erased.status).toBe(200);
    expect((await plusOf(h.tokens.a)).plus).toBe(true);
    expect((await sharing(h.tokens.a)).secondPerson).toBeNull();
    await join(c, await newLink());
  });
});
