import "reflect-metadata";
import { randomUUID } from "node:crypto";
import { AccountExportDocument, TermsStatusResponse } from "@flump/api-contract";
import { In } from "typeorm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { Account } from "../../src/entities/account.entity";
import { BudgetEntry } from "../../src/entities/budget-entry.entity";
import { PayHistoryEntry } from "../../src/entities/pay-history-entry.entity";
import { PayHoursEntry } from "../../src/entities/pay-hours-entry.entity";
import { TaxRecord } from "../../src/entities/tax-record.entity";
import { TermsAcceptance } from "../../src/entities/terms-acceptance.entity";
import { UserProfile } from "../../src/entities/user-profile.entity";
import { USER_IDENTITY_ADAPTER } from "../../src/identity/identity.adapter";
import type { WorkOSIdentityAdapter } from "../../src/identity/identity.adapter";
import { InMemoryMailer, MAILER } from "../../src/mail/mailer";
import { AccountDeletionService } from "../../src/modules/privacy/account-deletion.service";
import { newestPair } from "../../src/modules/profile/terms-acceptance.service";
import { resolveDbTestMode } from "../../src/testing/dbTestMode";
import { ROUTE_MATRIX } from "./matrix";
import {
  bootAuthzHarness,
  expectProbeRejected,
  probeBody,
  truncateAll,
  USER_A,
  USER_B,
} from "./support";
import type { AuthzHarness } from "./support";

// Migrations run on boot; see support.ts.
vi.mock("../../src/config/typeorm.options", async (importOriginal) =>
  (await import("./support.js")).withMigrations(await importOriginal()),
);

/**
 * User-profile controller IDOR matrix (E20-N23), real AppModule on real Postgres.
 *
 * Every route here acts on the caller's own profile (the user id comes from the token, there is
 * no id in the path), so the cross-user cases are: B's call, with a body carrying A's { id,
 * userId }, changes only B's data; B's reset wipes only B's data; and the password reset targets
 * the caller's own address, never one named in the body. No token or an expired one gets 401.
 */
const dbMode = resolveDbTestMode(process.env);

// Sample WorkOS session ids, built at runtime.
const sessionOf = (who: string) => ["session", who, "sample"].join("_");

