import { etagFor } from "@flump/api-contract";
import { RouterContextProvider } from "react-router";
import type { ActionFunctionArgs, Params } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

/** The options the route passes to the backend client. */
type FetchOptions = { method?: string; accessToken?: string; ifMatch?: string; body?: unknown };
// Every backend answer in these tests is an object (or a list of them).
const backendFetch = vi.fn<(endpoint: string, opts?: FetchOptions) => Promise<object>>();
const backendFetchAll = vi.fn<(endpoint: string, opts?: FetchOptions) => Promise<Array<object>>>();
vi.mock("~/services/backend-client.server", () => ({
  backendFetch: (...a: Parameters<typeof backendFetch>) => backendFetch(...a),
  backendFetchAll: (...a: Parameters<typeof backendFetchAll>) => backendFetchAll(...a),
}));
vi.mock("~/utils/auth.server", () => ({
  getAuthSession: async () => ({ user: { id: "u1" }, accessToken: "token" }),
  requireAccessToken: ({ accessToken }: { accessToken: string }) => accessToken,
}));

import type { UserProfile } from "~/hooks/useUserProfile";

const { action, loader } = await import("./app.accounts.$account");
const { BackendError } = await import("~/services/backend-error");

/** Route arguments for a request; the loader and action read only `request` and `params`. */
const argsFor = (request: Request, params: Params): ActionFunctionArgs => ({
  request,
  url: new URL(request.url),
  pattern: "/app/accounts/:account",
  params,
  context: new RouterContextProvider(),
});

const args = argsFor(new Request("http://app.test/app/accounts/a1"), { account: "a1" });

const isRouteErrorPayload = (value: unknown): value is { kind: string; endpoint?: string } =>
  typeof value === "object" && value !== null && "kind" in value && typeof value.kind === "string";

/** The route error a load rejects with; throws when it resolves or rejects with anything else. */
const routeErrorOf = async (
  pending: Promise<unknown>,
): Promise<{ init: ResponseInit | null; data: { kind: string; endpoint?: string } }> => {
  try {
    await pending;
  } catch (error: unknown) {
    if (
      typeof error === "object" &&
      error !== null &&
      "init" in error &&
      (error.init === null || typeof error.init === "object") &&
      "data" in error &&
      isRouteErrorPayload(error.data)
    ) {
      return { init: error.init, data: error.data };
    }
    throw error;
  }
  throw new Error("expected the load to reject with a route error");
};

/** The action's answer when it is data; throws when it is a Response (a redirect). */
const dataAnswer = <T>(answer: T | Response): T => {
  if (answer instanceof Response) {
    throw new Error("expected the action to answer with data, not a Response");
  }
  return answer;
};

/** The action's answer when it is a Response; throws when it is data. */
const responseAnswer = (answer: unknown): Response => {
  if (answer instanceof Response) {
    return answer;
  }
  throw new Error("expected the action to answer with a Response");
};
const account = { id: "a1", name: "Plan 2", type: "Student Loan", balance: -25_000, details: [] };

async function run() {
  const res = await loader(args);
  return res.data;
}

/** Answers the account, goal and the profile; `profile` is a value or an Error to reject with. */
const respond = (
  profile: Partial<UserProfile> | Error,
  goals: { goals: Array<unknown> } = { goals: [] },
) =>
  backendFetch.mockImplementation(async (endpoint: unknown) => {
    if (endpoint === "/user-profile") {
      if (profile instanceof Error) {
        throw profile;
      }
      return profile;
    }
    if (typeof endpoint === "string" && endpoint.endsWith("/goals")) {
      return goals;
    }
    return account;
  });

