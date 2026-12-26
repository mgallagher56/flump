// @vitest-environment node
import { etagFor } from "@flump/api-contract";
import { RECENT_LOGIN } from "@flump/copy/conflict";
import type { LoaderFunctionArgs } from "react-router";
import { RouterContextProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("react-router", async () => await vi.importActual("react-router"));
vi.mock("~/utils/auth.server", () => ({ getAuthSession: vi.fn() }));

import { CONFLICT_MESSAGE } from "~/services/conflict";
import { getAuthSession } from "~/utils/auth.server";
import { action, FUTURE_DATE_ERROR, loader, REVIEW_INPUT_ERROR } from "./app.features";

const realFetch = globalThis.fetch;
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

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
      new Request("http://localhost/app/features", {
        method: "POST",
        body: new URLSearchParams(fields),
      }),
    ),
  );

const FEATURE = {
  key: "budget",
  state: "on",
  defaultState: "on",
  saved: true,
  updatedAt: "2026-12-15T09:30:00.123Z",
  reviews: [],
};
const REVIEW = {
  id: "00000000-0000-4000-8000-000000000001",
  step: "copy",
  checkedBy: "Marc",
  checkedOn: "2026-12-01",
  link: null,
  note: null,
  createdAt: "2026-12-01T10:00:00.000Z",
};

const lastCall = () => {
  const [url, init] = vi.mocked(globalThis.fetch).mock.calls.at(-1) ?? [];
  return { url: String(url), init, headers: new Headers(init?.headers) };
};

const several = (changes: unknown, state = "testers") =>
  post({ intent: "setStates", state, changes: JSON.stringify(changes) });
const THREE_AREAS = [
  { key: "budget", version: FEATURE.updatedAt },
  { key: "debt", version: null },
  { key: "plus", version: null },
];
const puts = () =>
  vi.mocked(globalThis.fetch).mock.calls.map(([url, init]) => ({
    area: String(url).split("/").at(-2),
    method: init?.method,
    body: JSON.parse(String(init?.body)),
    ifMatch: new Headers(init?.headers).get("If-Match"),
  }));

