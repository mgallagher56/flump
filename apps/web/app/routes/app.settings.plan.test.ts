// @vitest-environment node
import type { AdminPlusResponse, EntitlementsResponse } from "@flump/api-contract";
import { RouterContextProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const backendFetch = vi.fn<(endpoint: string) => Promise<object>>();
vi.mock("~/services/backend-client.server", () => ({
  backendFetch: (...a: Parameters<typeof backendFetch>) => backendFetch(...a),
  backendFetchAll: async () => [],
}));
vi.mock("~/utils/auth.server", () => ({
  getAuthSession: async () => ({ user: { id: "u1", email: "a@b.test" }, accessToken: "tok" }),
}));

import { BackendError } from "~/services/backend-error";
import { forgetRootFeatures } from "~/services/root-features.server";
import { action, loader } from "./app.settings";

const STRIPE_PLUS: EntitlementsResponse = {
  plus: true,
  until: "2027-01-16T12:00:00.000Z",
  source: "stripe",
  shared: false,
};

/**
 * The backend for the settings loader, with the rollout flags and the entitlement given. With
 * `adminPlus`, the caller is an admin and GET /beta/admin/plus answers it.
 */
function backend(
  features: Array<string> | Error,
  entitlements: EntitlementsResponse | Error,
  adminPlus?: AdminPlusResponse | Error,
) {
  backendFetch.mockImplementation(async (endpoint: string) => {
    if (endpoint === "/beta/admin" && adminPlus !== undefined) {
      return { admin: true };
    }
    if (endpoint === "/beta/admin/plus" && adminPlus !== undefined) {
      if (adminPlus instanceof Error) {
        throw adminPlus;
      }
      return adminPlus;
    }
    if (endpoint === "/user-profile") {
      return { id: "u1", email: null };
    }
    if (endpoint === "/features") {
      if (features instanceof Error) {
        throw features;
      }
      return { features };
    }
    if (endpoint === "/me/entitlements") {
      if (entitlements instanceof Error) {
        throw entitlements;
      }
      return entitlements;
    }
    throw new BackendError("not-found", endpoint, 404);
  });
}

const runLoader = async (search = "?tab=security") => {
  const request = new Request(`https://app.example/app/settings${search}`);
  const result = await loader({
    request,
    url: new URL(request.url),
    pattern: "/",
    params: {},
    context: new RouterContextProvider(),
  });
  return result.data;
};

const entitlementReads = () =>
  backendFetch.mock.calls.filter(([endpoint]) => endpoint === "/me/entitlements").length;

describe("settings loader: the plan (Flump Plus)", () => {
  beforeEach(() => {
    backendFetch.mockReset();
    forgetRootFeatures();
  });

  it("reads the entitlement while the plus area is on", async () => {
    backend(["plus"], STRIPE_PLUS);
    expect((await runLoader()).plan).toEqual(STRIPE_PLUS);
    expect(entitlementReads()).toBe(1);
  });

  it("reads nothing and gives no plan while the plus area is off", async () => {
    backend(["budget"], STRIPE_PLUS);
    expect((await runLoader()).plan).toBeUndefined();
    expect(entitlementReads()).toBe(0);
  });

  it("reads and gives no plan when the phone app opened the page", async () => {
    backend(["plus"], STRIPE_PLUS, { enabled: true, entitlements: STRIPE_PLUS });
    const loaded = await runLoader("?tab=security&app=1");
    expect([loaded.plan, loaded.plusSharing, loaded.adminPlus]).toEqual([
      undefined,
      undefined,
      null,
    ]);
    expect(entitlementReads()).toBe(0);
    expect(loaded.initialTab).toBe("security");
  });

  it("gives null (plan not loaded) when the entitlement read fails, and the page still loads", async () => {
    backend(["plus"], new BackendError("server", "/me/entitlements", 500));
    const loaded = await runLoader();
    expect(loaded.plan).toBeNull();
    expect(loaded.userProfile).toEqual({ id: "u1", email: null });
  });
});

const adminPlusReads = () =>
  backendFetch.mock.calls.filter(([endpoint]) => endpoint === "/beta/admin/plus").length;

describe("settings loader: the admin Plus switch state", () => {
  beforeEach(() => {
    backendFetch.mockReset();
    forgetRootFeatures();
  });

  it("reads enabled from GET /beta/admin/plus for an admin while the plus area is on, apart from the plan source", async () => {
    backend(["plus"], STRIPE_PLUS, { enabled: true, entitlements: STRIPE_PLUS });
    const loaded = await runLoader();
    expect(loaded.isBetaAdmin).toBe(true);
    expect(loaded.adminPlus).toBe(true);
    expect(adminPlusReads()).toBe(1);
  });

  it("does not read the switch for a non-admin", async () => {
    backend(["plus"], STRIPE_PLUS);
    const loaded = await runLoader();
    expect(loaded.isBetaAdmin).toBe(false);
    expect(loaded.adminPlus).toBeNull();
    expect(adminPlusReads()).toBe(0);
  });

  it("does not read the switch for an admin while the plus area is off", async () => {
    backend(["budget"], STRIPE_PLUS, { enabled: true, entitlements: STRIPE_PLUS });
    const loaded = await runLoader();
    expect(loaded.isBetaAdmin).toBe(true);
    expect(loaded.adminPlus).toBeNull();
    expect(adminPlusReads()).toBe(0);
  });

  it("gives null (no switch) when the read fails, and the page still loads", async () => {
    backend(["plus"], STRIPE_PLUS, new BackendError("server", "/beta/admin/plus", 500));
    const loaded = await runLoader();
    expect(loaded.adminPlus).toBeNull();
    expect(loaded.plan).toEqual(STRIPE_PLUS);
  });
});

describe("settings action: admin manual Plus switch", () => {
  beforeEach(() => {
    backendFetch.mockReset();
  });

  it("forwards intent=admin-plus to POST /beta/admin/plus", async () => {
    const expected = {
      enabled: true,
      entitlements: { plus: true, until: null, source: "manual", shared: false },
    };
    backendFetch.mockResolvedValueOnce(expected);
    const body = new URLSearchParams({ intent: "admin-plus", enabled: "true" });
    const request = new Request("https://app.example/app/settings", { method: "POST", body });
    const result = await action({
      request,
      url: new URL(request.url),
      pattern: "/app/settings",
      params: {},
      context: new RouterContextProvider(),
    });
    if (result instanceof Response) {
      throw new Error("expected data() response");
    }
    expect(result.data).toEqual({
      intent: "admin-plus",
      ok: true,
      adminPlus: expected,
    });
    expect(backendFetch).toHaveBeenCalledWith(
      "/beta/admin/plus",
      expect.objectContaining({
        accessToken: "tok",
        method: "POST",
        body: { enabled: true },
      }),
    );
  });

  it("returns ok: false when POST /beta/admin/plus fails", async () => {
    backendFetch.mockRejectedValueOnce(new BackendError("not-found", "/beta/admin/plus", 404));
    const body = new URLSearchParams({ intent: "admin-plus", enabled: "false" });
    const request = new Request("https://app.example/app/settings", { method: "POST", body });
    const result = await action({
      request,
      url: new URL(request.url),
      pattern: "/app/settings",
      params: {},
      context: new RouterContextProvider(),
    });
    if (result instanceof Response) {
      throw new Error("expected data() response");
    }
    expect(result.init?.status).toBe(404);
    expect(result.data).toEqual({ intent: "admin-plus", ok: false });
  });
});

describe("settings action: legal change emails", () => {
  beforeEach(() => {
    backendFetch.mockReset();
  });

  it("forwards intent=legal-notices to POST /beta/admin/legal-notices", async () => {
    const expected = {
      document: "privacy",
      version: "0.8",
      effectiveFrom: "2026-12-11",
      summary: null,
      mailConfigured: false,
      dryRun: true,
      pending: 2,
      sent: 0,
      skipped: 0,
      failed: 0,
      remaining: 2,
    };
    backendFetch.mockResolvedValueOnce(expected);
    const body = new URLSearchParams({
      intent: "legal-notices",
      document: "privacy",
      dryRun: "true",
    });
    const request = new Request("https://app.example/app/settings", { method: "POST", body });
    const result = await action({
      request,
      url: new URL(request.url),
      pattern: "/app/settings",
      params: {},
      context: new RouterContextProvider(),
    });
    if (result instanceof Response) {
      throw new Error("expected data() response");
    }
    expect(result.data).toEqual({ intent: "legal-notices", ok: true, result: expected });
    expect(backendFetch).toHaveBeenCalledWith(
      "/beta/admin/legal-notices",
      expect.objectContaining({
        accessToken: "tok",
        method: "POST",
        body: { document: "privacy", dryRun: true },
      }),
    );
  });
});

describe("app.settings view-only access", () => {
  beforeEach(() => {
    backendFetch.mockReset();
    forgetRootFeatures();
  });

  it("reads who can look whatever the flags say, and is null when that fails", async () => {
    backend([], STRIPE_PLUS);
    const list = { items: [], taxYears: ["2026/27"] };
    const others = backendFetch.getMockImplementation();
    backendFetch.mockImplementation(async (endpoint) =>
      endpoint === "/view-access" ? list : (others?.(endpoint) ?? {}),
    );
    expect((await runLoader("?tab=data")).viewAccess).toEqual(list);
    const answerWith = (status: number) =>
      backendFetch.mockImplementation(async (endpoint) => {
        if (endpoint === "/view-access") {
          throw new BackendError("server", "/view-access", status);
        }
        return others?.(endpoint) ?? {};
      });
    answerWith(500);
    expect((await runLoader("?tab=data")).viewAccess).toBeNull();
    // An older backend has no such route, so nobody was given access.
    answerWith(404);
    expect((await runLoader("?tab=data")).viewAccess).toEqual({ items: [], taxYears: [] });
  });

  it("stops an access with one call", async () => {
    backendFetch.mockResolvedValueOnce({ success: true });
    const request = new Request("https://app.example/app/settings", {
      method: "POST",
      body: new URLSearchParams({ intent: "view-access-stop", id: "a1" }),
    });
    const answer = await action({
      request,
      url: new URL(request.url),
      pattern: "/",
      params: {},
      context: new RouterContextProvider(),
    });
    expect(answer instanceof Response ? null : answer.data).toEqual({
      ok: true,
      done: "stopped",
      id: "a1",
    });
    expect(backendFetch.mock.calls.map(([endpoint]) => endpoint)).toEqual(["/view-access/a1/stop"]);
  });
});
