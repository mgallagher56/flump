// @vitest-environment node
// happy-dom drops Set-Cookie on Headers and Response, so use the native Node classes.
import type { LoaderFunctionArgs, RouterContextProvider as RouterContext } from "react-router";
import { beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { applyRefreshedCookies } from "~/security/session-cookies.server";
import { getAuthSession, refreshAuthSession, requireAccessToken } from "./auth.server";

type AuthCallback = (auth: {
  getAccessToken: () => string;
}) => Promise<{ accessToken: string | null }>;
/** What authkit's loader answers with, as these tests stub it. */
type AuthkitResult = {
  data: { user: { id: string } | null; accessToken: string | null };
  init?: { headers: Headers };
};
const mockAuthkitLoader =
  vi.fn<
    (
      args: LoaderFunctionArgs,
      cb: AuthCallback,
      options?: { ensureSignedIn: boolean },
    ) => Promise<AuthkitResult>
  >();

const mockRefreshSession = vi.fn<(request: Request) => Promise<{ headers: HeadersInit }>>();

vi.mock("~/features/auto-sign-out/webSignIn.server", () => ({
  checkWebSignIn: async () => ({ ended: false, signIn: {}, cookies: [] }),
  stateOf: () => ({ isKept: true, endsInMs: 0 }),
}));

vi.mock("@workos-inc/authkit-react-router", () => ({
  refreshSession: (request: Request) => mockRefreshSession(request),
  authkitLoader: (...args: Parameters<typeof mockAuthkitLoader>) => mockAuthkitLoader(...args),
}));
// The global test setup stubs react-router; this file needs the real RouterContextProvider.
vi.mock("react-router", async () => await vi.importActual("react-router"));

const { RouterContextProvider } = await import("react-router");

const COOKIE = "__Host-wos-session=sealed; Max-Age=1209600; Path=/; Secure; HttpOnly; SameSite=Lax";

/** Loader arguments carrying `context`; the session code keys its single flight on it. */
const argsWith = (context: Readonly<RouterContext>): LoaderFunctionArgs => ({
  request: new Request("http://localhost/"),
  url: new URL("http://localhost/"),
  pattern: "/",
  params: {},
  context,
});

const refreshed = (cookie: string) => async (_args: LoaderFunctionArgs, cb: AuthCallback) => {
  await cb({ getAccessToken: () => "tok" });
  return {
    data: { user: { id: "u1" }, accessToken: "tok" },
    init: { headers: new Headers({ "Set-Cookie": cookie }) },
  };
};

beforeEach(() => {
  mockAuthkitLoader.mockReset();
});

describe("refreshed session cookie hand-off (E20-N2)", () => {
  test("records the refresh Set-Cookie against the request context", async () => {
    const context = {};
    mockAuthkitLoader.mockImplementationOnce(refreshed("wos-session=new; Path=/"));
    await getAuthSession(argsWith(context as Readonly<RouterContext>));
    const res = applyRefreshedCookies(context, new Response("ok"));
    expect(res.headers.getSetCookie()).toEqual(["wos-session=new; Path=/"]);
  });

  test("works with a real RouterContextProvider as the key", async () => {
    const context = new RouterContextProvider();
    mockAuthkitLoader.mockImplementationOnce(refreshed(COOKIE));
    await getAuthSession(argsWith(context));
    const res = applyRefreshedCookies(context, new Response("ok"));
    expect(res.headers.getSetCookie()).toEqual([COOKIE]);
  });

  test("passes __Host-, Secure, HttpOnly and SameSite attributes through verbatim", async () => {
    const context = new RouterContextProvider();
    mockAuthkitLoader.mockImplementationOnce(refreshed(COOKIE));
    await getAuthSession(argsWith(context));
    const [cookie] = applyRefreshedCookies(context, new Response("ok")).headers.getSetCookie();
    expect(cookie).toBe(COOKIE);
    expect(cookie).toContain("__Host-");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).not.toContain("Domain");
  });

  test("records nothing when the session was not refreshed", async () => {
    const context = {};
    mockAuthkitLoader.mockResolvedValueOnce({
      data: { user: { id: "u1" }, accessToken: "tok" },
      init: { headers: new Headers() },
    });
    await getAuthSession(argsWith(context as Readonly<RouterContext>));
    const original = new Response("ok");
    expect(applyRefreshedCookies(context, original)).toBe(original);
  });

  test("still appends the cookie when the loader throws a redirect after a refresh", async () => {
    const context = new RouterContextProvider();
    mockAuthkitLoader.mockImplementationOnce(refreshed(COOKIE));
    const session = await getAuthSession(argsWith(context));
    let thrown: unknown;
    try {
      requireAccessToken({ accessToken: null });
      expect.unreachable();
    } catch (error) {
      thrown = error;
    }
    expect(session.user?.id).toBe("u1");
    if (!(thrown instanceof Response)) {
      throw new Error("expected requireAccessToken to throw a redirect Response");
    }
    const res = applyRefreshedCookies(context, thrown);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/login");
    expect(res.headers.getSetCookie()).toEqual([COOKIE]);
  });
});

