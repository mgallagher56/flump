// @vitest-environment node
import { RouterContextProvider } from "react-router";
import type { ActionFunctionArgs } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { BackendError } from "~/services/backend-error";

// Actions need the real `data` and `redirectDocument`; the global setup stubs parts of react-router.
vi.mock("react-router", async () => await vi.importActual("react-router"));

const getAuthSession =
  vi.fn<
    (
      args: ActionFunctionArgs,
      options?: { ensureSignedIn: boolean },
    ) => Promise<{ accessToken: string; user: { id: string } }>
  >();
vi.mock("~/utils/auth.server", () => ({
  getAuthSession: (...a: Parameters<typeof getAuthSession>) => getAuthSession(...a),
  requireAccessToken: ({ accessToken }: { accessToken?: string }) => accessToken,
}));
/** The options the settings route passes to the backend client. */
type FetchOptions = { accessToken?: string; method?: string; body?: unknown; timeoutMs?: number };
// Every backend answer in these tests is an object.
const backendFetch = vi.fn<(endpoint: string, opts?: FetchOptions) => Promise<object>>();
vi.mock("~/services/backend-client.server", () => ({
  backendFetch: (...a: Parameters<typeof backendFetch>) => backendFetch(...a),
}));

import { apiConfig } from "~/config.server";
import { action, shouldRevalidate } from "~/routes/app.settings";
import { runWithRequestId } from "~/security/request-id.server";
import {
  CLIENT_IP_HEADER,
  CLIENT_IP_KEY_ENV,
  CLIENT_IP_SIG_HEADER,
} from "~/services/client-ip.server";
import { DELETE_TIMEOUT_MS, exportAccountData } from "./account.server";

/** Route arguments for a request; the action and the export read only `request`. */
const argsFor = (request: Request): ActionFunctionArgs => ({
  request,
  url: new URL(request.url),
  pattern: "/",
  params: {},
  context: new RouterContextProvider(),
});

const deleteRequest = (fields: Record<string, string>, url = "http://localhost/app/settings") =>
  action(argsFor(new Request(url, { method: "POST", body: new URLSearchParams(fields) })));

/** The action's answer when it is data; throws when it is a Response (a redirect). */
const dataAnswer = <T>(answer: T | Response): T => {
  if (answer instanceof Response) {
    throw new Error("expected the action to answer with data, not a Response");
  }
  return answer;
};

/** The action's answer when it is a Response; throws when it is data. */
const responseAnswer = (answer: unknown): Response => {
  if (answer instanceof Response) {
    return answer;
  }
  throw new Error("expected the action to answer with a Response");
};

const confirmFields = { intent: "delete-account", confirmation: "DELETE" };

