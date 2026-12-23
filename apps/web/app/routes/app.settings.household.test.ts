// @vitest-environment node
import { RouterContextProvider } from "react-router";
import type { ActionFunctionArgs } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

// The settings route sends a method and a JSON body; every answer here is an object.
const backendFetch =
  vi.fn<(endpoint: string, opts?: { method?: string; body?: object }) => Promise<object>>();
vi.mock("~/services/backend-client.server", () => ({
  backendFetch: (...a: Parameters<typeof backendFetch>) => backendFetch(...a),
  backendFetchAll: async () => [],
}));
vi.mock("~/utils/auth.server", () => ({
  getAuthSession: async () => ({ user: { id: "u1" }, accessToken: "token" }),
}));

import { BackendError } from "~/services/backend-error";
import { action, loader } from "./app.settings";

/** Route arguments for a request; the settings loader and action read only `request`. */
const argsFor = (request: Request): ActionFunctionArgs => ({
  request,
  url: new URL(request.url),
  pattern: "/app/settings",
  params: {},
  context: new RouterContextProvider(),
});

const PROFILE = { id: "u1", email: "a@example.com" };
const IN_HOUSEHOLD = {
  household: { sharesJointSummary: false, withName: "Sam" },
  invitation: null,
};
const NOT_IN_ONE = { household: null, invitation: null };
const ITEMS = [{ name: "Bills", type: "Current", wholeBalance: 1200, addedBy: "you" }];

/** Answers by endpoint; a value that is an Error is thrown. */
const answer = (byEndpoint: Record<string, object>) =>
  backendFetch.mockImplementation(async (endpoint: string) => {
    if (endpoint === "/user-profile") {
      return PROFILE;
    }
    if (endpoint === "/beta/admin") {
      throw new BackendError("not-found", endpoint, 404);
    }
    const value = byEndpoint[endpoint];
    if (value instanceof Error) {
      throw value;
    }
    if (value === undefined) {
      throw new Error(`unexpected ${endpoint}`);
    }
    return value;
  });

const calledEndpoints = () => backendFetch.mock.calls.map((c) => c[0]);

const runLoader = async () => {
  const result = await loader(argsFor(new Request("https://app.example/app/settings")));
  return result.data.household;
};

describe("settings loader: the household probe (fail closed)", () => {
  beforeEach(() => {
    backendFetch.mockReset();
  });

  it("with the switch off (404), gives no household data, so no tab, and reads nothing else", async () => {
    answer({ "/household": new BackendError("not-found", "/household", 404) });
    expect(await runLoader()).toBeNull();
    expect(calledEndpoints()).not.toContain("/household/joint-summary");
  });

  it.each([
    ["server", 500],
    ["unavailable", undefined],
    ["forbidden", 403],
  ] as const)("on any other failure (%s), gives no household data either", async (kind, status) => {
    answer({ "/household": new BackendError(kind, "/household", status) });
    expect(await runLoader()).toBeNull();
  });

  it("not in a household, passes the state and reads no summary", async () => {
    answer({ "/household": NOT_IN_ONE });
    expect(await runLoader()).toEqual({
      state: NOT_IN_ONE,
      jointSummary: null,
      shareableAccounts: null,
    });
    expect(calledEndpoints()).not.toContain("/household/joint-summary");
    expect(calledEndpoints()).not.toContain("/household/view");
  });

  it("in a household, passes the state, joint summary and shareable accounts", async () => {
    answer({
      "/household": IN_HOUSEHOLD,
      "/household/joint-summary": { items: ITEMS, conversion: null },
      "/household/view": {
        accounts: [],
        netWorth: { netWorth: 0, totalAssets: 0, totalLiabilities: 0 },
      },
    });
    expect(await runLoader()).toEqual({
      state: IN_HOUSEHOLD,
      jointSummary: ITEMS,
      jointSummaryConversion: null,
      ratesUnavailable: false,
      shareableAccounts: [],
    });
  });

  it("in a household whose summary and view fail, still has the tab, without them", async () => {
    answer({
      "/household": IN_HOUSEHOLD,
      "/household/joint-summary": new BackendError("server", "/household/joint-summary", 500),
      "/household/view": new BackendError("server", "/household/view", 500),
    });
    expect(await runLoader()).toEqual({
      state: IN_HOUSEHOLD,
      jointSummary: null,
      jointSummaryConversion: null,
      ratesUnavailable: false,
      shareableAccounts: null,
    });
  });
});

const startingTab = async (search: string) => {
  const result = await loader(argsFor(new Request(`https://app.example/app/settings${search}`)));
  return result.data.initialTab;
};

describe("settings loader: the starting tab is chosen on the server", () => {
  beforeEach(() => {
    backendFetch.mockReset();
  });

  it.each([
    ["?tab=household", "household"],
    ["?tab=general", "general"],
    ["?tab=security", "security"],
    ["?tab=connect-ai", "connect-ai"],
    ["?tab=data", "data"],
    ["?tab=profile_security", "security"],
    ["?tab=ai_connections", "connect-ai"],
    ["?tab=profile", "general"],
    ["?tab=nope", "general"],
    ["", "general"],
  ])("with households on, %s opens %s", async (search, expected) => {
    answer({ "/household": NOT_IN_ONE });
    expect(await startingTab(search)).toBe(expected);
  });

  it("with households off, ?tab=household opens General like an unknown tab", async () => {
    answer({ "/household": new BackendError("not-found", "/household", 404) });
    expect(await startingTab("?tab=household")).toBe("general");
  });
});