describe("app.accounts.$account loader", () => {
  beforeEach(() => backendFetch.mockReset());

  it("passes the user's net worth choices", async () => {
    respond({ netWorthCountsProperty: false, netWorthCountsStudentLoan: true });
    // No pension choice saved: pensions are left out, the default.
    expect((await run()).basis).toEqual({
      countProperty: false,
      countStudentLoan: true,
      countPension: false,
    });
  });

  it.each([
    ["client", 400],
    ["not-found", 404],
  ] as const)(
    "shows a missing account as not found when the backend answers %s (%i, P18)",
    async (kind, status) => {
      // The account, profile, and goal are fetched together.
      backendFetch
        .mockRejectedValueOnce(new BackendError(kind, "/accounts/a1", status))
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({ goals: [] });
      const thrown = await routeErrorOf(loader(args));
      expect(thrown.init?.status).toBe(404);
      expect(thrown.data.kind).toBe("not-found");
    },
  );

  it.each([429, 409])(
    "passes any other 4xx (%i) through unchanged, not as not found",
    async (status) => {
      backendFetch
        .mockRejectedValueOnce(new BackendError("client", "/accounts/a1", status))
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({ goals: [] });
      const thrown = await routeErrorOf(loader(args));
      // The kind's own route status (client: 400), not the 404 not-found page.
      expect(thrown.init?.status).toBe(400);
      expect(thrown.data).toEqual({ kind: "client", endpoint: "/accounts/a1" });
    },
  );

  it("leaves the basis unknown (null) when the profile cannot be read", async () => {
    respond(new Error("profile down"));
    const data = await run();
    expect(data.basis).toBeNull();
    expect(data.account).toBe(account);
  });

  it.each([
    ["shared", ["a1"], true],
    ["not shared", ["a2"], false],
  ])("says when the account is %s with the household", async (_, sharedAccountIds, expected) => {
    respond({});
    const answer = backendFetch.getMockImplementation();
    backendFetch.mockImplementation(async (endpoint, opts) =>
      endpoint === "/household"
        ? { household: { sharedAccountIds } }
        : ((await answer?.(endpoint, opts)) ?? {}),
    );
    expect((await run()).sharedWithHousehold).toBe(expected);
  });

  it("opens without the household when that cannot be read", async () => {
    respond({});
    const answer = backendFetch.getMockImplementation();
    backendFetch.mockImplementation(async (endpoint, opts) => {
      if (endpoint === "/household") {
        throw new BackendError("not-found", "/household", 404);
      }
      return (await answer?.(endpoint, opts)) ?? {};
    });
    const data = await run();
    expect(data.sharedWithHousehold).toBe(false);
    expect(data.account).toBe(account);
  });

  it("reads no accounts list for an account that is not a mortgage", async () => {
    backendFetchAll.mockReset();
    respond({});
    expect((await run()).accounts).toEqual([]);
    expect(backendFetchAll).not.toHaveBeenCalled();
  });

  it("lists the user's accounts for a mortgage, so its form can offer the property link", async () => {
    const mortgage = { ...account, type: "Mortgage", name: "Mortgage", balance: -200_000 };
    const home = { id: "h1", name: "Home", type: "Property", balance: 300_000 };
    backendFetch.mockImplementation(async (endpoint: unknown) =>
      endpoint === "/user-profile"
        ? {}
        : typeof endpoint === "string" && endpoint.endsWith("/goals")
          ? { goals: [] }
          : mortgage,
    );
    backendFetchAll.mockReset();
    const sold = { ...home, id: "h2", name: "Old home", balance: 0, closedOn: "2026-12-22" };
    backendFetchAll.mockResolvedValue([mortgage, sold, home]);
    expect((await run()).accounts).toEqual([mortgage, home]);
  });

  it("lists the user's accounts and this account's goals for a savings account", async () => {
    const saver = { ...account, type: "Saving", name: "Holiday pot", balance: 2000 };
    const goal = {
      id: "g1",
      accountId: "a1",
      targetAmount: 3000,
      targetDate: null,
      label: "Holiday",
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-01T00:00:00.000Z",
    };
    backendFetch.mockImplementation(async (endpoint: unknown) =>
      endpoint === "/user-profile"
        ? {}
        : endpoint === "/accounts/a1/goals"
          ? { goals: [goal] }
          : saver,
    );
    backendFetchAll.mockReset();
    backendFetchAll.mockResolvedValue([saver]);
    const data = await run();
    expect(data.accounts).toEqual([saver]);
    expect(data.goals).toEqual([goal]);
  });

  it("loads the page with no goals when they cannot be read", async () => {
    backendFetch.mockImplementation(async (endpoint: unknown) => {
      if (endpoint === "/accounts/a1/goals") {
        throw new Error("goals down");
      }
      return endpoint === "/user-profile" ? {} : account;
    });
    const data = await run();
    expect(data.goals).toEqual([]);
    expect(data.account).toBe(account);
  });

  it("leaves the list empty when it cannot be read, and still loads the mortgage", async () => {
    const mortgage = { ...account, type: "Mortgage" };
    backendFetch.mockImplementation(async (endpoint: unknown) =>
      endpoint === "/user-profile"
        ? {}
        : typeof endpoint === "string" && endpoint.endsWith("/goals")
          ? { goals: [] }
          : mortgage,
    );
    backendFetchAll.mockReset();
    backendFetchAll.mockRejectedValue(new Error("list down"));
    const data = await run();
    expect(data.accounts).toEqual([]);
    expect(data.account).toBe(mortgage);
  });
});

const post = (fields: Record<string, string>) => {
  // URL-encoded, as useFetcher().submit sends a plain object.
  const body = new URLSearchParams(fields);
  return action(
    argsFor(new Request("http://app.test/app/accounts/a1", { method: "POST", body }), {
      account: "a1",
    }),
  );
};

