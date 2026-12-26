// @vitest-environment node
import type { ActionFunctionArgs } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { readWebSignIn, writeWebSignIn } from "~/features/auto-sign-out/webSignIn.server";
import type { WebSignIn } from "~/features/auto-sign-out/webSignIn.server";
import { applyRefreshedCookies } from "~/security/session-cookies.server";
import { BackendError } from "~/services/backend-error";
import { action } from "./web-session";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const mocks = vi.hoisted(() => ({
  getAuthSession: vi.fn(),
  refreshAuthSession: vi.fn(),
  endWorkOsSession: vi.fn(),
  backendFetch: vi.fn(),
}));
vi.mock("~/utils/auth.server", () => ({
  getAuthSession: mocks.getAuthSession,
  refreshAuthSession: mocks.refreshAuthSession,
}));
vi.mock("~/features/auto-sign-out/endWorkOsSession.server", () => ({
  endWorkOsSession: mocks.endWorkOsSession,
}));
vi.mock("~/services/backend-client.server", () => ({ backendFetch: mocks.backendFetch }));

const { RouterContextProvider } = await import("react-router");
const URL_ = "http://localhost:3000/web-session";
const BEFORE = Date.now() - 5 * 60_000;

async function post(fields: Record<string, string>, signIn: Partial<WebSignIn> = {}) {
  const record = await writeWebSignIn(new Request(URL_), {
    userId: "u1",
    sessionId: "s1",
    startedAt: BEFORE,
    usedAt: BEFORE,
    isKept: false,
    ...signIn,
  });
  const context = new RouterContextProvider();
  const args: ActionFunctionArgs = {
    request: new Request(URL_, {
      method: "POST",
      headers: { Cookie: record.split(";")[0] },
      body: new URLSearchParams(fields),
    }),
    url: new URL(URL_),
    pattern: "/web-session",
    params: {},
    context,
  };
  const answer = await action(args);
  const headers = new Headers(answer instanceof Response ? answer.headers : answer.init?.headers);
  const cookies = applyRefreshedCookies(
    context,
    new Response(null, { headers }),
  ).headers.getSetCookie();
  const written = cookies.find((cookie) => cookie.startsWith("flump_web_sign_in="));
  return {
    status: answer instanceof Response ? answer.status : (answer.init?.status ?? 200),
    data: answer instanceof Response ? null : answer.data,
    location: headers.get("Location"),
    cookies,
    record: written
      ? await readWebSignIn(new Request(URL_, { headers: { Cookie: written.split(";")[0] } }))
      : undefined,
  };
}

const SIGNED_IN = {
  user: { id: "u1" },
  accessToken: "tok",
  webSignIn: { isKept: false, endsInMs: 1000 },
};

