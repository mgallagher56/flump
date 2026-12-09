// @vitest-environment node
import type { LoaderFunctionArgs } from "react-router";
import { RouterContextProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

// The global test setup stubs parts of react-router; the loader needs the real exports.
vi.mock("react-router", async () => await vi.importActual("react-router"));

type FetchOptions = { method?: string; body?: object; ifMatch?: string };
type SnapshotRows = {
  userProfile: null;
  accounts: Array<object>;
  accountDetails: Array<object>;
  budgetEntries: Array<object>;
};
const backendFetch = vi.fn<(endpoint: string, opts?: FetchOptions) => Promise<object>>();
const loadWorkspaceSnapshot =
  vi.fn<
    (args: LoaderFunctionArgs, options?: { includeBudget?: boolean }) => Promise<SnapshotRows>
  >();
vi.mock("~/services/backend-client.server", () => ({
  backendFetch: (...a: Parameters<typeof backendFetch>) => backendFetch(...a),
  loadWorkspaceSnapshot: (...a: Parameters<typeof loadWorkspaceSnapshot>) =>
    loadWorkspaceSnapshot(...a),
}));
vi.mock("~/utils/auth.server", () => ({
  getAuthSession: async () => ({ user: { id: "u1" }, accessToken: "tok" }),
  requireAccessToken: ({ accessToken }: { accessToken?: string }) => accessToken,
}));
vi.mock("~/features/retirement/components/RetirementPlanner/RetirementPlanner", () => ({
  RetirementPlanner: () => null,
}));

import { BackendError } from "~/services/backend-error";
import { CONFLICT_MESSAGE, VERSION_FIELD } from "~/services/conflict";
import { retirementPlanFixture } from "~/test/fixtures/contractResponses";
import { action, loader } from "./app.retirement";

const routeArgs = (request: Request): LoaderFunctionArgs => ({
  request,
  url: new URL(request.url),
  pattern: "/",
  params: {},
  context: new RouterContextProvider(),
});
const loaderArgs = () => routeArgs(new Request("http://localhost/app/retirement"));
const actionArgs = (fields: Record<string, string> = {}) => {
  const body = new FormData();
  body.set("payload", JSON.stringify({ retirementAge: 60 }));
  for (const [key, value] of Object.entries(fields)) {
    body.set(key, value);
  }
  return routeArgs(new Request("http://localhost/app/retirement", { method: "POST", body }));
};

async function caught(p: Promise<unknown>) {
  try {
    await p;
  } catch (error) {
    return error;
  }
  throw new Error("expected rejection");
}

const notFound = () => new BackendError("not-found", "/retirement-plan", 404);

describe("app.retirement (open to everyone the beta lets in; owner, 20 Nov 2026)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    loadWorkspaceSnapshot.mockResolvedValue({
      userProfile: null,
      accounts: [],
      accountDetails: [],
      budgetEntries: [],
    });
  });

  it("loads the plan for any signed-in, allowed account", async () => {
    backendFetch.mockResolvedValue({ plan: retirementPlanFixture });
    const result = await loader(loaderArgs());
    expect(result.retirementPlan).toEqual(retirementPlanFixture);
  });

  it("loader: asks for budget lines so 'From budget lines' can use them (PP-6)", async () => {
    const food = { id: "b1", name: "Food", category: "food", amount: 400, frequency: "monthly" };
    // Like the real loader: budget rows come back only when asked for.
    loadWorkspaceSnapshot.mockImplementation(async (_args, options) => ({
      userProfile: null,
      accounts: [],
      accountDetails: [],
      budgetEntries: options?.includeBudget ? [food] : [],
    }));
    backendFetch.mockResolvedValue({ plan: retirementPlanFixture });
    const result = await loader(loaderArgs());
    expect(loadWorkspaceSnapshot).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ includeBudget: true }),
    );
    expect(result.budgetEntries).toEqual([food]);
  });

  it("loader: a backend failure, a 404 included, is the shared route error (no special not-found)", async () => {
    backendFetch.mockRejectedValue(notFound());
    expect(await caught(loader(loaderArgs()))).toMatchObject({
      init: { status: 404 },
      data: { kind: "not-found", endpoint: "/retirement-plan" },
    });
    backendFetch.mockRejectedValue(new BackendError("server", "/retirement-plan", 500));
    expect(await caught(loader(loaderArgs()))).toMatchObject({ init: { status: 502 } });
  });

  it("action: a backend 404 is an ordinary failed save, not a not-found page", async () => {
    backendFetch.mockRejectedValue(notFound());
    const result = await action(actionArgs());
    if (!("data" in result)) {
      throw new Error("expected a failed save");
    }
    expect(result.data.success).toBe(false);
    expect(result.data.error).toBe("We could not find that. It may have been deleted.");
  });

  it("action: first save omits If-Match and returns ok", async () => {
    backendFetch.mockResolvedValue({ plan: retirementPlanFixture });
    const result = await action(actionArgs());
    expect(backendFetch).toHaveBeenCalledWith(
      "/retirement-plan",
      expect.objectContaining({
        method: "PUT",
        body: { retirementAge: 60 },
        ifMatch: undefined,
      }),
    );
    expect(result).toEqual({ ok: true, plan: retirementPlanFixture });
  });

  it("action: subsequent save sends If-Match from VERSION_FIELD", async () => {
    const updatedAt = "2026-11-16T10:00:00.000Z";
    backendFetch.mockResolvedValue({ plan: retirementPlanFixture });
    const result = await action(actionArgs({ [VERSION_FIELD]: updatedAt }));
    expect(backendFetch).toHaveBeenCalledWith(
      "/retirement-plan",
      expect.objectContaining({
        method: "PUT",
        body: { retirementAge: 60 },
        ifMatch: `"${updatedAt}"`,
      }),
    );
    expect(result).toEqual({ ok: true, plan: retirementPlanFixture });
  });

  it("action: surfaces 412 conflict message", async () => {
    backendFetch.mockRejectedValue(new BackendError("client", "/retirement-plan", 412));
    const result = await action(actionArgs({ [VERSION_FIELD]: "2026-11-16T10:00:00.000Z" }));
    if (!("data" in result)) {
      throw new Error("expected a failed save");
    }
    expect(result.init?.status).toBe(412);
    expect(result.data).toEqual({
      success: false,
      conflict: true,
      error: CONFLICT_MESSAGE,
    });
  });
});
