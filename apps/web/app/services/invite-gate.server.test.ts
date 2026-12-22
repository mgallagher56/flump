// @vitest-environment node
import { RouterContextProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("~/utils/auth.server", () => ({ getAuthSession: vi.fn() }));
vi.mock("./beta-mode.server", () => ({ isInviteOnly: vi.fn() }));

import { getAuthSession } from "~/utils/auth.server";
import { isInviteOnly } from "./beta-mode.server";
import { inviteGateMiddleware } from "./invite-gate.server";
import { loadRootProfile } from "./root-profile.server";

const realFetch = globalThis.fetch;
const backendAnswers = (status: number, body: unknown) => {
  globalThis.fetch = vi.fn(
    async () =>
      new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
  ) as typeof fetch;
};

/** Stands in for every loader below the root: it records that it ran and returns its data. */
const OTHER_ROUTE_DATA = { accounts: [{ name: "Joint savings", balance: 1200 }] };
/** `page` is React Router's `url`: the page a client navigation's `.data` read is for. */
function runGate(path: string, method = "GET", cookie?: string, page = path) {
  const loaderRan = vi.fn();
  const next = vi.fn(async () => {
    loaderRan();
    return new Response(JSON.stringify(OTHER_ROUTE_DATA));
  });
  const context = new RouterContextProvider();
  const request = new Request(`https://localhost${path}`, {
    method,
    headers: cookie ? { Cookie: cookie } : {},
  });
  const result = Promise.resolve(
    inviteGateMiddleware(
      { request, url: new URL(`https://localhost${page}`), pattern: "/*", params: {}, context },
      next,
    ),
  );
  return { result, next, loaderRan, context };
}

/** First call (the profile) answers not invited, the second (the redeem) as given. */
const answers = (redeemStatus: number, redeemBody: unknown) => {
  globalThis.fetch = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(
      new Response(JSON.stringify({ error: "not_invited" }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      }),
    )
    .mockResolvedValueOnce(
      new Response(JSON.stringify(redeemBody), {
        status: redeemStatus,
        headers: { "Content-Type": "application/json" },
      }),
    );
};

/** What the gate puts in the `data(...)` it throws. */
type ThrownPayload = { kind: string; offerDataDownload?: boolean };

/** The thrown `data(...)` payload's kind and download offer, when the error has that shape. */
const notInvitedPayload = (error: unknown): ThrownPayload => {
  if (
    typeof error === "object" &&
    error !== null &&
    "data" in error &&
    typeof error.data === "object" &&
    error.data !== null &&
    "kind" in error.data &&
    typeof error.data.kind === "string"
  ) {
    const offer = "offerDataDownload" in error.data ? error.data.offerDataDownload : undefined;
    return {
      kind: error.data.kind,
      offerDataDownload: typeof offer === "boolean" ? offer : undefined,
    };
  }
  throw new Error("expected the gate to throw data(...) with a kind");
};

/** The Response the gate throws; throws when it resolves or throws anything else. */
const thrownResponse = async (pending: Promise<unknown>): Promise<Response> => {
  try {
    await pending;
  } catch (error: unknown) {
    if (error instanceof Response) {
      return error;
    }
    throw error;
  }
  throw new Error("expected the gate to throw a Response");
};

const offered = async () => {
  const thrown = {
    data: notInvitedPayload(await runGate("/app").result.catch((error: unknown) => error)),
  };
  expect(thrown.data.kind).toBe("not-invited");
  return thrown.data.offerDataDownload;
};

const json = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } });

/** The profile read answers not invited; the summary read answers as given. */
const notInvitedThen = (summary: Response | Error) => {
  globalThis.fetch = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(
      new Response(JSON.stringify({ error: "not_invited" }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      }),
    )
    .mockImplementationOnce(async () => {
      if (summary instanceof Error) {
        throw summary;
      }
      return summary;
    });
};

