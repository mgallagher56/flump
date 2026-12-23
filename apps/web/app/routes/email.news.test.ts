// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("react-router", async () => await vi.importActual("react-router"));
vi.mock("~/config.server", () => ({ apiConfig: { apiBaseUrl: "https://backend.test" } }));
const callBackend =
  vi.fn<
    (
      cfg: TransportConfig,
      path: string,
      opts: MaybeEmptyCallOptions<unknown>,
    ) => Promise<{ data: object | undefined; nextCursor: null }>
  >();
vi.mock("@flump/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@flump/api-client")>()),
  callBackend: (cfg: TransportConfig, path: string, opts: MaybeEmptyCallOptions<unknown>) =>
    callBackend(cfg, path, opts),
}));

import { BackendError } from "@flump/api-client";
import type { MaybeEmptyCallOptions, TransportConfig } from "@flump/api-client";
import { RouterContextProvider } from "react-router";
import { isFocusedShell } from "~/features/onboarding/focusedShell";
import { action, handle, loader, meta } from "./email.news";

const PAGE = "https://app.flump.test/email/news";

const args = (request: Request) => ({
  request,
  url: new URL(request.url),
  pattern: "/email/news",
  params: {},
  context: new RouterContextProvider(),
});

const post = (fields: Record<string, string>) =>
  action(
    args(
      new Request(PAGE, {
        method: "POST",
        headers: { "x-forwarded-for": "203.0.113.7" },
        body: new URLSearchParams(fields),
      }),
    ),
  );

const listIs = (features: Array<string>) =>
  callBackend.mockResolvedValue({ data: { features }, nextCursor: null });

describe("/email/news", () => {
  afterEach(() => vi.unstubAllEnvs());
  beforeEach(() => {
    vi.clearAllMocks();
    // Built at runtime: a sample key, never a literal secret.
    vi.stubEnv("WEB_CLIENT_IP_HMAC_KEY", "k".repeat(32));
    callBackend.mockResolvedValue({ data: undefined, nextCursor: null });
  });

  it("opens only while the list is on for everyone", async () => {
    listIs(["mailingList"]);
    const res = await loader(args(new Request(PAGE)));
    expect(callBackend.mock.calls[0]?.[1]).toBe("/features/public");
    expect(res.data.privacyUrl).toMatch(/\/privacy$/);
    expect(res.init?.headers).toEqual({ "Cache-Control": "no-store" });

    listIs(["pay"]);
    await expect(loader(args(new Request(PAGE)))).rejects.toMatchObject({ status: 404 });
    callBackend.mockRejectedValue(new BackendError("server", "/features/public", 503));
    await expect(loader(args(new Request(PAGE)))).rejects.toMatchObject({ status: 404 });
  });

  it("asks for a link with the address and the wording's version, with no session", async () => {
    expect(await post({ email: " sam@example.com ", consentVersion: "shown" })).toMatchObject({
      data: { outcome: "sent" },
      init: { status: 200 },
    });
    const [cfg, path, opts] = callBackend.mock.calls[0] ?? [];
    expect(path).toBe("/news-emails/site-requests");
    expect(opts).toMatchObject({
      method: "POST",
      body: { email: "sam@example.com", consentVersion: "shown" },
    });
    const headers = (await cfg?.headers?.()) ?? {};
    const names = Object.keys(headers).map((name) => name.toLowerCase());
    expect(names).toContain("x-flump-client-ip-sig");
    expect(names).not.toContain("authorization");
    expect(names).not.toContain("cookie");
  });

  it.each([
    [{ email: "sam", consentVersion: "shown" }, "invalid", 400],
    [{ consentVersion: "shown" }, "invalid", 400],
    [{ email: "sam@example.com" }, "failed", 503],
  ])("sends nothing for a form the backend would refuse (%o)", async (fields, outcome, status) => {
    expect(await post(fields as Record<string, string>)).toMatchObject({
      data: { outcome },
      init: { status },
    });
    expect(callBackend).not.toHaveBeenCalled();
  });

  it("says when it could not send", async () => {
    callBackend.mockRejectedValue(new BackendError("client", "/news-emails/site-requests", 429));
    expect(await post({ email: "sam@example.com", consentVersion: "shown" })).toMatchObject({
      data: { outcome: "failed" },
      init: { status: 503 },
    });
  });

  it("is noindex and has no app navigation", () => {
    expect(meta()).toContainEqual({ name: "robots", content: "noindex" });
    expect(isFocusedShell([{ handle }])).toBe(true);
  });
});