const runAction = async (fields: Record<string, string>) => {
  const body = new URLSearchParams(fields);
  const result = await action(
    argsFor(new Request("https://app.example/app/settings", { method: "POST", body })),
  );
  if (result instanceof Response) {
    throw new Error("expected the action to answer with data, not a Response");
  }
  return result;
};

describe("settings action: household intents", () => {
  beforeEach(() => {
    backendFetch.mockReset();
  });

  it("makes a link on this app's address and does not let it be cached", async () => {
    const token = "t".repeat(43);
    backendFetch.mockResolvedValue({ token, expiresAt: "2026-11-27T10:00:00.000Z" });
    const result = await runAction({ intent: "household-create-link" });
    expect(result.data).toEqual({
      intent: "household-create-link",
      link: `https://app.example/household/join/${token}`,
      expiresAt: "2026-11-27T10:00:00.000Z",
    });
    expect(result.init?.headers?.["Cache-Control"]).toBe("no-store");
    expect(backendFetch).toHaveBeenCalledTimes(1);
    const [endpoint, opts] = backendFetch.mock.calls[0];
    expect(endpoint).toBe("/household/invitations");
    expect(opts?.method).toBe("POST");
    expect(opts?.body).toEqual({});
  });

  it("cancels the person's own link", async () => {
    backendFetch.mockResolvedValue({ success: true });
    const result = await runAction({ intent: "household-cancel-link" });
    expect(result.data).toEqual({ intent: "household-cancel-link", success: true });
    const [endpoint, opts] = backendFetch.mock.calls[0];
    expect([endpoint, opts?.method]).toEqual(["/household/invitations", "DELETE"]);
  });

  it("leaves with an empty body", async () => {
    backendFetch.mockResolvedValue({ success: true });
    const result = await runAction({ intent: "household-leave" });
    expect(result.data).toEqual({ intent: "household-leave", success: true });
    const [endpoint, opts] = backendFetch.mock.calls[0];
    expect([endpoint, opts?.method, opts?.body]).toEqual(["/household/leave", "POST", {}]);
  });

  it.each([
    ["true", true],
    ["false", false],
  ])("saves sharing %s as %s", async (sent, expected) => {
    backendFetch.mockResolvedValue({ sharesJointSummary: expected });
    const result = await runAction({ intent: "household-sharing", sharesJointSummary: sent });
    expect(result.data).toEqual({ intent: "household-sharing", sharesJointSummary: expected });
    const [endpoint, opts] = backendFetch.mock.calls[0];
    expect([endpoint, opts?.body]).toEqual([
      "/household/sharing",
      { sharesJointSummary: expected },
    ]);
  });

  it.each([
    ["true", true],
    ["false", false],
  ])("saves per-account sharing %s as %s", async (sent, expected) => {
    const accountId = "11111111-1111-4111-8111-111111111111";
    backendFetch.mockResolvedValue({ accountId, shared: expected });
    const result = await runAction({
      intent: "household-share-account",
      accountId,
      shared: sent,
    });
    expect(result.data).toEqual({
      intent: "household-share-account",
      accountId,
      shared: expected,
    });
    const [endpoint, opts] = backendFetch.mock.calls[0];
    expect([endpoint, opts?.method, opts?.body]).toEqual([
      "/household/shared-accounts",
      "POST",
      { accountId, shared: expected },
    ]);
  });

  it.each([
    ["true", true],
    ["false", false],
  ])("saves the income comparison switch %s as %s", async (sent, expected) => {
    backendFetch.mockResolvedValue({ sharesIncomeComparison: expected });
    const result = await runAction({ intent: "household-income-comparison-sharing", shares: sent });
    expect(result.data).toEqual({
      intent: "household-income-comparison-sharing",
      sharesIncomeComparison: expected,
    });
    const [endpoint, opts] = backendFetch.mock.calls[0];
    expect([endpoint, opts?.method, opts?.body]).toEqual([
      "/household/income-comparison-sharing",
      "POST",
      { shares: expected },
    ]);
  });

  it("gives 409 already_in_household its own message", async () => {
    const error = new BackendError("client", "/household/invitations", 409);
    error.code = "already_in_household";
    backendFetch.mockRejectedValue(error);
    const result = await runAction({ intent: "household-create-link" });
    expect(result.init?.status).toBe(409);
    expect(result.data).toEqual({
      success: false,
      error:
        "You are already in a household. To join a different one, leave your current household first.",
    });
  });

  it("a household intent with the switch off gets the ordinary not-found message", async () => {
    backendFetch.mockRejectedValue(new BackendError("not-found", "/household/leave", 404));
    const result = await runAction({ intent: "household-leave" });
    expect(result.init?.status).toBe(404);
    expect(result.data).toEqual({
      success: false,
      error: "We could not find that. It may have been deleted.",
    });
  });
});
