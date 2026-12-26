// @vitest-environment node
// happy-dom drops Set-Cookie on Response, so use the native Node fetch classes.
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

// The global test setup stubs parts of react-router; the loaders need the real `redirect`.
vi.mock("react-router", async () => await vi.importActual("react-router"));

const mocks = vi.hoisted(() => {
  const workosLoader = vi.fn();
  interface AuthLoaderOptions {
    returnPathname: string;
    onSuccess: (signedIn: { user: { id: string }; accessToken: string }) => Promise<void>;
  }
  const authLoader = vi.fn((_options: AuthLoaderOptions) => workosLoader);
  // WorkOS reads its settings through the function the loader installs (an env value or an override).
  const configure = vi.fn<(getValue: (key: string) => string | undefined) => void>();
  return { workosLoader, authLoader, configure };
});

vi.mock("@workos-inc/authkit-react-router", () => ({
  authLoader: mocks.authLoader,
  configure: mocks.configure,
}));

import { readWebSignIn } from "~/features/auto-sign-out/webSignIn.server";
import { loader } from "./callback";

const { RouterContextProvider } = await import("react-router");

/** Runs the loader for a request. */
const callLoader = (url: string, headers?: Record<string, string>) => {
  const request = new Request(url, { headers });
  return loader({
    request,
    url: new URL(request.url),
    pattern: "/callback",
    params: {},
    context: new RouterContextProvider(),
  });
};

/** Runs the loader for a request; throws unless it answers with a Response. */
const callResponse = async (url: string, headers?: Record<string, string>): Promise<Response> => {
  const res = await callLoader(url, headers);
  if (!(res instanceof Response)) {
    throw new Error("expected the callback loader to answer with a Response");
  }
  return res;
};

