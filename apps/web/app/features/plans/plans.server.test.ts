// @vitest-environment node
import { addBudgetMonths } from "@flump/finance-engine/budget-dates";
import type { LoaderFunctionArgs } from "react-router";
import { data, RouterContextProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const backendFetch = vi.fn<(path: string, options: object) => Promise<object>>();
const loadWorkspaceSnapshot = vi.fn<(args: object, options: object) => Promise<object>>();
vi.mock("~/services/backend-client.server", () => ({
  backendFetch: (...a: Parameters<typeof backendFetch>) => backendFetch(...a),
  loadWorkspaceSnapshot: (...a: Parameters<typeof loadWorkspaceSnapshot>) =>
    loadWorkspaceSnapshot(...a),
}));
vi.mock("~/utils/auth.server", () => ({
  getAuthSession: async () => ({ user: { id: "u1" }, accessToken: "tok" }),
  requireAccessToken: ({ accessToken }: { accessToken?: string }) => accessToken,
}));

import { BackendError, kindFromStatus } from "~/services/backend-error";
import { CONFLICT_MESSAGE } from "~/services/conflict";
import {
  CAR,
  CAR_CHANGE,
  CAR_PLAN,
  PAY_PLAN,
  PLAN_ID,
  PLAN_ROWS,
  SAVER_ACCOUNT,
  VERSION,
} from "./plans.fixtures";
import { loadPlan, loadPlanList, loadPlans, loadPlanUse, plansAction } from "./plans.server";

const args = (plan?: string, body?: FormData): LoaderFunctionArgs => {
  const request = new Request("http://localhost/app/plan-a-change", {
    method: body ? "POST" : "GET",
    body,
  });
  return {
    request,
    url: new URL(request.url),
    pattern: "/",
    params: { plan },
    context: new RouterContextProvider(),
  };
};
const post = (fields: Record<string, string>) => {
  const body = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    body.set(key, value);
  }
  return plansAction(args(undefined, body));
};
const saving = { name: "New car", changes: [CAR_CHANGE] };

const toUse = (search: string) => {
  const budget = args();
  return loadPlanUse({ ...budget, url: new URL(`/app/budget${search}`, budget.url) });
};

beforeEach(() => {
  backendFetch.mockReset();
  loadWorkspaceSnapshot.mockReset();
  loadWorkspaceSnapshot.mockResolvedValue(PLAN_ROWS);
  backendFetch.mockResolvedValue({ plans: [CAR_PLAN, PAY_PLAN] });
});

const asking = (search: string, plan = "new") => {
  const page = args(plan);
  return loadPlan({ ...page, url: new URL(`/app/plan-a-change/${plan}${search}`, page.url) });
};

const reads = (answers: Record<string, () => Promise<object>>) =>
  backendFetch.mockImplementation((path) => (answers[path] ?? (async () => ({ plans: [] })))());
const kitchen = { id: "g1", accountId: SAVER_ACCOUNT, targetAmount: 6000, label: "New kitchen" };
const savers = PLAN_ROWS.accounts.map((account) => ({ ...account, monthlyContribution: 100 }));

const down = () => Promise.reject(new BackendError("unavailable", "/", 503));

