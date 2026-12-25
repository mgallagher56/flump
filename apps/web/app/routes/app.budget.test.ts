import type { LoaderFunctionArgs } from "react-router";
import { RouterContextProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { HouseholdBudgetViewData } from "~/features/household/household";
import type { WorkspaceSnapshot } from "~/services/backend-client.server";

// The global test setup stubs parts of react-router; the loader needs the real `data`.
vi.mock("react-router", async () => await vi.importActual("react-router"));

const loadWorkspaceSnapshot =
  vi.fn<
    (
      args: LoaderFunctionArgs,
      options?: { includeBudget?: boolean; includeCheckIns?: boolean },
    ) => Promise<Partial<WorkspaceSnapshot>>
  >();
vi.mock("~/services/backend-client.server", () => ({
  loadWorkspaceSnapshot: (...a: Parameters<typeof loadWorkspaceSnapshot>) =>
    loadWorkspaceSnapshot(...a),
}));

vi.mock("~/utils/auth.server", () => ({
  getAuthSession: async () => ({ user: { id: "u1" }, accessToken: "server-only-token" }),
  requireAccessToken: ({ accessToken }: { accessToken: string }) => accessToken,
}));
const loadHouseholdBudget =
  vi.fn<(token: string, signal?: AbortSignal) => Promise<HouseholdBudgetViewData | null>>();
vi.mock("~/features/household/household.server", () => ({
  loadHouseholdBudget: (token: string, signal?: AbortSignal) => loadHouseholdBudget(token, signal),
}));

const routeArgs = (url: string): LoaderFunctionArgs => {
  const request = new Request(url);
  return {
    request,
    url: new URL(request.url),
    pattern: "/",
    params: {},
    context: new RouterContextProvider(),
  };
};
vi.mock("~/containers/budget/BudgetContainer", () => ({ default: () => null }));

const loadPlanUse = vi.fn<(args: LoaderFunctionArgs) => Promise<object | null>>();
vi.mock("~/features/plans/plans.server", () => ({
  loadPlanUse: (args: LoaderFunctionArgs) => loadPlanUse(args),
}));

import { loader } from "./app.budget";

describe("app.budget loader", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    loadHouseholdBudget.mockResolvedValue(null);
    loadPlanUse.mockResolvedValue(null);
    loadWorkspaceSnapshot.mockResolvedValue({
      accounts: [],
      accountDetails: [],
      budgetEntries: [],
      userProfile: { id: "p1" },
      user: { id: "u1" },
      accessToken: "server-only-token",
    });
  });

  it("returns the workspace data without an accessToken key", async () => {
    const args = routeArgs("http://localhost/app/budget");
    const result = await loader(args);
    const payload = result.data;

    expect(Object.keys(payload).sort()).toEqual(
      [
        "accountDetails",
        "accounts",
        "budgetEntries",
        "householdBudget",
        "planUse",
        "user",
        "userProfile",
      ].sort(),
    );
    expect(payload).not.toHaveProperty("accessToken");
    expect(JSON.stringify(payload)).not.toContain("server-only-token");
    expect(loadWorkspaceSnapshot).toHaveBeenCalledWith(args, { includeBudget: true });
  });

  it("adds the change a plan sent here, read from the page's address", async () => {
    const args = routeArgs("http://localhost/app/budget?plan=p&change=c");
    const sent = { planId: "p", changeId: "c", change: null, failed: false };
    loadPlanUse.mockResolvedValue(sent);
    expect((await loader(args)).data.planUse).toBe(sent);
    expect(loadPlanUse).toHaveBeenCalledWith(args);
  });

  it("adds the household budget for a member, and null for everyone else", async () => {
    const args = routeArgs("http://localhost/app/budget");
    expect((await loader(args)).data.householdBudget).toBeNull();
    const shared = { withName: "Sam", budget: null };
    loadHouseholdBudget.mockResolvedValue(shared);
    expect((await loader(args)).data.householdBudget).toEqual(shared);
    expect(loadHouseholdBudget).toHaveBeenCalledWith("server-only-token", args.request.signal);
  });
});