const SESSION_COOKIE = "flump_has_session=1; Path=/; SameSite=Lax; Max-Age=1209600";

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "development");
  mocks.workosLoader.mockReset();
  mocks.configure.mockReset();
  mocks.workosLoader.mockResolvedValue(new Response(null, { status: 302 }));
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("callback loader", () => {
  it("starts the limits on the sign-in that WorkOS confirms, going on to the app", async () => {
    vi.stubEnv("WORKOS_COOKIE_PASSWORD", "p".repeat(32));
    const claims = Buffer.from(JSON.stringify({ sid: "s1" })).toString("base64url");
    mocks.workosLoader.mockImplementation(async () => {
      const [options] = mocks.authLoader.mock.calls[0];
      expect(options.returnPathname).toBe("/app");
      await options.onSuccess({ user: { id: "u1" }, accessToken: `h.${claims}.s` });
      return new Response(null, { status: 302 });
    });
    const res = await callResponse("http://localhost:3000/callback?code=abc");
    const [presence, record, tab] = res.headers.getSetCookie();
    expect(presence).toBe(SESSION_COOKIE);
    expect(tab).toBe("flump_open=1; Path=/; SameSite=Lax");
    const request = new Request("http://localhost:3000/", {
      headers: { Cookie: record.split(";")[0] },
    });
    expect(await readWebSignIn(request)).toMatchObject({
      userId: "u1",
      sessionId: "s1",
      isKept: false,
    });
  });

  it("redirects to /login when there is no code and never calls WorkOS", async () => {
    const res = await callResponse("http://localhost:3000/callback");
    expect(res.status).toBe(302);
    expect(res.headers.get("Location")).toBe("/login");
    expect(mocks.workosLoader).not.toHaveBeenCalled();
    expect(mocks.configure).not.toHaveBeenCalled();
  });

  it("sets the presence cookie host-only (no Domain) on localhost", async () => {
    const res = await callResponse("http://localhost:3000/callback?code=abc");
    expect(res.headers.getSetCookie()).toEqual([SESSION_COOKIE]);
  });

  it("sets a host-only presence cookie with Secure on https hosts", async () => {
    const res = await callResponse("https://app.example.test/callback?code=abc");
    expect(res.headers.getSetCookie()).toEqual([`${SESSION_COOKIE}; Secure`]);
  });

  it("appends the legacy wos-session clear after the presence cookie in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("WORKOS_COOKIE_NAME", "__Host-wos-session");
    mocks.workosLoader.mockResolvedValue(
      new Response(null, {
        status: 302,
        headers: { "Set-Cookie": "__Host-wos-session=sealed; Path=/" },
      }),
    );
    const res = await callResponse("https://app.example.test/callback?code=abc");
    expect(res.headers.getSetCookie()).toEqual([
      "__Host-wos-session=sealed; Path=/",
      `${SESSION_COOKIE}; Secure`,
      "wos-session=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax",
    ]);
  });

  it("adds Secure when x-forwarded-proto is https on a plain-http request", async () => {
    const res = await callResponse("http://web.up.railway.app/callback?code=abc", {
      "x-forwarded-proto": "https",
    });
    expect(res.headers.getSetCookie()).toEqual([`${SESSION_COOKIE}; Secure`]);
  });

  it("does not add Secure when x-forwarded-proto is http", async () => {
    const res = await callResponse("http://localhost:3000/callback?code=abc", {
      "x-forwarded-proto": "http",
    });
    expect(res.headers.getSetCookie()).toEqual([SESSION_COOKIE]);
  });

  describe("configure", () => {
    it.each([
      ["http://localhost:3000", "http://localhost:3000"],
      ["http://127.0.0.1:3000", "http://127.0.0.1:3000"],
    ])("overrides WORKOS_REDIRECT_URI on %s", async (origin, expected) => {
      await callLoader(`${origin}/callback?code=abc`);
      expect(mocks.configure).toHaveBeenCalledTimes(1);
      const getValue = mocks.configure.mock.calls[0][0];
      expect(typeof getValue).toBe("function");
      expect(getValue("WORKOS_REDIRECT_URI")).toBe(`${expected}/callback`);
    });

    it("falls back to process.env for other keys", async () => {
      vi.stubEnv("SOME_OTHER_KEY", "value");
      await callLoader("http://localhost:3000/callback?code=abc");
      const getValue = mocks.configure.mock.calls[0][0];
      expect(getValue("SOME_OTHER_KEY")).toBe("value");
    });

    it("is not called outside NODE_ENV=development, even on localhost", async () => {
      vi.stubEnv("NODE_ENV", "production");
      await callLoader("http://localhost:3000/callback?code=abc");
      expect(mocks.configure).not.toHaveBeenCalled();
    });

    it("is not called on app.example.test", async () => {
      await callLoader("https://app.example.test/callback?code=abc");
      expect(mocks.configure).not.toHaveBeenCalled();
    });

    it("never resets: after a later app.example.test request the last-installed callback still returns the localhost redirect URI", async () => {
      await callLoader("http://localhost:3000/callback?code=abc");
      expect(mocks.configure).toHaveBeenCalledTimes(1);
      const installed = mocks.configure.mock.calls[0][0];

      await callLoader("https://app.example.test/callback?code=def");
      // Nothing re-configured or reset WorkOS state on the production request, so the last
      // callback WorkOS holds is still the localhost one (global state leak, pinned).
      expect(mocks.configure).toHaveBeenCalledTimes(1);
      expect(installed("WORKOS_REDIRECT_URI")).toBe("http://localhost:3000/callback");
    });
  });

  it("preserves upstream status and existing Set-Cookie headers", async () => {
    const upstream = new Response("body", { status: 303, statusText: "See Other" });
    upstream.headers.append("Set-Cookie", "wos-session=abc; Path=/");
    upstream.headers.set("Location", "/app");
    mocks.workosLoader.mockResolvedValue(upstream);

    const res = await callResponse("http://localhost:3000/callback?code=abc");
    expect(res.status).toBe(303);
    expect(res.statusText).toBe("See Other");
    expect(res.headers.get("Location")).toBe("/app");
    expect(res.headers.getSetCookie()).toEqual(["wos-session=abc; Path=/", SESSION_COOKIE]);
    expect(await res.text()).toBe("body");
  });

  it("returns a non-Response upstream result unchanged", async () => {
    const data = { error: { message: "nope" } };
    mocks.workosLoader.mockResolvedValue(data);
    const res = await callLoader("http://localhost:3000/callback?code=abc");
    expect(res).toBe(data);
  });

  describe("failure handling", () => {
    it("rejects when the WorkOS loader throws, without swallowing the error", async () => {
      const boom = new Error("workos exploded");
      mocks.workosLoader.mockImplementation(() => {
        throw boom;
      });
      await expect(callLoader("http://localhost:3000/callback?code=abc")).rejects.toBe(boom);
    });

    it("rejects when the WorkOS loader rejects, so no presence cookie can be set", async () => {
      const boom = new Error("token exchange failed");
      mocks.workosLoader.mockRejectedValue(boom);
      await expect(callLoader("https://app.example.test/callback?code=abc")).rejects.toBe(boom);
    });

    it.each([
      [401, "Unauthorized"],
      [500, "Internal Server Error"],
    ])(
      "passes an upstream %i Response through with its status preserved",
      async (status, statusText) => {
        const upstream = new Response("denied", { status, statusText });
        upstream.headers.append("Set-Cookie", "wos-session=; Max-Age=0; Path=/");
        mocks.workosLoader.mockResolvedValue(upstream);

        const res = await callResponse("http://localhost:3000/callback?code=abc");
        expect(res.status).toBe(status);
        expect(res.statusText).toBe(statusText);
        expect(await res.text()).toBe("denied");
        // PINS current behaviour: the loader appends flump_has_session=1 to ANY upstream
        // Response, error statuses included. Only a thrown/rejected loader skips the cookie.
        expect(res.headers.getSetCookie()).toEqual([
          "wos-session=; Max-Age=0; Path=/",
          SESSION_COOKIE,
        ]);
      },
    );
  });
});
