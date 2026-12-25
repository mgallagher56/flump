import "reflect-metadata";
import { createHash, randomBytes } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import {
  AccountExportDocument,
  CreateHouseholdInvitationResponse,
  CreateMcpTokenResponse,
  HOUSEHOLD_INVITATION_TTL_HOURS,
  HouseholdBudgetResponse,
  HouseholdResponse,
  HouseholdViewResponse,
} from "@flump/api-contract";
import { getUkCalendarDate } from "@flump/finance-engine";
import { Logger } from "@nestjs/common";
import request from "supertest";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";
import { Account } from "../../src/entities/account.entity";
import { BudgetEntry } from "../../src/entities/budget-entry.entity";
import { HouseholdSharedAccount } from "../../src/entities/household-shared-account.entity";
import { UserProfile } from "../../src/entities/user-profile.entity";
import { workOutKeptRetirement } from "../../src/modules/household/household-kept-retirement";
import { HouseholdService } from "../../src/modules/household/household.service";
import {
  CLIENT_IP_HEADER,
  CLIENT_IP_KEY_ENV,
  CLIENT_IP_SIG_HEADER,
  signClientIp,
} from "../../src/security/signed-client-ip";
import { resolveDbTestMode } from "../../src/testing/dbTestMode";
import { seedTermsAcceptance } from "../../src/testing/seedTermsAcceptance";
import {
  arrayField,
  numberField,
  objectField,
  parseBody,
  stringField,
} from "../support/parse-body";
import { ROUTE_MATRIX } from "./matrix";
import {
  bootAuthzHarness,
  expectProbeRejected,
  MISSING_ID,
  sansRequestId,
  shareWithAi,
  truncateAll,
  USER_A,
  USER_B,
} from "./support";
import type { AuthzHarness, HttpMethod } from "./support";

// Migrations run on boot; see support.ts.
vi.mock("../../src/config/typeorm.options", async (importOriginal) =>
  (await import("./support.js")).withMigrations(await importOriginal()),
);

/**
 * Households (E34 C3), real AppModule on real Postgres, booted as main.ts boots (the /v1 alias,
 * the security middleware). With the household switch off every household route, signed in or
 * not, answers exactly like a route that does not exist. With it on: the invitation link's life
 * (hashed, single use, 48 hours, bound to the account that accepts it, strictly rate limited), the
 * G1 to G10 requirements of docs/audit/plans/E34-shared-finances-research.md, and MCP unchanged.
 */
const dbMode = resolveDbTestMode(process.env);

interface RouteCase {
  key: string;
  method: HttpMethod;
  path: string;
  body?: object;
}

/** A token no link has: 32 random bytes, base64url, built at run time. */
const unknownToken = () => randomBytes(32).toString("base64url");

const ROUTES: Array<RouteCase> = [
  { key: "GET /household", method: "get", path: "/household" },
  { key: "POST /household/invitations", method: "post", path: "/household/invitations", body: {} },
  { key: "DELETE /household/invitations", method: "delete", path: "/household/invitations" },
  {
    key: "POST /household/invitations/preview",
    method: "post",
    path: "/household/invitations/preview",
    body: { token: unknownToken() },
  },
  {
    key: "POST /household/invitations/accept",
    method: "post",
    path: "/household/invitations/accept",
    body: { token: unknownToken() },
  },
  { key: "POST /household/leave", method: "post", path: "/household/leave", body: {} },
  {
    key: "POST /household/shared-accounts",
    method: "post",
    path: "/household/shared-accounts",
    body: { accountId: MISSING_ID, shared: true },
  },
  {
    key: "POST /household/shared-accounts/past-balances",
    method: "post",
    path: "/household/shared-accounts/past-balances",
    body: { accountId: MISSING_ID, includesPast: true },
  },
  { key: "GET /household/view", method: "get", path: "/household/view" },
  {
    key: "POST /household/retirement-sharing",
    method: "post",
    path: "/household/retirement-sharing",
    body: { shares: true },
  },
  {
    key: "POST /household/retirement-target",
    method: "post",
    path: "/household/retirement-target",
    body: { yearlyGbp: 40_000 },
  },
  { key: "GET /household/retirement", method: "get", path: "/household/retirement" },
  {
    key: "POST /household/income-comparison-sharing",
    method: "post",
    path: "/household/income-comparison-sharing",
    body: { shares: true },
  },
  {
    key: "GET /household/child-benefit-charge",
    method: "get",
    path: "/household/child-benefit-charge",
  },
  {
    key: "POST /household/shared-budget-lines",
    method: "post",
    path: "/household/shared-budget-lines",
    body: { line: MISSING_ID, shared: true },
  },
  { key: "GET /household/budget", method: "get", path: "/household/budget" },
  { key: "GET /household/check-in", method: "get", path: "/household/check-in" },
  {
    key: "POST /household/account-matches",
    method: "post",
    path: "/household/account-matches",
    body: { accountId: MISSING_ID, ref: null },
  },
];

/** Headers that differ per request (ids, timing) and so are not compared. */
const PER_REQUEST_HEADERS = new Set(["x-request-id", "date", "etag", "content-length"]);

const rpcText = (res: request.Response): string => {
  const raw = res.text.trim().startsWith("{")
    ? res.text
    : (res.text
        .split("\n")
        .find((l) => l.startsWith("data:"))
        ?.slice(5) ?? "{}");
  return raw;
};

/** A person's own household row on the security history: it names nobody and holds no detail. */
const entry = (action: string) => ({ action, actor_type: "user", target_id: null, metadata: {} });

const comparable = (res: request.Response, path: string) => ({
  status: res.status,
  body: sansRequestId(res.body),
  headers: Object.fromEntries(
    Object.entries(res.headers)
      .filter(([name]) => !PER_REQUEST_HEADERS.has(name))
      // The deprecation link names the requested path; compare it with the path taken out.
      .map(([name, value]) => [name, String(value).split(path).join("<path>")]),
  ),
});

/** The same request on a path no route has, with "household" renamed. */
const unknownTwin = (path: string) => path.replace("/household", "/zzhousehold");

const off = () => {
  delete process.env.HOUSEHOLD_ENABLED;
};

const on = () => {
  process.env.HOUSEHOLD_ENABLED = "true";
};

