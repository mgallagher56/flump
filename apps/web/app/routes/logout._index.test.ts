// @vitest-environment node
// happy-dom drops Set-Cookie on Response, so use the native Node fetch classes.
import { RouterContextProvider } from "react-router";
import type { ActionFunctionArgs } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

const mocks = vi.hoisted(() => ({
  signOut: vi.fn(),
  order: [] as Array<string>,
  ensureSessionStorage: vi.fn(),
  hasSealedSession: vi.fn(),
}));

vi.mock("@workos-inc/authkit-react-router", () => ({ signOut: mocks.signOut }));
vi.mock("~/utils/auth.server", () => ({
  ensureSessionStorage: mocks.ensureSessionStorage,
  // Any call would be a regression: logout must never read or refresh the session.
  getAuthSession: () => {
    throw new Error("logout must not call getAuthSession");
  },
}));
vi.mock("~/utils/sessionCookie.server", () => ({ hasSealedSession: mocks.hasSealedSession }));

import { writeWebSignIn } from "~/features/auto-sign-out/webSignIn.server";
import { action, loader } from "./logout._index";

// The global test setup stubs react-router; the loader needs the real `redirect`.
vi.mock("react-router", async () => await vi.importActual("react-router"));

/** Route arguments for a request; logout reads only `request`. */
const argsFor = (request: Request): ActionFunctionArgs => ({
  request,
  url: new URL(request.url),
  pattern: "/logout",
  params: {},
  context: new RouterContextProvider(),
});

const makeArgs = (url: string, method = "GET", headers?: Record<string, string>) =>
  argsFor(new Request(url, { method, headers }));

/** The action's answer as a Response; throws when it is anything else. */
const responseOf = (value: unknown): Response => {
  if (value instanceof Response) {
    return value;
  }
  throw new Error("expected the action to answer with a Response");
};

const CLEAR_COOKIE = "flump_has_session=; Path=/; SameSite=Lax; Max-Age=0";
const CLEAR_LINK = "flump_split_link=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0";
const CLEAR_AGAIN = "flump_sign_in_again=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0";
const CLEAR_SIGN_IN = "flump_web_sign_in=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0";
const CLEAR_TAB = "flump_open=; Path=/; SameSite=Lax; Max-Age=0";
// Added by the shared `sessionClearCookies` when authkit's response did not clear the session itself.
const SESSION_CLEAR = "wos-session=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax";