describe("single-flight refresh per request", () => {
  test("two concurrent calls with the same context call authkit once and record one cookie", async () => {
    const context = new RouterContextProvider();
    let release!: () => void;
    const gate = new Promise<void>((r) => {
      release = r;
    });
    mockAuthkitLoader.mockImplementation(async (args, cb) => {
      await gate;
      return refreshed(COOKIE)(args, cb);
    });
    const a = getAuthSession(argsWith(context));
    const b = getAuthSession(argsWith(context), { ensureSignedIn: false });
    release();
    const [first, second] = await Promise.all([a, b]);
    expect(mockAuthkitLoader).toHaveBeenCalledTimes(1);
    expect(first.accessToken).toBe("tok");
    expect(second.accessToken).toBe("tok");
    const res = applyRefreshedCookies(context, new Response("ok"));
    expect(res.headers.getSetCookie()).toEqual([COOKIE]);
  });

  test("different contexts do not share a session", async () => {
    mockAuthkitLoader.mockImplementation(refreshed(COOKIE));
    await getAuthSession(argsWith(new RouterContextProvider()));
    await getAuthSession(argsWith(new RouterContextProvider()));
    expect(mockAuthkitLoader).toHaveBeenCalledTimes(2);
  });

  test("a rejected attempt is dropped so a later call can retry", async () => {
    const context = new RouterContextProvider();
    mockAuthkitLoader.mockRejectedValueOnce(new Response(null, { status: 302 }));
    await expect(getAuthSession(argsWith(context))).rejects.toBeInstanceOf(Response);
    mockAuthkitLoader.mockImplementationOnce(refreshed(COOKIE));
    const session = await getAuthSession(argsWith(context));
    expect(session.user?.id).toBe("u1");
    expect(mockAuthkitLoader).toHaveBeenCalledTimes(2);
  });

  test("a signed-out ensureSignedIn caller falls through to the real redirect", async () => {
    const context = new RouterContextProvider();
    const redirect = new Response(null, { status: 302, headers: { Location: "https://auth" } });
    mockAuthkitLoader.mockResolvedValueOnce({ data: { user: null, accessToken: null } });
    mockAuthkitLoader.mockRejectedValueOnce(redirect);
    await expect(getAuthSession(argsWith(context))).rejects.toBe(redirect);
    expect(mockAuthkitLoader.mock.calls[1][2]).toEqual({ ensureSignedIn: true });
  });
});

const argsWithCookie = () => {
  const args = argsWith(new RouterContextProvider());
  return {
    ...args,
    request: new Request("http://localhost/app/profile", {
      method: "POST",
      headers: { cookie: "theme=dark; wos-session=old" },
      body: "code=1",
    }),
  };
};

describe("refreshAuthSession (after a change of sign-in email)", () => {
  const NEW_COOKIE = "wos-session=newest; Path=/; HttpOnly";

  beforeEach(() => {
    mockRefreshSession.mockReset().mockResolvedValue({ headers: { "Set-Cookie": NEW_COOKIE } });
  });

  test("hands the renewed session to the browser", async () => {
    const args = argsWithCookie();
    await refreshAuthSession(args, { headers: undefined });
    expect(mockRefreshSession.mock.calls[0]?.[0].headers.get("cookie")).toBe(
      "theme=dark; wos-session=old",
    );
    const res = applyRefreshedCookies(args.context, new Response("ok"));
    expect(res.headers.getSetCookie()).toEqual([NEW_COOKIE]);
  });

  test("never spends a refresh token this request has already used", async () => {
    await refreshAuthSession(argsWithCookie(), {
      headers: new Headers({ "Set-Cookie": "wos-session=renewed; Path=/; HttpOnly" }),
    });
    expect(mockRefreshSession.mock.calls[0]?.[0].headers.get("cookie")).toBe(
      "theme=dark; wos-session=renewed",
    );
  });

  test("lets the change stand when the session cannot be renewed", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    mockRefreshSession.mockRejectedValue(new Error("down"));
    const args = argsWithCookie();
    await expect(refreshAuthSession(args, { headers: undefined })).resolves.toBeUndefined();
    expect(applyRefreshedCookies(args.context, new Response("ok")).headers.getSetCookie()).toEqual(
      [],
    );
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});