describe.skipIf(dbMode === "skip")("authz: households (real Postgres)", () => {
  let h: AuthzHarness;
  const exercised = new Set<string>();
  const ran = (key: string, kind: "authn" | "idor" = "idor") => exercised.add(`${key}:${kind}`);
  const savedSwitch = process.env.HOUSEHOLD_ENABLED;
  // A made-up test key, not a real secret: 40 characters, over the 32 the backend needs.
  const CLIENT_IP_KEY = "h".repeat(40);

  beforeAll(async () => {
    // A signing key, so a test can send a request from a chosen browser address.
    h = await bootAuthzHarness({ likeMain: true, env: { [CLIENT_IP_KEY_ENV]: CLIENT_IP_KEY } });
  }, 60_000);

  afterAll(async () => {
    const expected = Object.entries(ROUTE_MATRIX)
      .filter(([, row]) => row.status === "covered" && row.spec === "household")
      .flatMap(([key]) => [`${key}:authn`, `${key}:idor`])
      .sort();
    expect([...exercised].sort()).toEqual(expected);
    await h?.close();
  });

  beforeEach(async () => {
    await truncateAll(h.dataSource);
    await shareWithAi(h.dataSource, [USER_A, USER_B]);
    await h.resetRateLimits();
    on();
  });

  afterEach(() => {
    if (savedSwitch === undefined) {
      delete process.env.HOUSEHOLD_ENABLED;
    } else {
      process.env.HOUSEHOLD_ENABLED = savedSwitch;
    }
  });

  const tables = async () => {
    const [row] = await h.dataSource.query(
      `SELECT (SELECT count(*) FROM households)::int AS households,
              (SELECT count(*) FROM household_members)::int AS members,
              (SELECT count(*) FROM household_invitations)::int AS invitations`,
    );
    return row as { households: number; members: number; invitations: number };
  };

  const createLink = async (token: string) => {
    const res = await h.call("post", "/household/invitations", token, {});
    expect(res.status).toBe(201);
    return parseBody(CreateHouseholdInvitationResponse, res.body);
  };
  const accept = (token: string, link: string) =>
    h.call("post", "/household/invitations/accept", token, { token: link });
  const preview = (token: string, link: string) =>
    h.call("post", "/household/invitations/preview", token, { token: link });
  const getHousehold = async (token: string) => {
    const res = await h.call("get", "/household", token);
    expect(res.status).toBe(200);
    return res.body;
  };
  /** A and B in one household (A invited, B accepted). */
  const joinAandB = async () => {
    const link = await createLink(h.tokens.a);
    const res = await accept(h.tokens.b, link.token);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "joined" });
  };
  const addAccount = (userId: string, fields: Partial<Account>) =>
    h.dataSource.getRepository(Account).save(
      h.dataSource.getRepository(Account).create({
        userId,
        name: "Account",
        type: "Current",
        balance: 100,
        ...fields,
      }),
    );
  const accountsOf = (userId: string) =>
    h.dataSource.query(`SELECT * FROM accounts WHERE user_id = $1 ORDER BY id`, [userId]);
  /** A third person, signed in now, with a run-time id, who has agreed to the newest terms. */
  const thirdPerson = async () => {
    const id = `user_hh_${randomBytes(6).toString("hex")}`;
    await seedTermsAcceptance(h.dataSource, [id]);
    return { id, token: await h.signIn(id) };
  };

  const shares = (): Promise<Array<{ account_id: string; user_id: string }>> =>
    h.dataSource.query(
      `SELECT account_id, user_id FROM household_shared_accounts ORDER BY user_id, account_id`,
    );
  const shareAccount = (token: string, accountId: string, shared = true) =>
    h.call("post", "/household/shared-accounts", token, { accountId, shared });
  const setPast = (token: string, accountId: string, includesPast: boolean) =>
    h.call("post", "/household/shared-accounts/past-balances", token, { accountId, includesPast });
  /** The saved months the household view gives this person, and its net worth over them. */
  const sharedMonths = async (token: string) => {
    const body = parseBody(HouseholdViewResponse, (await view(token)).body);
    return {
      values: body.accounts.flatMap((a) => a.history.map((m) => m.value)),
      netWorth: body.netWorthHistory.map((m) => m.netWorth),
    };
  };
  /** Shares an account with all its saved months, for the figures worked out over them. */
  const shareWithPast = async (token: string, accountId: string) => {
    expect((await shareAccount(token, accountId)).status).toBe(200);
    expect((await setPast(token, accountId, true)).status).toBe(200);
  };
  /** Resolves once a query naming `text` waits for a lock another transaction holds. */
  const waitForBlockedQuery = async (text: string) => {
    for (let i = 0; i < 500; i++) {
      const [row] = await h.dataSource.query<Array<{ n: number }>>(
        `SELECT count(*)::int AS n FROM pg_stat_activity
         WHERE datname = current_database() AND pid <> pg_backend_pid()
           AND wait_event_type = 'Lock' AND position($1 in query) > 0`,
        [text],
      );
      if ((row?.n ?? 0) > 0) {
        return;
      }
      await new Promise((r) => {
        setTimeout(r, 10);
      });
    }
    throw new Error(`no query naming ${text} waited for a lock`);
  };
  const view = (token: string) => h.call("get", "/household/view", token);
  const addMonth = (accountId: string, userId: string, month: number, value: number) =>
    h.dataSource.query(
      `INSERT INTO account_details (account_id, user_id, year, month, value, as_of_date, source)
       VALUES ($1, $2, 2026, $3, $4, make_date(2026, $3, 15), 'manual')`,
      [accountId, userId, month, value],
    );

  /** A saved retirement plan with no pots: income is the State Pension alone. */
  const seedRetirement = async (userId: string, birthYear: number, statePensionGbp: number) => {
    const profiles = h.dataSource.getRepository(UserProfile);
    await profiles.save(profiles.create({ userId, birthYear }));
    await h.dataSource.query(
      `INSERT INTO retirement_plans
         (user_id, retirement_age, plan_to_age, state_pension_age, state_pension_annual_forecast_gbp)
       VALUES ($1, 67, 90, 67, $2)`,
      [userId, statePensionGbp],
    );
  };
  const shareRetirement = (token: string, shares: unknown) =>
    h.call("post", "/household/retirement-sharing", token, { shares });
  /** Moves every kept estimate's time 30 days back, so each is due again. */
  const ageKeptEstimates = () =>
    h.dataSource.query(
      `UPDATE household_members SET retirement_estimate_at = retirement_estimate_at - interval '30 days'`,
    );
  const setTarget = (token: string, yearlyGbp: unknown) =>
    h.call("post", "/household/retirement-target", token, { yearlyGbp });
  const retirement = (token: string) => h.call("get", "/household/retirement", token);
  const retirementState = async () => {
    const rows: Array<{ user_id: string; shares_retirement_estimate: boolean }> =
      await h.dataSource.query(
        `SELECT user_id, shares_retirement_estimate FROM household_members ORDER BY slot`,
      );
    return rows;
  };
  /** A saved salary, employed in England with no pension: adjusted net income is the salary. */
  const seedSalary = async (userId: string, annualSalary: number) => {
    const profiles = h.dataSource.getRepository(UserProfile);
    await profiles.save(
      profiles.create({
        userId,
        annualSalary,
        employmentType: "employed",
        taxRegion: "ENGLAND",
        pensionPercent: 0,
        isSalarySacrifice: false,
      }),
    );
  };
  const shareComparison = (token: string, shares: unknown) =>
    h.call("post", "/household/income-comparison-sharing", token, { shares });
  const childBenefitCharge = (token: string) =>
    h.call("get", "/household/child-benefit-charge", token);
  const addLine = (userId: string, fields: Partial<BudgetEntry>) =>
    h.dataSource.getRepository(BudgetEntry).save(
      h.dataSource.getRepository(BudgetEntry).create({
        userId,
        name: "Line",
        category: "bills",
        amount: 100,
        ...fields,
      }),
    );
  const shareLine = (token: string, line: string, shared = true) =>
    h.call("post", "/household/shared-budget-lines", token, { line, shared });
  const budget = (token: string) => h.call("get", "/household/budget", token);
  const sharedLines = (): Promise<Array<{ budget_entry_id: string; user_id: string }>> =>
    h.dataSource.query(
      `SELECT budget_entry_id, user_id FROM household_shared_budget_entries ORDER BY user_id`,
    );
  const checkIn = (token: string) => h.call("get", "/household/check-in", token);
  const match = (token: string, accountId: string, ref: string | null | undefined) =>
    h.call("post", "/household/account-matches", token, { accountId, ref });
  /** The references of the accounts the other member shares with `token`'s owner. */
  const refsFor = async (token: string) =>
    arrayField((await checkIn(token)).body, "accounts").map((a) => stringField(a, "ref"));
  const matchRows = (): Promise<Array<object>> =>
    h.dataSource.query(`SELECT account_id, user_id FROM household_account_matches`);
  /** Straight into the table, past the routes that refuse it. */
  const setCountry = (userId: string, country: "GB" | "IE") =>
    h.dataSource.query(
      `INSERT INTO user_profiles (user_id, country, currency) VALUES ($1, $2, $3)
       ON CONFLICT (user_id) DO UPDATE SET country = $2, currency = $3`,
      [userId, country, country === "IE" ? "EUR" : "GBP"],
    );
  const moveTo = (token: string, country: "GB" | "IE") =>
    h.call("patch", "/user-profile", token, { country });
  const setRates = (day: string, rates: Record<string, number>) =>
    h.dataSource.query(
      `INSERT INTO "exchange_rate_days" ("day", "rates", "fetched_at") VALUES ($1, $2, now())
       ON CONFLICT ("day") DO UPDATE SET "rates" = EXCLUDED."rates"`,
      [day, rates],
    );
  const poundsAndEuros = async () => {
    await setCountry(USER_A, "GB");
    await setCountry(USER_B, "IE");
    await joinAandB();
  };
  const currencyOf = async (userId: string) => {
    const rows: Array<{ currency: string }> = await h.dataSource.query(
      `SELECT currency FROM user_profiles WHERE user_id = $1`,
      [userId],
    );
    return rows[0]?.currency;
  };
  /** Each household's stored comparison answer: the higher member's slot and when. */
  const storedAnswer = async () => {
    const rows: Array<{ slot: number | null; at: Date | null }> = await h.dataSource.query(
      `SELECT income_comparison_higher_slot AS slot, income_comparison_worked_out_at AS at
       FROM households ORDER BY created_at`,
    );
    return rows;
  };
  const comparisonState = async () => {
    const rows: Array<{ user_id: string; shares_income_comparison: boolean }> =
      await h.dataSource.query(
        `SELECT user_id, shares_income_comparison FROM household_members ORDER BY slot`,
      );
    return rows;
  };
  const targets = async () => {
    const rows: Array<{ t: string | null }> = await h.dataSource.query(
      `SELECT retirement_target_yearly_gbp AS t FROM households ORDER BY id`,
    );
    return rows.map((r) => r.t);
  };

  describe("with the switch off, every route is an unknown route", () => {
    it.each(ROUTES.flatMap((r) => ["", "/v1"].map((prefix) => [r.key, prefix, r] as const)))(
      "%s (prefix '%s'): signed in and signed out, identical to an unknown route",
      async (_key, prefix, route) => {
        off();
        for (const token of [undefined, h.tokens.a, h.tokens.expired]) {
          const path = `${prefix}${route.path}`;
          const twin = `${prefix}${unknownTwin(route.path)}`;
          const real = await h.call(route.method, path, token, route.body);
          const unknown = await h.call(route.method, twin, token, route.body);
          expect(real.status).toBe(404);
          expect(real.body).toMatchObject({ code: "not_found", message: "Not found" });
          expect(comparable(real, route.path)).toEqual(
            comparable(unknown, unknownTwin(route.path)),
          );
        }
        expect(await tables()).toEqual({ households: 0, members: 0, invitations: 0 });
      },
    );

    it("a household made while on is invisible once the switch is off, and comes back on", async () => {
      await joinAandB();
      off();
      expect((await h.call("get", "/household", h.tokens.a)).status).toBe(404);
      expect((await view(h.tokens.b)).status).toBe(404);
      expect((await h.call("post", "/household/leave", h.tokens.b, {})).status).toBe(404);
      expect(await tables()).toEqual({ households: 1, members: 2, invitations: 0 });
      on();
      expect((await getHousehold(h.tokens.a)).household).not.toBeNull();
    });

    it("refuses in the service too: no invitation can be created or accepted", async () => {
      const service = h.app.get(HouseholdService);
      const link = await createLink(h.tokens.a);
      off();
      await expect(service.createInvitation(USER_B)).rejects.toMatchObject({ status: 404 });
      await expect(service.acceptInvitation(USER_B, link.token)).rejects.toMatchObject({
        status: 404,
      });
      await expect(service.previewInvitation(USER_B, link.token)).rejects.toMatchObject({
        status: 404,
      });
      await expect(service.get(USER_A)).rejects.toMatchObject({ status: 404 });
      await expect(service.leave(USER_A)).rejects.toMatchObject({ status: 404 });
      await expect(service.cancelInvitation(USER_A)).rejects.toMatchObject({ status: 404 });
      await expect(service.view(USER_A)).rejects.toMatchObject({ status: 404 });
      await expect(service.updateSharedAccount(USER_A, MISSING_ID, true)).rejects.toMatchObject({
        status: 404,
      });
      await expect(service.view(USER_A)).rejects.toMatchObject({ status: 404 });
      await expect(service.updateRetirementSharing(USER_A, true)).rejects.toMatchObject({
        status: 404,
      });
      await expect(service.updateRetirementTarget(USER_A, 40_000)).rejects.toMatchObject({
        status: 404,
      });
      await expect(service.retirement(USER_A)).rejects.toMatchObject({ status: 404 });
      await expect(service.updateIncomeComparisonSharing(USER_A, true)).rejects.toMatchObject({
        status: 404,
      });
      await expect(service.childBenefitCharge(USER_A)).rejects.toMatchObject({ status: 404 });
      expect(await tables()).toEqual({ households: 0, members: 0, invitations: 1 });
    });

    it("any value but true is off", async () => {
      for (const value of ["", "1", "yes", "TRUE ", "false", "on"]) {
        process.env.HOUSEHOLD_ENABLED = value;
        const res = await h.call("get", "/household", h.tokens.a);
        // "TRUE " trims to true: the switch reads trimmed, any case.
        expect(res.status, JSON.stringify(value)).toBe(value === "TRUE " ? 200 : 404);
      }
    });
  });

  describe("with the switch on", () => {
    it.each(ROUTES.map((r) => [r.key, r] as const))(
      "%s: no, expired and dev-bypass tokens get 401, nothing written",
      async (_key, route) => {
        for (const token of [undefined, h.tokens.expired, h.tokens.dev]) {
          const res = await h.call(route.method, route.path, token, route.body);
          expect(res.status, route.key).toBe(401);
        }
        expect(await tables()).toEqual({ households: 0, members: 0, invitations: 0 });
        ran(route.key, "authn");
      },
    );

    it("GET /household: nothing for someone never in one, exactly two keys (G4)", async () => {
      const body = await getHousehold(h.tokens.a);
      expect(body).toEqual({ household: null, invitation: null });
      ran("GET /household");
    });

    it("a link is stored only as its hash, shown once, and works for 48 hours", async () => {
      const logs = vi.spyOn(Logger.prototype, "log");
      const link = await createLink(h.tokens.a);
      expect(link.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
      const rows: Array<{ token_hash: string; inviter_user_id: string; ttl_hours: number }> =
        await h.dataSource.query(
          `SELECT token_hash, inviter_user_id,
                  EXTRACT(EPOCH FROM (expires_at - created_at)) / 3600 AS ttl_hours
           FROM household_invitations`,
        );
      expect(rows).toHaveLength(1);
      expect(rows[0]?.token_hash).toBe(createHash("sha256").update(link.token).digest("hex"));
      expect(rows[0]?.inviter_user_id).toBe(USER_A);
      expect(Number(rows[0]?.ttl_hours)).toBe(HOUSEHOLD_INVITATION_TTL_HOURS);
      // The raw token is nowhere in the database.
      const dump: Array<{ t: string }> = await h.dataSource.query(
        `SELECT row_to_json(i)::text AS t FROM household_invitations i`,
      );
      expect(dump.map((d) => d.t).join("")).not.toContain(link.token);
      // GET shows the open link's expiry, never the token.
      const state = await getHousehold(h.tokens.a);
      expect(state).toEqual({ household: null, invitation: { expiresAt: link.expiresAt } });
      expect(JSON.stringify(state)).not.toContain(link.token);
      // A preview and an accept with it: still nowhere in any log line.
      expect((await preview(h.tokens.b, link.token)).status).toBe(200);
      expect((await accept(h.tokens.b, link.token)).status).toBe(200);
      const warns = vi.mocked(Logger.prototype.warn).mock.calls;
      const lines = [...logs.mock.calls, ...warns].map((c) => JSON.stringify(c)).join("\n");
      expect(lines).not.toContain(link.token);
      expect(lines).not.toContain(rows[0]?.token_hash);
      logs.mockRestore();
      ran("POST /household/invitations");
    });

    it("a new link replaces the previous one; cancelling leaves none, the same answer twice", async () => {
      const first = await createLink(h.tokens.a);
      const second = await createLink(h.tokens.a);
      expect(second.token).not.toBe(first.token);
      expect((await tables()).invitations).toBe(1);
      expect((await accept(h.tokens.b, first.token)).status).toBe(410);
      for (let i = 0; i < 2; i++) {
        const res = await h.call("delete", "/household/invitations", h.tokens.a);
        expect(res.status).toBe(200);
        expect(res.body).toEqual({ success: true });
      }
      expect((await tables()).invitations).toBe(0);
      expect((await accept(h.tokens.b, second.token)).status).toBe(410);
    });

    it("B cannot cancel A's link (G6): B's cancel touches only B's own", async () => {
      const link = await createLink(h.tokens.a);
      const res = await h.call("delete", "/household/invitations", h.tokens.b);
      expect(res.status).toBe(200);
      expect((await tables()).invitations).toBe(1);
      expect((await preview(h.tokens.b, link.token)).body).toEqual({ shares: [] });
      ran("DELETE /household/invitations");
    });

    it("preview shares nothing and names no one (G8), and does not use the link up", async () => {
      await h.dataSource
        .getRepository(UserProfile)
        .save(h.dataSource.getRepository(UserProfile).create({ userId: USER_A, firstName: "Ada" }));
      const link = await createLink(h.tokens.a);
      for (let i = 0; i < 2; i++) {
        const res = await preview(h.tokens.b, link.token);
        expect(res.status).toBe(200);
        expect(res.body).toEqual({ shares: [] });
      }
      expect((await tables()).invitations).toBe(1);
      ran("POST /household/invitations/preview");
    });

    it("accepting binds the household to the accepting account, all sharing off (G2)", async () => {
      await addAccount(USER_A, { name: "A joint", ownership: "joint" });
      await addAccount(USER_B, { name: "B joint", ownership: "joint" });
      await joinAandB();
      const members: Array<{
        user_id: string;
        slot: number;
        shares_joint_summary: boolean;
        shares_retirement_estimate: boolean;
      }> = await h.dataSource.query(
        `SELECT user_id, slot, shares_joint_summary, shares_retirement_estimate
         FROM household_members ORDER BY slot`,
      );
      expect(members).toEqual([
        {
          user_id: USER_A,
          slot: 1,
          shares_joint_summary: false,
          shares_retirement_estimate: false,
        },
        {
          user_id: USER_B,
          slot: 2,
          shares_joint_summary: false,
          shares_retirement_estimate: false,
        },
      ]);
      expect(await tables()).toEqual({ households: 1, members: 2, invitations: 0 });
      for (const token of [h.tokens.a, h.tokens.b]) {
        const state = await getHousehold(token);
        expect(Object.keys(state).sort()).toEqual(["household", "invitation"]);
        expect(Object.keys(state.household).sort()).toEqual([
          "currenciesDiffer",
          "pastBalancesAccountIds",
          "sharedAccountIds",
          "sharesIncomeComparison",
          "sharesJointSummary",
          "sharesRetirementEstimate",
          "withName",
        ]);
        expect(state.household.currenciesDiffer).toBe(false);
        expect(state.household.sharesJointSummary).toBe(false);
        expect(state.household.sharesRetirementEstimate).toBe(false);
        expect(state.household.sharesIncomeComparison).toBe(false);
        expect(state.invitation).toBeNull();
        const shown = await view(token);
        expect(shown.status).toBe(200);
        expect(shown.body.accounts).toEqual([]);
      }
      ran("POST /household/invitations/accept");
    });

    describe("two currencies in one household", () => {
      const savedCountries = process.env.OPEN_COUNTRIES;
      const rateDay = getUkCalendarDate(new Date());
      beforeEach(async () => {
        process.env.OPEN_COUNTRIES = "GB,IE";
        // One euro is 80p, so one pound is €1.25. Kept already, so nothing asks the source.
        await setRates(rateDay, { EUR: 1, GBP: 0.8 });
      });
      afterEach(() => {
        if (savedCountries === undefined) {
          delete process.env.OPEN_COUNTRIES;
        } else {
          process.env.OPEN_COUNTRIES = savedCountries;
        }
      });
      const DIFFER = { code: "household_currencies_differ" };
      const NO_RATES = { code: "household_rates_unavailable" };
      it("two people in different currencies can join, and joining says nothing about it", async () => {
        await setCountry(USER_A, "GB");
        await setCountry(USER_B, "IE");
        const link = await createLink(h.tokens.a);
        const previewed = await preview(h.tokens.b, link.token);
        expect(previewed.status).toBe(200);
        expect(previewed.body).toEqual({ shares: [] });
        expect((await accept(h.tokens.b, link.token)).status).toBe(200);
        for (const token of [h.tokens.a, h.tokens.b]) {
          expect((await getHousehold(token)).household.currenciesDiffer).toBe(true);
        }
      });

      it("each sees every shared account, the totals and the history in their own currency", async () => {
        await poundsAndEuros();
        const pounds = await addAccount(USER_A, { name: "Pounds", balance: 100 });
        const euros = await addAccount(USER_B, {
          name: "Euros",
          balance: 1000,
          currency: "EUR",
          ownership: "joint",
          sharePercent: 50,
        });
        await addMonth(pounds.id, USER_A, 5, 40);
        await addMonth(euros.id, USER_B, 5, 500);
        await shareWithPast(h.tokens.a, pounds.id);
        await shareWithPast(h.tokens.b, euros.id);

        const a = parseBody(HouseholdViewResponse, (await view(h.tokens.a)).body);
        expect(a.accounts.map((x) => [x.name, x.wholeBalance, x.myShare, x.original])).toEqual([
          // €1,000 at 0.8.
          ["Euros", 800, null, { amount: 1000, currency: "EUR" }],
          ["Pounds", 100, null, null],
        ]);
        // 100 + half of 800.
        expect(a.netWorth.netWorth).toBe(500);
        // May: 40 + half of 500 x 0.8.
        expect(a.netWorthHistory.map((m) => m.netWorth)).toEqual([240]);
        expect(a.conversion).toEqual({
          currency: "GBP",
          rateDate: rateDay,
          rates: [{ currency: "EUR", rate: 0.8 }],
        });

        const b = parseBody(HouseholdViewResponse, (await view(h.tokens.b)).body);
        expect(b.accounts.map((x) => [x.name, x.wholeBalance, x.myShare, x.original])).toEqual([
          ["Euros", 1000, 500, null],
          // £100 at 1.25.
          ["Pounds", 125, null, { amount: 100, currency: "GBP" }],
        ]);
        // 500 + 125; May: 250 + 50.
        expect(b.netWorth.netWorth).toBe(625);
        expect(b.netWorthHistory.map((m) => m.netWorth)).toEqual([300]);
        expect(b.conversion?.rates).toEqual([{ currency: "GBP", rate: 1.25 }]);
      });

      it("converts a debt, and an account its owner keeps in the other person's currency", async () => {
        await poundsAndEuros();
        const loan = await addAccount(USER_B, {
          name: "Car loan",
          type: "Loan",
          balance: -1000,
          currency: "EUR",
        });
        // As a bank account from before a move to Ireland is: still in pounds.
        const kept = await addAccount(USER_B, { name: "Old UK bank", balance: 100 });
        await shareAccount(h.tokens.b, loan.id);
        await shareAccount(h.tokens.b, kept.id);
        const a = parseBody(HouseholdViewResponse, (await view(h.tokens.a)).body);
        expect(a.accounts.map((x) => [x.name, x.wholeBalance])).toEqual([
          ["Car loan", -800],
          ["Old UK bank", 100],
        ]);
        expect(a.netWorth).toEqual({ netWorth: -700, totalAssets: 100, totalLiabilities: 800 });
        const b = parseBody(HouseholdViewResponse, (await view(h.tokens.b)).body);
        expect(b.accounts.map((x) => [x.name, x.wholeBalance])).toEqual([
          ["Car loan", -1000],
          ["Old UK bank", 125],
        ]);
        expect(b.netWorth.netWorth).toBe(-875);
      });

      it("with no rate for a currency, gives no figure, never a wrong one, and sharing can still be stopped", async () => {
        await setRates(rateDay, { EUR: 1 });
        await poundsAndEuros();
        const mine = await addAccount(USER_A, { name: "Mine", ownership: "joint" });
        expect((await shareAccount(h.tokens.a, mine.id)).status).toBe(200);
        const res = await view(h.tokens.b);
        expect(res.status).toBe(503);
        expect(res.body).toMatchObject(NO_RATES);
        // Everything is in pounds already, so the other person needs no rate.
        expect((await view(h.tokens.a)).status).toBe(200);
        // Each person's state names only their own shared accounts.
        expect((await getHousehold(h.tokens.a)).household.sharedAccountIds).toEqual([mine.id]);
        expect((await getHousehold(h.tokens.b)).household.sharedAccountIds).toEqual([]);
        expect((await shareAccount(h.tokens.a, mine.id, false)).status).toBe(200);
        expect((await getHousehold(h.tokens.a)).household.sharedAccountIds).toEqual([]);
        expect((await view(h.tokens.b)).status).toBe(200);
      });

      it("retirement for two and the Child Benefit comparison stay closed to both", async () => {
        await poundsAndEuros();
        for (const token of [h.tokens.a, h.tokens.b]) {
          for (const read of [retirement, childBenefitCharge]) {
            const res = await read(token);
            expect(res.status).toBe(409);
            expect(res.body).toMatchObject(DIFFER);
          }
        }
      });

      it("each sees the shared budget in their own currency, and only shared items name one", async () => {
        await poundsAndEuros();
        const water = await addLine(USER_A, { name: "Water", amount: 40 });
        const rent = await addLine(USER_B, { name: "Rent", category: "housing", amount: 900 });
        expect((await shareLine(h.tokens.a, water.id)).status).toBe(200);
        const alone = parseBody(HouseholdBudgetResponse, (await budget(h.tokens.a)).body);
        // Nothing of the other person's is shared, so nothing says what they keep money in.
        expect(alone.conversion).toBeNull();
        expect(alone.totalMonthly).toBe(40);

        expect((await shareLine(h.tokens.b, rent.id)).status).toBe(200);
        const a = parseBody(HouseholdBudgetResponse, (await budget(h.tokens.a)).body);
        expect(a.lines.map((l) => [l.name, l.monthly, l.original])).toEqual([
          ["Water", 40, null],
          ["Rent", 720, { amount: 900, currency: "EUR" }],
        ]);
        expect(a.totalMonthly).toBe(760);
        expect(a.conversion).toEqual({
          currency: "GBP",
          rateDate: rateDay,
          rates: [{ currency: "EUR", rate: 0.8 }],
        });
        const b = parseBody(HouseholdBudgetResponse, (await budget(h.tokens.b)).body);
        // £40 at 1.25, beside their own €900.
        expect(b.totalMonthly).toBe(950);
        expect(b.yours.map((l) => [l.name, l.monthly, l.currency])).toEqual([["Rent", 900, "EUR"]]);
      });

      it("with no rate, the shared budget gives no figure, and a line can be seen and stopped", async () => {
        await setRates(rateDay, { EUR: 1 });
        await poundsAndEuros();
        const water = await addLine(USER_A, { name: "Water", amount: 40 });
        const rent = await addLine(USER_B, { name: "Rent", category: "housing", amount: 900 });
        await shareLine(h.tokens.a, water.id);
        await shareLine(h.tokens.b, rent.id);
        const seen = parseBody(HouseholdBudgetResponse, (await budget(h.tokens.a)).body);
        expect(seen).toMatchObject({ totalMonthly: null, lines: [], breathingRoom: null });
        expect(seen.yours.map((l) => [l.name, l.shared])).toEqual([["Water", true]]);
        expect(JSON.stringify(seen)).not.toMatch(/Rent|900/);
        expect((await shareLine(h.tokens.a, water.id, false)).status).toBe(200);
        expect((await budget(h.tokens.b)).body.totalMonthly).toBe(900);
      });

      it("a member can change to a country with another currency, and both views follow", async () => {
        await setCountry(USER_A, "GB");
        await setCountry(USER_B, "GB");
        await joinAandB();
        const account = await addAccount(USER_A, { name: "Mine", balance: 100 });
        expect((await shareAccount(h.tokens.a, account.id)).status).toBe(200);
        expect((await moveTo(h.tokens.a, "IE")).status).toBe(200);
        expect(await currencyOf(USER_A)).toBe("EUR");
        // The amount as typed, now euros: €100 to its owner, £80 to the other.
        expect((await view(h.tokens.a)).body.netWorth.netWorth).toBe(100);
        expect((await view(h.tokens.b)).body.netWorth.netWorth).toBe(80);
      });

      it("a person with no profile yet counts as pounds", async () => {
        await setCountry(USER_A, "IE");
        await joinAandB();
        const euros = await addAccount(USER_A, { name: "Euros", balance: 10, currency: "EUR" });
        expect((await shareAccount(h.tokens.a, euros.id)).status).toBe(200);
        const seen = (await view(h.tokens.b)).body;
        expect(seen.conversion.currency).toBe("GBP");
        expect(seen.netWorth.netWorth).toBe(8);
      });

      it("two people in euros need no rate", async () => {
        await h.dataSource.query(`DELETE FROM "exchange_rate_days"`);
        await setCountry(USER_A, "IE");
        await setCountry(USER_B, "IE");
        await joinAandB();
        const euros = await addAccount(USER_A, { name: "Euros", balance: 10, currency: "EUR" });
        expect((await shareAccount(h.tokens.a, euros.id)).status).toBe(200);
        const seen = (await view(h.tokens.b)).body;
        expect(seen.netWorth.netWorth).toBe(10);
        expect(seen.conversion).toBeNull();
      });
    });

    it("withName is the other person's first name, trimmed, else null, and nothing else", async () => {
      const profiles = h.dataSource.getRepository(UserProfile);
      await profiles.save(
        profiles.create({
          userId: USER_A,
          firstName: "Ada",
          lastName: "Lovelace",
          annualSalary: 48_123,
        }),
      );
      await profiles.save(profiles.create({ userId: USER_B, firstName: " Bo " }));
      await joinAandB();
      const a = await getHousehold(h.tokens.a);
      const b = await getHousehold(h.tokens.b);
      expect(a.household.withName).toBe("Bo");
      expect(b.household.withName).toBe("Ada");
      // Nothing else of the other person: not their id, salary or last name.
      expect(JSON.stringify(b)).not.toMatch(/user_A|48123|Lovelace/);
      expect(JSON.stringify(a)).not.toContain(USER_B);
      // A first name of spaces only counts as none.
      await profiles.update({ userId: USER_B }, { firstName: "  " });
      expect((await getHousehold(h.tokens.a)).household.withName).toBeNull();
      await profiles.delete({ userId: USER_A });
      expect((await getHousehold(h.tokens.b)).household.withName).toBeNull();
    });

    it("a link is single use: once accepted, anyone else gets the one 410", async () => {
      const c = await thirdPerson();
      const link = await createLink(h.tokens.a);
      expect((await accept(h.tokens.b, link.token)).status).toBe(200);
      const again = await accept(c.token, link.token);
      expect(again.status).toBe(410);
      expect(sansRequestId(again.body)).toEqual({
        code: "invite_unusable",
        message: "This invitation link cannot be used.",
      });
      expect((await getHousehold(c.token)).household).toBeNull();
      expect(await tables()).toEqual({ households: 1, members: 2, invitations: 0 });
    });

    it("two people accepting one link at once: exactly one joins", async () => {
      for (let round = 0; round < 4; round++) {
        await truncateAll(h.dataSource);
        await shareWithAi(h.dataSource, [USER_A, USER_B]);
        await h.resetRateLimits();
        const c = await thirdPerson();
        const link = await createLink(h.tokens.a);
        const [first, second] = await Promise.all([
          accept(h.tokens.b, link.token),
          accept(c.token, link.token),
        ]);
        const statuses = [first.status, second.status].sort();
        expect(statuses, `round ${round}`).toEqual([200, 410]);
        expect(await tables()).toEqual({ households: 1, members: 2, invitations: 0 });
        const members: Array<{ user_id: string }> = await h.dataSource.query(
          `SELECT user_id FROM household_members ORDER BY slot`,
        );
        const winner = first.status === 200 ? USER_B : c.id;
        expect(members.map((m) => m.user_id)).toEqual([USER_A, winner]);
      }
    });

    it("an expired link is the same 410 and is not used up; one still in date works", async () => {
      const link = await createLink(h.tokens.a);
      await h.dataSource.query(
        `UPDATE household_invitations SET expires_at = now() - interval '1 millisecond'`,
      );
      const expired = await accept(h.tokens.b, link.token);
      expect(expired.status).toBe(410);
      expect(expired.body.code).toBe("invite_unusable");
      expect((await preview(h.tokens.b, link.token)).status).toBe(410);
      expect((await tables()).invitations).toBe(1);
      // An expired link is not shown as open.
      expect((await getHousehold(h.tokens.a)).invitation).toBeNull();
      await h.dataSource.query(
        `UPDATE household_invitations SET expires_at = now() + interval '2 seconds'`,
      );
      expect((await accept(h.tokens.b, link.token)).status).toBe(200);
    });

    it("every unusable link is one 410 saying nothing of why", async () => {
      const c = await thirdPerson();
      const bodies: Array<unknown> = [];
      const expectUnusable = async (res: request.Response, why: string) => {
        expect(res.status, why).toBe(410);
        bodies.push(sansRequestId(res.body));
      };
      // Unknown.
      await expectUnusable(await accept(h.tokens.b, unknownToken()), "unknown");
      // Your own.
      const own = await createLink(h.tokens.b);
      await expectUnusable(await accept(h.tokens.b, own.token), "own");
      await expectUnusable(await preview(h.tokens.b, own.token), "own preview");
      // Cancelled.
      const cancelled = await createLink(h.tokens.a);
      await h.call("delete", "/household/invitations", h.tokens.a);
      await expectUnusable(await accept(h.tokens.b, cancelled.token), "cancelled");
      // The inviter is now in a household: A made a link, then joined C. Joining removes A's own
      // open link, so the row is put back to model one left over (the database allows it).
      const stale = await createLink(h.tokens.a);
      const fromC = await createLink(c.token);
      // Five link attempts an hour per address: start this part with a fresh budget.
      await h.resetRateLimits();
      expect((await accept(h.tokens.a, fromC.token)).status).toBe(200);
      expect((await tables()).invitations).toBe(1);
      await h.dataSource.query(
        `INSERT INTO household_invitations (token_hash, inviter_user_id, expires_at)
         VALUES ($1, $2, now() + interval '1 hour')`,
        [createHash("sha256").update(stale.token).digest("hex"), USER_A],
      );
      await expectUnusable(await accept(h.tokens.b, stale.token), "inviter in a household");
      await expectUnusable(await preview(h.tokens.b, stale.token), "inviter in a household");
      // A fresh budget again for the last three kinds.
      await h.resetRateLimits();
      // Used: C's link, already accepted by A.
      await expectUnusable(await accept(h.tokens.b, fromC.token), "used");
      // Expired: a fourth person's link, past its end.
      const d = await thirdPerson();
      const expiring = await createLink(d.token);
      await h.dataSource.query(
        `UPDATE household_invitations SET expires_at = now() - interval '1 millisecond'
         WHERE inviter_user_id = $1`,
        [d.id],
      );
      await expectUnusable(await accept(h.tokens.b, expiring.token), "expired");
      // Wrong: a real open link with its last character changed.
      const e = await thirdPerson();
      const open = await createLink(e.token);
      const last = open.token.slice(-1) === "A" ? "B" : "A";
      await expectUnusable(await accept(h.tokens.b, `${open.token.slice(0, -1)}${last}`), "wrong");
      expect(bodies).toHaveLength(9);
      expect(new Set(bodies.map((b) => JSON.stringify(b))).size).toBe(1);
      expect(bodies[0]).toEqual({
        code: "invite_unusable",
        message: "This invitation link cannot be used.",
      });
    });

    it("a link whose inviter was erased is the same 410", async () => {
      const inviter = await thirdPerson();
      const link = await createLink(inviter.token);
      // Keep a copy of the link row, erase the inviter, then put it back to model a straggler.
      const [row] = await h.dataSource.query(`SELECT token_hash FROM household_invitations`);
      const del = await h.call("delete", "/user-profile", inviter.token, {
        confirmation: "DELETE",
      });
      expect(del.status).toBe(200);
      expect((await tables()).invitations).toBe(0);
      await h.dataSource.query(
        `INSERT INTO household_invitations (token_hash, inviter_user_id, expires_at)
         VALUES ($1, $2, now() + interval '1 hour')`,
        [row.token_hash, inviter.id],
      );
      expect((await preview(h.tokens.b, link.token)).status).toBe(410);
      expect((await accept(h.tokens.b, link.token)).status).toBe(410);
      expect((await tables()).households).toBe(0);
    });

    it("someone already in a household gets 409 first, before any token lookup", async () => {
      await joinAandB();
      const c = await thirdPerson();
      const link = await createLink(c.token);
      for (const token of [link.token, unknownToken()]) {
        const res = await accept(h.tokens.b, token);
        expect(res.status).toBe(409);
        expect(sansRequestId(res.body)).toEqual({
          code: "already_in_household",
          message: "You are already in a household.",
        });
        expect((await preview(h.tokens.b, token)).status).toBe(409);
      }
      // C's link is left unused.
      expect((await tables()).invitations).toBe(1);
      const create = await h.call("post", "/household/invitations", h.tokens.a, {});
      expect(create.status).toBe(409);
      expect(create.body.code).toBe("already_in_household");
    });

    it("the request bodies are strict: no one else's id can be passed (G1, G6)", async () => {
      expectProbeRejected(
        await h.call("post", "/household/invitations", h.tokens.a, {
          id: "x",
          userId: USER_B,
        }),
      );
      expectProbeRejected(
        await h.call("post", "/household/leave", h.tokens.b, { id: "x", userId: USER_A }),
      );
      expectProbeRejected(
        await h.call("post", "/household/shared-accounts", h.tokens.b, {
          accountId: MISSING_ID,
          shared: true,
          id: "x",
          userId: USER_A,
        }),
      );
      expect(await tables()).toEqual({ households: 0, members: 0, invitations: 0 });
    });

    it("no switch shares several accounts at once: its routes are gone (owner, 22 December 2026)", async () => {
      await addAccount(USER_A, { name: "A joint", ownership: "joint" });
      await joinAandB();
      // As if the retired switch had been on: it opens nothing, and is reported off.
      await h.dataSource.query(`UPDATE household_members SET shares_joint_summary = true`);
      for (const [method, path] of [
        ["post", "/household/sharing"],
        ["get", "/household/joint-summary"],
      ] as const) {
        const body = method === "post" ? { sharesJointSummary: true } : undefined;
        const res = await h.call(method, path, h.tokens.a, body);
        const unknown = await h.call(method, unknownTwin(path), h.tokens.a, body);
        expect(res.status, path).toBe(404);
        expect(comparable(res, path)).toEqual(comparable(unknown, unknownTwin(path)));
      }
      for (const token of [h.tokens.a, h.tokens.b]) {
        expect((await getHousehold(token)).household.sharesJointSummary).toBe(false);
        expect((await view(token)).body.accounts).toEqual([]);
      }
    });

    it("the view decrypts names stored encrypted, still ordered by name (E36 H4)", async () => {
      vi.stubEnv("NAME_ENCRYPTION_MODE", "write");
      vi.stubEnv("NAME_ENCRYPTION_KEYS", "");
      vi.stubEnv("NAME_ENCRYPTION_KEY", "h".repeat(40));
      try {
        const zebra = await addAccount(USER_A, { name: "Zebra bills", balance: 10 });
        const allotment = await addAccount(USER_B, { name: "Allotment", balance: 20 });
        const stored: Array<{ name: string }> = await h.dataSource.query(
          `SELECT name FROM accounts WHERE user_id IN ($1, $2)`,
          [USER_A, USER_B],
        );
        expect(stored.map((r) => r.name.startsWith("v1:"))).toEqual([true, true]);
        await joinAandB();
        await shareAccount(h.tokens.a, zebra.id);
        await shareAccount(h.tokens.b, allotment.id);
        expect((await view(h.tokens.a)).body.accounts.map((a: { name: string }) => a.name)).toEqual(
          ["Allotment", "Zebra bills"],
        );
      } finally {
        vi.unstubAllEnvs();
      }
    });

    it("POST /household/shared-accounts: the caller's own account is shared, off by default (G2)", async () => {
      const mine = await addAccount(USER_A, { name: "A pension", type: "Pension", balance: 900 });
      await joinAandB();
      expect(await shares()).toEqual([]);
      for (let i = 0; i < 2; i++) {
        const res = await shareAccount(h.tokens.a, mine.id);
        expect(res.status).toBe(200);
        expect(res.body).toEqual({ accountId: mine.id, shared: true });
      }
      expect(await shares()).toEqual([{ account_id: mine.id, user_id: USER_A }]);
      const off = await shareAccount(h.tokens.a, mine.id, false);
      expect(off.status).toBe(200);
      expect(off.body).toEqual({ accountId: mine.id, shared: false });
      expect(await shares()).toEqual([]);
      // Someone in no household: the household 404, nothing written.
      const outsider = await thirdPerson();
      const theirs = await addAccount(outsider.id, { name: "C saver" });
      const res = await shareAccount(outsider.token, theirs.id);
      expect(res.status).toBe(404);
      expect(res.body.code).toBe("household_not_found");
      expect(await shares()).toEqual([]);
    });

    it("another person's account id gets the missing-id 404 and nothing is inserted (G2, G6)", async () => {
      const bAccount = await addAccount(USER_B, { name: "B savings", balance: 5000 });
      const outsider = await thirdPerson();
      const cAccount = await addAccount(outsider.id, { name: "C savings", balance: 6000 });
      await joinAandB();
      const missing = await shareAccount(h.tokens.a, MISSING_ID);
      expect(missing.status).toBe(404);
      for (const id of [bAccount.id, cAccount.id]) {
        for (const shared of [true, false]) {
          const res = await shareAccount(h.tokens.a, id, shared);
          expect(res.status, `${id} ${shared}`).toBe(404);
          expect(sansRequestId(res.body)).toEqual(sansRequestId(missing.body));
        }
      }
      expect(await shares()).toEqual([]);
      // B's own share stays when A tries to unshare it.
      expect((await shareAccount(h.tokens.b, bAccount.id)).status).toBe(200);
      expect((await shareAccount(h.tokens.a, bAccount.id, false)).status).toBe(404);
      expect(await shares()).toEqual([{ account_id: bAccount.id, user_id: USER_B }]);
      ran("POST /household/shared-accounts");
    });

    it("sharing starts from the month it is shared: earlier months show only once their owner includes them", async () => {
      const mine = await addAccount(USER_A, { name: "A saver", balance: 300 });
      await addMonth(mine.id, USER_A, 1, 100);
      // This London month and the one before it, worked out by the database the server asks.
      await h.dataSource.query(
        `INSERT INTO account_details (account_id, user_id, year, month, value, as_of_date, source)
         SELECT $1, $2, extract(year FROM d)::int, extract(month FROM d)::int, v, d, 'manual'
         FROM (SELECT date_trunc('month', now() AT TIME ZONE 'Europe/London')::date AS m) t,
              LATERAL (VALUES ((m - interval '1 month')::date, 200), (m, 300)) AS x(d, v)
         ON CONFLICT DO NOTHING`,
        [mine.id, USER_A],
      );
      await joinAandB();
      const both = async () => {
        const [a, b] = [await sharedMonths(h.tokens.a), await sharedMonths(h.tokens.b)];
        expect(a).toEqual(b);
        return a;
      };
      const past = async () =>
        parseBody(HouseholdResponse, await getHousehold(h.tokens.a)).household
          ?.pastBalancesAccountIds;

      // Nothing to include before it is shared, and asking does not share it.
      expect((await setPast(h.tokens.a, mine.id, true)).status).toBe(404);
      expect(await shares()).toEqual([]);

      await shareAccount(h.tokens.a, mine.id);
      expect(await both()).toEqual({ values: [300], netWorth: [300] });
      expect(await past()).toEqual([]);

      const on = await setPast(h.tokens.a, mine.id, true);
      expect(on.status).toBe(200);
      expect(on.body).toEqual({ accountId: mine.id, includesPast: true });
      expect((await both()).values).toEqual([100, 200, 300]);
      expect(await past()).toEqual([mine.id]);
      // The other person is never told which of someone's accounts include their past.
      expect((await getHousehold(h.tokens.b)).household.pastBalancesAccountIds).toEqual([]);
      // Sharing it again while it is shared changes neither choice.
      await shareAccount(h.tokens.a, mine.id);
      expect((await both()).values).toEqual([100, 200, 300]);

      // Off again, and stopping then sharing afresh starts without the past.
      expect((await setPast(h.tokens.a, mine.id, false)).status).toBe(200);
      expect((await both()).values).toEqual([300]);
      await setPast(h.tokens.a, mine.id, true);
      await shareAccount(h.tokens.a, mine.id, false);
      await shareAccount(h.tokens.a, mine.id);
      expect((await both()).values).toEqual([300]);
      expect(await past()).toEqual([]);
    });

    it("an account shared in an earlier month shows from that month on", async () => {
      const mine = await addAccount(USER_A, { name: "A saver", balance: 300 });
      await addMonth(mine.id, USER_A, 8, 80);
      await addMonth(mine.id, USER_A, 9, 90);
      await addMonth(mine.id, USER_A, 10, 100);
      await joinAandB();
      await shareAccount(h.tokens.a, mine.id);
      await h.dataSource.query(
        `UPDATE household_shared_accounts SET shares_from = '2026-09-01' WHERE account_id = $1`,
        [mine.id],
      );
      const body = parseBody(HouseholdViewResponse, (await view(h.tokens.b)).body);
      expect(body.accounts[0]?.history.map((m) => m.month)).toEqual([9, 10]);
    });

    it("another person's shared account, a missing id and someone in no household: one 404, nothing changed", async () => {
      const bAccount = await addAccount(USER_B, { name: "B savings" });
      await joinAandB();
      await shareAccount(h.tokens.b, bAccount.id);
      const missing = await setPast(h.tokens.a, MISSING_ID, true);
      expect(missing.status).toBe(404);
      const outsider = await thirdPerson();
      for (const token of [h.tokens.a, outsider.token]) {
        for (const on of [true, false]) {
          const res = await setPast(token, bAccount.id, on);
          expect(res.status).toBe(404);
          expect(sansRequestId(res.body)).toEqual(sansRequestId(missing.body));
        }
      }
      expect((await getHousehold(h.tokens.b)).household.pastBalancesAccountIds).toEqual([]);
      ran("POST /household/shared-accounts/past-balances");
    });

    it("an old sign-in cannot start sharing or joining, and can always stop and leave", async () => {
      const mine = await addAccount(USER_B, { name: "B saver" });
      await joinAandB();
      await shareAccount(h.tokens.b, mine.id);
      // `stale` is B, signed in an hour ago.
      const starts: Array<[string, object]> = [
        ["/household/invitations", {}],
        ["/household/invitations/accept", { token: unknownToken() }],
        ["/household/shared-accounts", { accountId: mine.id, shared: true }],
        ["/household/shared-accounts/past-balances", { accountId: mine.id, includesPast: true }],
        ["/household/shared-budget-lines", { line: "housing", shared: true }],
        ["/household/retirement-sharing", { shares: true }],
        ["/household/income-comparison-sharing", { shares: true }],
      ];
      for (const [path, body] of starts) {
        const res = await h.call("post", path, h.tokens.stale, body);
        expect([path, res.status, res.body.code]).toEqual([path, 403, "recent_login_required"]);
      }
      const stops: typeof starts = [
        ["/household/shared-accounts/past-balances", { accountId: mine.id, includesPast: false }],
        ["/household/shared-budget-lines", { line: "housing", shared: false }],
        ["/household/retirement-sharing", { shares: false }],
        ["/household/income-comparison-sharing", { shares: false }],
        ["/household/shared-accounts", { accountId: mine.id, shared: false }],
      ];
      for (const [path, body] of stops) {
        expect([path, (await h.call("post", path, h.tokens.stale, body)).status]).toEqual([
          path,
          200,
        ]);
      }
      expect(await shares()).toEqual([]);
      expect((await h.call("post", "/household/leave", h.tokens.stale, {})).status).toBe(200);
      expect(await tables()).toEqual({ households: 0, members: 0, invitations: 0 });
    });

    it("GET /household/view: only shared accounts, never an unshared one (G3)", async () => {
      const aShared = await addAccount(USER_A, { name: "A shared", type: "Current", balance: 100 });
      const aSecret = await addAccount(USER_A, {
        name: "A secret",
        type: "Saving",
        balance: 4321.09,
        ownership: "joint",
      });
      const bShared = await addAccount(USER_B, {
        name: "B shared",
        type: "Credit Card",
        balance: -40,
      });
      const bSecret = await addAccount(USER_B, {
        name: "B secret",
        type: "Saving",
        balance: 777.77,
        ownership: "joint",
      });
      await addMonth(bShared.id, USER_B, 10, -25);
      await addMonth(bShared.id, USER_B, 11, -40);
      await addMonth(bSecret.id, USER_B, 11, 777.77);
      await joinAandB();
      expect((await view(h.tokens.a)).body.accounts).toEqual([]);
      await shareWithPast(h.tokens.a, aShared.id);
      await shareWithPast(h.tokens.b, bShared.id);
      const fromA = await view(h.tokens.a);
      expect(fromA.status).toBe(200);
      expect(fromA.body).toEqual({
        accounts: [
          {
            accountId: aShared.id,
            name: "A shared",
            type: "Current",
            accountSubtype: null,
            childMoney: false,
            ownership: "sole",
            wholeBalance: 100,
            myShare: null,
            addedBy: "you",
            history: [],
            original: null,
          },
          {
            accountId: null,
            name: "B shared",
            type: "Credit Card",
            accountSubtype: null,
            childMoney: false,
            ownership: "sole",
            wholeBalance: -40,
            myShare: null,
            addedBy: "other",
            history: [
              { year: 2026, month: 10, value: -25 },
              { year: 2026, month: 11, value: -40 },
            ],
            original: null,
          },
        ],
        // By hand: assets 100.00 (A shared); liabilities 40.00 (B's card); 100.00 - 40.00 = 60.00.
        netWorth: { netWorth: 60, totalAssets: 100, totalLiabilities: 40 },
        // By hand: only B's card has saved months (Oct -25, Nov -40); A shared has none, so it is
        // left out of both months. Oct: owed 25.00, assets 0, 0 - 25.00 = -25.00. Nov: owed 40.00,
        // 0 - 40.00 = -40.00. B saved a value in each month, so neither is all carried. B's
        // unshared Nov 777.77 is not counted.
        netWorthHistory: [
          {
            month: "2026-10",
            netWorth: -25,
            totalAssets: 0,
            totalLiabilities: 25,
            allCarried: false,
          },
          {
            month: "2026-11",
            netWorth: -40,
            totalAssets: 0,
            totalLiabilities: 40,
            allCarried: false,
          },
        ],
        conversion: null,
      });
      const text = JSON.stringify(fromA.body);
      for (const hidden of ["B secret", "777.77", bSecret.id, bShared.id, USER_B]) {
        expect(text).not.toContain(hidden);
      }
      const fromB = await view(h.tokens.b);
      expect(JSON.stringify(fromB.body)).not.toMatch(/A secret|4321\.09/);
      expect(JSON.stringify(fromB.body)).not.toContain(aSecret.id);
      expect(fromB.body.netWorth).toEqual(fromA.body.netWorth);
      // B having an unshared account reads the same to A as B having none.
      await h.dataSource.getRepository(Account).delete({ id: bSecret.id });
      expect((await view(h.tokens.a)).body).toEqual(fromA.body);
      // Someone outside the household: the household 404.
      const outside = await view((await thirdPerson()).token);
      expect(outside.status).toBe(404);
      expect(outside.body.code).toBe("household_not_found");
      ran("GET /household/view");
    });

    it("closing an account stops its sharing, and it stays private once reopened", async () => {
      const saver = await addAccount(USER_A, {
        name: "A joint saver",
        type: "Saving",
        balance: 700,
        ownership: "joint",
      });
      await addMonth(saver.id, USER_A, 10, 650);
      await joinAandB();
      await shareAccount(h.tokens.a, saver.id);
      const seen = async () => Number((await view(h.tokens.b)).body.accounts.length);
      expect(await seen()).toBe(1);

      const setClosed = (token: string, closed: boolean) =>
        h.call("patch", `/accounts/${saver.id}`, token, { closed });
      expect((await setClosed(h.tokens.b, true)).status).toBe(404);
      expect(await seen()).toBe(1);
      expect((await setClosed(h.tokens.a, true)).status).toBe(200);
      expect(await seen()).toBe(0);
      // Neither that it was closed nor when is said.
      const forB = JSON.stringify((await view(h.tokens.b)).body);
      expect(forB).not.toMatch(/closed|A joint saver/i);
      // A closed account cannot be shared.
      const refused = await shareAccount(h.tokens.a, saver.id);
      expect(refused.status).toBe(404);
      expect(refused.body.code).toBe("not_found");
      expect((await setClosed(h.tokens.a, false)).status).toBe(200);
      // Not in the view until its owner shares it again.
      expect(await seen()).toBe(0);
      expect((await shareAccount(h.tokens.a, saver.id)).status).toBe(200);
      expect(await seen()).toBe(1);
    });

    it("an account shared while it is being closed is not left shared", async () => {
      const saver = await addAccount(USER_A, { name: "A saver", type: "Saving", balance: 700 });
      await joinAandB();
      const closing = h.dataSource.createQueryRunner();
      await closing.connect();
      try {
        await closing.startTransaction();
        await closing.query(
          `UPDATE accounts SET closed_on = '2026-12-01', balance = 0 WHERE id = $1`,
          [saver.id],
        );
        // A request is only sent once it is awaited, so `then` starts it here.
        const sharing = shareAccount(h.tokens.a, saver.id).then((res) => res.status);
        await waitForBlockedQuery("household_shared_accounts");
        await closing.commitTransaction();
        expect(await sharing).toBe(404);
      } finally {
        if (closing.isTransactionActive) {
          await closing.rollbackTransaction();
        }
        await closing.release();
      }
      expect(await h.dataSource.getRepository(HouseholdSharedAccount).count()).toBe(0);
    });

    it("an account closed while it is being shared is not left shared", async () => {
      const saver = await addAccount(USER_A, { name: "A saver", type: "Saving", balance: 700 });
      await joinAandB();
      const sharing = h.dataSource.createQueryRunner();
      await sharing.connect();
      try {
        // What a share holds until it commits: the account's row, and its own new row.
        await sharing.startTransaction();
        await sharing.query(`SELECT 1 FROM accounts WHERE id = $1 FOR SHARE`, [saver.id]);
        await sharing.query(
          `INSERT INTO household_shared_accounts (household_id, account_id, user_id)
           SELECT household_id, $1, user_id FROM household_members WHERE user_id = $2`,
          [saver.id, USER_A],
        );
        const closing = h
          .call("patch", `/accounts/${saver.id}`, h.tokens.a, { closed: true })
          .then((res) => res.status);
        await waitForBlockedQuery("Account_id");
        await sharing.commitTransaction();
        expect(await closing).toBe(200);
      } finally {
        if (sharing.isTransactionActive) {
          await sharing.rollbackTransaction();
        }
        await sharing.release();
      }
      expect(await h.dataSource.getRepository(HouseholdSharedAccount).count()).toBe(0);
    });

    it("the view rechecks membership and ownership: a share row cannot leak another's account", async () => {
      const outsider = await thirdPerson();
      const cAccount = await addAccount(outsider.id, { name: "C private", balance: 999 });
      const bAccount = await addAccount(USER_B, { name: "B private", balance: 888 });
      await joinAandB();
      const [{ household_id: householdId }] = await h.dataSource.query(
        `SELECT household_id FROM household_members WHERE user_id = $1`,
        [USER_A],
      );
      // Rows the service never writes: a non-member's account, and B named as the sharer of C's.
      await h.dataSource.query(
        `INSERT INTO household_shared_accounts (household_id, account_id, user_id)
         VALUES ($1, $2, $3)`,
        [householdId, cAccount.id, outsider.id],
      );
      await h.dataSource.query(
        `INSERT INTO household_shared_accounts (household_id, account_id, user_id)
         VALUES ($1, $2, $3)`,
        [householdId, bAccount.id, USER_A],
      );
      for (const token of [h.tokens.a, h.tokens.b]) {
        const res = await view(token);
        expect(res.status).toBe(200);
        expect(res.body.accounts).toEqual([]);
        expect(JSON.stringify(res.body)).not.toMatch(/C private|B private|999|888/);
      }
    });

    it("after leaving, every share is gone and a new household starts with nothing shared (G5, G8)", async () => {
      const aAccount = await addAccount(USER_A, { name: "A bills" });
      const bAccount = await addAccount(USER_B, { name: "B bills" });
      await joinAandB();
      await shareAccount(h.tokens.a, aAccount.id);
      await shareAccount(h.tokens.b, bAccount.id);
      expect(await shares()).toHaveLength(2);
      const aBefore = await accountsOf(USER_A);
      expect((await h.call("post", "/household/leave", h.tokens.b, {})).status).toBe(200);
      expect(await shares()).toEqual([]);
      expect(await accountsOf(USER_A)).toEqual(aBefore);
      expect((await view(h.tokens.a)).status).toBe(404);
      await joinAandB();
      for (const token of [h.tokens.a, h.tokens.b]) {
        expect((await view(token)).body).toEqual({
          accounts: [],
          netWorth: { netWorth: 0, totalAssets: 0, totalLiabilities: 0 },
          netWorthHistory: [],
          conversion: null,
        });
      }
    });

    it("erasure removes the person's shares and the other member's with the household (G7)", async () => {
      const inviter = await thirdPerson();
      const cAccount = await addAccount(inviter.id, { name: "C bills" });
      const bAccount = await addAccount(USER_B, { name: "B bills" });
      const link = await createLink(inviter.token);
      expect((await accept(h.tokens.b, link.token)).status).toBe(200);
      await shareAccount(inviter.token, cAccount.id);
      await shareAccount(h.tokens.b, bAccount.id);
      expect(await shares()).toHaveLength(2);
      const bBefore = await accountsOf(USER_B);
      const del = await h.call("delete", "/user-profile", inviter.token, {
        confirmation: "DELETE",
      });
      expect(del.status).toBe(200);
      expect(await shares()).toEqual([]);
      expect(await accountsOf(USER_B)).toEqual(bBefore);
    });

    it("leaving: at once and alone, nothing of the other changes, no call out (G4, G5, G7)", async () => {
      const aBills = await addAccount(USER_A, { name: "A bills", ownership: "joint" });
      await addAccount(USER_B, { name: "B bills", ownership: "joint" });
      const c = await thirdPerson();
      const neverJoined = await getHousehold(c.token);
      await joinAandB();
      await shareAccount(h.tokens.a, aBills.id);
      const aBefore = await accountsOf(USER_A);
      const bBefore = await accountsOf(USER_B);
      const auditBefore = await h.dataSource.query(
        `SELECT count(*)::int AS n FROM audit_events WHERE user_id = $1`,
        [USER_A],
      );
      const fetchSpy = vi.spyOn(globalThis, "fetch");
      const left = await h.call("post", "/household/leave", h.tokens.b, {});
      expect(left.status).toBe(200);
      expect(left.body).toEqual({ success: true });
      expect(fetchSpy).not.toHaveBeenCalled();
      fetchSpy.mockRestore();
      expect(await tables()).toEqual({ households: 0, members: 0, invitations: 0 });
      // The other person's view equals someone who never joined.
      expect(await getHousehold(h.tokens.a)).toEqual(neverJoined);
      expect((await view(h.tokens.a)).status).toBe(404);
      // Nothing of theirs changed, and nothing was written about it for them.
      expect(await accountsOf(USER_A)).toEqual(aBefore);
      expect(await accountsOf(USER_B)).toEqual(bBefore);
      expect(
        await h.dataSource.query(`SELECT count(*)::int AS n FROM audit_events WHERE user_id = $1`, [
          USER_A,
        ]),
      ).toEqual(auditBefore);
      // Leaving again is the same answer.
      expect((await h.call("post", "/household/leave", h.tokens.b, {})).body).toEqual({
        success: true,
      });
      ran("POST /household/leave");
    });

    it("joining and leaving go on that person's own trail only, naming nobody (H6)", async () => {
      const trail = (userId: string) =>
        h.dataSource.query(
          `SELECT "action", "actor_type", "target_id", "metadata" FROM audit_events
           WHERE user_id = $1 AND action LIKE 'household.%' ORDER BY created_at, action`,
          [userId],
        );
      const mine = await addAccount(USER_A, { name: "A bills" });
      // A invites and B accepts, so only B acted.
      await joinAandB();
      expect(await trail(USER_B)).toEqual([entry("household.joined")]);
      expect(await trail(USER_A)).toEqual([]);
      // Sharing is not recorded, for either.
      await shareAccount(h.tokens.a, mine.id);
      expect(await trail(USER_A)).toEqual([]);
      await h.call("post", "/household/leave", h.tokens.a, {});
      expect(await trail(USER_A)).toEqual([entry("household.left")]);
      expect(await trail(USER_B)).toEqual([entry("household.joined")]);
      // Nothing left to leave: the same answer and no second row, for either.
      await h.call("post", "/household/leave", h.tokens.a, {});
      await h.call("post", "/household/leave", h.tokens.b, {});
      expect(await trail(USER_A)).toEqual([entry("household.left")]);
      expect(await trail(USER_B)).toEqual([entry("household.joined")]);
    });

    it("a refused join leaves no trail (H6)", async () => {
      await h.call("post", "/household/invitations/accept", h.tokens.b, { token: "x".repeat(43) });
      expect(
        await h.dataSource.query(
          `SELECT count(*)::int AS n FROM audit_events WHERE action LIKE 'household.%'`,
        ),
      ).toEqual([{ n: 0 }]);
    });

    it("B leaving cannot remove A's link, and A's leaving removes only A's own", async () => {
      const link = await createLink(h.tokens.a);
      const bLink = await createLink(h.tokens.b);
      await h.call("post", "/household/leave", h.tokens.b, {});
      expect((await preview((await thirdPerson()).token, link.token)).status).toBe(200);
      expect((await preview(h.tokens.a, bLink.token)).status).toBe(410);
    });

    it("erasing one person closes the household; the other's data is untouched (G7)", async () => {
      const inviter = await thirdPerson();
      const bBills = await addAccount(USER_B, { name: "B bills", ownership: "joint" });
      await addAccount(inviter.id, { name: "C bills", ownership: "joint" });
      const link = await createLink(inviter.token);
      expect((await accept(h.tokens.b, link.token)).status).toBe(200);
      await shareAccount(h.tokens.b, bBills.id);
      const bBefore = await accountsOf(USER_B);
      // Erasure runs whatever the switch says.
      off();
      const del = await h.call("delete", "/user-profile", inviter.token, {
        confirmation: "DELETE",
      });
      expect(del.status).toBe(200);
      on();
      expect(await tables()).toEqual({ households: 0, members: 0, invitations: 0 });
      expect(await accountsOf(USER_B)).toEqual(bBefore);
      expect(await getHousehold(h.tokens.b)).toEqual({ household: null, invitation: null });
    });

    it("the export notes the person's own membership and link, never the other's", async () => {
      const onlyA = await addAccount(USER_A, { name: "Only A has this", ownership: "joint" });
      await joinAandB();
      await shareAccount(h.tokens.a, onlyA.id);
      off();
      const res = await h.call("get", "/user-profile/export", h.tokens.b).buffer(true);
      expect(res.status).toBe(200);
      const text = res.text;
      const doc = parseBody(AccountExportDocument, JSON.parse(text));
      const today = new Date().toISOString().slice(0, 10);
      expect(doc.notes).toContain(`Household: you joined a household on ${today}.`);
      expect(text).not.toContain(USER_A);
      expect(text).not.toContain("Only A has this");
    });

    // By hand: A's State Pension is £10,000.00 a year and B's £8,000.00, each under the £12,570
    // personal allowance, so neither pays income tax on it; neither has a pot, so each member's
    // after-tax income is their State Pension in every growth case.
    const A_INCOME = { lower: 10_000, middle: 10_000, higher: 10_000 };
    const B_INCOME = { lower: 8000, middle: 8000, higher: 8000 };

    it("GET /household/retirement: only members who share, figures only; a non-sharer is left out (G3)", async () => {
      await seedRetirement(USER_A, 1980, 10_000);
      await seedRetirement(USER_B, 1985, 8000);
      await addAccount(USER_B, { name: "B pension", type: "Pension", balance: 0 });
      await joinAandB();
      // Nobody shares: no member, no total, no placeholder.
      for (const token of [h.tokens.a, h.tokens.b]) {
        const res = await retirement(token);
        expect(res.status).toBe(200);
        expect(res.body).toEqual({
          members: [],
          combined: null,
          beforeBothRetired: null,
          target: null,
        });
      }
      // A shares and B does not: A's own figures only, to both of them.
      expect((await shareRetirement(h.tokens.a, true)).body).toEqual({
        sharesRetirementEstimate: true,
      });
      const aFigures = {
        retirementAge: 67,
        alreadyRetired: false,
        yearlyIncomeAfterTaxGbp: A_INCOME,
        incomeUnavailable: null,
        includesStatePension: true,
        statePensionYearlyGbp: 10_000,
      };
      const onlyA = await retirement(h.tokens.a);
      expect(onlyA.body.members).toEqual([{ addedBy: "you", ...aFigures }]);
      expect(onlyA.body.combined).toEqual({
        fromLaterRetirement: false,
        yearlyIncomeAfterTaxGbp: A_INCOME,
      });
      const toB = await retirement(h.tokens.b);
      expect(toB.body.members).toEqual([{ addedBy: "other", ...aFigures }]);
      for (const hidden of ["8000", "B pension", USER_B, USER_A, "1985", "1980"]) {
        expect(JSON.stringify(onlyA.body)).not.toContain(hidden);
      }
      // B sharing with no plan reads to A exactly as B not sharing: nothing says B has a plan.
      await h.dataSource.query(`DELETE FROM retirement_plans WHERE user_id = $1`, [USER_B]);
      await shareRetirement(h.tokens.b, true);
      expect((await retirement(h.tokens.a)).body).toEqual(onlyA.body);
      // Both share with plans. By hand: A is 5 years older than B, so when B retires at 67 A is
      // 72, on their State Pension: 10,000 + 8,000 = 18,000 in every case, from the later retirement.
      await h.dataSource.query(
        `INSERT INTO retirement_plans
           (user_id, retirement_age, plan_to_age, state_pension_age, state_pension_annual_forecast_gbp)
         VALUES ($1, 67, 90, 67, 8000)`,
        [USER_B],
      );
      const both = await retirement(h.tokens.a);
      expect(both.body.members).toEqual([
        { addedBy: "you", ...aFigures },
        {
          addedBy: "other",
          retirementAge: 67,
          alreadyRetired: false,
          yearlyIncomeAfterTaxGbp: B_INCOME,
          incomeUnavailable: null,
          includesStatePension: true,
          statePensionYearlyGbp: 8000,
        },
      ]);
      // No age in the combined block. A's current age is not sent, though B could work out roughly
      // how old A is by changing B's own retirement age and watching fromLaterRetirement.
      expect(both.body.combined).toEqual({
        fromLaterRetirement: true,
        yearlyIncomeAfterTaxGbp: { lower: 18_000, middle: 18_000, higher: 18_000 },
      });
      // B's saved retirement age (40) has passed: B is 41, so neither age is sent, only the flag.
      // By hand: when A retires at 67 (in 21 years) B is 62, before B's State Pension at 67, with
      // no pots: £0.00. Combined: 10,000 + 0 = 10,000, the sum of the two cards.
      await h.dataSource.query(
        `UPDATE retirement_plans SET retirement_age = 40 WHERE user_id = $1`,
        [USER_B],
      );
      // Within 30 days nothing moves (DPIA 12F).
      expect((await retirement(h.tokens.a)).body).toEqual(both.body);
      await ageKeptEstimates();
      const bRetired = await retirement(h.tokens.a);
      expect(bRetired.body.members[1]).toEqual({
        addedBy: "other",
        retirementAge: null,
        alreadyRetired: true,
        yearlyIncomeAfterTaxGbp: { lower: 0, middle: 0, higher: 0 },
        incomeUnavailable: null,
        includesStatePension: false,
        statePensionYearlyGbp: 8000,
      });
      expect(bRetired.body.combined).toEqual({
        fromLaterRetirement: true,
        yearlyIncomeAfterTaxGbp: A_INCOME,
      });
      expect(JSON.stringify(bRetired.body)).not.toMatch(/\b(40|41|62)\b/);
      // Someone outside the household: the household 404.
      const outside = await retirement((await thirdPerson()).token);
      expect(outside.status).toBe(404);
      expect(outside.body.code).toBe("household_not_found");
      ran("GET /household/retirement");
    });

    it("an estimate is worked out at most once every 30 days, and switching off and on keeps it (DPIA 12F)", async () => {
      await seedRetirement(USER_A, 1980, 10_000);
      await seedRetirement(USER_B, 1985, 8000);
      await joinAandB();
      await shareRetirement(h.tokens.a, true);
      await shareRetirement(h.tokens.b, true);
      const kept = () =>
        h.dataSource.query(
          `SELECT user_id, retirement_estimate, retirement_estimate_at FROM household_members ORDER BY user_id`,
        );
      const first = (await retirement(h.tokens.a)).body;
      expect(first.beforeBothRetired).toMatchObject({ retiredFirst: "you" });
      const firstKept = await kept();
      // A moves their own retirement age to step through B's years: nothing they see moves,
      // even after A or B stops sharing and starts again.
      await h.dataSource.query(
        `UPDATE retirement_plans SET retirement_age = 75 WHERE user_id = $1`,
        [USER_A],
      );
      for (const token of [h.tokens.a, h.tokens.b]) {
        await shareRetirement(token, false);
        expect((await retirement(h.tokens.a)).body.members).toHaveLength(1);
        await shareRetirement(token, true);
      }
      expect((await retirement(h.tokens.a)).body).toEqual(first);
      expect(await kept()).toEqual(firstKept);
      // The time is never sent.
      expect(JSON.stringify(first)).not.toMatch(/\d{4}-\d{2}-\d{2}/);
      // Two reads at once after 30 days: both answer, from the same new estimates.
      await ageKeptEstimates();
      const [one, two] = await Promise.all([retirement(h.tokens.a), retirement(h.tokens.a)]);
      expect(one.body.beforeBothRetired).toMatchObject({ retiredFirst: "other" });
      expect(two.body).toEqual(one.body);
    });

    it("works an estimate out once for two reads at once, and not once sharing has stopped (DPIA 12F)", async () => {
      await seedRetirement(USER_B, 1985, 8000);
      await joinAandB();
      await shareRetirement(h.tokens.b, true);
      const keptAt = async () => {
        const rows: Array<{ at: Date | null }> = await h.dataSource.query(
          `SELECT retirement_estimate_at AS at FROM household_members WHERE user_id = $1`,
          [USER_B],
        );
        return rows[0]?.at;
      };
      const work = (at: Date) =>
        h.dataSource.transaction((m) => workOutKeptRetirement(m, USER_B, [], at));
      const [first, second] = [new Date(), new Date(Date.now() + 1000)];
      // The second starts while the first still holds the row, so it waits, then finds it done.
      let waiting: Promise<void> | undefined;
      await h.dataSource.transaction(async (m) => {
        await workOutKeptRetirement(m, USER_B, [], first);
        waiting = work(second);
        await wait(200);
      });
      await waiting;
      expect(await keptAt()).toEqual(first);
      // B stops sharing after a read has seen them share: their rows are not worked out.
      await shareRetirement(h.tokens.b, false);
      await ageKeptEstimates();
      const aged = await keptAt();
      await work(new Date());
      expect(await keptAt()).toEqual(aged);
    });

    it("retirement sharing is the caller's own choice only: B cannot change A's (G2, G6)", async () => {
      await joinAandB();
      expect((await shareRetirement(h.tokens.b, true)).status).toBe(200);
      expect(await retirementState()).toEqual([
        { user_id: USER_A, shares_retirement_estimate: false },
        { user_id: USER_B, shares_retirement_estimate: true },
      ]);
      // Anything but a boolean is a 400, never read as "stop sharing".
      for (const shares of ["false", 0, null]) {
        expect((await shareRetirement(h.tokens.b, shares)).status, String(shares)).toBe(400);
      }
      expect((await getHousehold(h.tokens.b)).household.sharesRetirementEstimate).toBe(true);
      expect((await getHousehold(h.tokens.a)).household.sharesRetirementEstimate).toBe(false);
      const outsider = await thirdPerson();
      const res = await shareRetirement(outsider.token, true);
      expect(res.status).toBe(404);
      expect(res.body.code).toBe("household_not_found");
      ran("POST /household/retirement-sharing");
    });

    it("the target: either member sets or clears it; a non-member can neither read nor set it", async () => {
      await joinAandB();
      expect((await setTarget(h.tokens.a, 40_000.5)).body).toEqual({ yearlyGbp: 40_000.5 });
      expect(await targets()).toEqual(["40000.50"]);
      // B reads the same household figure, with nothing saying who set it (G4).
      expect((await retirement(h.tokens.b)).body).toEqual({
        members: [],
        combined: null,
        beforeBothRetired: null,
        target: { yearlyGbp: 40_000.5, differenceGbp: null },
      });
      const outsider = await thirdPerson();
      const read = await retirement(outsider.token);
      expect(read.status).toBe(404);
      expect(JSON.stringify(read.body)).not.toContain("40000");
      for (const value of [1, null]) {
        const res = await setTarget(outsider.token, value);
        expect(res.status).toBe(404);
        expect(res.body.code).toBe("household_not_found");
      }
      expect(await targets()).toEqual(["40000.50"]);
      for (const value of [-1, "40000", 1.234]) {
        expect((await setTarget(h.tokens.b, value)).status, String(value)).toBe(400);
      }
      expect((await setTarget(h.tokens.b, null)).body).toEqual({ yearlyGbp: null });
      expect(await targets()).toEqual([null]);
      ran("POST /household/retirement-target");
    });

    it("leaving removes the member's retirement sharing and the target; a new household starts with none (G5, G8)", async () => {
      await seedRetirement(USER_A, 1980, 10_000);
      await joinAandB();
      await shareRetirement(h.tokens.a, true);
      await shareRetirement(h.tokens.b, true);
      await setTarget(h.tokens.b, 30_000);
      expect((await h.call("post", "/household/leave", h.tokens.a, {})).status).toBe(200);
      expect(await retirementState()).toEqual([]);
      expect(await targets()).toEqual([]);
      expect((await retirement(h.tokens.b)).status).toBe(404);
      await joinAandB();
      expect(await retirementState()).toEqual([
        { user_id: USER_A, shares_retirement_estimate: false },
        { user_id: USER_B, shares_retirement_estimate: false },
      ]);
      expect((await retirement(h.tokens.b)).body).toEqual({
        members: [],
        combined: null,
        beforeBothRetired: null,
        target: null,
      });
    });

    it("GET /household/child-benefit-charge: one of three words only when both have switched it on", async () => {
      await seedSalary(USER_A, 80_000);
      await seedSalary(USER_B, 70_000);
      await joinAandB();
      const nullBody = (await childBenefitCharge(h.tokens.a)).text;
      expect(JSON.parse(nullBody)).toMatchObject({ higherIncome: null });
      // One switch only: the same null body, byte for byte.
      await shareComparison(h.tokens.a, true);
      expect((await childBenefitCharge(h.tokens.a)).text).toBe(nullBody);
      expect((await childBenefitCharge(h.tokens.b)).text).toBe(nullBody);
      // Both on, but B has no usable saved salary: the same null body again, and nothing stored.
      await h.dataSource.query(`UPDATE user_profiles SET annual_salary = NULL WHERE user_id = $1`, [
        USER_B,
      ]);
      await shareComparison(h.tokens.b, true);
      expect((await childBenefitCharge(h.tokens.a)).text).toBe(nullBody);
      expect(await storedAnswer()).toEqual([{ slot: null, at: null }]);
      await h.dataSource.query(
        `UPDATE user_profiles SET annual_salary = 70000 WHERE user_id = $1`,
        [USER_B],
      );
      // By hand: no pensions, so adjusted net income is the salary; 80,000 > 70,000.
      const a = await childBenefitCharge(h.tokens.a);
      const b = await childBenefitCharge(h.tokens.b);
      expect(a.body.higherIncome).toBe("you");
      expect(b.body.higherIncome).toBe("other");
      for (const res of [a, b]) {
        expect(Object.keys(res.body).sort()).toEqual(["higherIncome", "taxYear"]);
        expect(res.text).not.toContain("80000");
        expect(res.text).not.toContain("70000");
      }
      const outsider = await thirdPerson();
      const res = await childBenefitCharge(outsider.token);
      expect(res.status).toBe(404);
      expect(res.body.code).toBe("household_not_found");
      ran("GET /household/child-benefit-charge");
    });

    it("two people outside the UK get neither estimate, and both come back when they return", async () => {
      await seedRetirement(USER_A, 1980, 10_000);
      await seedRetirement(USER_B, 1985, 8000);
      await h.dataSource.query(
        `UPDATE user_profiles
         SET annual_salary = CASE user_id WHEN $1 THEN 80000 ELSE 70000 END,
             employment_type = 'employed', tax_region = 'ENGLAND',
             pension_percent = 0, is_salary_sacrifice = false`,
        [USER_A],
      );
      await joinAandB();
      for (const token of [h.tokens.a, h.tokens.b]) {
        await shareRetirement(token, true);
        await shareComparison(token, true);
      }
      const inUk = await retirement(h.tokens.a);
      expect(inUk.body.members).toHaveLength(2);
      expect((await childBenefitCharge(h.tokens.a)).body.higherIncome).toBe("you");
      for (const user of [USER_A, USER_B]) {
        await setCountry(user, "IE");
      }
      for (const token of [h.tokens.a, h.tokens.b]) {
        const res = await retirement(token);
        expect(res.status).toBe(200);
        expect(res.body).toEqual({
          members: [],
          combined: null,
          beforeBothRetired: null,
          target: null,
        });
        const charge = await childBenefitCharge(token);
        expect(charge.status).toBe(200);
        expect(charge.body.higherIncome).toBeNull();
      }
      // Their own choices are kept, so the same figures are there again on a move back.
      for (const user of [USER_A, USER_B]) {
        await setCountry(user, "GB");
      }
      expect((await retirement(h.tokens.a)).body).toEqual(inUk.body);
      expect((await childBenefitCharge(h.tokens.a)).body.higherIncome).toBe("you");
    });

    it("the comparison switch is the caller's own choice only: B cannot change A's (G2, G6)", async () => {
      await joinAandB();
      expect((await shareComparison(h.tokens.b, true)).body).toEqual({
        sharesIncomeComparison: true,
      });
      expect(await comparisonState()).toEqual([
        { user_id: USER_A, shares_income_comparison: false },
        { user_id: USER_B, shares_income_comparison: true },
      ]);
      for (const shares of ["false", 0, null]) {
        expect((await shareComparison(h.tokens.b, shares)).status, String(shares)).toBe(400);
      }
      expect((await getHousehold(h.tokens.b)).household.sharesIncomeComparison).toBe(true);
      expect((await getHousehold(h.tokens.a)).household.sharesIncomeComparison).toBe(false);
      const outsider = await thirdPerson();
      const res = await shareComparison(outsider.token, true);
      expect(res.status).toBe(404);
      expect(res.body.code).toBe("household_not_found");
      ran("POST /household/income-comparison-sharing");
    });

    it("the answer is worked out at most once every 30 days, and switching off and on keeps it (DPIA 12B)", async () => {
      await seedSalary(USER_A, 80_000);
      await seedSalary(USER_B, 70_000);
      await joinAandB();
      await shareComparison(h.tokens.a, true);
      await shareComparison(h.tokens.b, true);
      expect((await childBenefitCharge(h.tokens.a)).body.higherIncome).toBe("you");
      // A's own slot is 1 (the inviter), stored with the time it was worked out.
      const [first] = await storedAnswer();
      expect(first?.slot).toBe(1);
      expect(first?.at).toBeInstanceOf(Date);
      // A drops their saved salary below B's (60,000 < 70,000): within 30 days nothing changes,
      // the salary removed from B changes nothing, and neither does switching off and on.
      await h.dataSource.query(
        `UPDATE user_profiles SET annual_salary = 60000 WHERE user_id = $1`,
        [USER_A],
      );
      expect((await childBenefitCharge(h.tokens.a)).body.higherIncome).toBe("you");
      expect((await childBenefitCharge(h.tokens.b)).body.higherIncome).toBe("other");
      await shareComparison(h.tokens.a, false);
      expect((await childBenefitCharge(h.tokens.a)).body.higherIncome).toBeNull();
      await shareComparison(h.tokens.a, true);
      expect((await childBenefitCharge(h.tokens.a)).body.higherIncome).toBe("you");
      expect(await storedAnswer()).toEqual([first]);
      // Thirty days on, it is worked out again from the saved salaries and stored.
      await h.dataSource.query(
        `UPDATE households SET income_comparison_worked_out_at = income_comparison_worked_out_at - interval '30 days'`,
      );
      expect((await childBenefitCharge(h.tokens.a)).body.higherIncome).toBe("other");
      expect((await childBenefitCharge(h.tokens.b)).body.higherIncome).toBe("you");
      const [second] = await storedAnswer();
      expect(second?.slot).toBe(2);
      expect(second?.at?.getTime()).toBeGreaterThan(first?.at?.getTime() ?? Infinity);
    });

    it("leaving clears the stored answer: a new household works it out afresh (G5, G8)", async () => {
      await seedSalary(USER_A, 80_000);
      await seedSalary(USER_B, 70_000);
      await joinAandB();
      await shareComparison(h.tokens.a, true);
      await shareComparison(h.tokens.b, true);
      expect((await childBenefitCharge(h.tokens.a)).body.higherIncome).toBe("you");
      expect((await h.call("post", "/household/leave", h.tokens.b, {})).status).toBe(200);
      expect(await storedAnswer()).toEqual([]);
      await h.dataSource.query(
        `UPDATE user_profiles SET annual_salary = 60000 WHERE user_id = $1`,
        [USER_A],
      );
      await joinAandB();
      await shareComparison(h.tokens.a, true);
      await shareComparison(h.tokens.b, true);
      expect((await childBenefitCharge(h.tokens.a)).body.higherIncome).toBe("other");
    });

    it("leaving removes the comparison switch; a new household starts with it off (G5, G8)", async () => {
      await joinAandB();
      await shareComparison(h.tokens.a, true);
      await shareComparison(h.tokens.b, true);
      expect((await h.call("post", "/household/leave", h.tokens.a, {})).status).toBe(200);
      expect(await comparisonState()).toEqual([]);
      expect((await childBenefitCharge(h.tokens.b)).status).toBe(404);
      await joinAandB();
      expect(await comparisonState()).toEqual([
        { user_id: USER_A, shares_income_comparison: false },
        { user_id: USER_B, shares_income_comparison: false },
      ]);
    });

    it("POST /household/shared-budget-lines: the caller's own spending line, off by default (G2)", async () => {
      const mine = await addLine(USER_A, { name: "A water" });
      await joinAandB();
      expect(await sharedLines()).toEqual([]);
      for (let i = 0; i < 2; i++) {
        const res = await shareLine(h.tokens.a, mine.id);
        expect(res.status).toBe(200);
        expect(res.body).toEqual({ line: mine.id, shared: true });
      }
      expect(await sharedLines()).toEqual([{ budget_entry_id: mine.id, user_id: USER_A }]);
      expect((await shareLine(h.tokens.a, mine.id, false)).body).toEqual({
        line: mine.id,
        shared: false,
      });
      expect(await sharedLines()).toEqual([]);
      const outsider = await thirdPerson();
      const theirs = await addLine(outsider.id, { name: "C water" });
      for (const line of [theirs.id, "housing"]) {
        const res = await shareLine(outsider.token, line);
        expect(res.status).toBe(404);
        expect(res.body.code).toBe("household_not_found");
      }
      expect((await budget(outsider.token)).body.code).toBe("household_not_found");
    });

    it("another person's line and an income line get the missing-id 404; nothing is written (G2, G6)", async () => {
      const bLine = await addLine(USER_B, { name: "B water" });
      const aPay = await addLine(USER_A, { name: "A pay", category: "income", isIncome: true });
      await joinAandB();
      const missing = await shareLine(h.tokens.a, MISSING_ID);
      expect(missing.status).toBe(404);
      for (const [id, shared] of [
        [bLine.id, true],
        [bLine.id, false],
        [aPay.id, true],
      ] as const) {
        const res = await shareLine(h.tokens.a, id, shared);
        expect(res.status, `${id} ${shared}`).toBe(404);
        expect(sansRequestId(res.body)).toEqual(sansRequestId(missing.body));
      }
      expect(await sharedLines()).toEqual([]);
      expect((await shareLine(h.tokens.b, bLine.id)).status).toBe(200);
      expect((await shareLine(h.tokens.a, bLine.id, false)).status).toBe(404);
      expect(await sharedLines()).toEqual([{ budget_entry_id: bLine.id, user_id: USER_B }]);
      ran("POST /household/shared-budget-lines");
    });

    it("GET /household/budget: only shared lines, joint at the owner's share, and shared breathing room (G3)", async () => {
      const water = await addLine(USER_A, { name: "A water", amount: 40 });
      await addLine(USER_A, { name: "A secret", amount: 987.65 });
      await addLine(USER_A, { name: "A pay", category: "income", isIncome: true, amount: 4321.09 });
      const rent = await addLine(USER_B, {
        name: "B rent",
        category: "housing",
        amount: 1200,
        ownership: "joint",
        sharePercent: 50,
        notes: "B note",
      });
      await addLine(USER_B, { name: "B secret", amount: 777.77 });
      const saver = await addAccount(USER_B, { name: "B saver", type: "Saving", balance: 6400 });
      await addAccount(USER_B, { name: "B hidden", type: "Saving", balance: 5555.55 });
      await joinAandB();
      await shareLine(h.tokens.a, water.id);
      await shareLine(h.tokens.b, rent.id);
      const before = await budget(h.tokens.a);
      expect(before.status).toBe(200);
      expect(before.body.breathingRoom).toBeNull();
      expect(before.body.breathingRoomMissing).toBe("savings");
      await shareAccount(h.tokens.b, saver.id);

      const res = await budget(h.tokens.a);
      // By hand: 40 + 1,200 x 50% = 640. Breathing room: 6,400 / 640 = 10 months.
      expect(res.body).toMatchObject({
        lines: [
          { line: water.id, name: "A water", monthly: 40, joint: false, addedBy: "you" },
          { line: null, name: "B rent", monthly: 600, joint: true, addedBy: "other" },
        ],
        totalMonthly: 640,
        countsJointLines: true,
        breathingRoom: { months: 10, moneyToDrawOn: 6400, monthlyEssentials: 640 },
        breathingRoomMissing: null,
      });
      // A's own list has A's unshared line and no pay, and nothing at all of B's.
      expect(
        arrayField(res.body, "yours").map((l) => [stringField(l, "name"), objectField({ l }, "l")]),
      ).toEqual([
        ["A water", expect.objectContaining({ shared: true, monthly: 40 })],
        ["A secret", expect.objectContaining({ shared: false, monthly: 987.65 })],
      ]);
      for (const hidden of [
        "B secret",
        "777.77",
        "B hidden",
        "5555.55",
        "B note",
        rent.id,
        USER_B,
      ]) {
        expect(res.text, hidden).not.toContain(hidden);
      }
      const theirs = await budget(h.tokens.b);
      expect(theirs.body.totalMonthly).toBe(640);
      expect(theirs.body.breathingRoom).toEqual(res.body.breathingRoom);
      for (const hidden of ["A secret", "987.65", "A pay", "4321.09", water.id, USER_A]) {
        expect(theirs.text, hidden).not.toContain(hidden);
      }
      ran("GET /household/budget");
    });

    it("the added housing line is shared by its own switch, only by its owner (G2, G6)", async () => {
      const profiles = h.dataSource.getRepository(UserProfile);
      await profiles.save(
        profiles.create({ userId: USER_A, housingStatus: "renting", monthlyHousingCost: 950 }),
      );
      // Budget adds the housing line once there is a budget: here, one line of pay.
      await addLine(USER_A, { name: "A pay", category: "income", isIncome: true });
      await joinAandB();
      const listed = await budget(h.tokens.a);
      expect(listed.body.lines).toEqual([]);
      expect(listed.body.yours).toMatchObject([{ line: "housing", monthly: 950, shared: false }]);
      // B sharing their own housing line shares nothing of A's.
      await shareLine(h.tokens.b, "housing");
      expect((await budget(h.tokens.b)).body.lines).toEqual([]);
      await shareLine(h.tokens.a, "housing");
      expect((await budget(h.tokens.b)).body.lines).toMatchObject([
        { line: null, monthly: 950, addedBy: "other" },
      ]);
      await shareLine(h.tokens.a, "housing", false);
      expect((await budget(h.tokens.b)).body.lines).toEqual([]);
    });

    it("a line changed to income stops being shown, and a share row cannot leak another's line", async () => {
      const mine = await addLine(USER_A, { name: "A side" });
      const bLine = await addLine(USER_B, { name: "B private" });
      await joinAandB();
      await shareLine(h.tokens.a, mine.id);
      expect((await budget(h.tokens.b)).body.lines).toHaveLength(1);
      await h.dataSource.query(`UPDATE budget_entries SET is_income = true WHERE id = $1`, [
        mine.id,
      ]);
      expect((await budget(h.tokens.b)).body.lines).toEqual([]);
      // Its share went with the change, so turning it back does not show it again without asking.
      expect(await sharedLines()).toEqual([]);
      await h.dataSource.query(`UPDATE budget_entries SET is_income = false WHERE id = $1`, [
        mine.id,
      ]);
      expect((await budget(h.tokens.b)).body.lines).toEqual([]);
      // Straight into the table: a row by A naming B's line shows it to neither.
      await h.dataSource.query(
        `INSERT INTO household_shared_budget_entries (household_id, budget_entry_id, user_id)
         SELECT household_id, $1, user_id FROM household_members WHERE user_id = $2`,
        [bLine.id, USER_A],
      );
      expect((await budget(h.tokens.a)).body.lines).toEqual([]);
      expect((await budget(h.tokens.b)).body.lines).toEqual([]);
    });

    it("after leaving, every shared line is gone and a new household starts with none (G5, G8)", async () => {
      const aLine = await addLine(USER_A, { name: "A water" });
      const bLine = await addLine(USER_B, { name: "B water" });
      await joinAandB();
      await shareLine(h.tokens.a, aLine.id);
      await shareLine(h.tokens.a, "housing");
      await shareLine(h.tokens.b, bLine.id);
      expect((await h.call("post", "/household/leave", h.tokens.b, {})).status).toBe(200);
      expect(await sharedLines()).toEqual([]);
      expect((await budget(h.tokens.a)).status).toBe(404);
      await joinAandB();
      for (const token of [h.tokens.a, h.tokens.b]) {
        const { body } = await budget(token);
        expect(body.lines).toEqual([]);
        expect(arrayField(body, "yours").map((l) => objectField({ l }, "l"))).toEqual([
          expect.objectContaining({ shared: false }),
        ]);
      }
      const housing = await h.dataSource.query(
        `SELECT 1 FROM household_members WHERE shares_housing_line`,
      );
      expect(housing).toEqual([]);
    });

    it("GET /household/check-in: only the other member's shared joint accounts, and this month's balance (G3, G4)", async () => {
      await addAccount(USER_A, {
        name: "A joint",
        type: "Current",
        balance: 5,
        ownership: "joint",
      });
      const joint = await addAccount(USER_B, {
        name: "B joint",
        type: "Current",
        balance: 900,
        ownership: "joint",
      });
      const loan = await addAccount(USER_B, {
        name: "B loan",
        type: "Loan",
        balance: -333,
        ownership: "joint",
      });
      const sole = await addAccount(USER_B, { name: "B sole", type: "Current", balance: 111.11 });
      const unshared = await addAccount(USER_B, {
        name: "B secret",
        type: "Current",
        balance: 777.77,
        ownership: "joint",
      });
      await joinAandB();
      for (const { id } of [joint, loan, sole]) {
        await shareAccount(h.tokens.b, id);
      }
      const read = await checkIn(h.tokens.a);
      expect(read.status).toBe(200);
      // Neither record has a balance for this month: the saved one is not offered as if it did.
      expect(read.body).toEqual({
        month: getUkCalendarDate(new Date()).slice(0, 7),
        accounts: [
          { ref: expect.any(String), name: "B joint", type: "Current", balance: null },
          { ref: expect.any(String), name: "B loan", type: "Loan", balance: null },
        ],
        matches: [],
      });
      const today = getUkCalendarDate(new Date());
      const [year, month] = [Number(today.slice(0, 4)), Number(today.slice(5, 7))];
      const details = (
        id: string,
        at: { year: number; month: number },
        value: number,
        source: string,
      ) =>
        h.dataSource.query(
          `INSERT INTO account_details (account_id, user_id, year, month, value, as_of_date, source)
           VALUES ($1, $2, $3, $4, $5, make_date($3, $4, 1), $6)
           ON CONFLICT (account_id, year, month) DO UPDATE SET value = $5, source = $6`,
          [id, USER_B, at.year, at.month, value, source],
        );
      // Neither last month's balance, an estimate nor the balance an account was added with counts.
      const last = month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 };
      await details(joint.id, last, 555, "manual");
      const nothingOffered = [{ balance: null }, { balance: null }];
      const offered = async () => arrayField((await checkIn(h.tokens.a)).body, "accounts");
      expect(await offered()).toMatchObject(nothingOffered);
      for (const source of ["calculated", "backfill"]) {
        await details(joint.id, { year, month }, 556, source);
        expect(await offered(), source).toMatchObject(nothingOffered);
      }
      for (const [account, value] of [
        [joint, 912.34],
        [loan, -320],
        [unshared, 888.88],
      ] as const) {
        await details(account.id, { year, month }, value, "manual");
      }
      const now = await checkIn(h.tokens.a);
      // A debt reads as the positive amount owed, as the check-in shows it.
      expect(now.body.accounts).toMatchObject([
        { name: "B joint", balance: 912.34 },
        { name: "B loan", balance: 320 },
      ]);
      // A month from before the sharing began stays private until its owner shares past balances.
      const since = (from: string, past: boolean) =>
        h.dataSource.query(
          `UPDATE household_shared_accounts SET shares_from = $2::date, includes_past = $3
           WHERE account_id = $1`,
          [joint.id, from, past],
        );
      await since(`${year + 1}-01-01`, false);
      expect((await offered())[0]).toMatchObject({ name: "B joint", balance: null });
      await since(`${year + 1}-01-01`, true);
      expect((await offered())[0]).toMatchObject({ name: "B joint", balance: 912.34 });
      for (const hidden of [
        "B sole",
        "B secret",
        "888.88",
        "777.77",
        joint.id,
        loan.id,
        unshared.id,
        USER_B,
      ]) {
        expect(now.text, hidden).not.toContain(hidden);
      }
      // The caller's own shared accounts are never offered back to them.
      expect((await checkIn(h.tokens.b)).body).toMatchObject({ accounts: [], matches: [] });
      const outsider = await checkIn((await thirdPerson()).token);
      expect(outsider.status).toBe(404);
      expect(outsider.body.code).toBe("household_not_found");
      ran("GET /household/check-in");
    });

    it("POST /household/account-matches: the caller's own joint account to a shared one; every refusal is one 404 (G2, G3)", async () => {
      const joint = { type: "Current", balance: 1, ownership: "joint" } as const;
      const mine = await addAccount(USER_A, { name: "A joint", ...joint });
      const mySole = await addAccount(USER_A, { name: "A sole", type: "Current", balance: 1 });
      const myLoan = await addAccount(USER_A, {
        ...joint,
        name: "A loan",
        type: "Loan",
        balance: -1,
      });
      const theirs = await addAccount(USER_B, { name: "B joint", ...joint });
      const other = await addAccount(USER_B, { name: "B other", ...joint });
      await joinAandB();
      await shareAccount(h.tokens.a, mine.id);
      await shareAccount(h.tokens.b, theirs.id);
      await shareAccount(h.tokens.b, other.id);
      const [first, second] = await refsFor(h.tokens.a);
      const [ownRef] = await refsFor(h.tokens.b);
      const missing = await match(h.tokens.a, MISSING_ID, first);
      expect(missing.status).toBe(404);
      for (const [why, account, ref] of [
        ["another person's account", theirs.id, first],
        ["not joint", mySole.id, first],
        ["another kind", myLoan.id, first],
        ["an unknown reference", mine.id, MISSING_ID],
        ["the caller's own share", mine.id, ownRef],
        ["the other person's account, to remove", theirs.id, null],
      ] as const) {
        const res = await match(h.tokens.a, account, ref);
        expect(res.status, why).toBe(404);
        expect(sansRequestId(res.body), why).toEqual(sansRequestId(missing.body));
      }
      // Another currency: neither listed nor matched, though the account is shared and joint.
      await h.dataSource.query(`UPDATE accounts SET currency = 'EUR' WHERE id = $1`, [other.id]);
      expect(await refsFor(h.tokens.a)).toHaveLength(1);
      const [{ share_ref: otherRef }] = await h.dataSource.query(
        `SELECT share_ref FROM household_shared_accounts WHERE account_id = $1`,
        [other.id],
      );
      expect((await match(h.tokens.a, mine.id, otherRef)).status).toBe(404);
      await h.dataSource.query(`UPDATE accounts SET currency = 'GBP' WHERE id = $1`, [other.id]);
      expect(await matchRows()).toEqual([]);

      for (const ref of [first, second]) {
        expect((await match(h.tokens.a, mine.id, ref)).body).toEqual({ accountId: mine.id, ref });
      }
      expect((await checkIn(h.tokens.a)).body.matches).toEqual([
        { accountId: mine.id, ref: second },
      ]);
      // The other member is never told of it.
      expect((await checkIn(h.tokens.b)).body.matches).toEqual([]);
      expect((await match(h.tokens.a, mine.id, null)).status).toBe(200);
      expect(await matchRows()).toEqual([]);
      const outsider = await thirdPerson();
      expect((await match(outsider.token, mine.id, first)).body.code).toBe("household_not_found");
      ran("POST /household/account-matches");
    });

    it("closed accounts are in no check-in: the other's match ends, the person's own waits for a reopening", async () => {
      const joint = { type: "Current", balance: 1, ownership: "joint" } as const;
      const mine = await addAccount(USER_A, { name: "A joint", ...joint });
      const theirs = await addAccount(USER_B, { name: "B joint", ...joint });
      await joinAandB();
      await shareAccount(h.tokens.b, theirs.id);
      const [ref] = await refsFor(h.tokens.a);
      await match(h.tokens.a, mine.id, ref);
      const setClosed = async (token: string, id: string, closed: boolean) =>
        expect((await h.call("patch", `/accounts/${id}`, token, { closed })).status).toBe(200);

      // The person's own, their only joint account: nothing to offer, and no new match on it.
      await setClosed(h.tokens.a, mine.id, true);
      expect((await checkIn(h.tokens.a)).body).toMatchObject({ accounts: [], matches: [] });
      expect((await match(h.tokens.a, mine.id, ref)).status).toBe(404);
      await setClosed(h.tokens.a, mine.id, false);
      expect((await checkIn(h.tokens.a)).body.matches).toEqual([{ accountId: mine.id, ref }]);

      // The other's: it stops being shared, which takes the match with it, for good.
      await setClosed(h.tokens.b, theirs.id, true);
      expect((await checkIn(h.tokens.a)).body).toMatchObject({ accounts: [], matches: [] });
      expect(await matchRows()).toEqual([]);
      await setClosed(h.tokens.b, theirs.id, false);
      expect(await refsFor(h.tokens.a)).toEqual([]);
    });

    it("a match ends when the other stops sharing or either leaves, and sharing again does not bring it back (G5)", async () => {
      const joint = { type: "Current", balance: 1, ownership: "joint" } as const;
      const mine = await addAccount(USER_A, { name: "A joint", ...joint });
      const theirs = await addAccount(USER_B, { name: "B joint", ...joint });
      await joinAandB();
      await shareAccount(h.tokens.b, theirs.id);
      const [ref] = await refsFor(h.tokens.a);
      await match(h.tokens.a, mine.id, ref);
      expect(await matchRows()).toHaveLength(1);
      await shareAccount(h.tokens.b, theirs.id, false);
      expect(await matchRows()).toEqual([]);
      expect((await checkIn(h.tokens.a)).body).toMatchObject({ accounts: [], matches: [] });
      await shareAccount(h.tokens.b, theirs.id);
      const [again] = await refsFor(h.tokens.a);
      expect(again).not.toBe(ref);
      expect((await match(h.tokens.a, mine.id, ref)).status).toBe(404);
      expect((await match(h.tokens.a, mine.id, again)).status).toBe(200);
      // An account that stops being joint is neither offered nor matched.
      await h.dataSource.query(`UPDATE accounts SET ownership = 'sole' WHERE id = $1`, [theirs.id]);
      expect((await checkIn(h.tokens.a)).body).toMatchObject({ accounts: [], matches: [] });
      expect((await h.call("post", "/household/leave", h.tokens.b, {})).status).toBe(200);
      expect(await matchRows()).toEqual([]);
      expect((await checkIn(h.tokens.a)).body.code).toBe("household_not_found");
    });

    it("rate limits: five previews or accepts an hour per person and per address", async () => {
      /** A preview or accept sent as if from the browser address `ip` (signed by the web). */
      const from = (ip: string, route: "preview" | "accept", token: string) =>
        h
          .call("post", `/household/invitations/${route}`, token, { token: unknownToken() })
          .set(CLIENT_IP_HEADER, ip)
          .set(CLIENT_IP_SIG_HEADER, signClientIp(CLIENT_IP_KEY, ip));
      const [first, second, third] = ["203.0.113.11", "203.0.113.22", "203.0.113.33"];
      for (let i = 0; i < 5; i++) {
        expect((await from(first, "preview", h.tokens.b)).status).toBe(410);
      }
      // Per person: from an address with nothing counted, B is still limited.
      expect((await from(second, "accept", h.tokens.b)).status).toBe(429);
      // Per address: another account at the first address cannot accept (probe tokens) either.
      const c = await thirdPerson();
      expect((await from(first, "accept", c.token)).status).toBe(429);
      // Neither: that person at a third address is not.
      expect((await from(third, "preview", c.token)).status).toBe(410);
    });

    it("rate limits: ten new links an hour per person", async () => {
      for (let i = 0; i < 10; i++) {
        await createLink(h.tokens.a);
      }
      expect((await h.call("post", "/household/invitations", h.tokens.a, {})).status).toBe(429);
      expect((await h.call("post", "/household/invitations", h.tokens.b, {})).status).toBe(201);
    });
  });

  const mint = async (token: string) => {
    const res = await h.call("post", "/mcp-tokens", token, { name: "agent", expiryDays: 30 });
    expect(res.status).toBe(201);
    return parseBody(CreateMcpTokenResponse, res.body).rawToken;
  };

  const mcpCall = (pat: string, body: object) =>
    request(h.app.getHttpServer())
      .post("/mcp")
      .set("Accept", "application/json, text/event-stream")
      .set("Authorization", `Bearer ${pat}`)
      .set("Content-Type", "application/json")
      .send(body);

  const toolNames = async (pat: string): Promise<Array<string>> => {
    const res = await mcpCall(pat, { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} });
    expect(res.status).toBe(200);
    const rpc: unknown = JSON.parse(rpcText(res));
    return arrayField(objectField(rpc, "result"), "tools")
      .map((t) => stringField(t, "name"))
      .sort();
  };

  describe("AI connections see nothing new (G9)", () => {
    it("the tool list is the same with the switch on or off, and names no household", async () => {
      const pat = await mint(h.tokens.b);
      off();
      const whenOff = await toolNames(pat);
      on();
      await joinAandB();
      const whenOn = await toolNames(pat);
      expect(whenOn).toEqual(whenOff);
      expect(whenOn.length).toBeGreaterThan(3);
      expect(whenOn.filter((n) => /household|partner|shared/i.test(n))).toEqual([]);
    });

    it("B's AI connection reads none of A's shared joint accounts", async () => {
      const marker = `A shared ${randomBytes(4).toString("hex")}`;
      const theirs = await addAccount(USER_A, {
        name: marker,
        ownership: "joint",
        balance: 4321.09,
      });
      const own = await addAccount(USER_B, {
        name: "B own joint",
        ownership: "joint",
        balance: 10,
      });
      await joinAandB();
      await shareAccount(h.tokens.a, theirs.id);
      await shareAccount(h.tokens.b, own.id);
      expect((await view(h.tokens.b)).body.accounts).toHaveLength(2);
      const pat = await mint(h.tokens.b);
      for (const name of ["list_accounts", "get_financial_snapshot"]) {
        const res = await mcpCall(pat, {
          jsonrpc: "2.0",
          id: 3,
          method: "tools/call",
          params: { name, arguments: {} },
        });
        expect(res.status, name).toBe(200);
        const text = rpcText(res);
        expect(text, name).not.toContain(marker);
        expect(text, name).not.toContain("4321.09");
        expect(text, name).not.toContain(USER_A);
      }
      const accounts = await mcpCall(pat, {
        jsonrpc: "2.0",
        id: 4,
        method: "tools/call",
        params: { name: "list_accounts", arguments: {} },
      });
      // Exactly one account, B's own: its £10 counted at the default joint share of 50% is £5
      // (10 x 0.5). A's £4,321.09 at 50% would be £2,160.55 (2,160.545 to the penny): not there.
      const first = arrayField(objectField(JSON.parse(rpcText(accounts)), "result"), "content")[0];
      const listed = objectField(
        JSON.parse(first === undefined ? "{}" : stringField(first, "text")),
        "result",
      );
      expect(numberField(listed, "returnedCount")).toBe(1);
      expect(arrayField(listed, "accounts").map((a) => numberField(a, "balanceGbp"))).toEqual([5]);
      expect(rpcText(accounts)).not.toContain("2160.55");
    });
  });
});