describe("/app/features", () => {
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
      routeArgs(new Request("http://localhost/app/features")),
    ).catch((error: unknown) => error);
    expect(thrown).toMatchObject({ init: { status: 404 }, data: { kind: "not-found" } });
  });

  it("loads every area for an admin", async () => {
    globalThis.fetch = vi.fn(async () => json(200, { features: [FEATURE] })) as typeof fetch;
    const result = await loader(routeArgs(new Request("http://localhost/app/features")));
    expect(result.data).toEqual({
      features: [FEATURE],
      today: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    });
    expect(lastCall().url.endsWith("/v1/features/admin")).toBe(true);
  });

  it("sends a state change with If-Match set to the version the page read", async () => {
    globalThis.fetch = vi.fn(async () => json(200, FEATURE)) as typeof fetch;
    const result = await post({
      intent: "setState",
      key: "budget",
      state: "testers",
      version: FEATURE.updatedAt,
    });
    expect(result.data).toEqual({ intent: "setState", success: true });
    const call = lastCall();
    expect(call.url.endsWith("/v1/features/admin/budget/state")).toBe(true);
    expect(call.init?.method).toBe("PUT");
    expect(JSON.parse(String(call.init?.body))).toEqual({ state: "testers" });
    expect(call.headers.get("If-Match")).toBe(etagFor(FEATURE.updatedAt));
  });

  it("sends no If-Match for an area with no saved state", async () => {
    globalThis.fetch = vi.fn(async () => json(200, FEATURE)) as typeof fetch;
    await post({ intent: "setState", key: "budget", state: "off" });
    expect(lastCall().headers.has("If-Match")).toBe(false);
  });

  it("answers a 412 with the changed-elsewhere message and status, so the page reloads", async () => {
    globalThis.fetch = vi.fn(async () =>
      json(412, { code: "precondition_failed", message: "changed" }),
    ) as typeof fetch;
    const result = await post({
      intent: "setState",
      key: "budget",
      state: "on",
      version: FEATURE.updatedAt,
    });
    expect(result.init?.status).toBe(412);
    expect(result.data).toEqual({ success: false, error: CONFLICT_MESSAGE, conflict: true });
  });

  it.each([
    ["an unknown area", { intent: "setState", key: "nope", state: "on" }],
    ["an unknown state", { intent: "setState", key: "budget", state: "everyone" }],
    ["an unknown intent", { intent: "other", key: "budget" }],
  ])("refuses %s without calling the backend", async (_name, fields) => {
    globalThis.fetch = vi.fn() as typeof fetch;
    const result = await post(fields);
    expect(result.init?.status).toBe(400);
    expect(result.data).toMatchObject({ success: false });
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it("sets several areas to one state, each with the version the page read", async () => {
    globalThis.fetch = vi.fn(async () => json(200, FEATURE)) as typeof fetch;
    const result = await several(THREE_AREAS);
    expect(result.data).toEqual({
      intent: "setStates",
      success: true,
      state: "testers",
      changed: ["budget", "debt", "plus"],
      notChanged: [],
      error: undefined,
      conflict: false,
    });
    const body = { state: "testers" };
    expect(puts()).toEqual([
      { area: "budget", method: "PUT", body, ifMatch: etagFor(FEATURE.updatedAt) },
      { area: "debt", method: "PUT", body, ifMatch: null },
      { area: "plus", method: "PUT", body, ifMatch: null },
    ]);
  });

  it("skips an area changed elsewhere and still saves the rest", async () => {
    globalThis.fetch = vi.fn(async (url: unknown) =>
      String(url).includes("/debt/")
        ? json(412, { code: "precondition_failed", message: "changed" })
        : json(200, FEATURE),
    ) as typeof fetch;
    const result = await several(THREE_AREAS);
    // Not a 4xx, so the page reloads the states it did save.
    expect(result.init?.status).toBeUndefined();
    expect(result.data).toEqual({
      intent: "setStates",
      success: false,
      state: "testers",
      changed: ["budget", "plus"],
      notChanged: ["debt"],
      error: CONFLICT_MESSAGE,
      conflict: true,
    });
  });

  it("stops at any other failure and names every area not saved", async () => {
    globalThis.fetch = vi.fn(async (url: unknown) =>
      String(url).includes("/debt/") ? json(429, { statusCode: 429 }) : json(200, FEATURE),
    ) as typeof fetch;
    const result = await several(THREE_AREAS);
    expect(result.data).toMatchObject({
      success: false,
      changed: ["budget"],
      notChanged: ["debt", "plus"],
      conflict: false,
    });
    expect(puts().some(({ area }) => area === "plus")).toBe(false);
  });

  it.each([
    ["a state", { intent: "setState", key: "budget", state: "on" }],
    [
      "a recorded step",
      {
        intent: "addReview",
        key: "budget",
        step: "copy",
        checkedBy: "Marc",
        checkedOn: "2026-12-01",
      },
    ],
    ["a deleted record", { intent: "deleteReview", key: "budget", id: REVIEW.id }],
  ])("asks to sign in again for %s when the last sign-in is too old", async (_name, fields) => {
    globalThis.fetch = vi.fn(async () =>
      json(403, { code: "recent_login_required" }),
    ) as typeof fetch;
    const result = await post(fields);
    expect(result.init?.status).toBe(403);
    expect(result.data).toEqual({ success: false, error: RECENT_LOGIN });
  });

  it("asks to sign in again for several areas when the last sign-in is too old", async () => {
    globalThis.fetch = vi.fn(async () =>
      json(403, { code: "recent_login_required" }),
    ) as typeof fetch;
    const result = await several(THREE_AREAS);
    expect(result.data).toMatchObject({
      success: false,
      changed: [],
      notChanged: ["budget", "debt", "plus"],
      error: RECENT_LOGIN,
      conflict: false,
    });
    expect(puts()).toHaveLength(1);
  });

  it.each([
    ["no areas", [], "on"],
    ["an unknown area", [{ key: "nope", version: null }], "on"],
    ["an area twice", [THREE_AREAS[1], THREE_AREAS[1]], "on"],
    ["an unknown state", THREE_AREAS, "everyone"],
  ])(
    "refuses a change to several with %s without calling the backend",
    async (_n, areas, state) => {
      globalThis.fetch = vi.fn() as typeof fetch;
      const result = await several(areas, state);
      expect(result.init?.status).toBe(400);
      expect(globalThis.fetch).not.toHaveBeenCalled();
    },
  );

  it("refuses a change to several that is not JSON", async () => {
    globalThis.fetch = vi.fn() as typeof fetch;
    const result = await post({ intent: "setStates", state: "on", changes: "{" });
    expect(result.init?.status).toBe(400);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it("records a step, leaving out an empty link and note", async () => {
    globalThis.fetch = vi.fn(async () => json(201, REVIEW)) as typeof fetch;
    const result = await post({
      intent: "addReview",
      key: "budget",
      step: "copy",
      checkedBy: " Marc ",
      checkedOn: "2026-12-01",
      link: "",
      note: " ",
    });
    expect(result.data).toEqual({ intent: "addReview", success: true });
    const call = lastCall();
    expect(call.url.endsWith("/v1/features/admin/budget/reviews")).toBe(true);
    expect(call.init?.method).toBe("POST");
    expect(JSON.parse(String(call.init?.body))).toEqual({
      step: "copy",
      checkedBy: "Marc",
      checkedOn: "2026-12-01",
    });
  });

  it.each([
    ["no name", { checkedBy: "" }],
    ["a link that is not https", { link: "http://example.com" }],
    ["an unknown step", { step: "vibes" }],
  ])("refuses a step with %s without calling the backend", async (_name, override) => {
    globalThis.fetch = vi.fn() as typeof fetch;
    const result = await post({
      intent: "addReview",
      key: "budget",
      step: "copy",
      checkedBy: "Marc",
      checkedOn: "2026-12-01",
      ...override,
    });
    expect(result.data).toEqual({ success: false, error: REVIEW_INPUT_ERROR });
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it("refuses a date after today without calling the backend", async () => {
    globalThis.fetch = vi.fn() as typeof fetch;
    const result = await post({
      intent: "addReview",
      key: "budget",
      step: "copy",
      checkedBy: "Marc",
      // Far enough ahead to be after today on any clock.
      checkedOn: "2999-01-01",
    });
    expect(result.data).toEqual({ success: false, error: FUTURE_DATE_ERROR });
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it("deletes one record of that area", async () => {
    globalThis.fetch = vi.fn(async () => json(200, { success: true })) as typeof fetch;
    const result = await post({ intent: "deleteReview", key: "budget", id: REVIEW.id });
    expect(result.data).toEqual({ intent: "deleteReview", success: true });
    const call = lastCall();
    expect(call.url.endsWith(`/v1/features/admin/budget/reviews/${REVIEW.id}`)).toBe(true);
    expect(call.init?.method).toBe("DELETE");
  });
});
