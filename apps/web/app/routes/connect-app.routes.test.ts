// @vitest-environment node
import type { LoaderFunctionArgs } from "react-router";
import { RouterContextProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("react-router", async () => await vi.importActual("react-router"));
const backendFetch = vi.fn<(endpoint: string, opts?: { body?: unknown }) => Promise<object>>();
vi.mock("~/services/backend-client.server", () => ({
  backendFetch: (...a: Parameters<typeof backendFetch>) => backendFetch(...a),
}));
let accessToken: string | null = "tok";
let signedInAs = "user_sam";
vi.mock("~/utils/auth.server", () => ({
  getAuthSession: async () => ({ accessToken, user: accessToken ? { id: signedInAs } : null }),
}));

import { aiSignInCookie } from "~/features/ai-connections/ai-sign-in-cookie.server";
import { BackendError } from "~/services/backend-error";
import { loader as entryLoader } from "./connect-app._index";
import { action, loader } from "./connect-app.approve";

const SIGN_IN = {
  externalAuthId: "01SIGNIN",
  clientId: "https://claude.ai/oauth/client-metadata.json",
};
const args = (
  path: string,
  { cookie, form }: { cookie?: string; form?: Record<string, string> } = {},
): LoaderFunctionArgs => {
  const request = new Request(`https://app.example${path}`, {
    headers: cookie ? { Cookie: cookie } : {},
    ...(form && { method: "POST", body: new URLSearchParams(form) }),
  });
  return {
    request,
    url: new URL(request.url),
    pattern: "/",
    params: {},
    context: new RouterContextProvider(),
  };
};
const cookieFor = (signIn: typeof SIGN_IN) =>
  aiSignInCookie.set(signIn, new Request("https://app.example/")).split(";")[0] ?? "";
const COOKIE = cookieFor(SIGN_IN);
const refusal = (status: number, code?: string) => {
  const error = new BackendError("client", "/mcp-connections/sign-in", status);
  error.code = code;
  return error;
};
const access = (dataSets: Array<string>, showPersonalDetails = false) =>
  backendFetch.mockImplementation(async (endpoint) =>
    endpoint === "/ai-data-access"
      ? { dataSets, showPersonalDetails }
      : { email: "sam@example.com" },
  );
const pageFor = async (cookie?: string) =>
  (await loader(args("/connect-app/approve", { cookie }))).data;
const markFor = async (cookie: string) => {
  access(["budget"]);
  const { mark } = await pageFor(cookie);
  backendFetch.mockReset();
  return mark;
};
const answer = async (form: Record<string, string>, cookie = COOKIE) => {
  const result = await action(args("/connect-app/approve", { cookie, form }));
  if (result instanceof Response) {
    return { redirectedTo: result.headers.get("Location"), headers: result.headers };
  }
  return { outcome: result.data.outcome, headers: new Headers(result.init?.headers) };
};

beforeEach(() => {
  vi.resetAllMocks();
  accessToken = "tok";
  signedInAs = "user_sam";
  vi.stubEnv("AI_APP_SIGN_IN", "true");
});
afterEach(() => vi.unstubAllEnvs());

it.each([undefined, "", "false", "1"])(
  "neither page exists while the switch is %o",
  async (value) => {
    vi.stubEnv("AI_APP_SIGN_IN", value);
    const missing = { init: { status: 404 } };
    const cookie = { cookie: COOKIE };
    expect(() => entryLoader(args("/connect-app?external_auth_id=a&client_id=c"))).toThrow(
      expect.objectContaining(missing),
    );
    await expect(loader(args("/connect-app/approve", cookie))).rejects.toMatchObject(missing);
    await expect(
      action(args("/connect-app/approve", { ...cookie, form: { answer: "approve" } })),
    ).rejects.toMatchObject(missing);
    expect(backendFetch).not.toHaveBeenCalled();
  },
);

const enter = (query: string) => entryLoader(args(`/connect-app${query}`)).headers;

describe("/connect-app", () => {
  it("moves the sign-in out of the address into a cookie that only its page is sent", () => {
    const query = new URLSearchParams({
      external_auth_id: SIGN_IN.externalAuthId,
      client_id: SIGN_IN.clientId,
    });
    const headers = enter(`?${query}`);
    expect(headers.get("Location")).toBe("/connect-app/approve");
    expect(headers.get("Cache-Control")).toBe("no-store");
    const cookie = headers.get("Set-Cookie") ?? "";
    expect(cookie).toContain("; Path=/connect-app; HttpOnly; SameSite=Lax; Max-Age=3600; Secure");
    const back = new Request("https://app.example/", { headers: { Cookie: cookie } });
    expect(aiSignInCookie.read(back)).toEqual(SIGN_IN);
  });

  it.each(["", "?external_auth_id=01SIGNIN", "?external_auth_id=a%3Bb&client_id=c"])(
    "forgets an earlier sign-in when the address is %o",
    (query) => {
      expect(enter(query).get("Location")).toBe("/connect-app/approve");
      expect(enter(query).get("Set-Cookie")).toContain("Max-Age=0");
    },
  );
});

describe("/connect-app/approve", () => {
  it("asks about the app, saying what it could read, and approves nothing", async () => {
    access(["budget", "workLog"], true);
    const result = await loader(args("/connect-app/approve", { cookie: COOKIE }));
    expect(result.data).toMatchObject({
      outcome: "ready",
      appName: "claude.ai",
      email: "sam@example.com",
      sharesDetails: true,
    });
    expect(result.data.sharedNames).toHaveLength(2);
    expect(JSON.stringify(result.data)).not.toContain(SIGN_IN.externalAuthId);
    expect(JSON.stringify(result)).not.toContain(accessToken);
    expect(new Headers(result.init?.headers).get("Cache-Control")).toBe("no-store");
    expect(backendFetch.mock.calls.map(([endpoint]) => endpoint).sort()).toEqual([
      "/ai-data-access",
      "/user-profile/email",
    ]);
  });

  it("holds back the question while nothing is shared, or with no sign-in", async () => {
    access([]);
    expect((await pageFor(COOKIE)).outcome).toBe("needsData");
    expect((await pageFor()).outcome).toBe("ended");
    expect((await pageFor("flump_app_sign_in=nonsense")).outcome).toBe("ended");
  });

  it("sends a signed-out person to sign in and back, from the page and from the button", async () => {
    accessToken = null;
    for (const attempt of [
      loader(args("/connect-app/approve", { cookie: COOKIE })),
      action(args("/connect-app/approve", { cookie: COOKIE, form: { answer: "approve" } })),
    ]) {
      const thrown: unknown = await attempt.catch((error: unknown) => error);
      expect(thrown instanceof Response && thrown.headers.get("Location")).toBe(
        "/login?returnTo=%2Fconnect-app%2Fapprove",
      );
    }
    expect(backendFetch).not.toHaveBeenCalled();
  });

  it("approves on a press and goes back to the sign-in service, with the cookie gone", async () => {
    const signIn = await markFor(COOKIE);
    backendFetch.mockResolvedValueOnce({ redirectUrl: "https://signin.example/continue" });
    const { redirectedTo, headers } = await answer({ signIn, answer: "approve" });
    expect(backendFetch.mock.calls[0]?.[0]).toBe("/mcp-connections/sign-in");
    expect(backendFetch.mock.calls[0]?.[1]?.body).toEqual(SIGN_IN);
    expect(redirectedTo).toBe("https://signin.example/continue");
    expect(headers.get("Set-Cookie")).toContain("Max-Age=0");
  });

  it("approves only the sign-in the page was about, not one opened since in another tab", async () => {
    const signIn = await markFor(COOKIE);
    for (const other of [
      cookieFor({ ...SIGN_IN, externalAuthId: "01OTHER" }),
      cookieFor({ ...SIGN_IN, clientId: "client_other" }),
      "",
    ]) {
      expect((await answer({ signIn, answer: "approve" }, other)).outcome).toBe("ended");
    }
    expect((await answer({ answer: "approve" })).outcome).toBe("ended");
    signedInAs = "user_other";
    expect((await answer({ signIn, answer: "approve" })).outcome).toBe("ended");
    expect(backendFetch).not.toHaveBeenCalled();
  });

  it("approves nothing without the word approve, and forgets the sign-in", async () => {
    const signIn = await markFor(COOKIE);
    for (const form of [{ signIn }, { signIn, answer: "cancel" }]) {
      const { outcome, headers } = await answer(form);
      expect(outcome).toBe("cancelled");
      expect(headers.get("Set-Cookie")).toContain("Max-Age=0");
    }
    expect(backendFetch).not.toHaveBeenCalled();
  });

  it.each([
    [410, "sign_in_expired", "ended", true],
    [404, undefined, "ended", true],
    [403, "recent_login_required", "signInAgain", false],
    [409, "ai_data_access_required", "needsData", false],
    [403, "plus_required", "needsPlus", false],
    [403, "client_not_allowed", "notAllowed", false],
    [403, "connect_ai_unavailable", "unavailable", false],
    [429, undefined, "busy", false],
    [503, undefined, "unavailable", false],
  ])("answers a %s %s as %s", async (status, code, outcome, forgets) => {
    const signIn = await markFor(COOKIE);
    backendFetch.mockRejectedValueOnce(refusal(status, code));
    const result = await answer({ signIn, answer: "approve" });
    expect(result.outcome).toBe(outcome);
    expect(result.headers.get("Set-Cookie") !== null).toBe(forgets);
  });

  it("says it could not connect when Flump's own server does not answer", async () => {
    const signIn = await markFor(COOKIE);
    backendFetch.mockRejectedValueOnce(new BackendError("unavailable", "/mcp-connections/sign-in"));
    expect((await answer({ signIn, answer: "approve" })).outcome).toBe("unavailable");
  });

  it("hands anything else to the error page", async () => {
    const signIn = await markFor(COOKIE);
    backendFetch.mockRejectedValueOnce(refusal(500));
    await expect(answer({ signIn, answer: "approve" })).rejects.toMatchObject({
      init: { status: 400 },
    });
  });
});
