// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

const saveSession = vi.hoisted(() =>
  vi.fn(async (_session: { accessToken: string }) => ({
    headers: { "Set-Cookie": "wos-session=sealed" },
  })),
);
vi.mock("@workos-inc/authkit-react-router", () => ({
  configure: vi.fn(),
  getConfig: () => "p".repeat(40),
  getSignInUrl: vi.fn(async () => ({
    url: "https://api.workos.com/user_management/authorize?provider=authkit&screen_hint=sign-in&state=s",
    headers: { "Set-Cookie": "pkce=1" },
  })),
  saveSession,
}));
vi.mock("~/utils/auth.server", () => ({ ensureSessionStorage: vi.fn() }));
const hasExamplesNow = vi.hoisted(() => vi.fn<() => Promise<boolean>>(async () => false));
vi.mock("~/features/example/exampleSession.server", () => ({ hasExamplesNow }));

import { RouterContextProvider } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { readWebSignIn } from "~/features/auto-sign-out/webSignIn.server";
import { action, loader } from "./sign-in._index";

const ACCESS = `h.${Buffer.from(JSON.stringify({ sid: "s1" })).toString("base64url")}.s`;
const ORIGIN = "https://app.flump.test";
const USER = {
  object: "user",
  id: "user_1",
  email: "me@example.com",
  emailVerified: true,
  profilePictureUrl: null,
  firstName: null,
  lastName: null,
  lastSignInAt: null,
  createdAt: "2026-12-23T00:00:00.000Z",
  updatedAt: "2026-12-23T00:00:00.000Z",
  externalId: null,
};

let asked: Array<{ path: string; body: unknown }>;
let answer: { status: number; body: unknown };

const args = (path: string, init?: RequestInit): LoaderFunctionArgs => {
  const request = new Request(`${ORIGIN}${path}`, init);
  return {
    request,
    url: new URL(request.url),
    pattern: "/sign-in",
    params: {},
    context: new RouterContextProvider(),
  };
};
const post = (fields: Record<string, string>, cookie = "") =>
  action(
    args("/sign-in", { method: "POST", body: new URLSearchParams(fields), headers: { cookie } }),
  );
const get = (path: string, cookie = "") => loader(args(path, { headers: { cookie } }));

function redirected(result: unknown): Response {
  if (!(result instanceof Response)) {
    throw new TypeError("expected a redirect");
  }
  return result;
}
/** The browser's Cookie header after a response. */
const cookiesOf = (result: unknown): string => {
  return redirected(result)
    .headers.getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");
};
const problemOf = (result: Awaited<ReturnType<typeof action>>) =>
  result instanceof Response ? null : result.data.problem;

const SEND = { intent: "send", email: " me@example.com ", humanCheck: "human" };
const askForCode = async (cookie = "", returnTo = "/app/budget") => {
  answer = { status: 200, body: { ticket: "the-ticket" } };
  return post({ ...SEND, returnTo }, cookie);
};

beforeEach(() => {
  asked = [];
  answer = { status: 200, body: {} };
  vi.stubEnv("OWN_SIGN_IN", "true");
  vi.stubEnv("WORKOS_COOKIE_PASSWORD", "p".repeat(40));
  vi.stubEnv("TURNSTILE_SITE_KEY", "public-key");
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      asked.push({
        path: new URL(String(input)).pathname,
        body: JSON.parse(String(init?.body)),
      });
      return Response.json(answer.body, { status: answer.status });
    }),
  );
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const hasExamples = async () => {
  const page = await get("/sign-in");
  return page instanceof Response ? null : page.data.hasExamples;
};