beforeEach(() => {
  mocks.order.length = 0;
  mocks.ensureSessionStorage.mockReset();
  mocks.ensureSessionStorage.mockImplementation(async () => {
    mocks.order.push("ensure");
  });
  mocks.hasSealedSession.mockReset();
  mocks.hasSealedSession.mockResolvedValue(true);
  mocks.signOut.mockReset();
  mocks.signOut.mockImplementation(async () => {
    mocks.order.push("signOut");
    return new Response(null, { status: 302 });
  });
  vi.stubEnv("VITE_MARKETING_URL", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

const signOutWith = async (isKept: boolean, next?: string) => {
  vi.stubEnv("WORKOS_COOKIE_PASSWORD", "p".repeat(32));
  const url = "http://localhost:3000/logout";
  const record = await writeWebSignIn(new Request(url), {
    userId: "u1",
    sessionId: "s1",
    startedAt: 1,
    usedAt: 1,
    isKept,
  });
  const cookie = record.split(";")[0] ?? "";
  const res = responseOf(
    await action(
      argsFor(
        new Request(url, {
          method: "POST",
          headers: { Cookie: cookie },
          body: new URLSearchParams(next ? { next } : {}),
        }),
      ),
    ),
  );
  const written = res.headers.getSetCookie().filter((c) => c.startsWith("flump_web_sign_in="));
  return { written, cookie };
};

describe("logout action", () => {
  it("configures the session storage before signing out (first request after boot)", async () => {
    await action(makeArgs("http://localhost:3000/logout", "POST"));
    expect(mocks.order).toEqual(["ensure", "signOut"]);
  });

  // WorkOS compares the whole address with its list, so a path or a query would lose the person.
  it.each([
    ["/app/settings?tab=data", "%2Fapp%2Fsettings%3Ftab%3Ddata"],
    ["/terms-acceptance", "%2Fterms-acceptance"],
    ["/account-deleted?state=pending", "%2Faccount-deleted%3Fstate%3Dpending"],
    ["/app/settings?tab=household", "%2Fapp%2Fsettings%3Ftab%3Dhousehold"],
    ["/household/join", "%2Fhousehold%2Fjoin"],
    ["/app/settings?tab=connect-ai", "%2Fapp%2Fsettings%3Ftab%3Dconnect-ai"],
    ["/app/start/ai", "%2Fapp%2Fstart%2Fai"],
    ["/app/features", "%2Fapp%2Ffeatures"],
    ["/app/settings?tab=general", "%2Fapp%2Fsettings%3Ftab%3Dgeneral"],
    ["/app/settings?tab=plan", "%2Fapp%2Fsettings%3Ftab%3Dplan"],
  ])("signs out of WorkOS to the bare app address, keeping %s in a cookie", async (next, kept) => {
    vi.stubEnv("WORKOS_REDIRECT_URI", "https://web.example.test/callback");
    const body = new URLSearchParams({ next });
    const res = responseOf(
      await action(
        argsFor(new Request("https://web.example.test/logout", { method: "POST", body })),
      ),
    );
    expect(mocks.signOut.mock.calls[0][1]).toEqual({ returnTo: "https://web.example.test" });
    const again = res.headers.getSetCookie().filter((c) => c.startsWith("flump_sign_in_again="));
    expect(again).toEqual([
      `flump_sign_in_again=${kept}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600; Secure`,
    ]);
  });

  describe("the record that keeps this browser signed in", () => {
    it("stays for signing in again, when the person had chosen it", async () => {
      const { written, cookie } = await signOutWith(true, "/app/profile");
      expect(written).toHaveLength(1);
      expect(written[0]).toContain(cookie);
      expect(written[0]).not.toContain("Max-Age=0");
    });

    it.each([
      ["an ordinary sign-out", true, undefined],
      ["signing in again without that choice", false, "/app/profile"],
    ])("goes on %s", async (_name, isKept, next) => {
      expect((await signOutWith(isKept, next)).written).toEqual([CLEAR_SIGN_IN]);
    });
  });

  it("forgets an unfinished way back on an ordinary sign-out", async () => {
    const res = responseOf(await action(makeArgs("http://localhost:3000/logout", "POST")));
    expect(res.headers.getSetCookie()).toContain(CLEAR_AGAIN);
  });

  it("names no return address to WorkOS when no app origin is configured", async () => {
    vi.stubEnv("WORKOS_REDIRECT_URI", "");
    const body = new URLSearchParams({ next: "/app/settings?tab=data" });
    await action(argsFor(new Request("https://web.example.test/logout", { method: "POST", body })));
    expect(mocks.signOut.mock.calls[0][1]).toStrictEqual({ returnTo: undefined });
  });

  it("builds the return URL from configuration, never from forwarded host headers", async () => {
    vi.stubEnv("WORKOS_REDIRECT_URI", "https://web.example.test/callback");
    const body = new URLSearchParams({ next: "/app/settings?tab=data" });
    await action(
      argsFor(
        new Request("https://web.example.test/logout", {
          method: "POST",
          body,
          headers: { "X-Forwarded-Host": "evil.example", "X-Forwarded-Proto": "https" },
        }),
      ),
    );
    expect(mocks.signOut.mock.calls[0][1].returnTo).toBe("https://web.example.test");
  });

  it("falls back to a relative return path when no app origin is configured", async () => {
    vi.stubEnv("WORKOS_REDIRECT_URI", "");
    mocks.hasSealedSession.mockResolvedValue(false);
    const body = new URLSearchParams({ next: "/app/settings?tab=data" });
    const res = responseOf(
      await action(
        argsFor(new Request("https://web.example.test/logout", { method: "POST", body })),
      ),
    );
    expect(res.headers.get("Location")).toBe("/login?returnTo=%2Fapp%2Fsettings%3Ftab%3Ddata");
  });

  it("ignores any other return path (no open redirect)", async () => {
    vi.stubEnv("VITE_MARKETING_URL", "https://marketing.example.test");
    const body = new URLSearchParams({ next: "https://evil.example/" });
    await action(argsFor(new Request("https://web.example.test/logout", { method: "POST", body })));
    expect(mocks.signOut.mock.calls[0][1]).toEqual({ returnTo: "https://marketing.example.test" });
  });

  it("uses VITE_MARKETING_URL as returnTo when set", async () => {
    vi.stubEnv("VITE_MARKETING_URL", "https://marketing.example.test");
    await action(makeArgs("http://localhost:3000/logout", "POST"));
    expect(mocks.signOut).toHaveBeenCalledWith(expect.any(Request), {
      returnTo: "https://marketing.example.test",
    });
  });

  it.each(["http://localhost:3000/logout", "http://127.0.0.1:3000/logout"])(
    "falls back to http://localhost:3001 on %s",
    async (url) => {
      await action(makeArgs(url, "POST"));
      expect(mocks.signOut.mock.calls[0][1]).toEqual({ returnTo: "http://localhost:3001" });
    },
  );

  it("falls back to the deployed marketing site elsewhere, not the request origin", async () => {
    await action(makeArgs("https://web.example.test/logout", "POST"));
    expect(mocks.signOut.mock.calls[0][1]).toEqual({
      returnTo: "https://flump.io",
    });
  });

  it("clears the presence cookie host-only (no Domain) on localhost", async () => {
    const res = responseOf(await action(makeArgs("http://localhost:3000/logout", "POST")));
    expect(res.headers.getSetCookie()).toEqual([
      SESSION_CLEAR,
      CLEAR_COOKIE,
      CLEAR_LINK,
      CLEAR_AGAIN,
      CLEAR_SIGN_IN,
      CLEAR_TAB,
    ]);
  });

  it("appends the legacy wos-session clear without clobbering authkit cookies in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("WORKOS_COOKIE_NAME", "__Host-wos-session");
    mocks.signOut.mockResolvedValue(
      new Response(null, {
        status: 302,
        headers: { "Set-Cookie": "__Host-wos-session=; Max-Age=0; Path=/" },
      }),
    );
    const res = responseOf(await action(makeArgs("https://web.example.test/logout", "POST")));
    expect(res.headers.getSetCookie()).toEqual([
      "__Host-wos-session=; Max-Age=0; Path=/",
      `${CLEAR_COOKIE}; Secure`,
      `${CLEAR_LINK}; Secure`,
      `${CLEAR_AGAIN}; Secure`,
      `__Host-${CLEAR_SIGN_IN}; Secure`,
      `${CLEAR_TAB}; Secure`,
      "wos-session=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax",
    ]);
  });

  it("does not add the legacy clear when the configured name is wos-session or outside production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("WORKOS_COOKIE_NAME", "wos-session");
    let res = responseOf(await action(makeArgs("https://web.example.test/logout", "POST")));
    expect(res.headers.getSetCookie()).toEqual([
      "wos-session=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax",
      `${CLEAR_COOKIE}; Secure`,
      `${CLEAR_LINK}; Secure`,
      `${CLEAR_AGAIN}; Secure`,
      `__Host-${CLEAR_SIGN_IN}; Secure`,
      `${CLEAR_TAB}; Secure`,
    ]);
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("WORKOS_COOKIE_NAME", "__Host-wos-session");
    res = responseOf(await action(makeArgs("https://web.example.test/logout", "POST")));
    expect(res.headers.getSetCookie()).toEqual([
      "__Host-wos-session=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax",
      `${CLEAR_COOKIE}; Secure`,
      `${CLEAR_LINK}; Secure`,
      `${CLEAR_AGAIN}; Secure`,
      `__Host-${CLEAR_SIGN_IN}; Secure`,
      `${CLEAR_TAB}; Secure`,
    ]);
  });

  it("clears the presence cookie host-only with Secure on https hosts", async () => {
    const res = responseOf(await action(makeArgs("https://web.example.test/logout", "POST")));
    expect(res.headers.getSetCookie()).toEqual([
      SESSION_CLEAR,
      `${CLEAR_COOKIE}; Secure`,
      `${CLEAR_LINK}; Secure`,
      `${CLEAR_AGAIN}; Secure`,
      `__Host-${CLEAR_SIGN_IN}; Secure`,
      `${CLEAR_TAB}; Secure`,
    ]);
  });

  it("keeps WorkOS Set-Cookie headers and status", async () => {
    const upstream = new Response(null, { status: 302, statusText: "Found" });
    upstream.headers.append("Set-Cookie", "wos-session=; Max-Age=0; Path=/");
    upstream.headers.set("Location", "https://marketing.example.test");
    mocks.signOut.mockResolvedValue(upstream);

    const res = responseOf(await action(makeArgs("http://localhost:3000/logout", "POST")));
    expect(res.status).toBe(302);
    expect(res.headers.get("Location")).toBe("https://marketing.example.test");
    expect(res.headers.getSetCookie()).toEqual([
      "wos-session=; Max-Age=0; Path=/",
      CLEAR_COOKIE,
      CLEAR_LINK,
      CLEAR_AGAIN,
      CLEAR_SIGN_IN,
      CLEAR_TAB,
    ]);
  });

  it("returns a non-Response signOut result unchanged", async () => {
    const data = { ok: true };
    mocks.signOut.mockResolvedValue(data);
    expect(await action(makeArgs("http://localhost:3000/logout", "POST"))).toBe(data);
  });

  it("adds Secure when x-forwarded-proto is https on a plain-http request", async () => {
    const res = responseOf(
      await action(
        makeArgs("http://web.up.railway.app/logout", "POST", { "x-forwarded-proto": "https" }),
      ),
    );
    expect(res.headers.getSetCookie()).toEqual([
      SESSION_CLEAR,
      `${CLEAR_COOKIE}; Secure`,
      `${CLEAR_LINK}; Secure`,
      `${CLEAR_AGAIN}; Secure`,
      `__Host-${CLEAR_SIGN_IN}; Secure`,
      `${CLEAR_TAB}; Secure`,
    ]);
  });

  it("does not add Secure when x-forwarded-proto is http", async () => {
    const res = responseOf(
      await action(
        makeArgs("http://localhost:3000/logout", "POST", { "x-forwarded-proto": "http" }),
      ),
    );
    expect(res.headers.getSetCookie()).toEqual([
      SESSION_CLEAR,
      CLEAR_COOKIE,
      CLEAR_LINK,
      CLEAR_AGAIN,
      CLEAR_SIGN_IN,
      CLEAR_TAB,
    ]);
  });
});

describe("logout action without a usable session", () => {
  const MARKETING = "https://flump.io";
  const PROD_SESSION_CLEAR =
    "__Host-wos-session=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax";
  const LEGACY_CLEAR = "wos-session=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax";

  const expectClearedRedirect = (res: Response) => {
    expect(res.status).toBe(302);
    expect(res.headers.get("Location")).toBe(MARKETING);
    expect(mocks.signOut).not.toHaveBeenCalled();
    expect(res.headers.getSetCookie()).toEqual([
      PROD_SESSION_CLEAR,
      `${CLEAR_COOKIE}; Secure`,
      `${CLEAR_LINK}; Secure`,
      `${CLEAR_AGAIN}; Secure`,
      `__Host-${CLEAR_SIGN_IN}; Secure`,
      `${CLEAR_TAB}; Secure`,
      LEGACY_CLEAR,
    ]);
  };

  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("WORKOS_COOKIE_NAME", "__Host-wos-session");
  });

  it("no session cookie: 302 to marketing, no signOut, every cookie cleared", async () => {
    mocks.hasSealedSession.mockResolvedValue(false);
    const res = responseOf(await action(makeArgs("https://web.example.test/logout", "POST")));
    expectClearedRedirect(res);
  });

  it("cookie present but no jwt (the original 500: signOut would destructure null) is the same", async () => {
    // hasSealedSession is false for a cookie that parses to a session without a `jwt`.
    mocks.hasSealedSession.mockResolvedValue(false);
    mocks.signOut.mockRejectedValue(new TypeError("Cannot destructure property 'accessToken'"));
    const res = responseOf(await action(makeArgs("https://web.example.test/logout", "POST")));
    expectClearedRedirect(res);
  });

  it("expired session (sealed jwt with an expired access token) still goes through signOut", async () => {
    // authkit's terminateSession unseals without refreshing and decodes the claims, so an
    // expired token still yields the WorkOS logout redirect plus the destroy cookie.
    mocks.hasSealedSession.mockResolvedValue(true);
    mocks.signOut.mockResolvedValue(
      new Response(null, {
        status: 302,
        headers: {
          Location: "https://auth.example.test/logout?session_id=sid",
          "Set-Cookie": "__Host-wos-session=; Max-Age=0; Path=/",
        },
      }),
    );
    const res = responseOf(await action(makeArgs("https://web.example.test/logout", "POST")));
    expect(mocks.signOut).toHaveBeenCalledTimes(1);
    expect(res.headers.get("Location")).toBe("https://auth.example.test/logout?session_id=sid");
    expect(res.headers.getSetCookie()).toEqual([
      "__Host-wos-session=; Max-Age=0; Path=/",
      `${CLEAR_COOKIE}; Secure`,
      `${CLEAR_LINK}; Secure`,
      `${CLEAR_AGAIN}; Secure`,
      `__Host-${CLEAR_SIGN_IN}; Secure`,
      `${CLEAR_TAB}; Secure`,
      LEGACY_CLEAR,
    ]);
  });

  it("uses wos-session without Secure or the legacy clear in development", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("WORKOS_COOKIE_NAME", "");
    mocks.hasSealedSession.mockResolvedValue(false);
    const res = responseOf(await action(makeArgs("http://localhost:3000/logout", "POST")));
    expect(res.status).toBe(302);
    expect(res.headers.get("Location")).toBe("http://localhost:3001");
    expect(res.headers.getSetCookie()).toEqual([
      "wos-session=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax",
      CLEAR_COOKIE,
      CLEAR_LINK,
      CLEAR_AGAIN,
      CLEAR_SIGN_IN,
      CLEAR_TAB,
    ]);
  });

  it("signed in but signOut throws: still clears the cookies and redirects (never 500)", async () => {
    // Chosen: logout is a "make the browser forget" action, so a failing WorkOS/cookie unseal
    // falls back to the local clear rather than leaving the user signed in behind an error page.
    mocks.signOut.mockRejectedValue(
      new TypeError("Cannot destructure property 'accessToken' from null or undefined"),
    );
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const res = responseOf(await action(makeArgs("https://web.example.test/logout", "POST")));
    expect(mocks.signOut).toHaveBeenCalledTimes(1);
    expect(res.status).toBe(302);
    expect(res.headers.get("Location")).toBe(MARKETING);
    expect(res.headers.getSetCookie()).toEqual([
      PROD_SESSION_CLEAR,
      `${CLEAR_COOKIE}; Secure`,
      `${CLEAR_LINK}; Secure`,
      `${CLEAR_AGAIN}; Secure`,
      `__Host-${CLEAR_SIGN_IN}; Secure`,
      `${CLEAR_TAB}; Secure`,
      LEGACY_CLEAR,
    ]);
    expect(warn.mock.calls.flat().join(" ")).toContain("TypeError");
    warn.mockRestore();
  });
});

describe("logout loader (GET)", () => {
  it("never signs out and sets no cookies", async () => {
    const res = await loader();
    expect(mocks.signOut).not.toHaveBeenCalled();
    expect(res.status).toBe(302);
    expect(res.headers.get("Location")).toBe("/");
    expect(res.headers.getSetCookie()).toEqual([]);
  });
});
