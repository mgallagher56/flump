// @vitest-environment node
import type { LoaderFunctionArgs } from "react-router";
import { RouterContextProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("react-router", async () => await vi.importActual("react-router"));
vi.mock("~/utils/auth.server", () => ({ getAuthSession: vi.fn() }));
vi.mock("~/services/beta-mode.server", () => ({ isInviteOnly: vi.fn(async () => true) }));
vi.mock("@workos-inc/authkit-react-router", () => ({
  configure: vi.fn(),
  getSignUpUrl: vi.fn(async (returnTo: string) => ({
    url: `https://authkit.example/sign-up?return=${returnTo}`,
    headers: {},
  })),
}));

import { getSignUpUrl } from "@workos-inc/authkit-react-router";
import { isInviteOnly } from "~/services/beta-mode.server";
import { getAuthSession } from "~/utils/auth.server";
import { loader as tokenLoader } from "./invite.$token";
import { loader as inviteLoader } from "./invite._index";

// Built at runtime so no token-shaped literal sits in the source.
const TOKEN = `${"a".repeat(20)}${"B".repeat(20)}-_9`;
const realFetch = globalThis.fetch;

const routeArgs = (
  request: Request,
  params: LoaderFunctionArgs["params"] = {},
): LoaderFunctionArgs => ({
  request,
  url: new URL(request.url),
  pattern: "/",
  params,
  context: new RouterContextProvider(),
});

const callToken = (token: string) =>
  tokenLoader(routeArgs(new Request(`https://app.example/invite/${token}`), { token }));

const callInvite = (cookie?: string) =>
  inviteLoader(
    routeArgs(
      new Request("https://app.example/invite", {
        headers: cookie ? { Cookie: cookie } : {},
      }),
    ),
  );

type DataResult = { data: { outcome: string }; init: { headers: Record<string, string> } };
/** The plain header record a data answer was given; throws for any other headers shape. */
const headerRecord = (init: ResponseInit | null): Record<string, string> => {
  const headers = init?.headers;
  if (headers === undefined || headers instanceof Headers || Array.isArray(headers)) {
    throw new Error("expected a plain header record");
  }
  return headers;
};
/** The data answer of the load; throws when it answered with a Response instead. */
const dataResult = (
  answer: { data: { outcome: string }; init: ResponseInit | null } | Response,
): DataResult => {
  if (answer instanceof Response) {
    throw new Error("expected data, got a Response");
  }
  return { data: answer.data, init: { headers: headerRecord(answer.init) } };
};
/** The Response the load answered or rejected with; throws for anything else. */
const responseOf = (answer: unknown): Response => {
  if (answer instanceof Response) {
    return answer;
  }
  throw new Error("expected a Response");
};

const backendAnswers = (status: number, body: unknown) => {
  globalThis.fetch = vi.fn(
    async () =>
      new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
  ) as typeof fetch;
};

describe("/invite/<token>", () => {
  it("moves a well-formed token into an HttpOnly cookie for an hour and drops it from the URL", async () => {
    const response = await callToken(TOKEN);
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe("/invite");
    const cookie = response.headers.get("Set-Cookie") ?? "";
    expect(cookie).toContain(`flump_invite=${TOKEN}`);
    expect(cookie).toMatch(/Path=\/;/);
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain("Max-Age=3600");
  });

  it("clears the cookie for a malformed token, so the next page says the link cannot be used", async () => {
    const response = await callToken("not-a-token");
    expect(response.headers.get("Location")).toBe("/invite");
    expect(response.headers.get("Set-Cookie")).toContain("Max-Age=0");
  });
});

describe("/invite", () => {
  beforeEach(() => {
    vi.mocked(getAuthSession).mockResolvedValue({
      user: { id: "user_new" },
      accessToken: "tok",
      headers: undefined,
    });
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
    vi.clearAllMocks();
  });

  it("goes on to the app without using the link while anyone may sign up", async () => {
    vi.mocked(isInviteOnly).mockResolvedValueOnce(false);
    backendAnswers(200, { status: "joined" });
    const response = responseOf(await callInvite(`flump_invite=${TOKEN}`));
    expect(response.headers.get("Location")).toBe("/app");
    expect(response.headers.get("Set-Cookie")).toContain("Max-Age=0");
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it("with no cookie, says the link cannot be used and calls nothing", async () => {
    backendAnswers(200, { status: "joined" });
    const result = dataResult(await callInvite());
    expect(result.data.outcome).toBe("unusable");
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it("signed out, starts sign-up and comes back here, keeping the cookie", async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      user: null,
      accessToken: null,
      headers: undefined,
    });
    const response = responseOf(await callInvite(`flump_invite=${TOKEN}`));
    expect(response.status).toBe(302);
    expect(vi.mocked(getSignUpUrl)).toHaveBeenCalledWith("/invite", expect.any(Request));
    expect(response.headers.get("Location")).not.toContain(TOKEN);
    expect(response.headers.get("Set-Cookie")).toBeNull();
  });

  it("signed in, redeems as that person, clears the cookie and opens the app", async () => {
    backendAnswers(200, { status: "joined" });
    const response = responseOf(await callInvite(`flump_invite=${TOKEN}`));
    expect(response.headers.get("Location")).toBe("/app");
    expect(response.headers.get("Set-Cookie")).toContain("Max-Age=0");
    const [url, init] = vi.mocked(globalThis.fetch).mock.calls[0];
    expect(String(url)).toMatch(/\/v1\/beta\/invites\/redeem$/);
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({ token: TOKEN });
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer tok");
  });

  it("someone who already has access is told the link was not used, not sent on silently", async () => {
    backendAnswers(200, { status: "already-member" });
    const result = dataResult(await callInvite(`flump_invite=${TOKEN}`));
    expect(result.data.outcome).toBe("already-member");
    expect(result.init.headers["Set-Cookie"]).toContain("Max-Age=0");
  });

  it("a used, cancelled or expired link gets one plain page and the cookie is cleared", async () => {
    backendAnswers(410, { code: "invite_unusable", message: "This invite link cannot be used." });
    const result = dataResult(await callInvite(`flump_invite=${TOKEN}`));
    expect(result.data.outcome).toBe("unusable");
    expect(result.init.headers["Set-Cookie"]).toContain("Max-Age=0");
  });

  it("an erased account goes to finish its deletion, not to the unusable-link page", async () => {
    backendAnswers(410, { code: "account_deleted", message: "This account has been deleted." });
    const thrown = responseOf(
      await callInvite(`flump_invite=${TOKEN}`).catch((error: unknown) => error),
    );
    expect(thrown.status).toBe(302);
    expect(thrown.headers.get("Location")).toContain("/account-deleted");
  });

  it("too many tries asks the person to wait", async () => {
    backendAnswers(429, { statusCode: 429 });
    const result = dataResult(await callInvite(`flump_invite=${TOKEN}`));
    expect(result.data.outcome).toBe("busy");
  });
});
