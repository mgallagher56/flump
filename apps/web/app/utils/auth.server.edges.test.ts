// @vitest-environment node
import { randomBytes } from "node:crypto";
import { RouterContextProvider } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { DEV_ACCESS_TOKEN, DEV_SESSION_USER, getAuthSession } from "./auth.server";

type AuthCallback = (auth: {
  getAccessToken: () => string | null;
}) => Promise<{ accessToken: string | null }>;
/** What authkit's loader answers with, as these tests stub it (nothing at all included). */
type AuthkitResult =
  | {
      data: { user: { id: string } | null; accessToken: string | null };
      init?: { headers: Headers };
    }
  | null
  | undefined;
const mockAuthkitLoader =
  vi.fn<
    (
      args: LoaderFunctionArgs,
      cb: AuthCallback,
      options?: { ensureSignedIn: boolean },
    ) => Promise<AuthkitResult>
  >();

/** Loader arguments with a fresh context, so no session is shared between calls. */
const loaderArgs = (): LoaderFunctionArgs => ({
  request: new Request("http://localhost/"),
  url: new URL("http://localhost/"),
  pattern: "/",
  params: {},
  context: new RouterContextProvider(),
});

vi.mock("~/features/auto-sign-out/webSignIn.server", () => ({
  checkWebSignIn: async () => ({ ended: false, signIn: {}, cookies: [] }),
  stateOf: () => ({ isKept: true, endsInMs: 0 }),
}));

vi.mock("@workos-inc/authkit-react-router", () => ({
  authkitLoader: (...args: Parameters<typeof mockAuthkitLoader>) => mockAuthkitLoader(...args),
}));

// authkit's own data carries the user but no access token: the token reaches the page only
// through what our loader callback returns, merged under authkit's fields.
const authkitMerging =
  (user: { id: string } | null, token: string | null) =>
  async (_args: LoaderFunctionArgs, cb: AuthCallback) => {
    const ours = await cb({ getAccessToken: () => token });
    return { data: { ...ours, user }, init: { headers: new Headers() } };
  };

beforeEach(() => {
  mockAuthkitLoader.mockReset();
});

describe("getAuthSession reads the token from its own loader callback", () => {
  test("returns the access token the callback hands to authkit", async () => {
    const token = `tok-${randomBytes(8).toString("hex")}`;
    mockAuthkitLoader.mockImplementationOnce(authkitMerging({ id: "u1" }, token));
    const session = await getAuthSession(loaderArgs());
    expect(session.accessToken).toBe(token);
  });

  test("asks authkit not to redirect on the first load, so a refresh can finish", async () => {
    mockAuthkitLoader.mockImplementationOnce(authkitMerging({ id: "u1" }, "tok"));
    await getAuthSession(loaderArgs());
    expect(mockAuthkitLoader.mock.calls[0][2]).toEqual({ ensureSignedIn: false });
  });
});

describe("getAuthSession with an empty authkit result", () => {
  test.each([null, undefined])("treats %s as signed out", async (empty) => {
    mockAuthkitLoader.mockResolvedValueOnce(empty);
    const session = await getAuthSession(loaderArgs(), { ensureSignedIn: false });
    expect(session.user).toBeNull();
    expect(session.accessToken).toBeNull();
  });
});

describe("getAuthSession when a session appears on the signed-in check", () => {
  test("returns the user and token from the second authkit call", async () => {
    mockAuthkitLoader.mockResolvedValueOnce({ data: { user: null, accessToken: null } });
    mockAuthkitLoader.mockResolvedValueOnce({ data: { user: { id: "u9" }, accessToken: "tok-9" } });
    const session = await getAuthSession(loaderArgs());
    expect(session.user).toEqual({ id: "u9" });
    expect(session.accessToken).toBe("tok-9");
    expect(session.headers).toBeUndefined();
  });

  test("is signed out when the second call gives nothing back", async () => {
    mockAuthkitLoader.mockResolvedValueOnce({ data: { user: null, accessToken: null } });
    mockAuthkitLoader.mockResolvedValueOnce(undefined);
    const session = await getAuthSession(loaderArgs());
    expect(session.user).toBeNull();
    expect(session.accessToken).toBeNull();
  });
});

describe("getAuthSession with the dev bypass on", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  test("still passes an authkit redirect through rather than using the dev session", async () => {
    vi.stubEnv("AUTH_DEV_BYPASS", "true");
    vi.stubEnv("NODE_ENV", "development");
    const redirect = { status: 302 };
    mockAuthkitLoader.mockRejectedValueOnce(redirect);
    await expect(getAuthSession(loaderArgs())).rejects.toBe(redirect);
  });

  test("uses a dev session that names a user", async () => {
    vi.stubEnv("AUTH_DEV_BYPASS", "true");
    vi.stubEnv("NODE_ENV", "development");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    mockAuthkitLoader.mockRejectedValueOnce(new Error("Missing WorkOS config: key 123"));
    const session = await getAuthSession(loaderArgs());
    // Said out loud, with only the message's leading phrase: what follows a colon can be a secret.
    expect(warn.mock.calls).toEqual([
      [expect.stringContaining("dev bypass"), "Error (Missing WorkOS config)"],
    ]);
    expect(session.user).toBe(DEV_SESSION_USER);
    expect(DEV_SESSION_USER.id).toEqual(expect.any(String));
    expect(DEV_SESSION_USER.email).toContain("@");
    expect(session.accessToken).toBe(DEV_ACCESS_TOKEN);
  });
});

describe("getAuthSession when authkit throws something that is not an object", () => {
  test.each(["boom", null, undefined])("rethrows %s as it is", async (thrown) => {
    mockAuthkitLoader.mockRejectedValueOnce(thrown);
    await expect(getAuthSession(loaderArgs())).rejects.toBe(thrown);
  });
});

/** Arguments as an older caller could send them; the types ask for a context object. */
const contextless = (context: unknown) => Object.assign(loaderArgs(), { context });

describe("getAuthSession without a router context", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  test.each([undefined, null, "no-object"])(
    "loads a session for each call, sharing none, when the context is %s",
    async (context) => {
      mockAuthkitLoader.mockImplementationOnce(authkitMerging({ id: "u1" }, "tok-1"));
      mockAuthkitLoader.mockImplementationOnce(authkitMerging({ id: "u2" }, "tok-2"));
      const first = await getAuthSession(contextless(context));
      const second = await getAuthSession(contextless(context));
      expect([first.user, first.accessToken]).toEqual([{ id: "u1" }, "tok-1"]);
      expect([second.user, second.accessToken]).toEqual([{ id: "u2" }, "tok-2"]);
    },
  );

  test.each([
    ["development", 1],
    ["production", 0],
    ["test", 0],
  ])("in %s warns %i times that the refresh cookie is lost", async (nodeEnv, warnings) => {
    vi.stubEnv("NODE_ENV", nodeEnv);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    mockAuthkitLoader.mockImplementationOnce(authkitMerging({ id: "u1" }, "tok"));
    await getAuthSession(contextless(undefined));
    expect(warn).toHaveBeenCalledTimes(warnings);
    expect(warn.mock.calls.flat().join(" ")).toBe(
      warnings === 0
        ? ""
        : "getAuthSession called without a router context; refresh cookie not forwarded",
    );
  });

  test("does not warn in development when there is a context", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    mockAuthkitLoader.mockImplementationOnce(authkitMerging({ id: "u1" }, "tok"));
    await getAuthSession(loaderArgs());
    expect(warn).not.toHaveBeenCalled();
  });
});
