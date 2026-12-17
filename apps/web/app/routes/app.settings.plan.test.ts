// @vitest-environment node
import type { EntitlementsResponse } from "@flump/api-contract";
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
};

/** The backend for the settings loader, with the rollout flags and the entitlement given. */
function backend(features: Array<string> | Error, entitlements: EntitlementsResponse | Error) {
  backendFetch.mockImplementation(async (endpoint: string) => {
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

const runLoader = async () => {
  const request = new Request("https://app.example/app/settings?tab=security");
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

  it("gives null (plan not loaded) when the entitlement read fails, and the page still loads", async () => {
    backend(["plus"], new BackendError("server", "/me/entitlements", 500));
    const loaded = await runLoader();
    expect(loaded.plan).toBeNull();
    expect(loaded.userProfile).toEqual({ id: "u1", email: null });
  });
});

describe("settings action: admin manual Plus switch", () => {
  beforeEach(() => {
    backendFetch.mockReset();
  });

  it("forwards intent=admin-plus to POST /beta/admin/plus", async () => {
    const expected = { plus: true, until: null, source: "manual" };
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
      entitlements: expected,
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
