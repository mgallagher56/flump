// @vitest-environment node
import { createHash } from "node:crypto";
import type { LoaderFunctionArgs } from "react-router";
import { RouterContextProvider } from "react-router";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vite-plus/test";

vi.mock("react-router", async () => await vi.importActual("react-router"));
const backendFetch = vi.fn<(endpoint: string, opts?: { body?: unknown }) => Promise<object>>();
vi.mock("~/services/backend-client.server", () => ({
  backendFetch: (...a: Parameters<typeof backendFetch>) => backendFetch(...a),
}));
let accessToken: string | null = "tok";
vi.mock("~/utils/auth.server", () => ({
  getAuthSession: async () => ({
    accessToken,
  }),
}));
const callBackend = vi.fn<(...a: Array<unknown>) => Promise<object>>();
vi.mock("@flump/api-client", async (original) => ({
  ...(await original<object>()),
  callBackend: (...a: Array<unknown>) => callBackend(...a),
}));

import { TAX_ONLY_FIGURES } from "~/features/view-access/fixtures";
import { BackendError } from "~/services/backend-error";
import { forgetRootFeatures } from "~/services/root-features.server";
import { action as leaveFromPage, loader as viewedLoader } from "./view.$id";
import { action as leaveFromList, loader as listLoader } from "./view._index";
import { loader as tokenLoader } from "./view.join.$token";
import { action as openAction, loader as joinLoader } from "./view.join._index";

// Built at runtime so no token-shaped literal sits in the source: 43 base64url characters.
const TOKEN = `${"v".repeat(20)}${"Q".repeat(20)}-_7`;
const MARK = createHash("sha256").update(`view-join:${TOKEN}`).digest("hex");
const ID = "0b8f7c1e-2d34-4a56-8b90-1c2d3e4f5a6b";

const args = (more: {
  cookie?: string;
  params?: LoaderFunctionArgs["params"];
  form?: Record<string, string>;
}): LoaderFunctionArgs => {
  const request = new Request("https://app.example/view/join", {
    headers: more.cookie ? { Cookie: more.cookie } : {},
    ...(more.form && { method: "POST", body: new URLSearchParams(more.form) }),
  });
  return {
    request,
    url: new URL(request.url),
    pattern: "/",
    params: more.params ?? {},
    context: new RouterContextProvider(),
  };
};
const COOKIE = `flump_view_invite=${TOKEN}`;
const refusal = (status: number, code?: string) => {
  const error = new BackendError("client", "/viewed-access/open", status);
  error.code = code;
  return error;
};
const headersOf = (answer: { init: ResponseInit | null }) => new Headers(answer.init?.headers);
const dataOf = <T>(answer: T | Response): T => {
  if (answer instanceof Response) {
    throw new TypeError("expected data, got a Response");
  }
  return answer;
};
const responseOf = (answer: unknown): Response => {
  if (!(answer instanceof Response)) {
    throw new TypeError("expected a Response");
  }
  return answer;
};

beforeEach(() => {
  vi.resetAllMocks();
  forgetRootFeatures();
  accessToken = "tok";
});

describe("/view/join/<token>", () => {
  it("moves the token out of the address into a cookie the page is sent, its data request too", async () => {
    backendFetch.mockResolvedValue({ features: ["viewAccess"] });
    const { headers } = await tokenLoader(args({ params: { token: TOKEN } }));
    expect(headers.get("Location")).toBe("/view/join");
    expect(headers.get("Cache-Control")).toBe("no-store");
    expect(headers.get("Set-Cookie")).toBe(
      `flump_view_invite=${TOKEN}; Path=/view; HttpOnly; SameSite=Lax; Max-Age=3600; Secure`,
    );
    const misshapen = await tokenLoader(args({ params: { token: "short" } }));
    expect(misshapen.headers.get("Set-Cookie")).toContain("Max-Age=0");
  });

  it.each([
    ["closed to this person", "tok", [], "Max-Age=0"],
    ["closed to everyone, signed out", null, [], "Max-Age=0"],
    ["open to everyone, signed out", null, ["viewAccess"], "Max-Age=3600"],
  ])("with the area %s", async (_name, signedIn, features, maxAge) => {
    accessToken = signedIn;
    backendFetch.mockResolvedValue({ features });
    callBackend.mockResolvedValue({ status: 200, data: { features } });
    const { headers } = await tokenLoader(args({ params: { token: TOKEN } }));
    // The token leaves the address either way.
    expect(headers.get("Location")).toBe("/view/join");
    expect(headers.get("Set-Cookie")).toContain(maxAge);
  });
});

describe("/view/join/<token> when this person's own list of areas cannot be read", () => {
  it.each([
    ["before the terms are agreed", refusal(403, "terms_not_accepted")],
    ["when the read fails", refusal(500)],
  ])("goes by what is open to everyone, %s", async (_name, error) => {
    backendFetch.mockRejectedValue(error);
    callBackend.mockResolvedValue({ status: 200, data: { features: ["viewAccess"] } });
    const kept = await tokenLoader(args({ params: { token: TOKEN } }));
    expect(kept.headers.get("Set-Cookie")).toContain("Max-Age=3600");
    callBackend.mockResolvedValue({ status: 200, data: { features: ["budget"] } });
    const off = await tokenLoader(args({ params: { token: TOKEN } }));
    expect(off.headers.get("Set-Cookie")).toContain("Max-Age=0");
  });

  it.each([["tok"], [null]])("sets no cookie when neither list can be read (%s)", async (who) => {
    accessToken = who;
    backendFetch.mockRejectedValue(refusal(500));
    callBackend.mockRejectedValue(refusal(500));
    const { headers } = await tokenLoader(args({ params: { token: TOKEN } }));
    expect(headers.get("Set-Cookie")).toContain("Max-Age=0");
  });
});

