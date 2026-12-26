// @vitest-environment node
import type { LoaderFunctionArgs } from "react-router";
import { RouterContextProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("react-router", async () => await vi.importActual("react-router"));
const getAuthSession =
  vi.fn<
    (...a: Array<unknown>) => Promise<{ accessToken: string | null; user: { id: string } | null }>
  >();
vi.mock("~/utils/auth.server", async (orig) => ({
  ...(await orig<typeof import("~/utils/auth.server")>()),
  getAuthSession: (...a: Array<unknown>) => getAuthSession(...a),
}));
const backendFetch =
  vi.fn<
    (
      endpoint: string,
      opts?: { accessToken?: string | null; method?: string; body?: object },
    ) => Promise<object>
  >();
vi.mock("~/services/backend-client.server", () => ({
  backendFetch: (...a: Parameters<typeof backendFetch>) => backendFetch(...a),
}));

import { BackendError } from "~/services/backend-error";
import { action, handle, loader } from "./terms-acceptance";

const page = (version: string, path: string) => ({
  version,
  updated: "25 November 2026",
  effectiveFrom: "2026-11-25",
  path,
  changed: false,
});
const required = {
  required: true,
  agreed: false,
  firstTime: true,
  terms: page("0.1", "/terms"),
  privacyNotice: page("0.2", "/privacy"),
};

/** Every read but the open areas answers `status`; no area is open. */
const answering = (status: object) => async (path: string) =>
  path === "/features/public" ? { features: [] } : status;

const routeArgs = (request: Request): LoaderFunctionArgs => ({
  request,
  url: new URL(request.url),
  pattern: "/",
  params: {},
  context: new RouterContextProvider(),
});

const load = (url: string) => loader(routeArgs(new Request(url)));

const post = (fields: Record<string, string>) =>
  action(
    routeArgs(
      new Request("http://localhost/terms-acceptance", {
        method: "POST",
        body: new URLSearchParams(fields),
      }),
    ),
  );

/** The Response a call answered or rejected with; throws for anything else. */
const responseOf = (answer: unknown): Response => {
  if (answer instanceof Response) {
    return answer;
  }
  throw new Error("expected a Response");
};

const refusal = (status: number) =>
  new BackendError("client", "/user-profile/terms-acceptance", status);

describe("terms-acceptance loader", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getAuthSession.mockResolvedValue({ accessToken: "tok", user: { id: "u1" } });
  });

  it("reads the status for the signed-in person and keeps a safe next page", async () => {
    backendFetch.mockImplementation(answering(required));
    const res = await load("http://localhost/terms-acceptance?next=%2Fapp%2Fbudget");
    expect(res.data).toMatchObject({
      status: required,
      today: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      next: "/app/budget",
    });
    expect(backendFetch).toHaveBeenCalledWith(
      "/user-profile/terms-acceptance",
      expect.objectContaining({ accessToken: "tok" }),
    );
  });

  it("offers Download your data only when the account has something to export", async () => {
    const answer = (hasData: boolean) =>
      backendFetch.mockImplementation(async (path: string) =>
        path === "/user-profile/export/summary" ? { hasData } : answering(required)(path),
      );
    answer(false);
    expect((await load("http://localhost/terms-acceptance")).data).toMatchObject({
      offerDownload: false,
    });
    expect(backendFetch).toHaveBeenCalledWith(
      "/user-profile/export/summary",
      expect.objectContaining({ accessToken: "tok" }),
    );
    answer(true);
    expect((await load("http://localhost/terms-acceptance")).data).toMatchObject({
      offerDownload: true,
    });
  });

  it.each([
    { features: ["mailingList"], firstTime: true, offerNews: true },
    { features: ["budget"], firstTime: true, offerNews: false },
    { features: null, firstTime: true, offerNews: false },
    { features: ["mailingList"], firstTime: false, offerNews: false },
  ])("offers news only to a new person, while it is open to all: %o", async (c) => {
    backendFetch.mockImplementation(async (path: string) => {
      if (path !== "/features/public") {
        return { ...required, firstTime: c.firstTime };
      }
      if (c.features === null) {
        throw refusal(500);
      }
      return { features: c.features };
    });
    expect((await load("http://localhost/terms-acceptance")).data.offerNews).toBe(c.offerNews);
  });

  it("never sends the person off this site afterwards", async () => {
    backendFetch.mockImplementation(answering(required));
    const res = await load("http://localhost/terms-acceptance?next=https%3A%2F%2Fevil.example");
    expect(res.data.next).toBe("/app");
  });

  it("goes straight on when the newest versions are already agreed", async () => {
    backendFetch.mockResolvedValue({
      ...required,
      required: false,
      agreed: true,
      firstTime: false,
    });
    const thrown = responseOf(
      await load("http://localhost/terms-acceptance?next=%2Fapp").catch((error: unknown) => error),
    );
    expect(thrown.status).toBe(302);
    expect(thrown.headers.get("Location")).toBe("/app");
  });

  it("sends a signed-out visitor to sign in", async () => {
    getAuthSession.mockResolvedValue({ accessToken: null, user: null });
    const thrown = responseOf(
      await load("http://localhost/terms-acceptance").catch((error: unknown) => error),
    );
    expect(thrown.headers.get("Location")).toBe("/login");
    expect(backendFetch).not.toHaveBeenCalled();
  });

  it("uses the focused shell", () => {
    expect(handle).toEqual({ focusedShell: true });
  });
});

