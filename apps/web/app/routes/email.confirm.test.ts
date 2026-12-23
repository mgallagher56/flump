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
    ) => Promise<{ data: undefined; nextCursor: null }>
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
import { action, handle, loader, meta } from "./email.confirm";

// Built at runtime: a sample token, never a literal secret.
const TOKEN = ["tok", "sample", String(Date.now())].join("_");
const PAGE = "https://app.flump.test/email/confirm";

const args = (request: Request) => ({
  request,
  url: new URL(request.url),
  pattern: "/email/confirm",
  params: {},
  context: new RouterContextProvider(),
});

const get = (url: string) => loader(args(new Request(url)));

const post = (body: string) =>
  action(
    args(
      new Request(PAGE, {
        method: "POST",
        headers: {
          "content-type": "application/x-www-form-urlencoded",
          "x-forwarded-for": "203.0.113.7",
        },
        body,
      }),
    ),
  );

describe("/email/confirm", () => {
  afterEach(() => vi.unstubAllEnvs());
  beforeEach(() => {
    vi.clearAllMocks();
    // Built at runtime: a sample key, never a literal secret.
    vi.stubEnv("WEB_CLIENT_IP_HMAC_KEY", "k".repeat(32));
    callBackend.mockResolvedValue({ data: undefined, nextCursor: null });
  });

  it("a GET only shows the page: it adds nobody", () => {
    const res = get(`${PAGE}?token=${TOKEN}`);
    expect(res.data).toEqual({ token: TOKEN });
    expect(res.init?.headers).toEqual({ "Cache-Control": "no-store" });
    expect(get(PAGE).data).toEqual({ token: null });
    expect(callBackend).not.toHaveBeenCalled();
  });

  it("the button posts the token, with no session", async () => {
    const res = await post(`token=${TOKEN}`);
    expect(res).toMatchObject({ data: { outcome: "done" }, init: { status: 200 } });
    const [cfg, path, opts] = callBackend.mock.calls[0] ?? [];
    expect(path).toBe("/news-emails/confirm");
    expect(opts).toMatchObject({ method: "POST", body: { token: TOKEN }, idempotencyKey: false });
    const headers = (await cfg?.headers?.()) ?? {};
    const names = Object.keys(headers).map((name) => name.toLowerCase());
    expect(names).toContain("x-flump-client-ip-sig");
    expect(names).not.toContain("authorization");
    expect(names).not.toContain("cookie");
  });

  it.each(["", "token=", `token=${"x".repeat(2049)}`])(
    "refuses a token the backend would not take, and calls nothing",
    async (body) => {
      expect(await post(body)).toMatchObject({
        data: { outcome: "invalid" },
        init: { status: 400 },
      });
      expect(callBackend).not.toHaveBeenCalled();
    },
  );

  it("tells a link that no longer works from a failure", async () => {
    callBackend.mockRejectedValue(
      Object.assign(new BackendError("client", "/news-emails/confirm", 400), {
        code: "link_invalid",
      }),
    );
    expect(await post(`token=${TOKEN}`)).toMatchObject({
      data: { outcome: "invalid" },
      init: { status: 400 },
    });
    callBackend.mockRejectedValue(new BackendError("client", "/news-emails/confirm", 503));
    expect(await post(`token=${TOKEN}`)).toMatchObject({
      data: { outcome: "failed" },
      init: { status: 503 },
    });
  });

  it("is noindex and has no app navigation", () => {
    expect(meta()).toContainEqual({ name: "robots", content: "noindex" });
    expect(isFocusedShell([{ handle }])).toBe(true);
  });
});
