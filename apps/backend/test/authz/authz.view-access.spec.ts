import "reflect-metadata";
import { randomBytes } from "node:crypto";
import {
  CreateMcpTokenResponse,
  GiveViewAccessResponse,
  OpenViewAccessResponse,
  PAGE_LIMITS,
  ViewAccessDto,
  ViewAccessFiguresDto,
  ViewAccessListResponse,
  ViewedAccessListResponse,
  ViewedAccessResponse,
} from "@flump/api-contract";
import type { GiveViewAccessRequest, UpdateViewAccessRequest } from "@flump/api-contract";
import { FLUMP_TOOLS } from "@flump/mcp";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { hashInviteToken } from "../../src/common/invite-token";
import { Account } from "../../src/entities/account.entity";
import { AuditEvent } from "../../src/entities/audit-event.entity";
import { BudgetEntry } from "../../src/entities/budget-entry.entity";
import { TaxRecord } from "../../src/entities/tax-record.entity";
import { UserProfile } from "../../src/entities/user-profile.entity";
import { ViewAccess } from "../../src/entities/view-access.entity";
import { FeatureStatesService } from "../../src/features/feature-states.service";
import {
  InMemoryIdentityAdapter,
  USER_IDENTITY_ADAPTER,
} from "../../src/identity/identity.adapter";
import { removeViewerAddress } from "../../src/integrity/view-access-address";
import { AccountDeletionService } from "../../src/modules/privacy/account-deletion.service";
import { lockUserData } from "../../src/modules/privacy/user-data-lock";
import { ViewAccessFigures } from "../../src/modules/view-access/view-access-figures";
import { ViewAccessService } from "../../src/modules/view-access/view-access.service";
import { ViewedAccessService } from "../../src/modules/view-access/viewed-access.service";
import { NameCipherError } from "../../src/security/name-cipher";
import { resolveDbTestMode } from "../../src/testing/dbTestMode";
import { must } from "../../src/testing/must";
import { seedTermsAcceptance } from "../../src/testing/seedTermsAcceptance";
import { parseBody } from "../support/parse-body";
import { ROUTE_MATRIX } from "./matrix";
import { bootAuthzHarness, MISSING_ID, shareWithAi, truncateAll, USER_A, USER_B } from "./support";
import type { AuthzHarness, HttpMethod } from "./support";

// Migrations run on boot; see support.ts.
vi.mock("../../src/config/typeorm.options", async (importOriginal) =>
  (await import("./support.js")).withMigrations(await importOriginal()),
);

/**
 * View-only access, real AppModule on real Postgres with names encrypted (docs/legal/
 * dpia-view-only-access.md, section 3): A gives, B is the person A chose, C is anybody else. Every
 * answer the viewer's side gives is checked for A's id and address.
 */
const dbMode = resolveDbTestMode(process.env);
const USER_C = "user_C";
const EMAIL_A = "ada@example.co.uk";
const EMAIL_B = "priya@example.co.uk";
const EMAIL_C = "carl@example.co.uk";

const ROUTES = {
  list: ["get", "/view-access"],
  give: ["post", "/view-access"],
  preview: ["post", "/view-access/preview"],
  update: ["patch", "/view-access/:id"],
  stop: ["post", "/view-access/:id/stop"],
  viewed: ["get", "/viewed-access"],
  open: ["post", "/viewed-access/open"],
  look: ["get", "/viewed-access/:id"],
  leave: ["post", "/viewed-access/:id/leave"],
} as const satisfies Record<string, readonly [HttpMethod, string]>;
type RouteName = keyof typeof ROUTES;
const isRouteName = (name: string): name is RouteName => name in ROUTES;
const VIEWER_ROUTES: ReadonlySet<RouteName> = new Set(["viewed", "open", "look", "leave"]);

const EVERYTHING = {
  parts: ["pay", "accounts", "budget"],
  taxYears: ["2025/26", "2024/25"],
} satisfies Pick<GiveViewAccessRequest, "parts" | "taxYears">;
const BY_DEFAULT: GiveViewAccessRequest = {
  email: EMAIL_B,
  kind: "accountant",
  months: 3,
  ...EVERYTHING,
};

const at = (iso: string) => new Date(iso);

/** WorkOS, with an outage that only the address check meets. */
class IdentityWithOutage extends InMemoryIdentityAdapter {
  outage: Error | null = null;
  asked = 0;
  override async getVerifiedEmail(userId: string): Promise<string | null> {
    this.asked += 1;
    if (this.outage) {
      throw this.outage;
    }
    return super.getVerifiedEmail(userId);
  }
}