describe.skipIf(dbMode === "skip")("authz: user-profile controller (real Postgres)", () => {
  let h: AuthzHarness;
  const exercised = new Set<string>();
  const ran = (key: string, kind: "authn" | "idor" = "idor") => exercised.add(`${key}:${kind}`);

  let profileAId: string;

  const profiles = () => h.dataSource.getRepository(UserProfile);
  const payHistory = () => h.dataSource.getRepository(PayHistoryEntry);
  const hours = () => h.dataSource.getRepository(PayHoursEntry);
  const accounts = () => h.dataSource.getRepository(Account);
  const budget = () => h.dataSource.getRepository(BudgetEntry);
  const auditRowsFor = async (userId: string): Promise<number> => {
    const [row] = await h.dataSource.query(
      `SELECT count(*)::int AS n FROM audit_events WHERE user_id = $1`,
      [userId],
    );
    return row.n;
  };
  const tax = () => h.dataSource.getRepository(TaxRecord);

  // The WorkOS adapter has no client in the test env, so its two reads/writes are replaced.
  const emails: Record<string, string> = { [USER_A]: "a@example.test", [USER_B]: "b@example.test" };
  const lookedUp: Array<string> = [];
  const resetSentTo: Array<string> = [];
  const mailer = new InMemoryMailer();
  const emailChanges: Array<[userId: string, sent: string]> = [];
  const deletedLogins: Array<string> = [];
  const revokedSessions: Array<string> = [];
  const endedOthers: Array<[userId: string, keep: string | undefined]> = [];

  // The newest pair in LEGAL_PAGES (packages/business-details): terms 0.3 with privacy notice 0.9.
  // A person with no agreement is shown it, and the harness users were seeded with it.
  const NEWEST = newestPair();
  /** The pair GET /user-profile/terms-acceptance shows this caller now: the only one POST records. */
  const shownTo = async (token: string) => {
    const status = await h.call("get", "/user-profile/terms-acceptance", token);
    expect(status.status).toBe(200);
    const { terms, privacyNotice } = TermsStatusResponse.parse(status.body);
    return { termsVersion: terms.version, privacyNoticeVersion: privacyNotice.version };
  };

  beforeAll(async () => {
    h = await bootAuthzHarness({
      overrides: (b) => b.overrideProvider(MAILER).useValue(mailer),
    });
    const adapter = h.app.get<WorkOSIdentityAdapter>(USER_IDENTITY_ADAPTER);
    vi.spyOn(adapter, "getUserEmail").mockImplementation(async (userId) => {
      lookedUp.push(userId);
      return emails[userId] ?? null;
    });
    vi.spyOn(adapter, "sendPasswordReset").mockImplementation(async (email) => {
      resetSentTo.push(email);
    });
    vi.spyOn(adapter, "startEmailChange").mockImplementation(async (userId, newEmail) => {
      emailChanges.push([userId, newEmail]);
      return { expiresAt: null };
    });
    vi.spyOn(adapter, "confirmEmailChange").mockImplementation(async (userId, code) => {
      emailChanges.push([userId, code]);
      return "new@example.test";
    });
    vi.spyOn(adapter, "updateName").mockImplementation(async () => undefined);
    vi.spyOn(adapter, "deleteUser").mockImplementation(async (userId) => {
      deletedLogins.push(userId);
    });
    vi.spyOn(adapter, "revokeSession").mockImplementation(async (sessionId) => {
      revokedSessions.push(sessionId);
    });
    vi.spyOn(adapter, "endOtherSessions").mockImplementation(async (userId, keep) => {
      endedOthers.push([userId, keep]);
    });
  }, 60_000);

  afterAll(async () => {
    const expected = Object.entries(ROUTE_MATRIX)
      .filter(([, row]) => row.status === "covered" && row.spec === "user-profile")
      .flatMap(([key]) => [`${key}:authn`, `${key}:idor`])
      .sort();
    expect([...exercised].sort()).toEqual(expected);
    await h?.close();
  });

  beforeEach(async () => {
    await truncateAll(h.dataSource);
    // Tombstones were truncated: drop the guard's cached "erased" answers with them.
    h.app.get(AccountDeletionService).clearErasedCache();
    await h.resetRateLimits();
    lookedUp.length = 0;
    resetSentTo.length = 0;
    emailChanges.length = 0;
    mailer.sent.length = 0;
    deletedLogins.length = 0;
    revokedSessions.length = 0;
    endedOthers.length = 0;
    const patched = await h.call("patch", "/user-profile", h.tokens.a, {
      firstName: "A Secret Name",
      annualSalary: 50_000,
    });
    expect(patched.status).toBe(200);
    profileAId = (await profiles().findOneByOrFail({ userId: USER_A })).id;
  });

  const seedFinancialData = async (token: string, label: string) => {
    expect(
      (
        await h.call("post", "/accounts", token, {
          name: `${label} saver`,
          type: "Saving",
          balance: 10,
        })
      ).status,
    ).toBe(201);
    expect(
      (
        await h.call("post", "/budget-entries", token, {
          category: "housing",
          name: `${label} rent`,
          amount: 5,
        })
      ).status,
    ).toBe(201);
    expect(
      (
        await h.call("post", "/tax-records", token, {
          type: "income",
          source: "paye",
          category: "paye_bonus",
          name: `${label} pay`,
          amount: 5,
          frequency: "one-off",
          date: "2025-04-06",
        })
      ).status,
    ).toBe(201);
  };

  const expectProfileAUntouched = async () => {
    const row = await profiles().findOneByOrFail({ userId: USER_A });
    expect(row.id).toBe(profileAId);
    expect(row.firstName).toBe("A Secret Name");
    expect(Number(row.annualSalary)).toBe(50_000);
    expect(row.hasResetFinancialData).toBeFalsy();
  };

  describe("authentication (every user-profile route)", () => {
    const routes: Array<{
      key: string;
      method: "get" | "post" | "patch" | "delete";
      path: string;
      body?: object;
    }> = [
      { key: "GET /user-profile", method: "get", path: "/user-profile" },
      { key: "GET /user-profile/email", method: "get", path: "/user-profile/email" },
      {
        key: "PATCH /user-profile",
        method: "patch",
        path: "/user-profile",
        body: { firstName: "pwned" },
      },
      {
        key: "POST /user-profile/send-password-reset",
        method: "post",
        path: "/user-profile/send-password-reset",
      },
      {
        key: "POST /user-profile/email-change",
        method: "post",
        path: "/user-profile/email-change",
        body: { newEmail: "new@example.test" },
      },
      {
        key: "POST /user-profile/email-change/confirm",
        method: "post",
        path: "/user-profile/email-change/confirm",
        body: { code: "123456" },
      },
      { key: "POST /session/sign-out", method: "post", path: "/session/sign-out" },
      {
        key: "POST /session/sign-out-everywhere",
        method: "post",
        path: "/session/sign-out-everywhere",
      },
      {
        key: "POST /user-profile/reset-financial-data",
        method: "post",
        path: "/user-profile/reset-financial-data",
      },
      {
        key: "PATCH /user-profile/checklist",
        method: "patch",
        path: "/user-profile/checklist",
        body: { step: "pwned", completed: true },
      },
      {
        key: "DELETE /user-profile",
        method: "delete",
        path: "/user-profile",
        body: { confirmation: "DELETE" },
      },
      { key: "GET /user-profile/export", method: "get", path: "/user-profile/export" },
      { key: "GET /user-profile/export/csv", method: "get", path: "/user-profile/export/csv" },
      {
        key: "GET /user-profile/export/summary",
        method: "get",
        path: "/user-profile/export/summary",
      },
      {
        key: "GET /user-profile/terms-acceptance",
        method: "get",
        path: "/user-profile/terms-acceptance",
      },
      {
        key: "POST /user-profile/terms-acceptance",
        method: "post",
        path: "/user-profile/terms-acceptance",
        body: NEWEST,
      },
      {
        key: "GET /user-profile/legal-documents/:document",
        method: "get",
        path: "/user-profile/legal-documents/terms",
      },
      { key: "GET /user-profile/pay-hours", method: "get", path: "/user-profile/pay-hours" },
      {
        key: "POST /user-profile/pay-hours",
        method: "post",
        path: "/user-profile/pay-hours",
        body: { periodStart: "2026-11-02", periodEnd: "2026-11-08", hours: 30 },
      },
      {
        key: "DELETE /user-profile/pay-hours/:id",
        method: "delete",
        path: `/user-profile/pay-hours/${randomUUID()}`,
      },
      { key: "GET /user-profile/pay-history", method: "get", path: "/user-profile/pay-history" },
      {
        key: "POST /user-profile/pay-history",
        method: "post",
        path: "/user-profile/pay-history",
        body: { startMonth: "2024-04", kind: "salary", amount: 28_000 },
      },
      {
        key: "PATCH /user-profile/pay-history/:id",
        method: "patch",
        path: `/user-profile/pay-history/${randomUUID()}`,
        body: { startMonth: "2024-05" },
      },
      {
        key: "DELETE /user-profile/pay-history/:id",
        method: "delete",
        path: `/user-profile/pay-history/${randomUUID()}`,
      },
    ];

    it.each(routes.map((r) => [r.key, r] as const))(
      "%s: no, expired and dev-bypass tokens get 401, data unchanged",
      async (_key, route) => {
        await seedFinancialData(h.tokens.a, "A");
        for (const token of [undefined, h.tokens.expired, h.tokens.dev]) {
          const res = await h.call(route.method, route.path, token, route.body);
          expect(
            res.status,
            `${route.key} with ${token === undefined ? "no" : token === h.tokens.dev ? "dev-bypass" : "expired"} token`,
          ).toBe(401);
        }
        await expectProfileAUntouched();
        expect(await profiles().count()).toBe(1);
        expect(await accounts().countBy({ userId: USER_A })).toBe(1);
        expect(await budget().countBy({ userId: USER_A })).toBe(1);
        expect(await tax().countBy({ userId: USER_A })).toBe(1);
        expect(lookedUp).toEqual([]);
        expect(resetSentTo).toEqual([]);
        expect(deletedLogins).toEqual([]);
        expect(revokedSessions).toEqual([]);
        ran(route.key, "authn");
      },
    );
  });

  it("GET /user-profile: each caller gets only their own profile", async () => {
    const a = await h.call("get", "/user-profile", h.tokens.a);
    expect(a.status).toBe(200);
    expect(a.body.firstName).toBe("A Secret Name");
    expect(a.body.annualSalary).toBe(50_000);

    const b = await h.call("get", "/user-profile", h.tokens.b);
    expect(b.status).toBe(200);
    expect(b.body.userId).toBe(USER_B);
    expect(b.body.id).not.toBe(profileAId);
    expect(b.body.firstName).toBeNull();
    expect(b.body.annualSalary).toBeNull();
    expect(b.text).not.toContain("A Secret Name");
    await expectProfileAUntouched();
    ran("GET /user-profile");
  });

  it("GET /user-profile/legal-documents/:document: the same words for everyone, and only the two documents", async () => {
    for (const document of ["terms", "privacy"]) {
      const path = `/user-profile/legal-documents/${document}`;
      const a = await h.call("get", path, h.tokens.a);
      const b = await h.call("get", path, h.tokens.b);
      expect(a.status).toBe(200);
      expect(b.body).toEqual(a.body);
      expect(a.text).not.toContain("A Secret Name");
    }
    for (const other of ["plus", "__proto__", USER_A]) {
      const res = await h.call("get", `/user-profile/legal-documents/${other}`, h.tokens.b);
      expect(res.status, other).toBe(400);
    }
    ran("GET /user-profile/legal-documents/:document");
  });

  it("PATCH /user-profile: B's probe body (A's id and userId) is rejected; B edits only B's row", async () => {
    expectProbeRejected(
      await h.call("patch", "/user-profile", h.tokens.b, {
        ...probeBody(profileAId),
        firstName: "B Name",
      }),
    );
    await expectProfileAUntouched();
    const res = await h.call("patch", "/user-profile", h.tokens.b, {
      firstName: "B Name",
      annualSalary: 1,
    });
    expect(res.status).toBe(200);
    expect(res.body.userId).toBe(USER_B);
    expect(res.body.id).not.toBe(profileAId);
    await expectProfileAUntouched();
    const b = await profiles().findOneByOrFail({ userId: USER_B });
    expect(b.firstName).toBe("B Name");
    expect(await profiles().count()).toBe(2);
    ran("PATCH /user-profile");
  });

  it("PATCH /user-profile: a field whose column was dropped in slice 9 is refused and nothing is saved", async () => {
    const before = await profiles().findOneByOrFail({ userId: USER_A });
    const res = await h.call("patch", "/user-profile", h.tokens.a, {
      monthlySavingsTarget: 300,
      annualSalary: 41_000,
    });
    // A clear validation error naming the field, never a 500.
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ code: "validation_failed" });
    expect(res.body.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: "body.monthlySavingsTarget", code: "unrecognized_keys" }),
      ]),
    );
    const after = await profiles().findOneByOrFail({ userId: USER_A });
    expect(after.annualSalary).toEqual(before.annualSalary);
    const got = await h.call("get", "/user-profile", h.tokens.a);
    expect(got.status).toBe(200);
    for (const key of ["hasBuyToLet", "monthlySavingsTarget", "dashboardWidgetSizes"]) {
      expect(got.body).not.toHaveProperty(key);
    }
  });

  it("PATCH /user-profile: displayName and hasSecondIncome are refused, and GET carries neither (system audit slice 9: both columns dropped)", async () => {
    const before = await profiles().findOneByOrFail({ userId: USER_A });
    const res = await h.call("patch", "/user-profile", h.tokens.a, {
      displayName: "Changed Name",
      hasSecondIncome: false,
      annualSalary: 41_000,
    });
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ code: "validation_failed" });
    expect(res.body.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: "body.displayName", code: "unrecognized_keys" }),
        expect.objectContaining({ path: "body.hasSecondIncome", code: "unrecognized_keys" }),
      ]),
    );
    // Refused whole: nothing in the request is saved.
    const after = await profiles().findOneByOrFail({ userId: USER_A });
    expect(after.annualSalary).toBe(before.annualSalary);
    const got = await h.call("get", "/user-profile", h.tokens.a);
    expect(got.status).toBe(200);
    expect(got.body).not.toHaveProperty("displayName");
    expect(got.body).not.toHaveProperty("hasSecondIncome");
    expect(got.text).not.toContain("Changed Name");
  });

  it("PATCH /user-profile/checklist: steps are per user, probe body rejected", async () => {
    const a = await h.call("patch", "/user-profile/checklist", h.tokens.a, {
      step: "connect-bank",
      completed: true,
    });
    expect(a.status).toBe(200);

    expectProbeRejected(
      await h.call("patch", "/user-profile/checklist", h.tokens.b, {
        ...probeBody(profileAId),
        step: "add-budget",
        completed: true,
      }),
    );
    const b = await h.call("patch", "/user-profile/checklist", h.tokens.b, {
      step: "add-budget",
      completed: true,
    });
    expect(b.status).toBe(200);
    expect(b.body.setupChecklistCompletedSteps).toEqual(["add-budget"]);

    expect(
      (await profiles().findOneByOrFail({ userId: USER_A })).setupChecklistCompletedSteps,
    ).toEqual(["connect-bank"]);
    await expectProfileAUntouched();
    ran("PATCH /user-profile/checklist");
  });

  describe("the hours log", () => {
    const week = { periodStart: "2026-11-02", periodEnd: "2026-11-08", hours: 30 };

    it("GET /user-profile/pay-hours: each caller sees only their own stretches", async () => {
      expect((await h.call("post", "/user-profile/pay-hours", h.tokens.a, week)).status).toBe(201);
      const a = await h.call("get", "/user-profile/pay-hours", h.tokens.a);
      expect(a.status).toBe(200);
      expect(a.body.entries).toHaveLength(1);
      const b = await h.call("get", "/user-profile/pay-hours", h.tokens.b);
      expect(b.status).toBe(200);
      expect(b.body).toEqual({ entries: [], loggedHoursAWeek: null });
      ran("GET /user-profile/pay-hours");
    });

    it("POST /user-profile/pay-hours: B's probe body is rejected; B's stretch is B's only", async () => {
      expect((await h.call("post", "/user-profile/pay-hours", h.tokens.a, week)).status).toBe(201);
      expectProbeRejected(
        await h.call("post", "/user-profile/pay-hours", h.tokens.b, {
          ...probeBody(profileAId),
          ...week,
        }),
      );
      // B needs a profile first, as everyone does (the first GET makes it).
      expect((await h.call("get", "/user-profile", h.tokens.b)).status).toBe(200);
      // The same dates as A's: no overlap across people.
      const b = await h.call("post", "/user-profile/pay-hours", h.tokens.b, { ...week, hours: 12 });
      expect(b.status).toBe(201);
      expect(await hours().countBy({ userId: USER_A })).toBe(1);
      expect(await hours().countBy({ userId: USER_B })).toBe(1);
      // A's average stays A's: 30 hours over 7 days x 7 = 30.
      expect(Number((await profiles().findOneByOrFail({ userId: USER_A })).loggedHoursAWeek)).toBe(
        30,
      );
      ran("POST /user-profile/pay-hours");
    });

    it("DELETE /user-profile/pay-hours/:id: B removing A's stretch is a 404 and A's stays", async () => {
      const a = await h.call("post", "/user-profile/pay-hours", h.tokens.a, week);
      const id: string = a.body.entries[0].id;
      const res = await h.call("delete", `/user-profile/pay-hours/${id}`, h.tokens.b);
      expect(res.status).toBe(404);
      expect(await hours().countBy({ id })).toBe(1);
      expect((await h.call("delete", `/user-profile/pay-hours/${id}`, h.tokens.a)).status).toBe(
        200,
      );
      expect(await hours().countBy({ id })).toBe(0);
      ran("DELETE /user-profile/pay-hours/:id");
    });
  });

  describe("the pay history", () => {
    const earlier = { startMonth: "2024-04", kind: "salary", amount: 28_000 };
    const path = "/user-profile/pay-history";
    // A's salary is the pay held now, so its month comes first; B has no pay.
    beforeEach(async () => {
      expect((await h.call("get", "/user-profile", h.tokens.b)).status).toBe(200);
      const [now] = (await h.call("get", path, h.tokens.a)).body.entries;
      const dated = await h.call("patch", `${path}/${now.id}`, h.tokens.a, {
        startMonth: "2025-04",
      });
      expect(dated.status).toBe(200);
    });

    it("GET /user-profile/pay-history: each caller sees only their own pay", async () => {
      expect((await h.call("post", path, h.tokens.a, earlier)).status).toBe(201);
      const a = await h.call("get", path, h.tokens.a);
      expect(a.status).toBe(200);
      expect(a.body.entries).toHaveLength(2);
      const b = await h.call("get", path, h.tokens.b);
      expect(b.status).toBe(200);
      expect(b.body).toEqual({ entries: [] });
      ran("GET /user-profile/pay-history");
    });

    it("POST /user-profile/pay-history: B's probe body is rejected; B's row is B's only", async () => {
      expect((await h.call("post", path, h.tokens.a, earlier)).status).toBe(201);
      expectProbeRejected(
        await h.call("post", path, h.tokens.b, { ...probeBody(profileAId), ...earlier }),
      );
      expect((await h.call("post", path, h.tokens.b, earlier)).status).toBe(201);
      expect(await payHistory().countBy({ userId: USER_A })).toBe(2);
      expect(await payHistory().countBy({ userId: USER_B })).toBe(1);
      ran("POST /user-profile/pay-history");
    });

    it("PATCH and DELETE /user-profile/pay-history/:id: A's row is a 404 to B and stays", async () => {
      const a = await h.call("post", path, h.tokens.a, earlier);
      const id: string = a.body.entries[0].id;
      expect((await h.call("patch", `${path}/${id}`, h.tokens.b, { amount: 1 })).status).toBe(404);
      expect((await h.call("delete", `${path}/${id}`, h.tokens.b)).status).toBe(404);
      expect((await payHistory().findOneByOrFail({ id })).amount).toBe(28_000);
      expectProbeRejected(
        await h.call("patch", `${path}/${id}`, h.tokens.a, {
          ...probeBody(profileAId),
          amount: 27_000,
        }),
      );
      expect((await h.call("patch", `${path}/${id}`, h.tokens.a, { amount: 27_000 })).status).toBe(
        200,
      );
      expect((await payHistory().findOneByOrFail({ id })).amount).toBe(27_000);
      expect((await h.call("delete", `${path}/${id}`, h.tokens.a)).status).toBe(200);
      expect(await payHistory().countBy({ id })).toBe(0);
      ran("PATCH /user-profile/pay-history/:id");
      ran("DELETE /user-profile/pay-history/:id");
    });
  });

  it("POST /user-profile/reset-financial-data: B's reset wipes only B's data", async () => {
    await seedFinancialData(h.tokens.a, "A");
    await seedFinancialData(h.tokens.b, "B");

    expectProbeRejected(
      await h.call("post", "/user-profile/reset-financial-data", h.tokens.b, {
        ...probeBody(profileAId),
        confirmation: "RESET",
      }),
    );
    expect(await accounts().countBy({ userId: USER_B })).toBe(1);
    const res = await h.call("post", "/user-profile/reset-financial-data", h.tokens.b, {
      confirmation: "RESET",
    });
    expect(res.status).toBe(200);
    expect(res.body.profile.userId).toBe(USER_B);

    expect(await accounts().countBy({ userId: USER_B })).toBe(0);
    expect(await budget().countBy({ userId: USER_B })).toBe(0);
    expect(await tax().countBy({ userId: USER_B })).toBe(0);

    expect(await accounts().countBy({ userId: USER_A })).toBe(1);
    expect(await budget().countBy({ userId: USER_A })).toBe(1);
    expect(await tax().countBy({ userId: USER_A })).toBe(1);
    await expectProfileAUntouched();
    ran("POST /user-profile/reset-financial-data");
  });

  it("POST /user-profile/reset-financial-data: without the confirmation phrase is a 400 that wipes nothing", async () => {
    await seedFinancialData(h.tokens.b, "B");
    const res = await h.call("post", "/user-profile/reset-financial-data", h.tokens.b, {});
    expect(res.status).toBe(400);
    expect(await budget().countBy({ userId: USER_B })).toBeGreaterThan(0);
    expect(await tax().countBy({ userId: USER_B })).toBeGreaterThan(0);
  });

  const userIdRows = async (userId: string): Promise<number> => {
    const tables: Array<{ table_name: string }> = await h.dataSource.query(
      `SELECT table_name FROM information_schema.columns
       WHERE table_schema = 'public' AND column_name = 'user_id'`,
    );
    let total = 0;
    for (const { table_name } of tables) {
      const [{ n }] = await h.dataSource.query(
        `SELECT count(*)::int AS n FROM "${table_name}" WHERE user_id = $1`,
        [userId],
      );
      total += n;
    }
    return total;
  };

  it("DELETE /user-profile: B's probe body is rejected; B's deletion erases only B, and B gets no new profile after", async () => {
    await seedFinancialData(h.tokens.a, "A");
    await seedFinancialData(h.tokens.b, "B");
    const aRows = await userIdRows(USER_A);

    // The strict contract (BE-09) rejects the probe body before anything is deleted.
    expectProbeRejected(
      await h.call("delete", "/user-profile", h.tokens.b, {
        ...probeBody(profileAId),
        confirmation: "DELETE",
      }),
    );
    expect(await userIdRows(USER_A)).toBe(aRows);
    expect(deletedLogins).toEqual([]);

    const res = await h.call("delete", "/user-profile", h.tokens.b, { confirmation: "DELETE" });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "deleted" });
    expect(deletedLogins).toEqual([USER_B]);
    expect(await userIdRows(USER_B)).toBe(0);
    expect(await userIdRows(USER_A)).toBe(aRows);
    await expectProfileAUntouched();

    // B's access token is still valid until it expires: no profile row may be recreated from it.
    // 410 account_deleted (not 401, which would loop the web app through sign-in).
    const after = await h.call("get", "/user-profile", h.tokens.b);
    expect(after.status).toBe(410);
    expect(after.body).toMatchObject({
      code: "account_deleted",
      message: "This account has been deleted.",
    });
    expect(await profiles().countBy({ userId: USER_B })).toBe(0);
    // Every other route refuses the erased account too: no write can recreate its data.
    const writes = [
      await h.call("post", "/accounts", h.tokens.b, { name: "x", type: "Saving", balance: 1 }),
      await h.call("post", "/budget-entries", h.tokens.b, {
        category: "housing",
        name: "x",
        amount: 1,
      }),
      await h.call("post", "/mcp-tokens", h.tokens.b, { name: "x" }),
      await h.call("patch", "/user-profile/checklist", h.tokens.b, { step: "x", completed: true }),
    ];
    expect(writes.map((r) => r.status)).toEqual([410, 410, 410, 410]);
    expect(await userIdRows(USER_B)).toBe(0);
    // The deletion route stays open, so a retry still works (idempotent).
    const retry = await h.call("delete", "/user-profile", h.tokens.b, { confirmation: "DELETE" });
    expect(retry.status).toBe(200);
    expect(retry.body).toEqual({ status: "deleted" });
    ran("DELETE /user-profile");
  });

  it("DELETE /user-profile: a wrong phrase is a 400 and a stale sign-in a 403; neither deletes anything", async () => {
    await seedFinancialData(h.tokens.b, "B");
    const before = await userIdRows(USER_B);
    for (const body of [{}, { confirmation: "delete" }, { confirmation: "RESET" }]) {
      const res = await h.call("delete", "/user-profile", h.tokens.b, body);
      expect(res.status).toBe(400);
    }
    const stale = await h.call("delete", "/user-profile", h.tokens.stale, {
      confirmation: "DELETE",
    });
    expect(stale.status).toBe(403);
    expect(stale.body.code).toBe("recent_login_required");
    expect(await userIdRows(USER_B)).toBe(before);
    expect(deletedLogins).toEqual([]);
  });

  it("POST /user-profile/reset-financial-data: a stale sign-in is a 403 that wipes nothing", async () => {
    await seedFinancialData(h.tokens.b, "B");
    const res = await h.call("post", "/user-profile/reset-financial-data", h.tokens.stale, {
      confirmation: "RESET",
    });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe("recent_login_required");
    expect(await budget().countBy({ userId: USER_B })).toBeGreaterThan(0);
  });

  it("GET /user-profile/export/summary: a bare yes or no about the caller's own data only", async () => {
    const summary = async (token: string) => {
      const res = await h.call("get", "/user-profile/export/summary", token);
      expect(res.status).toBe(200);
      expect(res.headers["cache-control"]).toBe("no-store");
      return res.body;
    };
    // Nothing stored for either.
    expect(await summary(h.tokens.b)).toEqual({ hasData: false });
    // A's data says nothing about B.
    await seedFinancialData(h.tokens.a, "A");
    expect(await summary(h.tokens.a)).toEqual({ hasData: true });
    expect(await summary(h.tokens.b)).toEqual({ hasData: false });
    // Bookkeeping alone (the audit row an export writes) is not something to export.
    expect((await h.call("get", "/user-profile/export", h.tokens.b).buffer(true)).status).toBe(200);
    expect(await auditRowsFor(USER_B)).toBeGreaterThan(0);
    expect(await summary(h.tokens.b)).toEqual({ hasData: false });
    // Once B has data of their own, yes.
    await seedFinancialData(h.tokens.b, "B");
    expect(await summary(h.tokens.b)).toEqual({ hasData: true });
    // An erased account gets the same refusal the export gives.
    expect(
      (await h.call("delete", "/user-profile", h.tokens.b, { confirmation: "DELETE" })).status,
    ).toBe(200);
    const erasedSummary = await h.call("get", "/user-profile/export/summary", h.tokens.b);
    const erasedExport = await h.call("get", "/user-profile/export", h.tokens.b);
    expect(erasedSummary.status).toBe(410);
    expect(erasedSummary.status).toBe(erasedExport.status);
    expect(erasedSummary.body.code).toBe(erasedExport.body.code);
    ran("GET /user-profile/export/summary");
  });

  it("GET /user-profile/export: each caller downloads only their own data, as an uncached attachment", async () => {
    await seedFinancialData(h.tokens.a, "A");
    await seedFinancialData(h.tokens.b, "B");

    const res = await h.call("get", "/user-profile/export", h.tokens.b).buffer(true);
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toBe("application/json; charset=utf-8");
    expect(res.headers["content-disposition"]).toMatch(
      /^attachment; filename="flump-export-\d{4}-\d{2}-\d{2}\.json"$/,
    );
    expect(res.headers["cache-control"]).toBe("no-store");
    const text = res.text;
    const doc = AccountExportDocument.parse(JSON.parse(text));
    expect(doc.userId).toBe(USER_B);
    expect(doc.accounts.map((a) => a.name)).toEqual(["B saver"]);
    expect(doc.budgetEntries.map((b) => b.name)).toEqual(["B rent"]);
    expect(doc.taxRecords.map((t) => t.name)).toEqual(["B pay"]);
    expect(text).not.toContain(USER_A);
    expect(text).not.toContain("A Secret Name");
    expect(text).not.toContain("A saver");
    ran("GET /user-profile/export");
  });

  it("GET /user-profile/export/csv: each caller downloads only their own data as RFC 4180 CSV", async () => {
    await seedFinancialData(h.tokens.a, "A");
    await seedFinancialData(h.tokens.b, "B");

    const res = await h.call("get", "/user-profile/export/csv", h.tokens.b).buffer(true);
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toBe("text/csv; charset=utf-8");
    expect(res.headers["content-disposition"]).toMatch(
      /^attachment; filename="flump-export-\d{4}-\d{2}-\d{2}\.csv"$/,
    );
    expect(res.headers["cache-control"]).toBe("no-store");
    const text = res.text;
    expect(text).toContain("section,accounts\r\n");
    expect(text).toContain("B saver");
    expect(text).toContain("B rent");
    expect(text).toContain("B pay");
    expect(text).not.toContain(USER_A);
    expect(text).not.toContain("A Secret Name");
    expect(text).not.toContain("A saver");
    ran("GET /user-profile/export/csv");
  });

  it("POST /user-profile/terms-acceptance: records only the caller's agreement, once per pair", async () => {
    const rows = () =>
      h.dataSource
        .getRepository(TermsAcceptance)
        .find({ where: { userId: In([USER_A, USER_B]) }, order: { userId: "ASC" } });
    await h.dataSource.getRepository(TermsAcceptance).delete({ userId: USER_B });
    const before = await rows();

    // With no row, B is shown the newest pair, the text the legal pages carry.
    const shown = await shownTo(h.tokens.b);
    expect(shown).toEqual(NEWEST);

    // B's probe body (A's id and userId) is rejected and records nothing.
    expectProbeRejected(
      await h.call("post", "/user-profile/terms-acceptance", h.tokens.b, {
        ...probeBody(profileAId),
        ...shown,
      }),
    );
    expect(await rows()).toEqual(before);

    const first = await h.call("post", "/user-profile/terms-acceptance", h.tokens.b, shown);
    expect(first.status).toBe(200);
    expect(first.body).toEqual({ ...shown, recorded: true });
    const again = await h.call("post", "/user-profile/terms-acceptance", h.tokens.b, shown);
    expect(again.status).toBe(200);
    expect(again.body).toEqual({ ...shown, recorded: false });

    const stale = await h.call("post", "/user-profile/terms-acceptance", h.tokens.b, {
      ...shown,
      privacyNoticeVersion: "0.1",
    });
    expect(stale.status).toBe(409);
    expect(stale.body.code).toBe("terms_version_mismatch");

    const after = await rows();
    expect(after.map((r) => [r.userId, r.termsVersionAgreed, r.privacyNoticeVersionShown])).toEqual(
      [
        [USER_A, NEWEST.termsVersion, NEWEST.privacyNoticeVersion],
        [USER_B, NEWEST.termsVersion, NEWEST.privacyNoticeVersion],
      ],
    );
    // A's row is untouched by B's calls.
    expect(after[0]?.acceptedAt).toEqual(before[0]?.acceptedAt);
    await expectProfileAUntouched();
    ran("POST /user-profile/terms-acceptance");
  });

  it("GET /user-profile/terms-acceptance: each caller gets only their own status", async () => {
    const a = await h.call("get", "/user-profile/terms-acceptance", h.tokens.a);
    expect(a.status).toBe(200);
    expect(a.body).toMatchObject({ required: false, agreed: true, firstTime: false });
    expect(a.body.terms).toMatchObject({
      version: NEWEST.termsVersion,
      path: "/terms",
      changed: false,
    });
    expect(a.body.privacyNotice).toMatchObject({
      version: NEWEST.privacyNoticeVersion,
      path: "/privacy",
    });

    const c = await h.call(
      "get",
      "/user-profile/terms-acceptance",
      await h.tokenFor(["user", "terms", "status"].join("_")),
    );
    expect(c.status).toBe(200);
    expect(c.body).toMatchObject({ required: true, agreed: false, firstTime: true });
    ran("GET /user-profile/terms-acceptance");
  });

  // A user outside HARNESS_USERS: no agreement row, and never cached as agreed.
  const fresh = () => h.tokenFor(["user", "no", "terms", String(Date.now())].join("_"));

  describe("an account that has not agreed to the terms", () => {
    it("is refused everywhere else with 403 terms_not_accepted", async () => {
      const token = await fresh();
      for (const path of ["/user-profile", "/budget-entries", "/accounts", "/mcp-tokens"]) {
        const res = await h.call("get", path, token);
        expect(res.status, path).toBe(403);
        expect(res.body.code, path).toBe("terms_not_accepted");
      }
      const write = await h.call("patch", "/user-profile", token, { firstName: "X" });
      expect(write.status).toBe(403);
      expect(write.body.code).toBe("terms_not_accepted");
    });

    it("a brand-new account on the terms screen has nothing to download, and gets no profile row", async () => {
      const userId = ["user", "new", "terms", String(Date.now())].join("_");
      const token = await h.tokenFor(userId);
      // The requests the web app makes after sign-up: the root profile read (refused), the terms
      // status, then the summary for the terms screen.
      expect((await h.call("get", "/user-profile", token)).body.code).toBe("terms_not_accepted");
      expect((await h.call("get", "/user-profile/terms-acceptance", token)).status).toBe(200);
      const summary = await h.call("get", "/user-profile/export/summary", token);
      expect(summary.body).toEqual({ hasData: false });
      expect(await profiles().countBy({ userId })).toBe(0);
    });

    it("can download both exports", async () => {
      const token = await fresh();
      const json = await h.call("get", "/user-profile/export", token).buffer(true);
      expect(json.status).toBe(200);
      expect(JSON.parse(json.text).termsAcceptances).toEqual([]);
      const csv = await h.call("get", "/user-profile/export/csv", token).buffer(true);
      expect(csv.status).toBe(200);
    });

    it("can delete their account", async () => {
      const userId = ["user", "no", "terms", "delete", String(Date.now())].join("_");
      const token = await h.tokenFor(userId);
      const res = await h.call("delete", "/user-profile", token, { confirmation: "DELETE" });
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ status: "deleted" });
      expect(deletedLogins).toContain(userId);
    });

    it("can agree, and is then let through", async () => {
      const token = await fresh();
      expect((await h.call("get", "/budget-entries", token)).status).toBe(403);
      const agreed = await h.call(
        "post",
        "/user-profile/terms-acceptance",
        token,
        await shownTo(token),
      );
      expect(agreed.status).toBe(200);
      expect((await h.call("get", "/budget-entries", token)).status).toBe(200);
    });

    it("is refused a pair the server does not show them, with 409 and no row written", async () => {
      const userId = ["user", "no", "terms", "unshown", String(Date.now())].join("_");
      const token = await h.tokenFor(userId);
      const shown = await shownTo(token);
      // Terms 0.1 is never shown to a first-time person: the /terms page carries only the newest
      // text. Until 25 December 2026 terms 0.1 is also the terms in force.
      expect(shown.termsVersion).not.toBe("0.1");
      const unshown = { ...shown, termsVersion: "0.1" };
      const res = await h.call("post", "/user-profile/terms-acceptance", token, unshown);
      expect(res.status).toBe(409);
      expect(res.body.code).toBe("terms_version_mismatch");
      expect(await h.dataSource.getRepository(TermsAcceptance).countBy({ userId })).toBe(0);
      expect((await h.call("get", "/budget-entries", token)).status).toBe(403);
    });
  });

  it("export and erasure cover the agreement record", async () => {
    const exported = await h.call("get", "/user-profile/export", h.tokens.a).buffer(true);
    expect(JSON.parse(exported.text).termsAcceptances).toEqual([
      expect.objectContaining({
        termsVersionAgreed: NEWEST.termsVersion,
        privacyNoticeVersionShown: NEWEST.privacyNoticeVersion,
      }),
    ]);
    const deleted = await h.call("delete", "/user-profile", h.tokens.a, { confirmation: "DELETE" });
    expect(deleted.status).toBe(200);
    expect(await h.dataSource.getRepository(TermsAcceptance).countBy({ userId: USER_A })).toBe(0);
  });

  it("POST /user-profile/send-password-reset: resolves the caller's own address, body ignored", async () => {
    const res = await h.call("post", "/user-profile/send-password-reset", h.tokens.b, {
      email: emails[USER_A],
      userId: USER_A,
    });
    expect(res.status).toBeLessThan(300);
    expect(lookedUp).toEqual([USER_B]);
    expect(resetSentTo).toEqual([emails[USER_B]]);
    expect(resetSentTo).not.toContain(emails[USER_A]);
    ran("POST /user-profile/send-password-reset");
  });

  it("POST /user-profile/email-change: only ever changes the caller's own address", async () => {
    // Extra keys naming someone else are refused by the contract, not ignored.
    const named = await h.call("post", "/user-profile/email-change", h.tokens.b, {
      newEmail: "new@example.test",
      userId: USER_A,
    });
    expect(named.status).toBe(400);
    expect(emailChanges).toEqual([]);

    const old = await h.call("post", "/user-profile/email-change", h.tokens.stale, {
      newEmail: "new@example.test",
    });
    expect(old.status).toBe(403);
    expect(old.body.code).toBe("recent_login_required");
    expect(emailChanges).toEqual([]);

    const started = await h.call(
      "post",
      `/user-profile/email-change?userId=${USER_A}`,
      h.tokens.b,
      { newEmail: " new@example.test " },
    );
    expect(started.status).toBe(200);
    expect(emailChanges).toEqual([[USER_B, "new@example.test"]]);
    ran("POST /user-profile/email-change");
  });

  it("POST /user-profile/email-change/confirm: the caller's own change, told to their old address", async () => {
    const res = await h.call(
      "post",
      `/user-profile/email-change/confirm?userId=${USER_A}`,
      await h.signIn(USER_B, { sid: sessionOf("b") }),
      { code: "123456" },
    );
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ email: "new@example.test" });
    expect(emailChanges).toEqual([[USER_B, "123456"]]);
    expect(endedOthers).toEqual([[USER_B, sessionOf("b")]]);
    expect(mailer.sent.map((message) => message.to)).toEqual([emails[USER_B]]);
    expect(await auditRowsFor(USER_B)).toBe(1);
    expect(await auditRowsFor(USER_A)).toBe(0);
    ran("POST /user-profile/email-change/confirm");
  });

  it("GET /user-profile/email: resolves only the caller's own address, query and path ids ignored", async () => {
    const res = await h.call(
      "get",
      `/user-profile/email?userId=${USER_A}&id=${profileAId}&email=${encodeURIComponent(emails[USER_A] ?? "")}`,
      h.tokens.b,
    );
    expect(res.status).toBe(200);
    expect(lookedUp).toEqual([USER_B]);
    expect(res.body).toEqual({ email: emails[USER_B] });
    expect(res.body?.email).not.toBe(emails[USER_A]);

    const withPathId = await h.call("get", `/user-profile/email/${USER_A}`, h.tokens.b);
    expect(withPathId.status).toBe(404);
    expect(lookedUp).toEqual([USER_B]);
    ran("GET /user-profile/email");
  });

  it("POST /session/sign-out: ends only the session in the caller's token, body and query ignored", async () => {
    const tokenB = await h.signIn(USER_B, { sid: sessionOf("b") });
    const res = await h
      .call("post", `/session/sign-out?sessionId=${sessionOf("q")}`, tokenB)
      .send({ sessionId: sessionOf("a"), sid: sessionOf("a") });
    expect(res.status).toBe(204);
    expect(res.text).toBe("");
    expect(revokedSessions).toEqual([sessionOf("b")]);

    // A token with no session id: 204 and nothing ended.
    const none = await h.call("post", "/session/sign-out", h.tokens.a);
    expect(none.status).toBe(204);
    expect(revokedSessions).toEqual([sessionOf("b")]);
    ran("POST /session/sign-out");
  });

  it("POST /session/sign-out-everywhere: ends only the caller's sessions, body and query ignored", async () => {
    const tokenB = await h.signIn(USER_B, { sid: sessionOf("b") });
    const res = await h
      .call("post", `/session/sign-out-everywhere?userId=${USER_A}`, tokenB)
      .send({ userId: USER_A, sessionId: sessionOf("a") });
    expect(res.status).toBe(204);
    expect(endedOthers).toEqual([[USER_B, sessionOf("b")]]);
    expect(revokedSessions).toEqual([sessionOf("b")]);
    ran("POST /session/sign-out-everywhere");
  });

  it("POST /session/sign-out: reaches the revoke for a person who has not agreed to the terms", async () => {
    const pending = await h.signIn(["user", "terms", "pending"].join("_"), {
      sid: sessionOf("pending"),
    });
    const refused = await h.call("get", "/user-profile", pending);
    expect(refused.status).toBe(403);
    expect(JSON.stringify(refused.body)).toContain("terms_not_accepted");
    expect((await h.call("post", "/session/sign-out", pending)).status).toBe(204);
    expect(revokedSessions).toEqual([sessionOf("pending")]);
  });

  it("GET /retirement-plan: requires auth and returns only the caller's plan", async () => {
    const unauth = await h.call("get", "/retirement-plan");
    expect(unauth.status).toBe(401);
    ran("GET /retirement-plan", "authn");

    // With nothing saved, GET answers with the defaults and writes no row (null id, no ETag).
    const before = await h.call("get", "/retirement-plan", h.tokens.b);
    expect(before.status).toBe(200);
    expect(before.body.plan.userId).toBe(USER_B);
    expect(before.body.plan.id).toBeNull();

    // A saved plan is returned only to its owner; the other user still gets their own defaults.
    const saved = await h.call("put", "/retirement-plan", h.tokens.a, { retirementAge: 63 });
    expect(saved.status).toBe(200);
    const aRes = await h.call("get", "/retirement-plan", h.tokens.a);
    expect(aRes.status).toBe(200);
    expect(aRes.body.plan.userId).toBe(USER_A);
    expect(aRes.body.plan.id).not.toBeNull();
    expect(aRes.body.plan.retirementAge).toBe(63);

    const bRes = await h.call("get", "/retirement-plan", h.tokens.b);
    expect(bRes.status).toBe(200);
    expect(bRes.body.plan.userId).toBe(USER_B);
    expect(bRes.body.plan.id).not.toBe(aRes.body.plan.id);
    expect(bRes.body.plan.retirementAge).not.toBe(63);
    ran("GET /retirement-plan", "idor");
  });

  it("PUT /retirement-plan: requires auth and scopes updates to the caller", async () => {
    const unauth = await h.call("put", "/retirement-plan", undefined, { retirementAge: 67 });
    expect(unauth.status).toBe(401);
    ran("PUT /retirement-plan", "authn");

    await h.call("put", "/retirement-plan", h.tokens.a, { retirementAge: 65, planToAge: 90 });
    const bPut = await h.call("put", "/retirement-plan", h.tokens.b, {
      retirementAge: 68,
      planToAge: 92,
    });
    expect(bPut.status).toBe(200);
    expect(bPut.body.plan.userId).toBe(USER_B);
    expect(bPut.body.plan.retirementAge).toBe(68);

    const aAfter = await h.call("get", "/retirement-plan", h.tokens.a);
    expect(aAfter.body.plan.retirementAge).toBe(65);
    ran("PUT /retirement-plan", "idor");
  });
});
