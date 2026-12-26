// @vitest-environment node
import { RouterContextProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { BackendError } from "~/services/backend-error";

vi.mock("react-router", async () => await vi.importActual("react-router"));

vi.mock("~/utils/auth.server", () => ({
  getAuthSession: async () => ({ accessToken: "tok" }),
  requireAccessToken: ({ accessToken }: { accessToken?: string }) => accessToken,
}));
const backendFetchBytes = vi.fn<(path: string, options: object) => Promise<object>>();
vi.mock("~/services/backend-client.server", () => ({
  backendFetchBytes: (...a: Parameters<typeof backendFetchBytes>) => backendFetchBytes(...a),
}));

import { loader as businessReceipt } from "~/routes/app.business.receipts.$id";
import { loader as taxReceipt } from "~/routes/app.tax.receipts.$id";
import { securityMiddleware } from "~/security/middleware.server";

const run = (id: string, loader = taxReceipt) => {
  const request = new Request(`http://localhost/app/tax/receipts/${encodeURIComponent(id)}`);
  const context = new RouterContextProvider();
  return loader({ request, url: new URL(request.url), pattern: "/", params: { id }, context });
};

const bytes = (...b: Array<number>) => new Uint8Array(b).buffer;

describe("the receipt routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("serves a raster image inline with the hardening headers", async () => {
    backendFetchBytes.mockResolvedValue({
      body: bytes(1, 2, 3),
      contentType: "image/png",
      filename: "rent receipt.png",
    });
    const res = await run("r1");
    expect(backendFetchBytes).toHaveBeenCalledWith(
      "/tax-records/r1/receipt",
      expect.objectContaining({ accessToken: "tok" }),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("image/png");
    expect(res.headers.get("Content-Disposition")).toBe(
      "inline; filename*=UTF-8''rent%20receipt.png",
    );
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res.headers.get("Content-Security-Policy")).toBe("sandbox; default-src 'none'");
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
    expect(res.headers.get("Cross-Origin-Resource-Policy")).toBe("same-origin");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
  });

  it("keeps its sandbox policy through the root middleware", async () => {
    backendFetchBytes.mockResolvedValue({
      body: bytes(0x25),
      contentType: "application/pdf",
      filename: "inv.pdf",
    });
    const request = new Request("http://localhost/app/tax/receipts/r1");
    const res = await securityMiddleware(
      {
        request,
        url: new URL(request.url),
        pattern: "/app/tax/receipts/:id",
        params: { id: "r1" },
        context: new RouterContextProvider(),
      },
      () => run("r1"),
    );
    if (!(res instanceof Response)) {
      throw new Error("expected a response");
    }
    expect(res.headers.get("Content-Security-Policy")).toBe("sandbox; default-src 'none'");
    expect(res.headers.get("X-Frame-Options")).toBe("DENY");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(new Uint8Array([0x25]));
  });

  it("reads a business payment's receipt from its own route", async () => {
    backendFetchBytes.mockResolvedValue({ body: bytes(1), contentType: "image/png" });
    await run("a/b", businessReceipt);
    expect(backendFetchBytes.mock.lastCall?.[0]).toBe("/business/payments/a%2Fb/receipt");
  });

  it("serves a PDF as an attachment", async () => {
    backendFetchBytes.mockResolvedValue({
      body: bytes(0x25),
      contentType: "application/pdf",
      filename: "inv.pdf",
    });
    const res = await run("r1");
    expect(res.headers.get("Content-Disposition")).toBe("attachment; filename*=UTF-8''inv.pdf");
  });

  it("falls back to an octet-stream attachment with an escaped name for unknown types", async () => {
    backendFetchBytes.mockResolvedValue({
      body: bytes(1),
      contentType: "text/html",
      filename: "../x'\"\r\n.html",
    });
    const res = await run("r1");
    expect(res.headers.get("Content-Type")).toBe("application/octet-stream");
    const disposition = res.headers.get("Content-Disposition") ?? "";
    expect(disposition.startsWith("attachment; filename*=UTF-8''")).toBe(true);
    expect(disposition).not.toMatch(/[\r\n"]/);
    expect(disposition.slice("attachment; filename*=UTF-8''".length)).not.toContain("'");
  });

  it("returns 404 when the backend says not found", async () => {
    backendFetchBytes.mockRejectedValue(new BackendError("not-found", "/x", 404));
    const res = await run("r1");
    expect(res.status).toBe(404);
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("rethrows other failures", async () => {
    backendFetchBytes.mockRejectedValue(new BackendError("server", "/x", 500));
    await expect(run("r1")).rejects.toBeInstanceOf(BackendError);
  });
});
