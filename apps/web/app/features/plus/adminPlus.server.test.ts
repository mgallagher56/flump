// @vitest-environment node
import { randomBytes } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("react-router", async () => await vi.importActual("react-router"));

type FetchOptions = {
  accessToken?: string;
  method?: string;
  body?: unknown;
  idempotencyKey?: unknown;
};
const backendFetch = vi.fn<(endpoint: string, opts?: FetchOptions) => Promise<object>>();
vi.mock("~/services/backend-client.server", () => ({
  backendFetch: (...a: Parameters<typeof backendFetch>) => backendFetch(...a),
}));

import { BackendError } from "~/services/backend-error";
import { recentLoginRequired } from "~/testUtils/recentLoginRequired";
import { ADMIN_PLUS_INTENT } from "./adminPlus";
import { adminPlusAction, readAdminPlusEnabled } from "./adminPlus.server";

function settled(res: unknown) {
  if (typeof res !== "object" || res === null || !("init" in res) || !("data" in res)) {
    throw new Error("expected a data() answer");
  }
  const init = res.init;
  const status =
    typeof init === "object" && init !== null && "status" in init && typeof init.status === "number"
      ? init.status
      : undefined;
  return { status, data: res.data };
}

const formWith = (fields: Record<string, string>) => {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) {
    form.set(k, v);
  }
  return form;
};

describe("adminPlusAction", () => {
  const accessToken = `tok_${randomBytes(6).toString("hex")}`;

  beforeEach(() => vi.clearAllMocks());

  it.each([
    [
      "true",
      true,
      { enabled: true, entitlements: { plus: true, until: null, source: "manual", shared: false } },
    ],
    [
      "false",
      false,
      { enabled: false, entitlements: { plus: false, until: null, source: null, shared: false } },
    ],
  ] as const)(
    "posts enabled=%s to POST /beta/admin/plus with the caller access token",
    async (rawEnabled, expectedBool, adminPlus) => {
      backendFetch.mockResolvedValueOnce(adminPlus);
      const res = settled(
        await adminPlusAction(
          accessToken,
          formWith({ intent: ADMIN_PLUS_INTENT, enabled: rawEnabled }),
        ),
      );
      expect(res.status).toBeUndefined();
      expect(res.data).toEqual({
        intent: ADMIN_PLUS_INTENT,
        ok: true,
        adminPlus,
      });
      expect(backendFetch).toHaveBeenCalledTimes(1);
      expect(backendFetch.mock.calls[0]?.[0]).toBe("/beta/admin/plus");
      expect(backendFetch.mock.calls[0]?.[1]).toMatchObject({
        accessToken,
        method: "POST",
        body: { enabled: expectedBool },
        idempotencyKey: false,
      });
    },
  );

  it.each([{}, { enabled: "yes" }, { enabled: "" }])(
    "refuses invalid enabled payload %j without calling the backend",
    async (fields) => {
      const res = settled(await adminPlusAction(accessToken, formWith(fields)));
      expect(res.status).toBe(400);
      expect(res.data).toEqual({ intent: ADMIN_PLUS_INTENT, ok: false });
      expect(backendFetch).not.toHaveBeenCalled();
    },
  );

  it.each([404, 500])(
    "returns ok: false with the backend status (%i) and never leaks a server message",
    async (status) => {
      const error = new BackendError(
        status === 404 ? "not-found" : "server",
        "/beta/admin/plus",
        status,
      );
      error.message = "sensitive detail";
      backendFetch.mockRejectedValueOnce(error);
      const res = settled(
        await adminPlusAction(
          accessToken,
          formWith({ intent: ADMIN_PLUS_INTENT, enabled: "true" }),
        ),
      );
      expect(res.status).toBe(status);
      expect(res.data).toEqual({ intent: ADMIN_PLUS_INTENT, ok: false });
      expect(JSON.stringify(res.data)).not.toContain("sensitive detail");
    },
  );

  it("asks to sign in again when the last sign-in is too old", async () => {
    backendFetch.mockRejectedValueOnce(recentLoginRequired());
    expect(settled(await adminPlusAction(accessToken, formWith({ enabled: "true" })))).toEqual({
      status: 403,
      data: { intent: ADMIN_PLUS_INTENT, ok: false, signInAgain: true },
    });
  });

  it("rethrows terms_not_accepted through throwRouteError", async () => {
    const error = new BackendError("forbidden", "/beta/admin/plus", 403);
    error.code = "terms_not_accepted";
    backendFetch.mockRejectedValueOnce(error);
    await expect(
      adminPlusAction(accessToken, formWith({ intent: ADMIN_PLUS_INTENT, enabled: "true" })),
    ).rejects.toThrow();
  });
});

describe("readAdminPlusEnabled", () => {
  const accessToken = `tok_${randomBytes(6).toString("hex")}`;

  beforeEach(() => vi.clearAllMocks());

  it.each([true, false])(
    "gives enabled=%s from GET /beta/admin/plus, whatever the entitlement source",
    async (enabled) => {
      backendFetch.mockResolvedValueOnce({
        enabled,
        entitlements: { plus: true, until: null, source: "stripe", shared: false },
      });
      expect(await readAdminPlusEnabled(accessToken)).toBe(enabled);
      expect(backendFetch.mock.calls[0]?.[0]).toBe("/beta/admin/plus");
      expect(backendFetch.mock.calls[0]?.[1]).toMatchObject({ accessToken });
      expect(backendFetch.mock.calls[0]?.[1]?.method).toBeUndefined();
    },
  );

  it("gives null when the read fails", async () => {
    backendFetch.mockRejectedValueOnce(new BackendError("not-found", "/beta/admin/plus", 404));
    expect(await readAdminPlusEnabled(accessToken)).toBeNull();
  });
});