describe("app.accounts.$account action", () => {
  beforeEach(() => {
    backendFetch.mockReset();
    backendFetch.mockResolvedValue({});
  });

  it("updates the account with its joint share, kind, limit and 0% date", async () => {
    const res = dataAnswer(
      await post({
        intent: "update",
        accountId: "a1",
        name: "Card",
        type: "Credit Card",
        balance: "-250",
        ownership: "joint",
        sharePercent: "40",
        creditLimit: "3000",
        promoZeroPercentUntil: "2027-06-30",
        accountSubtype: "",
      }),
    );
    expect(res.data).toEqual({ success: true });
    expect(backendFetch).toHaveBeenCalledWith(
      "/accounts/a1",
      expect.objectContaining({
        method: "PATCH",
        accessToken: "token",
        body: {
          name: "Card",
          type: "Credit Card",
          balance: -250,
          ownership: "joint",
          sharePercent: 40,
          accountSubtype: null,
          creditLimit: 3000,
          promoZeroPercentUntil: "2027-06-30",
        },
      }),
    );
  });

  it("sends only what the form posted: no name or type when they were not changed", async () => {
    await post({ intent: "update", accountId: "a1", interestRate: "4.2", repaymentType: "" });
    expect(backendFetch).toHaveBeenCalledWith(
      "/accounts/a1",
      expect.objectContaining({ body: { interestRate: 4.2, repaymentType: null } }),
    );
  });

  it("falls back to the route's account id", async () => {
    await post({ intent: "update", name: "Pot", type: "Saving" });
    expect(backendFetch).toHaveBeenCalledWith(
      "/accounts/a1",
      expect.objectContaining({ method: "PATCH" }),
    );
  });

  it("deletes the account, then sends the user back to the accounts list", async () => {
    const res = responseAnswer(await post({ intent: "delete", accountId: "a1" }));
    expect(backendFetch).toHaveBeenCalledWith(
      "/accounts/a1",
      expect.objectContaining({ method: "DELETE", accessToken: "token" }),
    );
    expect(res.status).toBe(302);
    expect(res.headers.get("Location")).toBe("/app/accounts");
  });

  it.each([
    ["savings", "/app/savings"],
    ["pension", "/app/pension"],
    ["https://elsewhere.example", "/app/accounts"],
  ])("a delete from the list %s goes back to %s", async (accountListPage, to) => {
    const res = responseAnswer(await post({ intent: "delete", accountId: "a1", accountListPage }));
    expect(res.headers.get("Location")).toBe(to);
  });

  it.each([
    ["close", true],
    ["reopen", false],
  ])(
    "sends %s as the one change, at the version shown, and stays on the page",
    async (intent, closed) => {
      const res = dataAnswer(
        await post({ intent, accountId: "a1", version: "2026-12-22T10:00:00.000Z", balance: "5" }),
      );
      expect(res.data).toEqual({ success: true });
      expect(backendFetch).toHaveBeenCalledTimes(1);
      expect(backendFetch).toHaveBeenCalledWith(
        "/accounts/a1",
        expect.objectContaining({
          method: "PATCH",
          accessToken: "token",
          ifMatch: etagFor("2026-12-22T10:00:00.000Z"),
          body: { closed },
        }),
      );
    },
  );

  it("refuses an unknown intent with 400 and calls nothing", async () => {
    const res = dataAnswer(await post({ intent: "archive" }));
    expect(res.init.status).toBe(400);
    expect(backendFetch).not.toHaveBeenCalled();
  });

  it("stays on the page with the error when the delete fails", async () => {
    backendFetch.mockRejectedValue(new BackendError("server", "/accounts/a1", 500));
    const res = dataAnswer(await post({ intent: "delete", accountId: "a1" }));
    expect(res).not.toBeInstanceOf(Response);
    expect(res.data.success).toBe(false);
    expect(res.init.status).toBe(500);
  });

  it("adds a goal to this page's account, whatever account the form names", async () => {
    const res = dataAnswer(
      await post({
        intent: "create-goal",
        accountId: "someone-else",
        targetAmount: "3000",
        targetDate: "",
        label: " Holiday ",
      }),
    );
    expect(res.data).toEqual({ success: true });
    expect(backendFetch).toHaveBeenCalledWith(
      "/accounts/a1/goals",
      expect.objectContaining({
        method: "POST",
        accessToken: "token",
        body: { targetAmount: 3000, targetDate: null, label: "Holiday" },
      }),
    );
  });

  it("changes a goal with If-Match, clearing an emptied field", async () => {
    const res = dataAnswer(
      await post({
        intent: "update-goal",
        goalId: "g1",
        targetAmount: "500",
        targetDate: "2027-06-01",
        label: "",
        version: "2026-11-01T00:00:00.000Z",
      }),
    );
    expect(res.data).toEqual({ success: true });
    expect(backendFetch).toHaveBeenCalledWith(
      "/account-goals/g1",
      expect.objectContaining({
        method: "PATCH",
        accessToken: "token",
        ifMatch: '"2026-11-01T00:00:00.000Z"',
        body: { targetAmount: 500, targetDate: "2027-06-01", label: null },
      }),
    );
  });

  it("removes a goal by its id", async () => {
    const res = dataAnswer(await post({ intent: "delete-goal", goalId: "g1" }));
    expect(res.data).toEqual({ success: true });
    expect(backendFetch).toHaveBeenCalledWith(
      "/account-goals/g1",
      expect.objectContaining({ method: "DELETE", accessToken: "token" }),
    );
  });
});
