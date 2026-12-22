// @vitest-environment node
import { createHash } from "node:crypto";
import type { LoaderFunctionArgs } from "react-router";
import { RouterContextProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("react-router", async () => await vi.importActual("react-router"));
const backendFetch = vi.fn<(endpoint: string, opts?: { body?: object }) => Promise<object>>();
vi.mock("~/services/backend-client.server", () => ({
  backendFetch: (...a: Parameters<typeof backendFetch>) => backendFetch(...a),
}));
vi.mock("~/utils/auth.server", () => ({
  getAuthSession: async () => ({ user: { id: "u1" }, accessToken }),
}));
const callBackend = vi.fn<(...a: Array<unknown>) => Promise<object>>();
vi.mock("@flump/api-client", async (original) => ({
  ...(await original<object>()),
  callBackend: (...a: Array<unknown>) => callBackend(...a),
}));
let accessToken: string | null = "tok";

import { BackendError } from "~/services/backend-error";
import { forgetRootFeatures } from "~/services/root-features.server";
import { loader as tokenLoader } from "./plus.join.$token";
import { action, loader } from "./plus.join._index";

// Built at runtime so no token-shaped literal sits in the source: 43 base64url characters.
const TOKEN = `${"p".repeat(20)}${"Q".repeat(20)}-_7`;

const args = (cookie?: string, token?: string, mark?: string): LoaderFunctionArgs => {
  const request = new Request("https://app.example/plus/join", {
    headers: cookie ? { Cookie: cookie } : {},
    ...(mark !== undefined && { method: "POST", body: new URLSearchParams({ link: mark }) }),
  });
  return {
    request,
    url: new URL(request.url),
    pattern: "/",
    params: { token },
    context: new RouterContextProvider(),
  };
};
const WITH_LINK = args(`flump_plus_invite=${TOKEN}`);
const MARK = createHash("sha256").update(`plus-join:${TOKEN}`).digest("hex");
/** The form as the page sends it, for the link in the cookie unless another is named. */
const accept = (cookieToken = TOKEN) => args(`flump_plus_invite=${cookieToken}`, undefined, MARK);
const refusal = (status: number, code?: string) => {
  const error = new BackendError("client", "/plus-sharing/x", status);
  error.code = code;
  return error;
};
const headersOf = (answer: { init: ResponseInit | null }) => new Headers(answer.init?.headers);
const dataOf = <T>(answer: T | Response): T => {
  if (answer instanceof Response) {
    throw new Error("expected data, got a Response");
  }
  return answer;
};

describe("a link to a plan for two", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    forgetRootFeatures();
    accessToken = "tok";
  });

  it("moves the token out of the address into a cookie", async () => {
    backendFetch.mockResolvedValue({ features: ["plus", "plusForTwo"] });
    const answer = await tokenLoader(args(undefined, TOKEN));
    expect(answer.headers.get("Location")).toBe("/plus/join");
    expect(answer.headers.get("Set-Cookie")).toBe(
      `flump_plus_invite=${TOKEN}; Path=/plus; HttpOnly; SameSite=Lax; Max-Age=3600; Secure`,
    );
    const misshapen = await tokenLoader(args(undefined, "short"));
    expect(misshapen.headers.get("Set-Cookie")).toContain("Max-Age=0");
  });

  it.each([
    ["closed to this person", "tok", { features: ["plus"] }, "Max-Age=0"],
    ["closed to everyone, signed out", null, { features: ["plus"] }, "Max-Age=0"],
    ["open to everyone, signed out", null, { features: ["plusForTwo"] }, "Max-Age=3600"],
    ["not known", null, new Error("down"), "Max-Age=0"],
  ])("with the plan for two %s", async (_name, token, answer, maxAge) => {
    accessToken = token;
    const read = token ? backendFetch : callBackend;
    if (answer instanceof Error) {
      read.mockRejectedValue(answer);
    } else {
      read.mockResolvedValue(token ? answer : { status: 200, data: answer });
    }
    const { headers } = await tokenLoader(args(undefined, TOKEN));
    // The token leaves the address either way.
    expect(headers.get("Location")).toBe("/plus/join");
    expect(headers.get("Set-Cookie")).toContain(maxAge);
  });

  it("shows the page once the backend says the link can be used", async () => {
    backendFetch.mockResolvedValueOnce({ hasOwnPlus: true });
    const answer = await loader(WITH_LINK);
    expect(answer.data).toEqual({ outcome: "ready", hasOwnPlus: true, linkMark: MARK });
    expect(backendFetch.mock.calls[0]?.[0]).toBe("/plus-sharing/invitations/preview");
    expect(backendFetch.mock.calls[0]?.[1]?.body).toEqual({ token: TOKEN });
    expect(headersOf(answer).get("Set-Cookie")).toBeNull();
  });

  it("asks nothing with no cookie", async () => {
    expect((await loader(args())).data.outcome).toBe("unusable");
    expect(dataOf(await action(args(undefined, undefined, MARK))).data.outcome).toBe("unusable");
    expect(backendFetch).not.toHaveBeenCalled();
  });

  it("accepts only the link the page was about, not one opened since in another tab", async () => {
    const answer = dataOf(await action(accept(`${"x".repeat(43)}`)));
    expect(answer.data.outcome).toBe("unusable");
    expect(backendFetch).not.toHaveBeenCalled();
  });

  it.each([
    [410, "invite_unusable", "unusable", true],
    [409, "already_on_plan_for_two", "already", true],
    // Kept, so opening the page again a little later still works.
    [429, undefined, "busy", false],
  ] as const)("a %s is %s %s; forgets the link: %s", async (status, code, outcome, forgets) => {
    backendFetch.mockRejectedValue(refusal(status, code));
    for (const answer of [await loader(WITH_LINK), dataOf(await action(accept()))]) {
      expect(answer.data.outcome).toBe(outcome);
      expect(headersOf(answer).get("Set-Cookie")?.includes("Max-Age=0") ?? false).toBe(forgets);
    }
  });

  it("any other failure is the error page", async () => {
    backendFetch.mockRejectedValue(refusal(410));
    await expect(loader(WITH_LINK)).rejects.toBeDefined();
  });

  it("joins, forgets the link and opens the plan in Settings", async () => {
    backendFetch.mockResolvedValueOnce({ status: "joined" });
    const answer = await action(accept());
    if (!(answer instanceof Response)) {
      throw new Error("expected a redirect");
    }
    expect(backendFetch.mock.calls[0]?.[0]).toBe("/plus-sharing/invitations/accept");
    expect(answer.headers.get("Location")).toContain("/app/settings");
    expect(answer.headers.get("Set-Cookie")).toContain("Max-Age=0");
  });
});