beforeEach(() => {
  vi.stubEnv("WORKOS_COOKIE_PASSWORD", "p".repeat(32));
  vi.stubEnv("OWN_SIGN_IN", "true");
  mocks.getAuthSession.mockResolvedValue(SIGNED_IN);
  mocks.backendFetch.mockResolvedValue(undefined);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

describe("a page in use", () => {
  it("moves the last use to now and leaves the start alone", async () => {
    const { record, data } = await post({ intent: "used" });
    expect(record?.startedAt).toBe(BEFORE);
    expect(record?.usedAt).toBeGreaterThan(BEFORE);
    expect(data).toEqual({ to: null });
  });

  it("writes nothing where the browser stays signed in, so it cannot undo a change of mind", async () => {
    expect((await post({ intent: "used" }, { isKept: true })).cookies).toEqual([]);
  });

  it("is sent to sign in once its sign-in has ended, with the reason", async () => {
    mocks.getAuthSession.mockResolvedValue({
      user: null,
      accessToken: null,
      ended: { why: "closed" },
    });
    const { status, data, record } = await post({ intent: "used", returnTo: "/app/budget" });
    expect(status).toBe(401);
    expect(data).toEqual({ to: "/sign-in?returnTo=%2Fapp%2Fbudget&ended=closed" });
    expect(record).toBeUndefined();
  });
});

describe("a page whose time is up", () => {
  const MINUTE = 60_000;
  const OLD = { usedAt: Date.now() - 15 * MINUTE };

  it("ends the sign-in here and at WorkOS", async () => {
    const end = { intent: "end", why: "unused", returnTo: "/app/budget" };
    const { data, cookies } = await post(end, OLD);
    expect(data).toEqual({ to: "/sign-in?returnTo=%2Fapp%2Fbudget&ended=unused" });
    expect(mocks.endWorkOsSession).toHaveBeenCalledExactlyOnceWith("tok");
    expect(cookies.map((cookie) => cookie.split("=")[0])).toContain("wos-session");
    expect(cookies.every((cookie) => cookie.includes("Max-Age=0"))).toBe(true);
  });

  it("never sends anybody to another site", async () => {
    const { data } = await post(
      { intent: "end", why: "unused", returnTo: "https://evil.test/" },
      OLD,
    );
    expect(data).toEqual({ to: "/sign-in?returnTo=%2Fapp&ended=unused" });
  });

  it.each([
    ["unused", { usedAt: Date.now() - 13 * MINUTE }],
    ["longest", { startedAt: Date.now() - 11 * 60 * MINUTE }],
  ])("ends nothing while time is left (%s), and says how much", async (why, signIn) => {
    const { data, cookies } = await post({ intent: "end", why }, signIn);
    expect(data).toEqual({
      to: null,
      left: { usedAgoMs: expect.any(Number), endsInMs: expect.any(Number) },
    });
    expect(cookies).toEqual([]);
    expect(mocks.endWorkOsSession).not.toHaveBeenCalled();
  });

  it("ends at 12 hours, and at once where no tab was open", async () => {
    const longest = { startedAt: Date.now() - 12 * 60 * MINUTE + 1000 };
    await post({ intent: "end", why: "longest" }, longest);
    await post({ intent: "end", why: "closed" });
    expect(mocks.endWorkOsSession).toHaveBeenCalledTimes(2);
  });

  it("leaves a sign-in that another tab has since chosen to keep", async () => {
    mocks.getAuthSession.mockResolvedValue({
      ...SIGNED_IN,
      webSignIn: { isKept: true, endsInMs: 0 },
    });
    const { data, cookies } = await post({ intent: "end", why: "unused" }, { isKept: true });
    expect(data).toEqual({ to: null });
    expect(cookies).toEqual([]);
    expect(mocks.endWorkOsSession).not.toHaveBeenCalled();
  });
});

describe("Keep me signed in", () => {
  it.each([true, false])(
    "saves %s, with a tab open and the session cookies renewed",
    async (isKept) => {
      const { record, data, cookies } = await post(
        { intent: "keep", isKept: String(isKept) },
        { isKept: !isKept },
      );
      expect(record?.isKept).toBe(isKept);
      expect(data).toEqual({ isKept });
      expect(cookies).toContain("flump_open=1; Path=/; SameSite=Lax");
      expect(mocks.refreshAuthSession).toHaveBeenCalledTimes(1);
    },
  );

  it("is refused to somebody signed out", async () => {
    mocks.getAuthSession.mockResolvedValue({ user: null, accessToken: null });
    const { status, record } = await post({ intent: "keep", isKept: "true" });
    expect(status).toBe(401);
    expect(record).toBeUndefined();
  });
});

describe("Sign out everywhere", () => {
  it("ends every sign-in, then this browser's", async () => {
    const { location, cookies } = await post({ intent: "everywhere" });
    expect(mocks.backendFetch).toHaveBeenCalledWith(
      "/session/sign-out-everywhere",
      expect.objectContaining({ accessToken: "tok", method: "POST" }),
    );
    expect(location).toBe("/sign-in?returnTo=%2Fapp");
    expect(cookies.every((cookie) => cookie.includes("Max-Age=0"))).toBe(true);
  });

  it("says so, and signs nobody out, when it could not", async () => {
    mocks.backendFetch.mockRejectedValue(new BackendError("unavailable", "/x", 503));
    const { status, data, cookies } = await post({ intent: "everywhere" });
    expect([status, data, cookies]).toEqual([503, { isFailed: true }, []]);
  });
});

it("refuses anything else", async () => {
  expect((await post({ intent: "other" })).status).toBe(400);
});
