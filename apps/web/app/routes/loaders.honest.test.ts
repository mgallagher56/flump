import type { LoaderFunctionArgs, Params } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

// The global test setup stubs parts of react-router; loaders need the real `data` and `redirect`.
vi.mock("react-router", async () => await vi.importActual("react-router"));

const getAuthSession =
  vi.fn<
    (
      args: LoaderFunctionArgs,
      options?: { ensureSignedIn: boolean },
    ) => Promise<{ user: { id: string } | null; accessToken: string | null }>
  >();
vi.mock("~/utils/auth.server", () => ({
  getAuthSession: (...a: Parameters<typeof getAuthSession>) => getAuthSession(...a),
  authHeader: ({ accessToken }: { accessToken?: string }) => ({
    Authorization: `Bearer ${accessToken}`,
  }),
}));

import { redirect, RouterContextProvider } from "react-router";
import { apiConfig } from "~/config.server";
import {
  accountDetailFixture,
  accountWithDetailsFixture,
  profileFixture,
} from "~/test/fixtures/contractResponses";
import { loader as appIndexLoader } from "./app._index";
import { loader as accountLoader } from "./app.accounts.$account";
import { loader as onboardingLoader } from "./app.onboarding";
import { loader as profileLoader } from "./app.profile";

const signedIn = { user: { id: "u1" }, accessToken: "tok" };
const args = (url = "http://localhost/app", params: Params = {}): LoaderFunctionArgs => ({
  request: new Request(url),
  url: new URL(url),
  pattern: "/",
  params,
  context: new RouterContextProvider(),
});

const respond = (status: number, body: unknown = {}) =>
  vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(body), { status }));

const isRouteErrorPayload = (value: unknown): value is { kind: string; endpoint?: string } =>
  typeof value === "object" && value !== null && "kind" in value && typeof value.kind === "string";

/** The Response a load rejects with; throws when it resolves or rejects with anything else. */
async function thrownResponse(p: Promise<unknown>): Promise<Response> {
  try {
    await p;
  } catch (error: unknown) {
    if (error instanceof Response) {
      return error;
    }
    throw error;
  }
  throw new Error("expected rejection");
}