describe("Flump's own sign-in page", () => {
  it("does not exist while the switch is off", async () => {
    vi.stubEnv("OWN_SIGN_IN", "");
    await expect(get("/sign-in")).rejects.toMatchObject({ init: { status: 404 } });
    await expect(post(SEND)).rejects.toMatchObject({ init: { status: 404 } });
    expect(asked).toEqual([]);
  });

  it("offers a look around only while there is an example to show", async () => {
    expect(await hasExamples()).toBe(false);
    hasExamplesNow.mockResolvedValueOnce(true);
    expect(await hasExamples()).toBe(true);
  });

  it("asks the backend for a code, then shows the code step in this browser only", async () => {
    const sent = await askForCode();
    expect(asked).toEqual([
      {
        path: "/v1/sign-in/code",
        body: { email: "me@example.com", humanCheck: "human" },
      },
    ]);
    const [cookie] = redirected(sent).headers.getSetCookie();
    expect(cookie).toMatch(/^__Host-flump_sign_in=/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/Secure/);
    const page = await get("/sign-in", cookiesOf(sent));
    expect(page).toMatchObject({
      data: { email: "me@example.com", returnTo: "/app/budget", siteKey: "public-key" },
    });
    expect(await get("/sign-in")).toMatchObject({ data: { email: null } });
  });

  it("carries an advert's name in the address and never in the cookie", async () => {
    const sent = redirected(await askForCode("", "/app?campaign=meta-budget-jan"));
    expect(sent.headers.get("Location")).toBe(
      "/sign-in?returnTo=%2Fapp%3Fcampaign%3Dmeta-budget-jan",
    );
    expect(await get("/sign-in", cookiesOf(sent))).toMatchObject({ data: { returnTo: "/app" } });
  });

  it("knows a second code to the same address from a first to another", async () => {
    const step = cookiesOf(await askForCode());
    expect(await get("/sign-in", step)).toMatchObject({ data: { isSentAgain: false } });
    const again = cookiesOf(await askForCode(step));
    expect(await get("/sign-in", again)).toMatchObject({ data: { isSentAgain: true } });
    const other = cookiesOf(
      await post({ ...SEND, email: "you@example.com", returnTo: "/app" }, step),
    );
    expect(await get("/sign-in", other)).toMatchObject({ data: { isSentAgain: false } });
  });

  it.each([
    [{ ...SEND, email: "not an address" }, "email"],
    [{ ...SEND, humanCheck: "" }, "human_check"],
  ])("asks for nothing when the form is not complete", async (form, problem) => {
    expect(problemOf(await post(form))).toBe(problem);
    expect(asked).toEqual([]);
  });

  it("signs in with the ticket and the code, then knows this browser next time", async () => {
    const step = cookiesOf(await askForCode());
    answer = {
      status: 200,
      body: { accessToken: ACCESS, refreshToken: "refresh", user: USER, device: "known" },
    };
    const signedIn = redirected(
      await post({ intent: "check", code: "123 456", returnTo: "/app/budget" }, step),
    );
    expect(asked.at(-1)).toEqual({
      path: "/v1/sign-in/session",
      body: { ticket: "the-ticket", code: "123456" },
    });
    expect(signedIn.headers.get("Location")).toBe("/app/budget");
    // A new document, so the app does not run under this page's wider security policy.
    expect(signedIn.headers.get("X-Remix-Reload-Document")).toBe("true");
    expect(saveSession.mock.calls[0]?.[0]).toMatchObject({
      accessToken: ACCESS,
      refreshToken: "refresh",
      user: { id: "user_1", createdAt: "2026-12-23T00:00:00.000Z" },
    });
    const cookies = cookiesOf(signedIn);
    expect(cookies).toContain("wos-session=sealed");
    expect(cookies).toContain("flump_has_session=1");
    expect(cookies).toContain("flump_open=1");
    const request = new Request(ORIGIN, { headers: { Cookie: cookies } });
    expect(await readWebSignIn(request)).toMatchObject({ userId: "user_1", sessionId: "s1" });
    await askForCode(cookies);
    expect(asked.at(-1)?.body).toMatchObject({ device: "known" });
    expect(await get("/sign-in", cookies)).toMatchObject({ data: { email: null } });
  });

  it("goes where the page now says, not where the code was first asked for from", async () => {
    const step = cookiesOf(await askForCode());
    answer = {
      status: 200,
      body: { accessToken: ACCESS, refreshToken: "refresh", user: USER, device: "known" },
    };
    const check = { intent: "check", code: "123456" };
    const next = async (returnTo: string) =>
      redirected(await post({ ...check, returnTo }, step)).headers.get("Location");
    expect(await next("/split")).toBe("/split");
    expect(await next("https://evil.test/split")).toBe("/app");
  });

  it("sends no code without a step, or one that is not six digits", async () => {
    expect(problemOf(await post({ intent: "check", code: "123456" }))).toBe("code_refused");
    const step = cookiesOf(await askForCode());
    expect(problemOf(await post({ intent: "check", code: "12345" }, step))).toBe("code_refused");
    expect(asked.map((call) => call.path)).toEqual(["/v1/sign-in/code"]);
  });

  it.each([
    [429, { code: "too_many" }, "too_many"],
    [403, { code: "other_page" }, "other_page"],
    [404, { code: "not_found" }, "unavailable"],
  ])("says what a %s refusal means and makes no session", async (status, body, problem) => {
    const step = cookiesOf(await askForCode());
    answer = { status, body: { message: "no", ...body } };
    expect(problemOf(await post({ intent: "check", code: "123456" }, step))).toBe(problem);
    expect(saveSession).not.toHaveBeenCalled();
  });

  it("never comes back to another site", async () => {
    const sent = redirected(await askForCode("", "https://evil.test/app"));
    expect(sent.headers.get("Location")).toBe("/sign-in?returnTo=%2Fapp");
  });

  it("asks for nothing once deployed when the proxy gives no address to count", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("RAILWAY_ENVIRONMENT", "production");
    vi.stubEnv("WEB_CLIENT_IP_HMAC_KEY", "k".repeat(32));
    expect(await askForCode()).toMatchObject({ data: { problem: "unavailable" } });
    expect(asked).toEqual([]);
  });

  it("starts again with another address", async () => {
    const step = cookiesOf(await askForCode());
    const restarted = await post({ intent: "restart", returnTo: "/app" }, step);
    expect(await get("/sign-in", cookiesOf(restarted))).toMatchObject({ data: { email: null } });
  });

  it.each([
    ["google", "GoogleOAuth"],
    ["microsoft", "MicrosoftOAuth"],
    ["apple", "AppleOAuth"],
  ])("goes straight to %s through WorkOS, with its cookie", async (name, provider) => {
    const response = redirected(await get(`/sign-in?with=${name}&returnTo=%2Fapp`));
    const to = new URL(response.headers.get("Location") ?? "");
    expect([to.host, to.searchParams.get("provider")]).toEqual(["api.workos.com", provider]);
    expect(to.searchParams.has("screen_hint")).toBe(false);
    expect(response.headers.get("Set-Cookie")).toBe("pkce=1");
  });

  it("shows the page for a company it does not offer", async () => {
    expect(await get("/sign-in?with=toString")).toMatchObject({ data: { email: null } });
  });
});