describe("settings route action: delete account", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getAuthSession.mockResolvedValue({ accessToken: "tok", user: { id: "u1" } });
  });

  it("calls the backend with the contract body", async () => {
    backendFetch.mockResolvedValue({ status: "identity_pending" });
    await deleteRequest(confirmFields);
    expect(backendFetch).toHaveBeenCalledWith(
      "/user-profile",
      expect.objectContaining({
        accessToken: "tok",
        method: "DELETE",
        body: { confirmation: "DELETE" },
        timeoutMs: DELETE_TIMEOUT_MS,
      }),
    );
  });

  it("on deleted, clears the session cookies and reloads the signed-out page", async () => {
    backendFetch.mockResolvedValue({ status: "deleted" });
    const res = responseAnswer(
      await deleteRequest(confirmFields, "https://app.example/app/settings"),
    );
    expect(res).toBeInstanceOf(Response);
    expect(res.status).toBe(302);
    expect(res.headers.get("Location")).toBe("/account-deleted");
    expect(res.headers.get("X-Remix-Reload-Document")).toBe("true");
    const cookies = res.headers.getSetCookie();
    const sessionClear = cookies.find(
      (c) => !c.startsWith("flump_has_session") && /session=;/.test(c),
    );
    expect(sessionClear).toContain("Max-Age=0");
    expect(cookies).toContain("flump_has_session=; Path=/; SameSite=Lax; Max-Age=0; Secure");
  });

  it("returns identity_pending so the dialog can offer a retry", async () => {
    backendFetch.mockResolvedValue({ status: "identity_pending" });
    const res = dataAnswer(await deleteRequest(confirmFields));
    expect(res.data).toEqual({ outcome: "identity_pending" });
    expect(res.init?.status).toBe(200);
  });

  it("maps a 429 to rate_limited", async () => {
    backendFetch.mockRejectedValue(new BackendError("client", "/user-profile", 429));
    const res = dataAnswer(await deleteRequest(confirmFields));
    expect(res.data).toEqual({ outcome: "rate_limited" });
    expect(res.init?.status).toBe(429);
  });

  it("maps the recent-login 403 to recent_login_required", async () => {
    backendFetch.mockRejectedValue(new BackendError("forbidden", "/user-profile", 403));
    const res = dataAnswer(await deleteRequest(confirmFields));
    expect(res.data).toEqual({ outcome: "recent_login_required" });
    expect(res.init?.status).toBe(403);
  });

  it("says when others use their business, so nothing was deleted", async () => {
    const refusal = new BackendError("client", "/user-profile", 409);
    refusal.code = "business_has_people";
    backendFetch.mockRejectedValue(refusal);
    const res = dataAnswer(await deleteRequest(confirmFields));
    expect(res.data).toEqual({ outcome: "business_has_people" });
    expect(res.init?.status).toBe(409);
  });

  it("shows the generic failure when deletion is unavailable (503)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    backendFetch.mockRejectedValue(new BackendError("server", "/user-profile", 503));
    const res = dataAnswer(await deleteRequest(confirmFields));
    expect(res.data).toEqual({ outcome: "failed" });
  });

  it("maps any other backend failure to a generic failure", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    backendFetch.mockRejectedValue(new BackendError("server", "/user-profile", 500));
    const res = dataAnswer(await deleteRequest(confirmFields));
    expect(res.data).toEqual({ outcome: "failed" });
    expect(res.init?.status).toBe(502);
  });

  it("treats an unexpected response as a failure, never as deleted", async () => {
    backendFetch.mockResolvedValue({ status: "something-else" });
    const res = dataAnswer(await deleteRequest(confirmFields));
    expect(res.data).toEqual({ outcome: "failed" });
  });

  it("refuses without the confirmation phrase and never calls the backend", async () => {
    const res = dataAnswer(
      await deleteRequest({ intent: "delete-account", confirmation: "delete" }),
    );
    expect(res.data).toEqual({ outcome: "failed" });
    expect(backendFetch).not.toHaveBeenCalled();
  });

  it("rejects an unknown intent", async () => {
    const res = dataAnswer(await deleteRequest({ intent: "something" }));
    expect(res.init?.status).toBe(400);
    expect(backendFetch).not.toHaveBeenCalled();
  });

  it("does not reload the profile after a delete attempt", () => {
    const formData = new FormData();
    formData.set("intent", "delete-account");
    expect(shouldRevalidate({ formData, defaultShouldRevalidate: true } as never)).toBe(false);
    expect(shouldRevalidate({ defaultShouldRevalidate: true } as never)).toBe(true);
  });
});

const exportRequest = (headers: Record<string, string> = { "X-Flump-Request": "1" }, search = "") =>
  argsFor(new Request(`http://localhost/account/export${search}`, { headers }));

