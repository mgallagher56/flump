// @vitest-environment node
import { FEEDBACK } from "@flump/copy/feedback";
import { RouterContextProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("react-router", async () => await vi.importActual("react-router"));
vi.mock("~/utils/auth.server", () => ({ getAuthSession: vi.fn() }));

import { getAuthSession } from "~/utils/auth.server";
import { APP_VERSION } from "~/utils/support";
import { action } from "./app.send-feedback";

const realFetch = globalThis.fetch;
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const ID = "00000000-0000-4000-8000-000000000009";

const send = (fields: Record<string, string>, method = "POST") =>
  action({
    request: new Request("http://localhost/app/send-feedback", {
      method,
      body: method === "POST" ? new URLSearchParams(fields) : undefined,
    }),
    url: new URL("http://localhost/app/send-feedback"),
    pattern: "/",
    params: {},
    context: new RouterContextProvider(),
  });

describe("/app/send-feedback", () => {
  beforeEach(() => {
    vi.mocked(getAuthSession).mockResolvedValue({
      user: { id: "user_1" },
      accessToken: "tok",
      headers: undefined,
    });
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
    vi.clearAllMocks();
  });

  it("sends the kind, message and source with the app version, platform web and the draft key", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => json(201, { id: ID }));
    globalThis.fetch = fetchMock;
    const result = await send({
      kind: "idea",
      message: "  A dark chart option  ",
      source: "app.budget",
      key: "draft-1",
    });
    expect(result.data).toEqual({ success: true, id: ID });
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toMatch(/\/feedback$/);
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get("idempotency-key")).toBe("feedback:draft-1");
    // Exactly these five fields: nothing else from the page or the session.
    expect(JSON.parse(String(init?.body))).toEqual({
      kind: "idea",
      message: "A dark chart option",
      source: "app.budget",
      appVersion: APP_VERSION,
      platform: "web",
    });
  });

  it("refuses an empty message without calling the API", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    globalThis.fetch = fetchMock;
    const result = await send({ kind: "bug", message: "   ", source: "app", key: "k" });
    expect(result.init?.status).toBe(400);
    expect(result.data).toEqual({ success: false, error: FEEDBACK.invalid });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses an unknown kind without calling the API", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    globalThis.fetch = fetchMock;
    const result = await send({ kind: "praise", message: "Hello", source: "app", key: "k" });
    expect(result.init?.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("passes a rate limit on as the generic try-later message", async () => {
    globalThis.fetch = vi.fn(async () => json(429, { statusCode: 429 })) as typeof fetch;
    const result = await send({ kind: "bug", message: "Broken", source: "app", key: "k" });
    expect(result.init?.status).toBe(429);
    expect(result.data).toEqual({ success: false, error: expect.stringMatching(/try again/i) });
  });

  it("answers 405 to anything but POST", async () => {
    const result = await send({}, "PUT");
    expect(result.init?.status).toBe(405);
  });
});
