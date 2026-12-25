import "reflect-metadata";
import { BudgetEntryListResponse, PAGE_LIMITS, WorkspaceResponse } from "@flump/api-contract";
import { EntityManager } from "typeorm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { BudgetEntry } from "../../src/entities/budget-entry.entity";
import { UserProfile } from "../../src/entities/user-profile.entity";
import { resolveDbTestMode } from "../../src/testing/dbTestMode";
import { parseBody } from "../support/parse-body";
import { ROUTE_MATRIX } from "./matrix";
import { bootAuthzHarness, truncateAll, USER_A, USER_B } from "./support";
import type { AuthzHarness } from "./support";

// Migrations run on boot; see support.ts.
vi.mock("../../src/config/typeorm.options", async (importOriginal) =>
  (await import("./support.js")).withMigrations(await importOriginal()),
);

/**
 * GET /workspace (the web's one read per page), real AppModule on real Postgres: the caller's own
 * rows only, every list the same as its own list route, a list over its page size carried on by
 * that route's cursor, and the profile created on a first visit as GET /user-profile does.
 */
const dbMode = resolveDbTestMode(process.env);

describe.skipIf(dbMode === "skip")("authz: workspace controller (real Postgres)", () => {
  let h: AuthzHarness;
  const exercised = new Set<string>();
  const ran = (key: string) => exercised.add(key);

  beforeAll(async () => {
    h = await bootAuthzHarness();
  }, 60_000);

  afterAll(async () => {
    const expected = Object.entries(ROUTE_MATRIX)
      .filter(([, row]) => row.status === "covered" && row.spec === "workspace")
      .map(([key]) => key)
      .sort();
    expect([...exercised].sort()).toEqual(expected);
    await h?.close();
  });

  beforeEach(async () => {
    await truncateAll(h.dataSource);
    await h.resetRateLimits();
  });

  const seed = async (token: string, who: string) => {
    const account = await h.call("post", "/accounts", token, {
      name: `${who} Saver`,
      type: "Saving",
      balance: 100,
    });
    expect(account.status).toBe(201);
    const entry = await h.call("post", "/budget-entries", token, {
      category: "housing",
      name: `${who} rent`,
      amount: 900,
    });
    expect(entry.status).toBe(201);
    const record = await h.call("post", "/tax-records", token, {
      type: "income",
      source: "paye",
      category: "paye_bonus",
      name: `${who} bonus`,
      amount: 1000,
      frequency: "monthly",
      date: "2025-04-06",
    });
    expect(record.status).toBe(201);
  };

  const workspaceOf = async (token: string) => {
    const res = await h.call("get", "/workspace", token);
    expect(res.status).toBe(200);
    return parseBody(WorkspaceResponse, res.body);
  };

  it("GET /workspace: 401 without a valid token", async () => {
    for (const token of [undefined, h.tokens.expired, h.tokens.dev]) {
      expect((await h.call("get", "/workspace", token)).status).toBe(401);
    }
    ran("GET /workspace");
  });

  it("GET /workspace: A gets exactly what A's list routes answer, none of B's rows", async () => {
    await seed(h.tokens.a, "A");
    await seed(h.tokens.b, "B");

    const workspace = await workspaceOf(h.tokens.a);
    const [profile, accounts, entries, records] = await Promise.all(
      ["/user-profile", "/accounts", "/budget-entries", "/tax-records"].map((path) =>
        h.call("get", path, h.tokens.a),
      ),
    );
    expect(workspace.accounts).toEqual({ items: accounts?.body, nextCursor: null });
    expect(workspace.budgetEntries).toEqual({ items: entries?.body, nextCursor: null });
    expect(workspace.taxRecords).toEqual({ items: records?.body, nextCursor: null });
    expect(profile?.body).toEqual({
      ...workspace.profile,
      hasPayLine: false,
      plusLook: false,
    });

    // Names come back decrypted, and every row is A's.
    expect(workspace.accounts.items.map((a) => a.name)).toEqual(["A Saver"]);
    expect(workspace.accounts.items[0]?.details.length).toBeGreaterThan(0);
    expect(workspace.budgetEntries.items.map((e) => [e.name, e.userId])).toEqual([
      ["A rent", USER_A],
    ]);
    expect(workspace.taxRecords.items.map((r) => [r.name, r.userId])).toEqual([
      ["A bonus", USER_A],
    ]);
    expect(workspace.profile.userId).toBe(USER_A);
    ran("GET /workspace");
  });

  it("GET /workspace: reads in one REPEATABLE READ, READ ONLY transaction, outside the write fence", async () => {
    await seed(h.tokens.a, "A");
    const transaction = vi.spyOn(h.dataSource, "transaction");
    const queries = vi.spyOn(EntityManager.prototype, "query");
    try {
      // A fenced transaction here would fail: the write fence needs READ COMMITTED.
      await workspaceOf(h.tokens.a);
      expect(transaction).toHaveBeenCalledTimes(1);
      expect(transaction.mock.calls[0]?.[0]).toBe("REPEATABLE READ");
      // Other reads of the request (the auth checks) go through the manager too; this one runs once.
      expect(
        queries.mock.calls.filter(([sql]) => sql === "SET TRANSACTION READ ONLY"),
      ).toHaveLength(1);
    } finally {
      transaction.mockRestore();
      queries.mockRestore();
    }
    ran("GET /workspace");
  });

  it("GET /workspace: creates the profile on a first visit, as GET /user-profile does", async () => {
    const profiles = h.dataSource.getRepository(UserProfile);
    expect(await profiles.countBy({ userId: USER_B })).toBe(0);
    const workspace = await workspaceOf(h.tokens.b);
    expect(workspace.profile.userId).toBe(USER_B);
    expect(await profiles.countBy({ userId: USER_B })).toBe(1);
    expect(workspace.accounts).toEqual({ items: [], nextCursor: null });
    ran("GET /workspace");
  });

  it("GET /workspace: a list over its page size carries the list route's cursor, losing no row", async () => {
    const limit = PAGE_LIMITS.budget.default;
    // One more than a page (500 + 1), saved through the entity so names are encrypted as usual.
    const repo = h.dataSource.getRepository(BudgetEntry);
    await repo.save(
      Array.from({ length: limit + 1 }, (_, i) =>
        repo.create({ userId: USER_A, category: "other", name: `Line ${i}`, amount: 1 }),
      ),
    );
    const workspace = await workspaceOf(h.tokens.a);
    expect(workspace.budgetEntries.items).toHaveLength(limit);
    expect(workspace.budgetEntries.nextCursor).not.toBeNull();

    const rest = await h.call(
      "get",
      `/budget-entries?cursor=${workspace.budgetEntries.nextCursor}`,
      h.tokens.a,
    );
    expect(rest.status).toBe(200);
    const restRows = parseBody(BudgetEntryListResponse, rest.body);
    expect(restRows).toHaveLength(1);
    const ids = new Set([
      ...workspace.budgetEntries.items.map((e) => e.id),
      ...restRows.map((e) => e.id),
    ]);
    expect(ids.size).toBe(limit + 1);
    expect(await repo.countBy({ userId: USER_A })).toBe(limit + 1);
    ran("GET /workspace");
  });

  it("GET /workspace: B never sees A's rows, even when A has many", async () => {
    await seed(h.tokens.a, "A");
    const workspace = await workspaceOf(h.tokens.b);
    expect(workspace.accounts.items).toEqual([]);
    expect(workspace.budgetEntries.items).toEqual([]);
    expect(workspace.taxRecords.items).toEqual([]);
    expect(workspace.profile.userId).toBe(USER_B);
    ran("GET /workspace");
  });
});