describe("export route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getAuthSession.mockResolvedValue({ accessToken: "tok", user: { id: "u1" } });
  });

  it("signs the request context's client address on the export fetch (BE-07, M9)", async () => {
    const saved = process.env[CLIENT_IP_KEY_ENV];
    // A made-up test key, not a real secret.
    process.env[CLIENT_IP_KEY_ENV] = "k".repeat(40);
    try {
      const fetchImpl = vi
        .fn<typeof fetch>()
        .mockResolvedValue(new Response("{}", { status: 200 }));
      await runWithRequestId(
        "req-12345678",
        () => exportAccountData(exportRequest(), { fetchImpl }),
        {
          clientIp: "203.0.113.7",
        },
      );
      // Header names here are lower case, so the lower-cased entries of `Headers` read the same.
      const headers = Object.fromEntries(new Headers(fetchImpl.mock.calls[0]?.[1]?.headers));
      expect(headers[CLIENT_IP_HEADER]).toBe("203.0.113.7");
      expect(headers[CLIENT_IP_SIG_HEADER]).toMatch(/^v1=\d+\.[0-9a-f]{64}$/);
      expect(headers["x-request-id"]).toBe("req-12345678");
    } finally {
      if (saved === undefined) {
        delete process.env[CLIENT_IP_KEY_ENV];
      } else {
        process.env[CLIENT_IP_KEY_ENV] = saved;
      }
    }
  });

  it("streams the backend body through with download and no-store headers", async () => {
    let pull = 0;
    const upstreamBody = new ReadableStream<Uint8Array>({
      pull(controller) {
        pull += 1;
        if (pull === 1) {
          controller.enqueue(new TextEncoder().encode('{"profile":'));
        } else if (pull === 2) {
          controller.enqueue(new TextEncoder().encode("{}}"));
        } else {
          controller.close();
        }
      },
    });
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(upstreamBody, {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Content-Disposition": 'attachment; filename="flump-export-2026-11-14.json"',
        },
      }),
    );

    const res = await exportAccountData(exportRequest(), { fetchImpl });

    expect(fetchImpl).toHaveBeenCalledWith(
      `${apiConfig.apiBaseUrl}/user-profile/export`,
      expect.objectContaining({ method: "GET", headers: { Authorization: "Bearer tok" } }),
    );
    expect(res.status).toBe(200);
    // The same stream object is handed on, not a buffered copy.
    expect(res.body).toBe(upstreamBody);
    expect(pull).toBeLessThanOrEqual(1);
    expect(res.headers.get("Content-Disposition")).toBe(
      'attachment; filename="flump-export-2026-11-14.json"',
    );
    expect(res.headers.get("Content-Type")).toBe("application/json; charset=utf-8");
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(await res.text()).toBe('{"profile":{}}');
  });

  it("falls back to a dated filename when the backend name is unexpected", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      new Response("{}", {
        status: 200,
        headers: { "Content-Disposition": 'attachment; filename="../evil.sh"' },
      }),
    );
    const res = await exportAccountData(exportRequest(), {
      fetchImpl,
      now: () => new Date("2026-11-14T10:00:00Z"),
    });
    expect(res.headers.get("Content-Disposition")).toBe(
      'attachment; filename="flump-export-2026-11-14.json"',
    );
  });

  it.each([
    ["the backend's name", "flump-export-2026-11-13.csv", "flump-export-2026-11-13.csv"],
    ["a dated name for a JSON one", "flump-export-2026-11-13.json", "flump-export-2026-11-14.csv"],
  ])("?format=csv streams the spreadsheet under %s", async (_name, upstream, expected) => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      new Response("section,notes", {
        status: 200,
        headers: { "Content-Disposition": `attachment; filename="${upstream}"` },
      }),
    );
    const res = await exportAccountData(exportRequest(undefined, "?format=csv"), {
      fetchImpl,
      now: () => new Date("2026-11-14T10:00:00Z"),
    });
    expect(fetchImpl.mock.calls[0]?.[0]).toBe(`${apiConfig.apiBaseUrl}/user-profile/export/csv`);
    expect(res.headers.get("Content-Type")).toBe("text/csv; charset=utf-8");
    expect(res.headers.get("Content-Disposition")).toBe(`attachment; filename="${expected}"`);
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await res.text()).toBe("section,notes");
  });

  it("any other format is the JSON file, never part of the backend path", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(new Response("{}", { status: 200 }));
    await exportAccountData(exportRequest(undefined, "?format=../admin"), { fetchImpl });
    expect(fetchImpl.mock.calls[0]?.[0]).toBe(`${apiConfig.apiBaseUrl}/user-profile/export`);
  });

  it("refuses requests without the same-origin header", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    const res = await exportAccountData(exportRequest({}), { fetchImpl });
    expect(res.status).toBe(403);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("refuses cross-site requests", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    const res = await exportAccountData(
      exportRequest({ "X-Flump-Request": "1", "Sec-Fetch-Site": "cross-site" }),
      { fetchImpl },
    );
    expect(res.status).toBe(403);
  });

  it("returns 401 when signed out", async () => {
    getAuthSession.mockResolvedValue({ accessToken: null, user: null });
    const fetchImpl = vi.fn<typeof fetch>();
    const res = await exportAccountData(exportRequest(), { fetchImpl });
    expect(res.status).toBe(401);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("passes a rate limit on and hides other backend failures", async () => {
    const limited = await exportAccountData(exportRequest(), {
      fetchImpl: vi.fn<typeof fetch>().mockResolvedValue(new Response("{}", { status: 429 })),
    });
    expect(limited.status).toBe(429);
    expect(await limited.json()).toEqual({ error: "rate_limited" });

    const broken = await exportAccountData(exportRequest(), {
      fetchImpl: vi
        .fn<typeof fetch>()
        .mockResolvedValue(new Response("secret stack", { status: 500 })),
    });
    expect(broken.status).toBe(502);
    expect(await broken.text()).not.toContain("secret");
    expect(broken.headers.get("Cache-Control")).toBe("private, no-store");

    const down = await exportAccountData(exportRequest(), {
      fetchImpl: vi.fn<typeof fetch>().mockRejectedValue(new TypeError("fetch failed")),
    });
    expect(down.status).toBe(503);
  });
});