describe("/view/join", () => {
  it("shows the page without opening anything or asking the server about the link", async () => {
    backendFetch.mockResolvedValueOnce({ email: "sam@example.com" });
    const answer = await joinLoader(args({ cookie: COOKIE }));
    expect(answer.data).toEqual({
      outcome: "ready",
      signedIn: true,
      email: "sam@example.com",
      linkMark: MARK,
    });
    expect(headersOf(answer).get("Cache-Control")).toBe("no-store");
    // Only their own address was read.
    expect(backendFetch.mock.calls.map(([endpoint]) => endpoint)).toEqual(["/user-profile/email"]);
  });

  it("is read signed out too", async () => {
    accessToken = null;
    expect((await joinLoader(args({ cookie: COOKIE }))).data).toMatchObject({
      outcome: "ready",
      signedIn: false,
      email: null,
    });
    expect((await joinLoader(args({}))).data.outcome).toBe("unusable");
  });

  it("opens on a press and goes to the figures, with the cookie gone", async () => {
    backendFetch.mockResolvedValueOnce({ id: ID });
    const answer = responseOf(await openAction(args({ cookie: COOKIE, form: { link: MARK } })));
    expect(backendFetch.mock.calls[0]?.[0]).toBe("/viewed-access/open");
    expect(backendFetch.mock.calls[0]?.[1]?.body).toEqual({ token: TOKEN });
    expect(answer.headers.get("Location")).toBe(`/view/${ID}`);
    expect(answer.headers.get("Set-Cookie")).toContain("Max-Age=0");
  });

  it("opens only the link the page was about, not one opened since in another tab", async () => {
    const other = `flump_view_invite=${"x".repeat(43)}`;
    const answer = dataOf(await openAction(args({ cookie: other, form: { link: MARK } })));
    expect(answer.data.outcome).toBe("unusable");
    expect(dataOf(await openAction(args({ form: { link: MARK } }))).data.outcome).toBe("unusable");
    expect(backendFetch).not.toHaveBeenCalled();
  });

  it.each([
    [410, "invite_unusable", "unusable", true],
    [403, "wrong_email", "wrongEmail", false],
    [429, undefined, "busy", false],
    [503, undefined, "unavailable", false],
  ])("answers a %s %s as %s, and keeps a link that may still open", async (...row) => {
    const [status, code, outcome, cleared] = row;
    backendFetch.mockRejectedValueOnce(refusal(status, code));
    const answer = dataOf(await openAction(args({ cookie: COOKIE, form: { link: MARK } })));
    expect(answer.data).toEqual({ outcome });
    expect(headersOf(answer).get("Set-Cookie") !== null).toBe(cleared);
  });

  it("hands anything else to the error page", async () => {
    backendFetch.mockRejectedValueOnce(refusal(500));
    await expect(openAction(args({ cookie: COOKIE, form: { link: MARK } }))).rejects.toMatchObject({
      init: { status: 400 },
    });
  });
});

describe("/view and /view/<id>", () => {
  const PERSON = { id: ID, name: "Alex", endsOn: "2027-03-25" };

  it("lists who shares, and whether their figures can be opened", async () => {
    backendFetch.mockImplementation(async (endpoint) =>
      endpoint === "/viewed-access" ? { items: [PERSON] } : { features: [] },
    );
    const answer = await listLoader(args({}));
    expect(answer.data).toEqual({ items: [PERSON], open: false });
    expect(headersOf(answer).get("Cache-Control")).toBe("no-store");
  });

  it("answers the figures with their UK day, or 404 and nothing about why", async () => {
    // Half past midnight on 1 July in the UK, still 30 June in UTC.
    vi.useFakeTimers({ now: new Date("2026-06-30T23:30:00Z"), toFake: ["Date"] });
    onTestFinished(() => void vi.useRealTimers());
    const viewed = { access: PERSON, currency: "GBP", figures: TAX_ONLY_FIGURES };
    backendFetch.mockResolvedValueOnce(viewed);
    const answer = await viewedLoader(args({ params: { id: ID } }));
    expect(answer.data).toEqual({ viewed, figuresOn: "2026-07-01" });
    expect(headersOf(answer).get("Cache-Control")).toBe("no-store");
    backendFetch.mockRejectedValueOnce(refusal(404));
    const gone = await viewedLoader(args({ params: { id: ID } }));
    expect(gone.init?.status).toBe(404);
    expect(gone.data.viewed).toBeNull();
  });

  it("leaves from the page and from the list, and says it is done", async () => {
    backendFetch.mockResolvedValue({ success: true });
    const left = await leaveFromPage(args({ params: { id: ID }, form: { intent: "x" } }));
    expect(left.data).toEqual({ ok: true, done: "left" });
    expect((await leaveFromList(args({ form: { id: ID } }))).data).toEqual({
      ok: true,
      done: "left",
    });
    expect(backendFetch.mock.calls.map(([endpoint]) => endpoint)).toEqual([
      `/viewed-access/${ID}/leave`,
      `/viewed-access/${ID}/leave`,
    ]);
    backendFetch.mockRejectedValueOnce(refusal(500));
    const failed = await leaveFromPage(args({ params: { id: ID }, form: { intent: "x" } }));
    expect(failed.data.ok).toBe(false);
  });
});
