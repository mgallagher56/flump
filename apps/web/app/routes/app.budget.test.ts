import type { LoaderFunctionArgs } from "react-router";
import { RouterContextProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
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

import { loader } from "./app.budget";

describe("app.budget loader", () => {
  beforeEach(() => {
    vi.clearAllMocks();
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
      ["accountDetails", "accounts", "budgetEntries", "user", "userProfile"].sort(),
    );
    expect(payload).not.toHaveProperty("accessToken");
    expect(JSON.stringify(payload)).not.toContain("server-only-token");
    expect(loadWorkspaceSnapshot).toHaveBeenCalledWith(args, { includeBudget: true });
  });
});
