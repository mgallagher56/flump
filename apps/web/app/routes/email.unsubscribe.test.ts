// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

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

import type { MaybeEmptyCallOptions, TransportConfig } from "@flump/api-client";
import { RouterContextProvider } from "react-router";
import { isFocusedShell } from "~/features/onboarding/focusedShell";
import { action, handle, loader, meta } from "./email.unsubscribe";

// Built at runtime: a sample token, never a literal secret.
const TOKEN = ["tok", "sample", String(Date.now())].join("_");
const PAGE = "https://app.flump.test/email/unsubscribe";

const args = (request: Request) => ({
  request,
  url: new URL(request.url),
  pattern: "/email/unsubscribe",
  params: {},
  context: new RouterContextProvider(),
});

const get = (url: string) => loader(args(new Request(url)));

const post = (url: string, body: string, type = "application/x-www-form-urlencoded") =>
  action(args(new Request(url, { method: "POST", headers: { "content-type": type }, body })));

describe("/email/unsubscribe", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    callBackend.mockResolvedValue({ data: undefined, nextCursor: null });
  });

  it("a GET only shows the page: it never calls the backend", () => {
    const res = get(`${PAGE}?token=${TOKEN}`);
    expect(res.data).toEqual({ token: TOKEN });
    expect(res.init?.headers).toEqual({ "Cache-Control": "no-store" });
    expect(callBackend).not.toHaveBeenCalled();
  });

  it("a GET with no token shows no token", () => {
    expect(get(PAGE).data).toEqual({ token: null });
  });

  it("the page's own form posts the token and answers 200 done", async () => {
    const res = await post(PAGE, `token=${TOKEN}`);
    expect(res.data).toEqual({ outcome: "done" });
    expect(res.init?.status).toBe(200);
    expect(callBackend).toHaveBeenCalledTimes(1);
    const [cfg, path, opts] = callBackend.mock.calls[0] ?? [];
    expect(cfg).toMatchObject({ baseUrl: "https://backend.test" });
    expect(path).toBe("/check-in-reminders/unsubscribe");
    expect(opts).toMatchObject({ method: "POST", body: { token: TOKEN }, idempotencyKey: false });
    // No session: no Authorization header goes to the backend.
    expect(Object.keys((await cfg?.headers?.()) ?? {})).not.toContain("Authorization");
  });

  it("the RFC 8058 one-click POST takes the token from the query and answers 200", async () => {
    const res = await post(`${PAGE}?token=${TOKEN}`, "List-Unsubscribe=One-Click");
    expect(res.init?.status).toBe(200);
    expect(callBackend.mock.calls[0]?.[2]).toMatchObject({ body: { token: TOKEN } });
  });

  it("refuses a POST with no token, or one too long, with 400 and calls nothing", async () => {
    expect((await post(PAGE, "List-Unsubscribe=One-Click")).init?.status).toBe(400);
    const long = "x".repeat(129);
    const res = await post(`${PAGE}?token=${long}`, "List-Unsubscribe=One-Click");
    expect(res.data).toEqual({ outcome: "no-token" });
    expect(callBackend).not.toHaveBeenCalled();
  });

  it("says it failed (503) when the backend cannot be reached", async () => {
    callBackend.mockRejectedValue(new Error("down"));
    const res = await post(PAGE, `token=${TOKEN}`);
    expect(res).toMatchObject({ data: { outcome: "failed" }, init: { status: 503 } });
  });

  it("is noindex and has no app navigation", () => {
    expect(meta()).toContainEqual({ name: "robots", content: "noindex" });
    expect(isFocusedShell([{ handle }])).toBe(true);
  });
});