describe("terms-acceptance action", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getAuthSession.mockResolvedValue({ accessToken: "tok", user: { id: "u1" } });
  });

  it("records the versions shown and goes to the next page", async () => {
    backendFetch.mockResolvedValue({
      termsVersion: "0.1",
      privacyNoticeVersion: "0.2",
      recorded: true,
    });
    const thrown = responseOf(
      await post({
        termsVersion: "0.1",
        privacyNoticeVersion: "0.2",
        next: "/app/onboarding",
      }).catch((error: unknown) => error),
    );
    expect(backendFetch).toHaveBeenCalledWith(
      "/user-profile/terms-acceptance",
      expect.objectContaining({
        method: "POST",
        body: { termsVersion: "0.1", privacyNoticeVersion: "0.2" },
      }),
    );
    expect(thrown.status).toBe(302);
    expect(thrown.headers.get("Location")).toBe("/app/onboarding");
  });

  it("joins the news list only when the box is ticked, after the agreement is saved", async () => {
    backendFetch.mockResolvedValue({});
    const fields = { termsVersion: "0.1", privacyNoticeVersion: "0.2", next: "/app" };
    const agree = (more: Record<string, string>) =>
      post({ ...fields, ...more }).catch((error: unknown) => error);
    const asked = () => backendFetch.mock.calls.map(([path]) => path);
    await agree({});
    expect(asked()).toEqual(["/user-profile/terms-acceptance"]);
    backendFetch.mockClear();
    await agree({ news: "yes", newsConsentVersion: "shown" });
    expect(asked()).toEqual(["/user-profile/terms-acceptance", "/news-emails"]);
    expect(backendFetch.mock.calls[1]?.[1]?.body).toMatchObject({ consentVersion: "shown" });

    // A refused join does not hold the person up.
    backendFetch.mockImplementation(async (path: string) => {
      if (path === "/news-emails") {
        throw refusal(409);
      }
      return {};
    });
    expect(responseOf(await agree({ news: "yes" })).headers.get("Location")).toBe("/app");

    // Terms not saved: no consent is recorded either.
    backendFetch.mockReset().mockRejectedValue(refusal(500));
    await agree({ news: "yes" });
    expect(asked()).toEqual(["/user-profile/terms-acceptance"]);
  });

  describe("somebody who came from an advert", () => {
    const FROM_ADVERT = "/app?campaign=meta-budget-jan";
    /** What was sent to PUT /advert, where the person went, and the cookie that was set. */
    const agreeWith = async (headers: Record<string, string>, next = FROM_ADVERT) => {
      const request = new Request("https://app.flump.io/terms-acceptance", {
        method: "POST",
        headers,
        body: new URLSearchParams({ termsVersion: "0.1", privacyNoticeVersion: "0.2", next }),
      });
      const sent = responseOf(await action(routeArgs(request)).catch((error: unknown) => error));
      const call = backendFetch.mock.calls.find(([path]) => path === "/advert");
      return {
        saved: call?.[1]?.body,
        next: sent.headers.get("Location"),
        cookie: sent.headers.get("Set-Cookie"),
      };
    };
    const ENDED = "flump_advert=; Path=/; Max-Age=0; SameSite=Lax; Domain=flump.io; Secure";

    beforeEach(() => backendFetch.mockResolvedValue({ advert: null }));

    it.each([
      ["no answer", {}, FROM_ADVERT, { accepted: false }, null],
      [
        "Accept",
        { Cookie: "a=b; flump_advert=meta-budget-jan" },
        "/app",
        { accepted: true },
        ENDED,
      ],
    ])("saves the name after %s", async (_answer, headers, next, saved, cookie) => {
      expect(await agreeWith(headers, next)).toEqual({
        saved: { advert: "meta-budget-jan", ...saved },
        next: "/app",
        cookie,
      });
    });

    it.each([
      ["Reject", { Cookie: "flump_advert=no" }],
      ["Global Privacy Control", { "Sec-GPC": "1" }],
      ["Do Not Track", { DNT: "1", Cookie: "flump_advert=meta-budget-jan" }],
    ])("saves nothing after %s", async (_answer, headers) => {
      expect(await agreeWith(headers)).toEqual({ saved: undefined, next: "/app", cookie: null });
    });

    it("lets the person in when the name cannot be saved, and keeps the cookie", async () => {
      backendFetch.mockImplementation(async (path: string) => {
        if (path === "/advert") {
          throw refusal(500);
        }
        return {};
      });
      const answer = await agreeWith({ Cookie: "flump_advert=meta-budget-jan" });
      expect(answer).toMatchObject({ next: "/app", cookie: null });
    });
  });

  it("says the pages changed when the versions are no longer the newest", async () => {
    backendFetch.mockRejectedValue(refusal(409));
    const res = await post({
      termsVersion: "0.1",
      privacyNoticeVersion: "0.1",
      next: "/app",
    });
    expect(res.data).toEqual({ error: "changed" });
    expect(res.init?.status).toBe(409);
  });

  it("reports any other failure without leaving the page", async () => {
    backendFetch.mockRejectedValue(refusal(500));
    const res = await post({
      termsVersion: "0.1",
      privacyNoticeVersion: "0.2",
      next: "/app",
    });
    expect(res.data).toEqual({ error: "failed" });
  });

  it("finishes an erased account's deletion instead", async () => {
    backendFetch.mockRejectedValue(new BackendError("client", "/x", 410));
    const thrown = responseOf(
      await post({ termsVersion: "0.1", privacyNoticeVersion: "0.2" }).catch(
        (error: unknown) => error,
      ),
    );
    expect(thrown.headers.get("Location")).toBe("/account-deleted?state=pending");
  });
});
