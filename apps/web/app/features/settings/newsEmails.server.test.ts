// @vitest-environment node
import { randomBytes } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("react-router", async () => await vi.importActual("react-router"));

type FetchOptions = { accessToken?: string; method?: string; body?: unknown };
const backendFetch = vi.fn<(endpoint: string, opts?: FetchOptions) => Promise<object>>();
vi.mock("~/services/backend-client.server", () => ({
  backendFetch: (...a: Parameters<typeof backendFetch>) => backendFetch(...a),
}));

import { BackendError } from "~/services/backend-error";
import { NEWS_EMAILS_INTENT } from "./newsEmails";
import { joinNewsAtSignUp, newsEmailsAction, readNewsEmails } from "./newsEmails.server";

function settled(res: unknown) {
  if (typeof res !== "object" || res === null || !("init" in res) || !("data" in res)) {
    throw new Error("expected a data() answer");
  }
  const init = res.init;
  const status =
    typeof init === "object" && init !== null && "status" in init && typeof init.status === "number"
      ? init.status
      : undefined;
  return { status, data: res.data };
}

const formWith = (fields: Record<string, string>) => {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) {
    form.set(k, v);
  }
  return form;
};

const accessToken = `tok_${randomBytes(6).toString("hex")}`;
const act = async (fields: Record<string, string>) =>
  settled(await newsEmailsAction(accessToken, formWith(fields)));
const refusal = (status: number, code?: string) =>
  Object.assign(new BackendError("client", "/news-emails", status), { code });

describe("newsEmailsAction", () => {
  beforeEach(() => vi.clearAllMocks());

  it("joins with the version of the wording the page showed", async () => {
    const news = { available: true, subscribed: true };
    backendFetch.mockResolvedValue(news);
    expect((await act({ subscribed: "true", consentVersion: "shown" })).data).toEqual({
      intent: NEWS_EMAILS_INTENT,
      ok: true,
      news,
    });
    expect(backendFetch).toHaveBeenCalledWith(
      "/news-emails",
      expect.objectContaining({
        accessToken,
        method: "PUT",
        body: {
          subscribed: true,
          consentVersion: "shown",
          source: "settings",
        },
      }),
    );
  });

  it("leaves with nothing else", async () => {
    backendFetch.mockResolvedValue({ available: true, subscribed: false });
    await act({ subscribed: "false" });
    expect(backendFetch.mock.calls[0]?.[1]?.body).toEqual({ subscribed: false });
  });

  it("refuses a malformed value with 400 and calls nothing", async () => {
    expect(await act({ subscribed: "yes" })).toMatchObject({
      status: 400,
      data: { ok: false, reason: "failed" },
    });
    expect(backendFetch).not.toHaveBeenCalled();
  });

  it("tells an address not verified from any other refusal", async () => {
    backendFetch.mockRejectedValue(refusal(409, "email_unverified"));
    expect(await act({ subscribed: "true" })).toMatchObject({
      status: 409,
      data: { ok: false, reason: "unverified" },
    });
    backendFetch.mockRejectedValue(refusal(409, "news_unavailable"));
    expect(await act({ subscribed: "true" })).toMatchObject({
      status: 409,
      data: { ok: false, reason: "failed" },
    });
  });
});

describe("joinNewsAtSignUp", () => {
  beforeEach(() => vi.clearAllMocks());

  it("says that the person agreed at sign-up", async () => {
    backendFetch.mockResolvedValue({ available: true, subscribed: true });
    await joinNewsAtSignUp(accessToken, "shown");
    expect(backendFetch.mock.calls[0]?.[1]?.body).toEqual({
      subscribed: true,
      consentVersion: "shown",
      source: "sign_up",
    });
  });

  it("never throws, so that it cannot stop someone signing up", async () => {
    backendFetch.mockRejectedValue(refusal(409, "email_unverified"));
    await expect(joinNewsAtSignUp(accessToken, "shown")).resolves.toBeUndefined();
  });
});

describe("readNewsEmails", () => {
  beforeEach(() => vi.clearAllMocks());

  it("answers the server's state, or null on any failure so that no switch shows", async () => {
    backendFetch.mockResolvedValue({ available: true, subscribed: false });
    await expect(readNewsEmails(accessToken)).resolves.toEqual({
      available: true,
      subscribed: false,
    });
    backendFetch.mockRejectedValue(refusal(404));
    await expect(readNewsEmails(accessToken)).resolves.toBeNull();
  });
});
