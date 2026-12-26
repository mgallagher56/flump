// @vitest-environment node
import { randomBytes } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("react-router", async () => await vi.importActual("react-router"));

type FetchOptions = {
  accessToken?: string;
  method?: string;
  body?: unknown;
  idempotencyKey?: unknown;
  timeoutMs?: number;
};
const backendFetch = vi.fn<(endpoint: string, opts?: FetchOptions) => Promise<object>>();
vi.mock("~/services/backend-client.server", () => ({
  backendFetch: (...a: Parameters<typeof backendFetch>) => backendFetch(...a),
}));

import { BackendError } from "~/services/backend-error";
import { recentLoginRequired } from "~/testUtils/recentLoginRequired";
import { LEGAL_NOTICES_INTENT } from "./legalNotices";
import { legalNoticesAction } from "./legalNotices.server";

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

const result = {
  document: "terms",
  version: "0.2",
  effectiveFrom: "2026-12-25",
  summary: "The AI connection can propose changes.",
  mailConfigured: true,
  dryRun: true,
  pending: 3,
  sent: 0,
  skipped: 0,
  failed: 0,
  remaining: 3,
};

describe("legalNoticesAction", () => {
  const accessToken = `tok_${randomBytes(6).toString("hex")}`;

  beforeEach(() => vi.clearAllMocks());

  it.each([
    ["true", true],
    ["false", false],
  ] as const)("posts dryRun=%s for the document with the caller's token", async (raw, dryRun) => {
    backendFetch.mockResolvedValueOnce({ ...result, dryRun });
    const res = settled(
      await legalNoticesAction(
        accessToken,
        formWith({ intent: LEGAL_NOTICES_INTENT, document: "terms", dryRun: raw }),
      ),
    );
    expect(res.status).toBeUndefined();
    expect(res.data).toEqual({
      intent: LEGAL_NOTICES_INTENT,
      ok: true,
      result: { ...result, dryRun },
    });
    expect(backendFetch).toHaveBeenCalledTimes(1);
    expect(backendFetch.mock.calls[0]?.[0]).toBe("/beta/admin/legal-notices");
    expect(backendFetch.mock.calls[0]?.[1]).toMatchObject({
      accessToken,
      method: "POST",
      body: { document: "terms", dryRun },
      idempotencyKey: false,
      timeoutMs: 30_000,
    });
  });

  it.each([
    {},
    { document: "cookies", dryRun: "true" },
    { document: "terms", dryRun: "yes" },
    { document: "privacy" },
  ])("refuses %j without calling the backend", async (fields) => {
    const res = settled(await legalNoticesAction(accessToken, formWith(fields)));
    expect(res.status).toBe(400);
    expect(res.data).toEqual({
      intent: LEGAL_NOTICES_INTENT,
      ok: false,
      error: "failed",
      document: null,
    });
    expect(backendFetch).not.toHaveBeenCalled();
  });

  it.each([
    [503, "mail_not_configured"],
    [409, "not_ready"],
    [404, "failed"],
    [500, "failed"],
    [502, "failed"],
  ] as const)("maps a backend %i to %s, never a server message", async (status, kind) => {
    const error = new BackendError("server", "/beta/admin/legal-notices", status);
    error.message = "sensitive detail";
    backendFetch.mockRejectedValueOnce(error);
    const res = settled(
      await legalNoticesAction(
        accessToken,
        formWith({ intent: LEGAL_NOTICES_INTENT, document: "privacy", dryRun: "false" }),
      ),
    );
    expect(res.status).toBe(status);
    expect(res.data).toEqual({
      intent: LEGAL_NOTICES_INTENT,
      ok: false,
      error: kind,
      document: "privacy",
    });
    expect(JSON.stringify(res.data)).not.toContain("sensitive detail");
  });

  it("maps the backend's mail_rejected (502) to mail_rejected, never a server message", async () => {
    const error = new BackendError("server", "/beta/admin/legal-notices", 502);
    error.code = "mail_rejected";
    error.message = "sensitive detail";
    backendFetch.mockRejectedValueOnce(error);
    const res = settled(
      await legalNoticesAction(accessToken, formWith({ document: "terms", dryRun: "false" })),
    );
    expect(res.status).toBe(502);
    expect(res.data).toEqual({
      intent: LEGAL_NOTICES_INTENT,
      ok: false,
      error: "mail_rejected",
      document: "terms",
    });
    expect(JSON.stringify(res.data)).not.toContain("sensitive detail");
  });

  it("says when the last sign-in is too old", async () => {
    backendFetch.mockRejectedValueOnce(recentLoginRequired());
    const res = settled(
      await legalNoticesAction(accessToken, formWith({ document: "terms", dryRun: "false" })),
    );
    expect(res).toEqual({
      status: 403,
      data: {
        intent: LEGAL_NOTICES_INTENT,
        ok: false,
        error: "recent_login_required",
        document: "terms",
      },
    });
  });

  it("rethrows terms_not_accepted through throwRouteError", async () => {
    const error = new BackendError("forbidden", "/beta/admin/legal-notices", 403);
    error.code = "terms_not_accepted";
    backendFetch.mockRejectedValueOnce(error);
    await expect(
      legalNoticesAction(accessToken, formWith({ document: "terms", dryRun: "true" })),
    ).rejects.toThrow();
  });
});