describe("the plan loaders", () => {
  it("reads the plans and the rows they are set beside", async () => {
    const { plans, rows } = await loadPlans(args());
    expect(plans).toEqual([CAR_PLAN, PAY_PLAN]);
    expect(rows).toMatchObject({
      accounts: PLAN_ROWS.accounts,
      budgetEntries: PLAN_ROWS.budgetEntries,
    });
    expect(rows.today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(loadWorkspaceSnapshot.mock.lastCall?.[1]).toEqual({ includeBudget: true });
  });

  describe("for the list", () => {
    it("works out the months from the saved rows and goals", async () => {
      loadWorkspaceSnapshot.mockResolvedValue({ ...PLAN_ROWS, accounts: savers });
      reads({
        "/account-goals": async () => ({ goals: [kitchen] }),
        "/me/entitlements": async () => ({ plus: false }),
      });
      const { nextYears, rows, goalsFailed, hasPlus } = await loadPlanList(args());
      expect([goalsFailed, hasPlus]).toEqual([false, false]);
      expect(nextYears.thisMonth).toBe(rows.today.slice(0, 7));
      // (£6,000 - £5,000) / £100 = 10 months from now.
      expect(nextYears.rows).toEqual([
        {
          kind: "goalReached",
          month: addBudgetMonths(nextYears.thisMonth, 10),
          name: "New kitchen",
          basis: "estimate",
          link: { accountId: SAVER_ACCOUNT, goalId: "g1" },
        },
      ]);
    });

    it("still opens when the goals or the plan cannot be read, and says the goals are missing", async () => {
      reads({ "/account-goals": down, "/me/entitlements": down });
      await expect(loadPlanList(args())).resolves.toMatchObject({
        plans: [],
        goalsFailed: true,
        hasPlus: true,
        nextYears: { rows: [] },
      });
    });
  });

  it("opens one plan with how many there are", async () => {
    await expect(loadPlan(args(PLAN_ID))).resolves.toMatchObject({ plan: CAR_PLAN, planCount: 2 });
  });

  it("opens a new plan with nothing in it", async () => {
    await expect(loadPlan(args("new"))).resolves.toMatchObject({ plan: null, planCount: 2 });
  });

  it("reads Flump Plus only for a form it opens by name", async () => {
    const plus = (answer: () => Promise<object>) =>
      backendFetch.mockImplementation((path) =>
        path === "/me/entitlements" ? answer() : Promise.resolve({ plans: [CAR_PLAN] }),
      );
    plus(async () => ({ plus: false }));
    await expect(asking("?try=pause")).resolves.toMatchObject({
      tryOption: "pause",
      hasPlus: false,
    });
    plus(async () => ({ plus: true }));
    await expect(asking("?try=pause")).resolves.toMatchObject({ hasPlus: true });
    plus(() => Promise.reject(new BackendError("unavailable", "/me/entitlements", 503)));
    await expect(asking("?try=pause")).resolves.toMatchObject({ hasPlus: true });
    backendFetch.mockClear();
    await expect(asking("?try=other")).resolves.toMatchObject({ tryOption: null });
    await expect(asking("?try=pause", PLAN_ID)).resolves.toMatchObject({ tryOption: null });
    expect(backendFetch.mock.calls.map(([path]) => path)).toEqual(["/plans", "/plans"]);
  });

  it("starts Plan next year only on a new plan that asks for it", async () => {
    await expect(asking("?start=next-year")).resolves.toMatchObject({ asksNextYear: true });
    await expect(asking("?start=other")).resolves.toMatchObject({ asksNextYear: false });
    await expect(asking("?start=next-year", PLAN_ID)).resolves.toMatchObject({
      asksNextYear: false,
    });
  });

  it("answers a plan that is not there as a missing page", async () => {
    await expect(loadPlan(args("gone"))).rejects.toMatchObject({
      data: { kind: "not-found" },
      init: { status: 404 },
    });
  });

  it("answers a failed read with the error page", async () => {
    backendFetch.mockRejectedValue(new BackendError("unavailable", "/plans", 503));
    await expect(loadPlans(args())).rejects.toMatchObject({ data: { kind: "unavailable" } });
  });

  describe("for Budget", () => {
    const ids = { planId: PLAN_ID, changeId: CAR };

    it("reads no plans on an ordinary visit", async () => {
      await expect(toUse("?add=1")).resolves.toBeNull();
      await expect(toUse(`?plan=${PLAN_ID}`)).resolves.toBeNull();
      expect(backendFetch).not.toHaveBeenCalled();
    });

    it("finds the change the address names, or says it has left the plan", async () => {
      const search = `?plan=${PLAN_ID}&change=${CAR}`;
      await expect(toUse(search)).resolves.toEqual({ ...ids, change: CAR_CHANGE, failed: false });
      backendFetch.mockResolvedValue({ plans: [PAY_PLAN] });
      await expect(toUse(search)).resolves.toEqual({ ...ids, change: null, failed: false });
    });

    it("never takes the page down when the plans cannot be read", async () => {
      backendFetch.mockRejectedValue(new BackendError("unavailable", "/plans", 503));
      await expect(toUse(`?plan=${PLAN_ID}&change=${CAR}`)).resolves.toEqual({
        ...ids,
        change: null,
        failed: true,
      });
    });
  });
});

describe("the plans action", () => {
  beforeEach(() => {
    backendFetch.mockResolvedValue({ plan: CAR_PLAN });
  });

  it("adds a plan with the key of its form, so a retry adds one", async () => {
    await expect(
      post({ intent: "create-plan", payload: JSON.stringify(saving), key: "key-1" }),
    ).resolves.toEqual({ success: true, plan: CAR_PLAN });
    expect(backendFetch.mock.lastCall).toEqual([
      "/plans",
      expect.objectContaining({ method: "POST", body: saving, idempotencyKey: "key-1" }),
    ]);
  });

  it("saves a plan as the version that was read", async () => {
    await post({
      intent: "save-plan",
      id: PLAN_ID,
      version: VERSION,
      payload: JSON.stringify(saving),
    });
    expect(backendFetch.mock.lastCall).toEqual([
      `/plans/${PLAN_ID}`,
      expect.objectContaining({ method: "PUT", body: saving, ifMatch: `"${VERSION}"` }),
    ]);
  });

  it("deletes a plan", async () => {
    await expect(post({ intent: "delete-plan", id: PLAN_ID })).resolves.toEqual({ success: true });
    expect(backendFetch.mock.lastCall).toEqual([
      `/plans/${PLAN_ID}`,
      expect.objectContaining({ method: "DELETE" }),
    ]);
  });

  it("says the free limit was met, and gives no other reason", async () => {
    const refusal = new BackendError("forbidden", "/plans", 403);
    refusal.code = "plan_limit_reached";
    backendFetch.mockRejectedValue(refusal);
    await expect(
      post({ intent: "create-plan", payload: JSON.stringify(saving), key: "key-1" }),
    ).resolves.toEqual(data({ success: false, atLimit: true }, { status: 403 }));
  });

  it("says a plan was changed somewhere else", async () => {
    backendFetch.mockRejectedValue(new BackendError(kindFromStatus(412), "/plans", 412));
    await expect(
      post({ intent: "save-plan", id: PLAN_ID, version: VERSION, payload: JSON.stringify(saving) }),
    ).resolves.toEqual(
      data({ success: false, error: CONFLICT_MESSAGE, conflict: true }, { status: 412 }),
    );
  });

  it("refuses an intent it does not know", async () => {
    await expect(post({ intent: "use-plan" })).rejects.toThrow("Unsupported plan intent");
  });
});