describe.skipIf(dbMode === "skip")("authz: view-only access (real Postgres)", () => {
  let h: AuthzHarness;
  let c = "";
  const identity = new IdentityWithOutage();
  const exercised = new Set<string>();

  const run = async (
    route: RouteName,
    token?: string,
    options: { id?: string; body?: object } = {},
  ) => {
    const [method, path] = ROUTES[route];
    exercised.add(`${method.toUpperCase()} ${path}`);
    const res = await h.call(
      method,
      path.replace(":id", options.id ?? MISSING_ID),
      token,
      options.body,
    );
    expect(res.text).not.toMatch(/user_[ABC]/);
    if (VIEWER_ROUTES.has(route)) {
      expect(res.text).not.toContain(EMAIL_A);
    }
    return res;
  };
  const refused = async (res: ReturnType<typeof run>, status: number, code: string) => {
    const { status: got, body } = await res;
    expect({ status: got, code: body.code }).toEqual({ status, code });
  };

  const setFeature = async (state: "off" | "on") => {
    await h.dataSource.query(
      `INSERT INTO "feature_states" ("key", "state") VALUES ('viewAccess', $1)
       ON CONFLICT ("key") DO UPDATE SET "state" = EXCLUDED."state"`,
      [state],
    );
    h.app.get(FeatureStatesService).forget();
  };

  const give = async (body: Partial<GiveViewAccessRequest> = {}, token = h.tokens.a) => {
    const res = await run("give", token, { body: { ...BY_DEFAULT, ...body } });
    expect(res.status, res.text).toBe(201);
    return parseBody(GiveViewAccessResponse, res.body);
  };
  const open = async (link: string, token = h.tokens.b) => {
    const res = await run("open", token, { body: { token: link } });
    expect(res.status, res.text).toBe(200);
    return parseBody(OpenViewAccessResponse, res.body).id;
  };
  /** Access given by A and opened by B. */
  const shared = async (body: Partial<GiveViewAccessRequest> = {}) =>
    open((await give(body)).token);
  const look = async (id: string, token = h.tokens.b) => {
    const res = await run("look", token, { id });
    expect(res.status, res.text).toBe(200);
    return { text: res.text, ...parseBody(ViewedAccessResponse, res.body) };
  };
  const given = async (token = h.tokens.a) =>
    parseBody(ViewAccessListResponse, (await run("list", token)).body);
  const rows = () => h.dataSource.getRepository(ViewAccess).find({ order: { createdAt: "ASC" } });
  const rowOf = async (id: string) =>
    must(await h.dataSource.getRepository(ViewAccess).findOneBy({ id }), "the access");
  const trail = async (userId: string) =>
    (
      await h.dataSource
        .getRepository(AuditEvent)
        .find({ where: { userId }, order: { createdAt: "ASC" } })
    ).flatMap(({ action, targetId, metadata }) =>
      action.startsWith("view_access.") ? [{ action, targetId, metadata }] : [],
    );

  // `tokens.stale` is B, signed in an hour ago, so here B gives and C views.
  const givenByB = async () => {
    const tax = h.dataSource.getRepository(TaxRecord);
    await tax.update({ name: "Walrus Ltd" }, { userId: USER_B });
    const { access } = await give(
      { email: EMAIL_C, parts: ["pay", "budget"], taxYears: ["2024/25"] },
      h.tokens.b,
    );
    return access.id;
  };

  const openAs = (token: string, link: string) => run("open", token, { body: { token: link } });

  const giving = () => h.app.get(ViewAccessService);
  const viewing = () => h.app.get(ViewedAccessService);
  const setUp = async (now: Date, months: 1 | 3 | 12) => {
    const { token } = await giving().give(USER_A, { ...BY_DEFAULT, months }, now);
    return (await viewing().open(USER_B, token, now)).id;
  };

  const erase = (token: string) =>
    h.call("delete", "/user-profile", token, { confirmation: "DELETE" });
  const reset = (token: string) =>
    h.call("post", "/user-profile/reset-financial-data", token, { confirmation: "RESET" });

  /**
   * A's saved rows. Worked by hand:
   * - owns 1,200.50 + 10,000 = 11,200.50, owes 800, so net worth is 10,400.50
   * - budget: 2,500 in, 900 + 300.25 = 1,200.25 out, so 1,299.75 is left over
   * - 2025/26 records: 4,000 of income and 450 of costs. 2024/25: 7,777 of income
   */
  const seedGiver = async () => {
    const profiles = h.dataSource.getRepository(UserProfile);
    await profiles.save(
      profiles.create({
        userId: USER_A,
        firstName: " Ada ",
        lastName: "Lovelace",
        annualSalary: 50_000,
      }),
    );
    const accounts = h.dataSource.getRepository(Account);
    for (const [name, type, balance] of [
      ["Zebra current", "Current", 1200.5],
      ["Zebra saver", "Saving", 10_000],
      ["Zebra card", "Credit Card", -800],
    ] as const) {
      await accounts.save(accounts.create({ userId: USER_A, name, type, balance }));
    }
    const budget = h.dataSource.getRepository(BudgetEntry);
    for (const [name, category, amount, isIncome] of [
      ["Yellow wages", "salary", 2500, true],
      ["Yellow rent", "housing", 900, false],
      ["Yellow food", "food", 300.25, false],
    ] as const) {
      await budget.save(
        budget.create({
          userId: USER_A,
          name,
          category,
          amount,
          isIncome,
          notes: "SECRET budget note",
        }),
      );
    }
    const tax = h.dataSource.getRepository(TaxRecord);
    for (const [name, type, category, amount, date] of [
      ["Xylophone Ltd", "income", "self_employed_income", 4000, "2025-06-01"],
      ["Xylophone polish", "expense", "office_costs", 450, "2025-07-01"],
      ["Walrus Ltd", "income", "self_employed_income", 7777, "2024-06-01"],
    ] as const) {
      await tax.save(
        tax.create({
          userId: USER_A,
          source: "self-employed",
          frequency: "one-off",
          name,
          type,
          category,
          amount,
          date,
          notes: "SECRET tax note",
          receiptFilename: "SECRET-receipt.pdf",
          receiptMimeType: "application/pdf",
        }),
      );
    }
  };

  beforeAll(async () => {
    h = await bootAuthzHarness({
      env: { NAME_ENCRYPTION_MODE: "write", NAME_ENCRYPTION_KEY: "v".repeat(40) },
      overrides: (builder) => builder.overrideProvider(USER_IDENTITY_ADAPTER).useValue(identity),
    });
    c = await h.signIn(USER_C);
  }, 60_000);

  afterAll(async () => {
    const mine = Object.entries(ROUTE_MATRIX)
      .filter(([, row]) => row.spec === "view-access")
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
    await setFeature("on");
    identity.outage = null;
    identity.asked = 0;
    identity.unverified.clear();
    identity.emails = new Map([
      [USER_A, EMAIL_A],
      [USER_B, EMAIL_B],
      [USER_C, EMAIL_C],
    ]);
    await seedGiver();
  });

  describe("who can reach it", () => {
    it("needs a signed-in session on every route: an AI connection token is refused", async () => {
      await shareWithAi(h.dataSource, [USER_B]);
      const minted = await h.call("post", "/mcp-tokens", h.tokens.b, {
        name: "agent",
        expiryDays: 30,
      });
      expect(minted.status).toBe(201);
      const aiToken = parseBody(CreateMcpTokenResponse, minted.body).rawToken;
      const id = await shared();
      for (const route of Object.keys(ROUTES).filter(isRouteName)) {
        for (const token of [undefined, h.tokens.expired, h.tokens.dev, aiToken]) {
          expect((await run(route, token, { id })).status, route).toBe(401);
        }
      }
      // And no AI tool offers it under another name.
      expect(FLUMP_TOOLS.filter(({ name }) => /view_access|viewed|client/i.test(name))).toEqual([]);
    });

    it("switched off: nobody gives, tries out, changes, opens or looks, but both can see and end it", async () => {
      const id = await shared();
      const waiting = await give();
      await setFeature("off");
      const body = { ...EVERYTHING };
      await refused(run("give", h.tokens.a, { body: BY_DEFAULT }), 404, "feature_disabled");
      await refused(run("preview", h.tokens.a, { body }), 404, "feature_disabled");
      await refused(run("update", h.tokens.a, { id, body }), 404, "feature_disabled");
      await refused(
        run("open", h.tokens.b, { body: { token: waiting.token } }),
        404,
        "feature_disabled",
      );
      await refused(run("look", h.tokens.b, { id }), 404, "feature_disabled");
      expect((await given()).items).toHaveLength(2);
      expect((await run("viewed", h.tokens.b)).body.items).toHaveLength(1);
      expect((await run("stop", h.tokens.a, { id: waiting.access.id, body: {} })).status).toBe(200);
      expect((await run("leave", h.tokens.b, { id, body: {} })).status).toBe(200);
      expect((await rowOf(id)).endedOn).not.toBeNull();
    });

    it("a stranger can do nothing with an id they know, and is told the same as for no id", async () => {
      const id = await shared();
      const before = await rowOf(id);
      const answers = async (token: string, at: string) => {
        const seen: Array<{ route: RouteName; status: number; body: object }> = [];
        for (const [route, body] of [
          ["look", undefined],
          ["update", { add: EVERYTHING }],
          ["stop", {}],
          ["leave", {}],
        ] as const) {
          const res = await run(route, token, { id: at, body });
          const { requestId: _requestId, ...rest } = res.body;
          seen.push({ route, status: res.status, body: rest });
        }
        return seen;
      };
      // C, a stranger to both.
      const stranger = await answers(c, id);
      expect(stranger).toEqual(await answers(c, MISSING_ID));
      expect(stranger.map(({ status }) => status)).toEqual([404, 404, 200, 200]);
      // The giver is not a viewer, and the viewer is not the giver.
      expect((await run("look", h.tokens.a, { id })).status).toBe(404);
      await run("leave", h.tokens.a, { id, body: {} });
      expect((await run("update", h.tokens.b, { id, body: { add: EVERYTHING } })).status).toBe(404);
      await run("stop", h.tokens.b, { id, body: {} });
      expect(await rowOf(id)).toEqual(before);
      expect((await given(c)).items).toEqual([]);
      expect((await run("viewed", c)).body).toEqual({ items: [] });
    });
  });

  describe("giving", () => {
    it("keeps the address encrypted and the link only as a code, and shows the link once", async () => {
      const { access, token } = await give({ email: "  PRIYA@Example.co.uk " });
      expect(access).toEqual({
        id: expect.any(String),
        email: EMAIL_B,
        kind: "accountant",
        ...EVERYTHING,
        status: "waiting",
        givenAt: expect.any(String),
        endsOn: expect.any(String),
        linkExpiresAt: expect.any(String),
        firstLookedOn: null,
        lastLookedOn: null,
        endedOn: null,
      });
      // 7 days: 7 * 86,400,000 = 604,800,000 ms.
      expect(Date.parse(must(access.linkExpiresAt, "an expiry")) - Date.parse(access.givenAt)).toBe(
        604_800_000,
      );
      const [stored] = await h.dataSource.query(`SELECT * FROM "view_accesses"`);
      expect(stored.token_hash).toBe(hashInviteToken(token));
      expect(stored.email).toMatch(/^v1:/);
      expect(JSON.stringify(stored)).not.toContain(token);
      expect(await given()).toEqual({ items: [access], taxYears: ["2025/26", "2024/25"] });
    });

    it("needs a recent sign-in, and only tax years the giver has records in", async () => {
      await refused(
        run("give", h.tokens.stale, { body: BY_DEFAULT }),
        403,
        "recent_login_required",
      );
      const ofB = { ...BY_DEFAULT, email: EMAIL_C };
      await refused(run("give", h.tokens.b, { body: ofB }), 400, "tax_year_without_records");
      await refused(
        run("give", h.tokens.a, { body: { ...BY_DEFAULT, taxYears: ["2023/24"] } }),
        400,
        "tax_year_without_records",
      );
      expect(await rows()).toEqual([]);
    });

    it("five at most, waiting and open together, also when two take the last place at once", async () => {
      await shared();
      for (let i = 0; i < 3; i += 1) {
        await give({ email: `person${i}@example.co.uk` });
      }
      const last = await Promise.all([
        run("give", h.tokens.a, { body: BY_DEFAULT }),
        run("give", h.tokens.a, { body: BY_DEFAULT }),
      ]);
      expect(last.map((r) => r.status).sort((x, y) => x - y)).toEqual([201, 409]);
      await refused(run("give", h.tokens.a, { body: BY_DEFAULT }), 409, "too_many_open");
      // Stopping one makes room, and a link that ran out does not count.
      const { items } = await given();
      await run("stop", h.tokens.a, { id: must(items[0], "the newest").id, body: {} });
      await give();
      await h.dataSource.query(
        `UPDATE "view_accesses" SET "link_expires_at" = now() WHERE "link_expires_at" IS NOT NULL`,
      );
      await give();
      // The four links that ran out are not listed: the open one and the new one are.
      expect((await given()).items.map((i) => i.status)).toEqual(["waiting", "open"]);
    });
  });

  describe("changing", () => {
    it("showing less never needs a recent sign-in; showing more or a new end does", async () => {
      const id = await givenByB();
      // B again, signed in an hour ago.
      const change = (body: UpdateViewAccessRequest) => run("update", h.tokens.stale, { id, body });
      for (const body of [
        { add: { parts: ["accounts"], taxYears: [] } },
        { add: { parts: [], taxYears: ["2025/26"] } },
        { remove: { parts: ["budget"], taxYears: [] }, months: 1 },
      ] satisfies Array<UpdateViewAccessRequest>) {
        await refused(change(body), 403, "recent_login_required");
      }
      expect((await rowOf(id)).parts).toEqual(["pay", "budget"]);
      const less = await change({ remove: { parts: ["budget"], taxYears: ["2024/25"] } });
      expect(less.status).toBe(200);
      expect(parseBody(ViewAccessDto, less.body)).toMatchObject({ parts: ["pay"], taxYears: [] });
      await refused(change({ remove: { parts: ["pay"], taxYears: [] } }), 409, "nothing_left");
      // Signed in just now: more is fine, but not a tax year with no records.
      const more = { add: { parts: ["accounts"], taxYears: ["2024/25"] } };
      expect((await run("update", h.tokens.b, { id, body: more })).status).toBe(200);
      const noRecords = { add: { parts: [], taxYears: ["2025/26"] } };
      await refused(
        run("update", h.tokens.b, { id, body: noRecords }),
        400,
        "tax_year_without_records",
      );
      expect(await trail(USER_B)).toEqual([
        { action: "view_access.given", targetId: id, metadata: {} },
        { action: "view_access.changed", targetId: id, metadata: {} },
        { action: "view_access.changed", targetId: id, metadata: {} },
      ]);
    });

    it("an old page that takes one thing away does not put back another", async () => {
      const { access } = await give();
      const change = (remove: UpdateViewAccessRequest["remove"]) =>
        run("update", h.tokens.a, { id: access.id, body: { remove } });
      // Two pages, both opened while everything was shared, one after the other and then at once.
      await change({ parts: ["accounts"], taxYears: [] });
      await change({ parts: [], taxYears: ["2024/25"] });
      expect(await rowOf(access.id)).toMatchObject({
        parts: ["pay", "budget"],
        taxYears: ["2025/26"],
      });
      await Promise.all([
        change({ parts: ["pay"], taxYears: [] }),
        change({ parts: [], taxYears: ["2025/26"] }),
      ]);
      expect(await rowOf(access.id)).toMatchObject({ parts: ["budget"], taxYears: [] });
    });

    it("what was taken away is gone from the very next look", async () => {
      const id = await shared();
      expect((await look(id)).figures.accounts).not.toBeNull();
      const remove = { parts: ["pay", "accounts"], taxYears: EVERYTHING.taxYears };
      await run("update", h.tokens.a, { id, body: { remove } });
      const after = await look(id);
      expect(after.figures.accounts).toBeNull();
      expect(after.text).not.toMatch(/Zebra|Xylophone|Walrus/);
    });

    it("access that has ended cannot be changed back", async () => {
      const id = await shared();
      await run("stop", h.tokens.a, { id, body: {} });
      const body = { add: EVERYTHING, months: 12 };
      expect((await run("update", h.tokens.a, { id, body })).status).toBe(404);
      expect((await run("look", h.tokens.b, { id })).status).toBe(404);
    });
  });

  describe("opening", () => {
    it("only the confirmed address the giver typed opens it, and a wrong one does not use it up", async () => {
      const { access, token } = await give();
      const wrong = await openAs(c, token);
      expect({ status: wrong.status, code: wrong.body.code }).toEqual({
        status: 403,
        code: "wrong_email",
      });
      expect(wrong.text).not.toContain(EMAIL_B);
      identity.unverified.add(USER_B);
      await refused(openAs(h.tokens.b, token), 403, "wrong_email");
      identity.unverified.clear();
      identity.emails.delete(USER_B);
      await refused(openAs(h.tokens.b, token), 403, "wrong_email");
      identity.emails.set(USER_B, "Priya@Example.co.uk");
      expect(await open(token)).toBe(access.id);
    });

    it("a look-alike letter in the confirmed address is a different address", async () => {
      // The Kelvin sign, which lower-cases to a plain "k".
      identity.emails.set(USER_B, "mar\u212A@example.co.uk");
      const { token } = await give({ email: "mark@example.co.uk" });
      await refused(openAs(h.tokens.b, token), 403, "wrong_email");
      identity.emails.set(USER_B, "MARK@example.co.uk");
      await open(token);
    });

    it("an identity service that cannot answer is a 503, and the link still works", async () => {
      const { token } = await give();
      identity.outage = new Error("WorkOS is down");
      await refused(openAs(h.tokens.b, token), 503, "service_unavailable");
      expect((await rows())[0]?.viewerUserId).toBeNull();
      identity.outage = null;
      await open(token);
    });

    it("a made-up, stopped, run-out, used or own link gets one answer, without asking who they are", async () => {
      const bodies: Array<{ status: number }> = [];
      const answer = async (token: string, link: string) => {
        await h.resetRateLimits();
        const res = await openAs(token, link);
        const { requestId: _requestId, ...rest } = res.body;
        bodies.push({ status: res.status, ...rest });
      };
      await answer(h.tokens.b, randomBytes(32).toString("base64url"));
      const stopped = await give();
      await run("stop", h.tokens.a, { id: stopped.access.id, body: {} });
      await answer(h.tokens.b, stopped.token);
      const ranOut = await give();
      await h.dataSource.query(`UPDATE "view_accesses" SET "link_expires_at" = now()`);
      await answer(h.tokens.b, ranOut.token);
      // A's own link, typed for A's own address.
      await answer(h.tokens.a, (await give({ email: EMAIL_A })).token);
      expect(identity.asked).toBe(0);
      const used = await give();
      const id = await open(used.token);
      identity.emails.set(USER_C, EMAIL_B);
      await answer(c, used.token);
      await run("leave", h.tokens.b, { id, body: {} });
      await answer(h.tokens.b, used.token);
      expect(bodies).toHaveLength(6);
      expect(new Set(bodies.map((b) => JSON.stringify(b))).size).toBe(1);
      expect(bodies[0]).toMatchObject({ status: 410, code: "invite_unusable" });
      expect((await openAs(h.tokens.b, "short")).status).toBe(400);
    });

    it("the same person opening it again gets the same access; two people at once, only one does", async () => {
      const first = await give();
      const id = await open(first.token);
      expect(await open(first.token)).toBe(id);
      expect(await trail(USER_B)).toEqual([
        { action: "view_access.opened", targetId: null, metadata: {} },
      ]);
      // Two accounts that both hold the address.
      identity.emails.set(USER_C, EMAIL_B);
      const second = await give();
      const race = await Promise.all([openAs(h.tokens.b, second.token), openAs(c, second.token)]);
      expect(race.map((r) => r.status).sort((x, y) => x - y)).toEqual([200, 410]);
    });

    it("five tries an hour, then no more", async () => {
      const link = randomBytes(32).toString("base64url");
      for (let i = 0; i < 5; i += 1) {
        await refused(openAs(h.tokens.b, link), 410, "invite_unusable");
      }
      expect((await openAs(h.tokens.b, link)).status).toBe(429);
      // Counted by address too: another account at the same one is held back as well.
      expect((await openAs(c, link)).status).toBe(429);
    });
  });

  describe("looking", () => {
    it("sends the giver's own figures, with no note, receipt or id", async () => {
      const id = await shared();
      const { access, currency, figures, text } = await look(id);
      expect(access).toEqual({ id, name: "Ada", endsOn: (await rowOf(id)).endsOn });
      expect(currency).toBe("GBP");
      expect(figures.accounts).toMatchObject({ netWorth: 10_400.5 });
      expect(figures.accounts?.own.rows.map((r) => [r.name, r.amount])).toEqual([
        ["Zebra current", 1200.5],
        ["Zebra saver", 10_000],
      ]);
      expect(figures.budget?.month).toEqual({ kind: "leftOver", figure: 1299.75, leavesOut: null });
      expect(figures.pay?.salary).toBe(50_000);
      expect(
        figures.taxYears.map((y) => [y.taxYear, y.records.map((r) => [r.name, r.amount])]),
      ).toEqual([
        [
          "2025/26",
          [
            ["Xylophone polish", 450],
            ["Xylophone Ltd", 4000],
          ],
        ],
        ["2024/25", [["Walrus Ltd", 7777]]],
      ]);
      expect(text).not.toMatch(/SECRET|Lovelace/);
      for (const { id: rowId } of await h.dataSource.getRepository(Account).find()) {
        expect(text).not.toContain(rowId);
      }
    });

    it.each([
      ["pay", { parts: ["accounts", "budget"], taxYears: ["2025/26"] }, /50000|"salary":[^n]/],
      ["accounts", { parts: ["pay", "budget"], taxYears: ["2025/26"] }, /Zebra|10400\.5/],
      ["budget", { parts: ["pay", "accounts"], taxYears: ["2025/26"] }, /Yellow|1299\.75/],
      [
        "a tax year",
        { parts: ["pay", "accounts", "budget"], taxYears: ["2025/26"] },
        /Walrus|7777|2024\/25/,
      ],
      [
        "every tax year",
        { parts: ["pay", "accounts", "budget"], taxYears: [] },
        /Walrus|Xylophone/,
      ],
    ] as const)("%s, when not ticked, is nowhere in the answer", async (_name, choice, absent) => {
      const body = { parts: [...choice.parts], taxYears: [...choice.taxYears] };
      const id = await shared(body);
      const { text, figures } = await look(id);
      expect(text).not.toMatch(absent);
      // The preview is the same, field for field.
      const preview = await run("preview", h.tokens.a, { body });
      expect(preview.status).toBe(200);
      expect(parseBody(ViewAccessFiguresDto, preview.body)).toEqual(figures);
      // A tax estimate would say something about pay, so without pay there is none.
      expect(
        figures.taxYears.every((y) => (y.estimate !== null) === body.parts.includes("pay")),
      ).toBe(true);
    });

    it("counts every account, however many pages they fill", async () => {
      const extra = PAGE_LIMITS.accounts.max + 1;
      await h.dataSource.getRepository(Account).insert(
        Array.from({ length: extra }, (_v, i) => ({
          userId: USER_A,
          name: `Jar ${i}`,
          type: "Saving",
          balance: 1,
        })),
      );
      const { figures } = await look(await shared());
      // 501 jars of £1 on top of 10,400.50.
      expect(extra).toBe(501);
      expect(figures.accounts?.netWorth).toBe(10_901.5);
    });

    it("reads nothing about the giver but their profile, accounts, budget and tax records", async () => {
      const id = await shared();
      const read = new Set<string>();
      const spy = vi.spyOn(h.dataSource.logger, "logQuery").mockImplementation((sql) => {
        for (const [, table] of sql.matchAll(/(?:FROM|JOIN|UPDATE|INTO) "(\w+)"/g)) {
          read.add(String(table));
        }
      });
      await h.app.get(ViewedAccessService).look(USER_B, id);
      spy.mockRestore();
      expect([...read].sort()).toEqual([
        "account_details",
        "accounts",
        "budget_entries",
        "tax_records",
        "user_profiles",
        "view_accesses",
      ]);
    });

    it("works for a giver outside the UK, in their currency, with no UK tax worked out", async () => {
      await h.dataSource
        .getRepository(UserProfile)
        .update({ userId: USER_A }, { country: "IE", currency: "EUR" });
      await h.dataSource.query(`UPDATE "accounts" SET "currency" = 'EUR'`);
      const { currency, figures } = await look(await shared());
      expect(currency).toBe("EUR");
      expect(figures.accounts?.netWorth).toBe(10_400.5);
      expect(figures.pay).toMatchObject({ salary: 50_000, deductions: null });
      expect(figures.taxYears.map((y) => y.estimate)).toEqual([null, null]);
    });

    it("works for a giver who has saved nothing", async () => {
      const { token } = await give(
        { email: EMAIL_C, parts: ["accounts"], taxYears: [] },
        h.tokens.b,
      );
      const { access, figures } = await look(await open(token, c), c);
      expect(access.name).toBeNull();
      expect(figures.accounts?.own.rows).toEqual([]);
    });
  });

  describe("days", () => {
    it("ends when its last day ends in the UK, summer time included", async () => {
      // 23:30 UTC on 30 June is 00:30 on 1 July in the UK, so a month later is 1 August.
      const id = await setUp(at("2027-06-30T23:30:00Z"), 1);
      expect((await rowOf(id)).endsOn).toBe("2027-08-01");
      // 22:59:59 UTC is one second before midnight in the UK, and 23:00 UTC is midnight.
      const last = await viewing().look(USER_B, id, at("2027-08-01T22:59:59Z"));
      expect(last.access.endsOn).toBe("2027-08-01");
      const after = at("2027-08-01T23:00:00Z");
      await expect(viewing().look(USER_B, id, after)).rejects.toMatchObject({ status: 404 });
      expect(await viewing().list(USER_B, after)).toEqual({ items: [] });
      const { items } = await giving().list(USER_A, after);
      expect(items[0]).toMatchObject({ status: "ended", endedOn: "2027-08-01" });
      // Its last day was the last day it could be used, so a stop the day after changes nothing.
      await giving().stop(USER_A, id, after);
      expect((await rowOf(id)).endedOn).toBeNull();
    });

    it("records the first and last day looked, never the time, and moves nothing else", async () => {
      const id = await setUp(at("2026-12-30T10:00:00Z"), 3);
      const opened = await rowOf(id);
      expect(opened.updatedAt).toEqual(at("2026-12-30T10:00:00Z"));
      for (const when of ["2027-01-02T09:00:00Z", "2027-01-02T18:00:00Z", "2027-01-05T08:00:00Z"]) {
        await viewing().look(USER_B, id, at(when));
      }
      expect(await rowOf(id)).toEqual(
        Object.assign(opened, { firstLookedOn: "2027-01-02", lastLookedOn: "2027-01-05" }),
      );
      const { items } = await giving().list(USER_A, at("2027-01-05T09:00:00Z"));
      expect(items[0]).toMatchObject({ firstLookedOn: "2027-01-02", lastLookedOn: "2027-01-05" });
    });

    it("a new end counts from the day it is chosen, and the giver's own preview leaves no day", async () => {
      const id = await setUp(at("2026-12-30T10:00:00Z"), 3);
      const user = { id: USER_A, authTime: Math.floor(Date.now() / 1000) };
      const change = { ...EVERYTHING, months: 1 } as const;
      // 31 January plus a month is the last day of February.
      const after = await giving().update(user, id, change, at("2027-01-31T12:00:00Z"));
      expect(after.endsOn).toBe("2027-02-28");
      await giving().preview(USER_A, EVERYTHING);
      expect((await rowOf(id)).firstLookedOn).toBeNull();
    });
  });

  describe("ending", () => {
    it("stopping an unopened link removes every trace but the giver's audit event", async () => {
      const { access } = await give();
      for (let i = 0; i < 2; i += 1) {
        const res = await run("stop", h.tokens.a, { id: access.id, body: {} });
        expect([res.status, res.body]).toEqual([200, { success: true }]);
      }
      expect(await rows()).toEqual([]);
      expect((await trail(USER_A)).map((e) => e.action)).toEqual([
        "view_access.given",
        "view_access.stopped",
      ]);
    });

    it("stopping open access works at once, without a recent sign-in, and keeps the record", async () => {
      const { token } = await give({ email: EMAIL_C, parts: ["pay"], taxYears: [] }, h.tokens.b);
      const id = await open(token, c);
      await look(id, c);
      expect((await run("stop", h.tokens.stale, { id, body: {} })).status).toBe(200);
      expect((await run("look", c, { id })).status).toBe(404);
      expect((await run("viewed", c)).body).toEqual({ items: [] });
      const [item] = (await given(h.tokens.b)).items;
      expect(item).toMatchObject({ status: "ended", email: EMAIL_C });
      expect(item?.endedOn).toBe(item?.lastLookedOn);
      // The viewer is not told: their own trail has only what they did.
      expect((await trail(USER_C)).map((e) => e.action)).toEqual(["view_access.opened"]);
    });

    it("a stop that lands while the figures are being read wins: nothing is sent", async () => {
      const id = await shared();
      const figures = h.app.get(ViewAccessFigures);
      const read = figures.read.bind(figures);
      const spy = vi.spyOn(figures, "read").mockImplementationOnce(async (...args) => {
        const answer = await read(...args);
        await h.app.get(ViewAccessService).stop(USER_A, id);
        return answer;
      });
      const res = await run("look", h.tokens.b, { id });
      spy.mockRestore();
      expect(res.status).toBe(404);
      expect(res.text).not.toMatch(/Zebra|Yellow|Xylophone/);
      expect((await rowOf(id)).firstLookedOn).toBeNull();
    });

    it("a part taken away while the figures are being read is not sent", async () => {
      const id = await shared();
      const figures = h.app.get(ViewAccessFigures);
      const read = figures.read.bind(figures);
      const spy = vi.spyOn(figures, "read").mockImplementationOnce(async (...args) => {
        const answer = await read(...args);
        await giving().update({ id: USER_A, authTime: undefined }, id, {
          remove: { parts: ["pay", "accounts"], taxYears: EVERYTHING.taxYears },
        });
        return answer;
      });
      const { figures: sent, text } = await look(id);
      spy.mockRestore();
      expect(sent.budget).not.toBeNull();
      expect(text).not.toMatch(/Zebra|Xylophone|Walrus/);
    });

    it("a look that cannot be recorded is not given", async () => {
      const id = await shared();
      await h.dataSource.query(
        `ALTER TABLE "view_accesses" ADD CONSTRAINT "CHK_test_no_looks" CHECK ("last_looked_on" IS NULL)`,
      );
      try {
        const res = await run("look", h.tokens.b, { id });
        // The database refusing the write.
        expect(res.status).toBe(422);
        expect(res.text).not.toMatch(/Zebra|Yellow|Xylophone/);
      } finally {
        await h.dataSource.query(`ALTER TABLE "view_accesses" DROP CONSTRAINT "CHK_test_no_looks"`);
      }
    });

    it("the viewer can leave, once, and it is on their own trail only", async () => {
      const id = await shared();
      expect((await run("viewed", h.tokens.b)).body).toEqual(
        parseBody(ViewedAccessListResponse, {
          items: [{ id, name: "Ada", endsOn: (await rowOf(id)).endsOn }],
        }),
      );
      for (let i = 0; i < 2; i += 1) {
        const res = await run("leave", h.tokens.b, { id, body: {} });
        expect([res.status, res.body]).toEqual([200, { success: true }]);
      }
      expect((await run("look", h.tokens.b, { id })).status).toBe(404);
      expect(await trail(USER_B)).toEqual([
        { action: "view_access.opened", targetId: null, metadata: {} },
        { action: "view_access.left", targetId: null, metadata: {} },
      ]);
      expect((await trail(USER_A)).map((e) => e.action)).toEqual(["view_access.given"]);
    });
  });

  describe("deleting, resetting and exporting", () => {
    it("deleting the giver takes everything they gave, and only that", async () => {
      const id = await shared();
      await give({ email: EMAIL_C });
      const other = await give({ email: EMAIL_C, parts: ["pay"], taxYears: [] }, h.tokens.b);
      expect((await erase(h.tokens.a)).status).toBe(200);
      expect((await rows()).map((r) => r.id)).toEqual([other.access.id]);
      expect((await run("look", h.tokens.b, { id })).status).toBe(404);
    });

    it("deleting the viewer ends it and leaves the giver a record with no address or id", async () => {
      const id = await shared();
      await look(id);
      const before = await rowOf(id);
      expect((await erase(h.tokens.b)).status).toBe(200);
      const after = await rowOf(id);
      expect(after).toEqual(
        Object.assign(before, {
          email: null,
          viewerUserId: null,
          tokenHash: null,
          endedOn: before.lastLookedOn,
        }),
      );
      expect((await given()).items[0]).toMatchObject({ id, email: null, status: "ended" });
    });

    it.each([
      ["the viewer", () => h.tokens.b],
      ["the giver", () => h.tokens.a],
    ])(
      "an open racing the deletion of %s leaves nothing about a deleted person",
      async (who, token) => {
        const { access, token: link } = await give();
        const [opened, erased] = await Promise.all([
          run("open", h.tokens.b, { body: { token: link } }),
          erase(token()),
        ]);
        expect(erased.status).toBe(200);
        expect([200, 410, 503]).toContain(opened.status);
        const left = await rows();
        expect(left.filter((r) => r.viewerUserId !== null)).toEqual([]);
        if (who === "the giver") {
          expect(left).toEqual([]);
        } else {
          expect(left.map((r) => r.id)).toEqual([access.id]);
        }
      },
    );

    it.each([
      ["viewer", USER_B],
      ["giver", USER_A],
    ])(
      "an open that meets the %s's deletion half way waits for it, then is refused",
      async (_who, person) => {
        const { token: link } = await give();
        const lookup = h.app.get(AccountDeletionService).erasedLookup(person);
        const hash = "subjectHash" in lookup ? lookup.subjectHash : "";
        let opening: Promise<unknown> = Promise.resolve();
        await h.dataSource.transaction(async (m) => {
          // A deletion as far as its last step, with the row still there: only the lock and the
          // check of the deletion record stand between the link and a deleted person.
          await lockUserData(m, person);
          await m.query(
            `INSERT INTO "account_deletion_tombstones" ("subject_hash", "deleted_at", "expires_at")
             VALUES ($1, now(), now() + interval '1 day')`,
            [hash],
          );
          opening = expect(h.app.get(ViewedAccessService).open(USER_B, link)).rejects.toMatchObject(
            { status: 410 },
          );
          await vi.waitFor(async () => {
            const waiting = await h.dataSource.query(
              `SELECT 1 FROM pg_locks WHERE locktype = 'advisory' AND NOT granted
                 AND database = (SELECT oid FROM pg_database WHERE datname = current_database())`,
            );
            expect(waiting).toHaveLength(1);
          }, 4000);
        });
        await opening;
        expect((await rows()).map((r) => r.viewerUserId)).toEqual([null]);
      },
    );

    it("two people who gave each other access can delete their accounts at once", async () => {
      await shared();
      const back = await give({ email: EMAIL_A, parts: ["pay"], taxYears: [] }, h.tokens.b);
      await open(back.token, h.tokens.a);
      const both = await Promise.all([erase(h.tokens.a), erase(h.tokens.b)]);
      expect(both.map((r) => r.status)).toEqual([200, 200]);
      expect(await rows()).toEqual([]);
    });

    it("a viewer who asks us by email loses their address and their access, opened or not", async () => {
      const id = await shared();
      const { access: waiting } = await give();
      const other = await give({ email: EMAIL_C });
      const remove = () =>
        h.dataSource.transaction((m) => removeViewerAddress(m, " Priya@Example.co.uk "));
      expect(await remove()).toEqual({ linksDeleted: 1, accessCleared: 1 });
      expect((await run("look", h.tokens.b, { id })).status).toBe(404);
      const left = await rows();
      expect(left.map((r) => r.id)).toEqual([id, other.access.id]);
      expect(left.map((r) => r.id)).not.toContain(waiting.id);
      expect(left[0]).toMatchObject({ email: null, viewerUserId: null, tokenHash: null });
      expect(left[0]?.endedOn).not.toBeNull();
      expect(left[1]?.email).toBe(EMAIL_C);
      expect(await remove()).toEqual({ linksDeleted: 0, accessCleared: 0 });
    });

    it("removing an address stops, instead of finding none, when stored ones cannot be read", async () => {
      await shared();
      const mode = process.env.NAME_ENCRYPTION_MODE;
      vi.stubEnv("NAME_ENCRYPTION_MODE", "");
      try {
        await expect(
          h.dataSource.transaction((m) => removeViewerAddress(m, EMAIL_B)),
        ).rejects.toThrow(NameCipherError);
      } finally {
        vi.stubEnv("NAME_ENCRYPTION_MODE", mode);
      }
      expect((await rows()).map((r) => r.email)).toEqual([EMAIL_B]);
    });

    it("a reset of the giver's money ends open access and removes waiting links", async () => {
      const id = await shared();
      const { access } = await give({ email: EMAIL_C });
      const back = await give({ email: EMAIL_A, parts: ["pay"], taxYears: [] }, h.tokens.b);
      const viewed = await open(back.token, h.tokens.a);
      expect((await reset(h.tokens.a)).status).toBeLessThan(300);
      expect((await run("look", h.tokens.b, { id })).status).toBe(404);
      expect((await rowOf(id)).endedOn).not.toBeNull();
      expect((await rows()).map((r) => r.id)).not.toContain(access.id);
      // What A was given is B's to end.
      await look(viewed, h.tokens.a);
    });

    it("the export tells the giver whom they gave it to, and the viewer nothing of the giver", async () => {
      const id = await shared({ parts: ["pay", "accounts"], taxYears: ["2025/26"] });
      await h.dataSource.query(
        `UPDATE "view_accesses" SET "created_at" = '2026-12-26T10:00:00Z', "ends_on" = '2027-03-26',
           "first_looked_on" = '2026-12-27', "last_looked_on" = '2026-12-28' WHERE "id" = $1`,
        [id],
      );
      const VIEWER_NOTE =
        "View-only access: on 2026-12-26 you were given access to look at somebody's finances, as their accountant, until 2027-03-26 at the latest. First looked on 2026-12-27 and last on 2026-12-28.";
      const notesOf = async (token: string): Promise<Array<string>> => {
        const res = await h.call("get", "/user-profile/export", token).buffer(true);
        expect(res.status).toBe(200);
        const document: { notes: Array<string> } = JSON.parse(res.text);
        return document.notes.filter((n) => n.startsWith("View-only access"));
      };
      expect(await notesOf(h.tokens.a)).toEqual([
        "View-only access: on 2026-12-26 you gave access to priya@example.co.uk (accountant), to see: pay and pension, accounts and debts, Self Assessment records for 2025/26. The last day is 2027-03-26. First looked on 2026-12-27 and last on 2026-12-28.",
      ]);
      expect(await notesOf(h.tokens.b)).toEqual([VIEWER_NOTE]);
      // Stopped, or run out: the viewer reads the same words, and never that somebody stopped it.
      for (const ended of ["2027-01-05", null]) {
        await h.dataSource.query(
          `UPDATE "view_accesses" SET "ended_on" = $2, "ends_on" = '2027-03-26' WHERE "id" = $1`,
          [id, ended],
        );
        expect(await notesOf(h.tokens.b)).toEqual([VIEWER_NOTE]);
      }
    });
  });
});
