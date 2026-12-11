// @vitest-environment node
import type { LoaderFunctionArgs } from "react-router";
import { RouterContextProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { Mock } from "vite-plus/test";

vi.mock("react-router", async () => await vi.importActual("react-router"));
vi.mock("~/utils/auth.server", () => ({ getAuthSession: vi.fn() }));

import { getAuthSession } from "~/utils/auth.server";
import { action, loader } from "./app.feedback";

const realFetch = globalThis.fetch;
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const ID = "00000000-0000-4000-8000-000000000001";
const VERSION = "2026-12-11T09:00:00.000Z";
const REPORT = {
  id: ID,
  kind: "bug",
  message: "The budget page does not load",
  source: "app.budget",
  appVersion: "1.4.0",
  platform: "web",
  status: "accepted",
  githubIssueUrl: null,
  trelloCardUrl: null,
  senderEmail: "sam@example.com",
  createdAt: VERSION,
  updatedAt: "2026-12-11T10:00:00.000Z",
};

const routeArgs = (request: Request): LoaderFunctionArgs => ({
  request,
  url: new URL(request.url),
  pattern: "/",
  params: {},
  context: new RouterContextProvider(),
});

const post = (fields: Record<string, string>) =>
  action(
    routeArgs(
      new Request("http://localhost/app/feedback", {
        method: "POST",
        body: new URLSearchParams(fields),
      }),
    ),
  );

const UNKNOWN_CHANGE_ERROR =
  "We could not make that change. Nothing has changed. Reload the page and try again.";

const lastCall = (mock: Mock<typeof fetch>) => {
  const [url, init] = mock.mock.calls.at(-1) ?? [];
  return { url: String(url), init: init ?? {}, headers: new Headers(init?.headers) };
};

describe("/app/feedback (the owner's feedback inbox)", () => {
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
      routeArgs(new Request("http://localhost/app/feedback")),
    ).catch((error: unknown) => error);
    expect(thrown).toMatchObject({ init: { status: 404 }, data: { kind: "not-found" } });
  });

  it("loads the reports for an admin", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => json(200, { reports: [REPORT] }));
    globalThis.fetch = fetchMock;
    const result = await loader(routeArgs(new Request("http://localhost/app/feedback")));
    expect(result.data).toEqual({ reports: [REPORT] });
    expect(lastCall(fetchMock).url).toMatch(/\/beta\/admin\/feedback$/);
  });

  it("sets the status with the version it read as If-Match", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => json(200, REPORT));
    globalThis.fetch = fetchMock;
    const result = await post({ intent: "status", id: ID, version: VERSION, status: "accepted" });
    expect(result.data).toEqual({ intent: "status", success: true });
    const call = lastCall(fetchMock);
    expect(call.url).toMatch(new RegExp(`/beta/admin/feedback/${ID}$`));
    expect(call.init.method).toBe("PATCH");
    expect(call.headers.get("if-match")).toBe(`"${VERSION}"`);
    expect(JSON.parse(String(call.init.body))).toEqual({ status: "accepted" });
  });

  it("saves the links, an empty field removing its link", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => json(200, REPORT));
    globalThis.fetch = fetchMock;
    await post({
      intent: "links",
      id: ID,
      version: VERSION,
      githubIssueUrl: " https://github.com/mgallagher56/flump/issues/12 ",
      trelloCardUrl: "",
    });
    expect(JSON.parse(String(lastCall(fetchMock).init.body))).toEqual({
      githubIssueUrl: "https://github.com/mgallagher56/flump/issues/12",
      trelloCardUrl: null,
    });
  });

  it("refuses a link that is not a GitHub issue without calling the API", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    globalThis.fetch = fetchMock;
    const result = await post({
      intent: "links",
      id: ID,
      version: VERSION,
      githubIssueUrl: "https://example.com/issues/12",
      trelloCardUrl: "",
    });
    expect(result.init?.status).toBe(400);
    expect(result.data).toEqual({
      success: false,
      error: "We could not save the links. Nothing has changed. Check them and try again.",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses an id that is not a UUID without calling the API", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    globalThis.fetch = fetchMock;
    const result = await post({ intent: "delete", id: "../invites" });
    expect(result.init?.status).toBe(400);
    expect(result.data).toEqual({ success: false, error: UNKNOWN_CHANGE_ERROR });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses a status it does not know, saying what did not happen", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    globalThis.fetch = fetchMock;
    const result = await post({ intent: "status", id: ID, version: VERSION, status: "closed" });
    expect(result.init?.status).toBe(400);
    expect(result.data).toEqual({
      success: false,
      error: "We could not save the status. Nothing has changed. Try again.",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses a change it does not make without calling the API", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    globalThis.fetch = fetchMock;
    const result = await post({ intent: "archive", id: ID });
    expect(result.init?.status).toBe(400);
    expect(result.data).toEqual({ success: false, error: UNKNOWN_CHANGE_ERROR });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("says so when the note changed somewhere else (412)", async () => {
    globalThis.fetch = vi.fn(async () => json(412, { statusCode: 412 })) as typeof fetch;
    const result = await post({ intent: "status", id: ID, version: VERSION, status: "dismissed" });
    expect(result.init?.status).toBe(412);
    expect(result.data).toMatchObject({ success: false, conflict: true });
  });

  it("deletes a note", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => json(200, { success: true }));
    globalThis.fetch = fetchMock;
    const result = await post({ intent: "delete", id: ID });
    expect(result.data).toEqual({ intent: "delete", success: true });
    expect(lastCall(fetchMock).init.method).toBe("DELETE");
  });
});
