// @vitest-environment node
import type { LoaderFunctionArgs } from "react-router";
import { RouterContextProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("react-router", async () => await vi.importActual("react-router"));
vi.mock("~/services/beta-mode.server", () => ({ isInviteOnly: vi.fn(async () => true) }));
vi.mock("~/utils/auth.server", () => ({ getAuthSession: vi.fn() }));

import { isInviteOnly } from "~/services/beta-mode.server";
import { getAuthSession } from "~/utils/auth.server";
import { action, loader } from "./app.invites";

const realFetch = globalThis.fetch;
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
// Built at runtime so no token-shaped literal sits in the source.
const TOKEN = `${"t".repeat(40)}_-9`;

const routeArgs = (request: Request): LoaderFunctionArgs => ({
  request,
  url: new URL(request.url),
  pattern: "/",
  params: {},
  context: new RouterContextProvider(),
});

const post = (fields: Record<string, string>) => {
  const body = new URLSearchParams(fields);
  return action(
    routeArgs(
      new Request("http://internal:3000/app/invites", {
        method: "POST",
        body,
        headers: { "x-forwarded-proto": "https", "x-forwarded-host": "app.example" },
      }),
    ),
  );
};

describe("/app/invites", () => {
  beforeEach(() => {
    vi.mocked(getAuthSession).mockResolvedValue({
      user: { id: "user_admin" },
      accessToken: "tok",
      headers: undefined,
    });
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
    vi.clearAllMocks();
  });

  it("shows anyone the backend does not treat as an admin the not-found page", async () => {
    globalThis.fetch = vi.fn(async () => json(404, { statusCode: 404 })) as typeof fetch;
    const thrown: unknown = await loader(
      routeArgs(new Request("http://localhost/app/invites")),
    ).catch((error: unknown) => error);
    expect(thrown).toMatchObject({ init: { status: 404 }, data: { kind: "not-found" } });
  });

  it("shows even an admin the not-found page while anyone may sign up", async () => {
    vi.mocked(isInviteOnly).mockResolvedValueOnce(false);
    globalThis.fetch = vi.fn(async () => json(200, { invites: [], members: [] })) as typeof fetch;
    const thrown: unknown = await loader(
      routeArgs(new Request("http://localhost/app/invites")),
    ).catch((error: unknown) => error);
    expect(thrown).toMatchObject({ init: { status: 404 }, data: { kind: "not-found" } });
  });

  it("loads the invites and the people with access for an admin", async () => {
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) =>
      String(input).endsWith("/invites") ? json(200, { invites: [] }) : json(200, { members: [] }),
    ) as typeof fetch;
    const result = await loader(routeArgs(new Request("http://localhost/app/invites")));
    expect(result.data).toEqual({ invites: [], members: [] });
  });

  it("creates a link on the address the admin is using, never storing the token", async () => {
    globalThis.fetch = vi.fn(async () =>
      json(201, {
        id: "00000000-0000-4000-8000-000000000001",
        token: TOKEN,
        label: "Sam",
        createdAt: "2026-11-20T09:00:00.000Z",
        expiresAt: "2026-12-04T09:00:00.000Z",
      }),
    ) as typeof fetch;
    const result = await post({ intent: "create", label: "  Sam " });
    expect(result.data).toEqual({
      intent: "create",
      link: `https://app.example/invite/${TOKEN}`,
      expiresAt: "2026-12-04T09:00:00.000Z",
      label: "Sam",
    });
    const [, init] = vi.mocked(globalThis.fetch).mock.calls[0];
    expect(JSON.parse(String(init?.body))).toEqual({ label: "Sam" });
    expect(new Headers(init?.headers).has("Idempotency-Key")).toBe(false);
  });

  it("makes no link from a page left open since anyone could sign up", async () => {
    vi.mocked(isInviteOnly).mockResolvedValueOnce(false);
    globalThis.fetch = vi.fn() as typeof fetch;
    const thrown: unknown = await post({ intent: "create" }).catch((error: unknown) => error);
    expect(thrown).toMatchObject({ init: { status: 404 }, data: { kind: "not-found" } });
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it("refuses a label over 60 characters without calling the backend", async () => {
    globalThis.fetch = vi.fn() as typeof fetch;
    const result = await post({ intent: "create", label: "x".repeat(61) });
    expect(result.init?.status).toBe(400);
    expect(result.data).toMatchObject({ success: false });
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it.each([
    [
      "cancel",
      "00000000-0000-4000-8000-000000000001",
      "/v1/beta/admin/invites/00000000-0000-4000-8000-000000000001",
    ],
    ["remove", "user_sam", "/v1/beta/admin/members/user_sam"],
  ])("%s sends one DELETE for that item", async (intent, id, path) => {
    globalThis.fetch = vi.fn(async () => json(200, { success: true })) as typeof fetch;
    const result = await post({ intent, id });
    expect(result.data).toEqual({ intent, success: true });
    const [url, init] = vi.mocked(globalThis.fetch).mock.calls[0];
    expect(String(url).endsWith(path)).toBe(true);
    expect(init?.method).toBe("DELETE");
  });
});