describe("inviteGateMiddleware", () => {
  beforeEach(() => {
    vi.mocked(getAuthSession).mockResolvedValue({
      user: { id: "user_uninvited" },
      accessToken: "tok",
      headers: undefined,
    });
    vi.mocked(isInviteOnly).mockResolvedValue(true);
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
    vi.clearAllMocks();
  });

  it("stops an uninvited page load before any other route's loader runs", async () => {
    backendAnswers(403, { statusCode: 403, error: "not_invited" });
    for (const path of ["/app", "/app/accounts", "/app/budget", "/app/retirement", "/tools", "/"]) {
      const { result, loaderRan } = runGate(path);
      const thrown = await result.catch((error: unknown) => error);
      // `data(...)` thrown from middleware: React Router renders it in the root error boundary.
      expect(thrown).toMatchObject({ init: { status: 403 }, data: { kind: "not-invited" } });
      expect(loaderRan).not.toHaveBeenCalled();
    }
  });

  describe("whether the not-invited page offers Download your data", () => {
    it("not when the account has nothing to export (never invited)", async () => {
      notInvitedThen(json({ hasData: false }));
      expect(await offered()).toBe(false);
      const [url] = vi.mocked(globalThis.fetch).mock.calls[1];
      expect(String(url)).toMatch(/\/v1\/user-profile\/export\/summary$/);
    });

    it("yes when the account holds data (a removed member)", async () => {
      notInvitedThen(json({ hasData: true }));
      expect(await offered()).toBe(true);
    });

    it("yes when the answer cannot be had, so a data right is never hidden by a fault", async () => {
      notInvitedThen(new TypeError("fetch failed"));
      expect(await offered()).toBe(true);
    });
  });

  it("lets an invited page load through and shares the profile read with the root loader", async () => {
    backendAnswers(200, { id: "p" });
    const { result, loaderRan, context } = runGate("/app");
    await result;
    expect(loaderRan).toHaveBeenCalledOnce();
    // The root loader's read in the same request is the gate's own promise: no second call.
    void loadRootProfile(context, "tok").catch(() => undefined);
    expect(globalThis.fetch).toHaveBeenCalledOnce();
  });

  it("does nothing while the beta is open: no session or profile read", async () => {
    vi.mocked(isInviteOnly).mockResolvedValue(false);
    backendAnswers(403, { error: "not_invited" });
    const { result, loaderRan } = runGate("/app");
    await result;
    expect(loaderRan).toHaveBeenCalledOnce();
    expect(getAuthSession).not.toHaveBeenCalled();
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it("lets a signed-out visitor through without a profile read", async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      user: null,
      accessToken: null,
      headers: undefined,
    });
    backendAnswers(403, { error: "not_invited" });
    const { result, loaderRan } = runGate("/app");
    await result;
    expect(loaderRan).toHaveBeenCalledOnce();
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it.each([
    ["/logout", "POST"],
    ["/login", "GET"],
    ["/callback", "GET"],
    ["/invite", "GET"],
    ["/invite/abc", "GET"],
    ["/split", "GET"],
    ["/split/", "GET"],
    [`/split/${"a".repeat(43)}`, "GET"],
    ["/plus/join/abc", "GET"],
    ["/household/join/abc", "GET"],
    ["/api/user-profile", "GET"],
    ["/app/accounts", "POST"],
  ])("never checks %s (%s)", async (path, method) => {
    backendAnswers(403, { error: "not_invited" });
    const { result, loaderRan } = runGate(path, method);
    await result;
    expect(loaderRan).toHaveBeenCalledOnce();
    expect(isInviteOnly).not.toHaveBeenCalled();
  });

  it("checks a client navigation's .data read as its page", async () => {
    backendAnswers(403, { error: "not_invited" });
    const { result, loaderRan } = runGate("/app.data?_routes=root", "GET", undefined, "/app");
    await result.catch(() => undefined);
    expect(isInviteOnly).toHaveBeenCalledOnce();
    expect(loaderRan).not.toHaveBeenCalled();
  });

  it.each([
    "/logout",
    "/signup",
    "/SignUp",
    "/account-deleted",
    "/email/confirm",
    "/email/news",
    "/account/export",
    "/api",
    "/healthz",
    "/ping",
    "/robots.txt",
    "/csp-report",
  ])("never checks a page load of %s", async (path) => {
    backendAnswers(403, { error: "not_invited" });
    const { result, loaderRan } = runGate(path);
    await result;
    expect(loaderRan).toHaveBeenCalledOnce();
    expect(isInviteOnly).not.toHaveBeenCalled();
  });

  // The open paths match the whole path only: a page whose path merely starts or ends like one of
  // them is still checked, so the list cannot be used to reach the app uninvited.
  it.each([
    "/app/login",
    "/login-help",
    "/app/logout",
    "/logout-now",
    "/app/callback",
    "/callbacks",
    "/app/signup",
    "/signup-later",
    "/app/invite/abc",
    "/invites",
    "/sandbox",
    "/sandbox/",
    "/app/sandbox",
    "/sandbox-extra",
    "/app/account-deleted",
    "/account-deleted-x",
    "/app/account/export",
    "/account/exports",
    "/app/api/x",
    "/apiary",
    "/app/healthz",
    "/healthzz",
    "/app/ping",
    "/pings",
    "/app/robots.txt",
    "/robots.txt.bak",
    "/split/join",
    "/split/join/",
    "/split/Join",
    "/split/%6aoin",
    "/split/abc/x",
    "/splits",
    "/app/split",
    "/app/split-costs/abc",
    "/app/csp-report",
    "/csp-reports",
  ])("still checks a page load of %s", async (path) => {
    backendAnswers(403, { statusCode: 403, error: "not_invited" });
    const { result, loaderRan } = runGate(path);
    const thrown = await result.catch((error: unknown) => error);
    expect(thrown).toMatchObject({ init: { status: 403 }, data: { kind: "not-invited" } });
    expect(loaderRan).not.toHaveBeenCalled();
  });

  it("reads the session without forcing a sign-in", async () => {
    backendAnswers(200, { id: "p" });
    const { result } = runGate("/app");
    await result;
    expect(getAuthSession).toHaveBeenCalledWith(expect.anything(), { ensureSignedIn: false });
  });

  it("needs both a user and an access token before it reads the profile", async () => {
    backendAnswers(403, { error: "not_invited" });
    for (const partial of [
      { user: null, accessToken: "tok", headers: undefined },
      { user: { id: "user_uninvited" }, accessToken: null, headers: undefined },
    ]) {
      vi.mocked(getAuthSession).mockResolvedValue(partial);
      const { result, loaderRan } = runGate("/app");
      await result;
      expect(loaderRan).toHaveBeenCalledOnce();
    }
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it("leaves any other backend failure to the root loader", async () => {
    backendAnswers(500, {});
    const { result, loaderRan } = runGate("/app");
    await result;
    expect(loaderRan).toHaveBeenCalledOnce();
  });

  describe("a pending invite from a sign-up that did not come back to /invite", () => {
    const token = `${"p".repeat(40)}_-1`;
    const cookie = `flump_invite=${token}`;

    it("redeems it wherever the person lands, clears it and opens the app", async () => {
      answers(200, { status: "joined" });
      const { result, loaderRan } = runGate("/app/budget", "GET", cookie);
      const thrown = await thrownResponse(result);
      expect(thrown.status).toBe(302);
      expect(thrown.headers.get("Location")).toBe("/app");
      expect(thrown.headers.get("Set-Cookie")).toMatch(/flump_invite=;.*Max-Age=0/);
      expect(loaderRan).not.toHaveBeenCalled();
      const [url, init] = vi.mocked(globalThis.fetch).mock.calls[1];
      expect(String(url)).toMatch(/\/v1\/beta\/invites\/redeem$/);
      expect(JSON.parse(String(init?.body))).toEqual({ token });
    });

    it("opens the app when the backend says the person already had access", async () => {
      answers(200, { status: "already-member" });
      const { result } = runGate("/app/budget", "GET", cookie);
      const thrown = await thrownResponse(result);
      expect(thrown.headers.get("Location")).toBe("/app");
      expect(thrown.headers.get("Set-Cookie")).toContain("Max-Age=0");
    });

    it("drops an unusable one and loads the page again, which then shows not invited", async () => {
      answers(410, { code: "invite_unusable", message: "This invite link cannot be used." });
      const { result } = runGate("/app?x=1", "GET", cookie);
      const thrown = await thrownResponse(result);
      expect(thrown.headers.get("Location")).toBe("/app?x=1");
      expect(thrown.headers.get("Set-Cookie")).toContain("Max-Age=0");
    });

    it("drops it when rate limited, so it is not spent again on every page", async () => {
      answers(429, {});
      const { result } = runGate("/app", "GET", cookie);
      const thrown = await thrownResponse(result);
      expect(thrown.headers.get("Location")).toBe("/app");
      expect(thrown.headers.get("Set-Cookie")).toContain("Max-Age=0");
    });

    it("never redirects off the site from a path with leading slashes", async () => {
      answers(410, { code: "invite_unusable", message: "This invite link cannot be used." });
      const { result } = runGate("//evil.example/x", "GET", cookie);
      const thrown = await thrownResponse(result);
      expect(thrown.headers.get("Location")).toBe("/evil.example/x");
    });
  });
});