/** The route error a load rejects with; throws when it resolves or rejects with anything else. */
async function caught(
  p: Promise<unknown>,
): Promise<{ init: ResponseInit | null; data: { kind: string; endpoint?: string } }> {
  try {
    await p;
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
  throw new Error("expected rejection");
}

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

beforeEach(() => {
  vi.clearAllMocks();
  getAuthSession.mockResolvedValue(signedIn);
});

const unauthorisedContract = async (load: () => Promise<unknown>) => {
  globalThis.fetch = respond(401);
  const err = await caught(load());
  expect(err).not.toBeInstanceOf(Response);
  expect(err.init?.status).toBe(401);
  expect(err.data.kind).toBe("unauthorised");
};

describe("401 contract", () => {
  it("profile loader rejects 401 unauthorised", () =>
    unauthorisedContract(() => profileLoader(args())));
  it("onboarding loader rejects 401 unauthorised", () =>
    unauthorisedContract(() => onboardingLoader(args())));
  it("account loader rejects 401 unauthorised", () =>
    unauthorisedContract(() => accountLoader(args("http://localhost/x", { account: "a1" }))));
});

describe("missing access token", () => {
  beforeEach(() => {
    getAuthSession.mockResolvedValue({ user: { id: "u1" }, accessToken: undefined });
  });

  it("onboarding loader rejects 401 without fetching", async () => {
    globalThis.fetch = vi.fn();
    const err = await caught(onboardingLoader(args()));
    expect(err.init?.status).toBe(401);
    expect(err.data).toEqual({ kind: "unauthorised", endpoint: "/user-profile" });
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it("profile loader rejects 401 without fetching", async () => {
    globalThis.fetch = vi.fn();
    const err = await caught(profileLoader(args()));
    expect(err.init?.status).toBe(401);
    expect(err.data).toEqual({ kind: "unauthorised", endpoint: "/user-profile" });
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it("account loader rejects 401 without fetching", async () => {
    globalThis.fetch = vi.fn();
    const err = await caught(accountLoader(args("http://localhost/x", { account: "a1" })));
    expect(err.init?.status).toBe(401);
    expect(err.data).toEqual({ kind: "unauthorised", endpoint: "/accounts/a1" });
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it("app index loader rejects 401 without fetching", async () => {
    globalThis.fetch = vi.fn();
    const err = await caught(appIndexLoader(args()));
    expect(err.init?.status).toBe(401);
    expect(err.data.kind).toBe("unauthorised");
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
});

describe("app.profile loader", () => {
  it("maps a backend 500 to 502 and never returns default data", async () => {
    globalThis.fetch = respond(500);
    const err = await caught(profileLoader(args()));
    expect(err.init?.status).toBe(502);
    expect(err.data).toEqual({ kind: "server", endpoint: "/user-profile" });
  });

  it("returns the profile on success", async () => {
    globalThis.fetch = respond(200, { ...profileFixture, annualSalary: 1 });
    const res = await profileLoader(args());
    expect(res.data.userProfile.annualSalary).toBe(1);
  });
});

describe("app.onboarding loader", () => {
  it("rejects 503 when fetch fails instead of returning defaults", async () => {
    globalThis.fetch = vi.fn<typeof fetch>().mockRejectedValue(new Error("down"));
    const err = await caught(onboardingLoader(args()));
    expect(err.init?.status).toBe(503);
  });

  it("returns the profile and never the access token on success (E20-N7)", async () => {
    // Someone still in setup: a finished profile is sent to the dashboard instead.
    globalThis.fetch = respond(200, {
      ...profileFixture,
      enabledPages: [],
      introsSeen: ["tour"],
      onboardingCompleted: false,
    });
    const answer = await onboardingLoader(args());
    if (answer instanceof Response) {
      throw new Error("expected data, got a redirect");
    }
    const res = answer;
    expect(res.data.userProfile).toBeDefined();
    expect(res.data).not.toHaveProperty("accessToken");
    expect(JSON.stringify(res.data)).not.toContain("tok");
  });
});

describe("app index loader", () => {
  it("rejects 502 on profile 500 rather than redirecting", async () => {
    globalThis.fetch = respond(500);
    const err = await caught(appIndexLoader(args()));
    expect(err.init?.status).toBe(502);
  });

  it("redirects to the welcome tour when not completed and the tour is unseen", async () => {
    globalThis.fetch = respond(200, { ...profileFixture, onboardingCompleted: false });
    const res: Response = await appIndexLoader(args());
    expect(res.headers.get("Location")).toBe("/app/welcome");
  });

  it("redirects to onboarding when not completed and the tour is seen", async () => {
    globalThis.fetch = respond(200, {
      ...profileFixture,
      introsSeen: ["tour"],
      onboardingCompleted: false,
    });
    const res: Response = await appIndexLoader(args());
    expect(res.headers.get("Location")).toBe("/app/onboarding");
  });

  it("redirects home when completed", async () => {
    globalThis.fetch = respond(200, { ...profileFixture, onboardingCompleted: true });
    const res: Response = await appIndexLoader(args());
    expect(res.headers.get("Location")).toBe("/");
  });

  it("redirects to /login without reading the token when there is no user", async () => {
    getAuthSession.mockResolvedValue({ user: null, accessToken: undefined });
    globalThis.fetch = vi.fn();
    const res: Response = await appIndexLoader(args());
    expect(res.headers.get("Location")).toBe("/login");
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it("lets an auth redirect pass through", async () => {
    const r = redirect("/somewhere");
    getAuthSession.mockRejectedValue(r);
    expect(await thrownResponse(appIndexLoader(args()))).toBe(r);
  });
});

describe("account detail loader", () => {
  it("rejects 404 with kind not-found", async () => {
    globalThis.fetch = respond(404);
    const err = await caught(accountLoader(args("http://localhost/x", { account: "a1" })));
    expect(err.init?.status).toBe(404);
    expect(err.data.kind).toBe("not-found");
  });

  it("rejects 502 on a 500", async () => {
    globalThis.fetch = respond(500);
    const err = await caught(accountLoader(args("http://localhost/x", { account: "a1" })));
    expect(err.init?.status).toBe(502);
  });

  it("encodes the account id in the backend path", async () => {
    globalThis.fetch = respond(200, accountWithDetailsFixture);
    await accountLoader(args("http://localhost/x", { account: "a/b?c" }));
    expect(vi.mocked(globalThis.fetch).mock.calls[0][0]).toBe(
      `${apiConfig.apiBaseUrl}/v1/accounts/a%2Fb%3Fc`,
    );
  });

  it("treats a null body as a bad response (it breaks the contract), never a TypeError", async () => {
    globalThis.fetch = respond(200, null);
    const err = await caught(accountLoader(args("http://localhost/x", { account: "a1" })));
    expect(err.init?.status).toBe(502);
    expect(err.data.kind).toBe("bad-response");
  });

  it("calls the configured base URL and returns nested details", async () => {
    globalThis.fetch = respond(200, accountWithDetailsFixture);
    const res = await accountLoader(args("http://localhost/x", { account: "a1" }));
    expect(res.data.accountDetails).toEqual([accountDetailFixture]);
    expect(vi.mocked(globalThis.fetch).mock.calls[0][0]).toBe(
      `${apiConfig.apiBaseUrl}/v1/accounts/a1`,
    );
  });
});
