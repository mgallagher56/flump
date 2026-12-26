import express from "express";
import request from "supertest";
import { describe, expect, it, vi } from "vite-plus/test";
import { z } from "zod";
import { FLUMP_ROUTES } from "../product/api-routes";
import {
  applySecurity,
  DEFAULT_JSON_LIMIT,
  parseTrustProxyHops,
  RECEIPT_RAW_LIMIT,
  resolveTrustProxyHops,
  securityEnv,
  STRIPE_WEBHOOK_RAW_LIMIT,
} from "./security.config";

describe("parseTrustProxyHops", () => {
  it("is undefined when unset or blank", () => {
    expect(parseTrustProxyHops(undefined)).toBeUndefined();
    expect(parseTrustProxyHops("")).toBeUndefined();
  });
  it("parses non-negative integers", () => {
    expect(parseTrustProxyHops("1")).toBe(1);
    expect(parseTrustProxyHops("0")).toBe(0);
  });
  it("rejects invalid values", () => {
    for (const bad of ["abc", "-1", "1.5", "true"]) {
      expect(() => parseTrustProxyHops(bad)).toThrow(/TRUST_PROXY_HOPS/);
    }
  });
});

describe("resolveTrustProxyHops", () => {
  it("defaults to 1 on Railway or production, else undefined", () => {
    expect(resolveTrustProxyHops({ RAILWAY_ENVIRONMENT: "x" })).toBe(1);
    expect(resolveTrustProxyHops({ NODE_ENV: "production" })).toBe(1);
    expect(resolveTrustProxyHops({ NODE_ENV: "development" })).toBeUndefined();
  });
  it("prefers TRUST_PROXY_HOPS", () => {
    expect(resolveTrustProxyHops({ NODE_ENV: "production", TRUST_PROXY_HOPS: "3" })).toBe(3);
  });
});

function fakeApp() {
  const use = vi.fn();
  const set = vi.fn();
  const disable = vi.fn();
  const enableCors = vi.fn();
  return {
    use,
    enableCors,
    getHttpAdapter: () => ({ getInstance: () => ({ set, disable }) }),
    set,
    disable,
  };
}

/** `applySecurity` on a stand-in with only the parts of a Nest app that it uses. */
const secure = (app: object, env: Record<string, string | undefined>) =>
  applySecurity(app as never, env, FLUMP_ROUTES.all);

describe("applySecurity", () => {
  it("sets cors without credentials, trust proxy, and registers middleware", () => {
    const app = fakeApp();
    secure(app, {
      NODE_ENV: "production",
      CORS_ALLOWED_ORIGINS: "https://a.example",
      TRUST_PROXY_HOPS: "1",
    });
    expect(app.enableCors).toHaveBeenCalledWith(
      expect.objectContaining({ origin: ["https://a.example"], credentials: false }),
    );
    // Scripts may read the paging cursor, the ETag and the replay flag (BE-09).
    expect(app.enableCors).toHaveBeenCalledWith(
      expect.objectContaining({
        exposedHeaders: expect.arrayContaining(["X-Next-Cursor", "ETag", "Idempotent-Replayed"]),
      }),
    );
    expect(app.set).toHaveBeenCalledWith("trust proxy", 1);
    // v1 alias + helmet + receipt bytes on tax routes + stripe, revenuecat and resend webhook raw
    // bytes + default json
    expect(app.use).toHaveBeenCalledTimes(7);
    expect(app.use).toHaveBeenNthCalledWith(4, "/webhooks/stripe", expect.any(Function));
    expect(app.use).toHaveBeenNthCalledWith(5, "/webhooks/revenuecat", expect.any(Function));
    expect(app.use).toHaveBeenNthCalledWith(6, "/webhooks/resend", expect.any(Function));
  });

  it("does not set trust proxy when unset", () => {
    const app = fakeApp();
    secure(app, {});
    expect(app.set).not.toHaveBeenCalledWith("trust proxy", expect.anything());
  });

  it("trusts one proxy hop by default in production", () => {
    const app = fakeApp();
    secure(app, {
      NODE_ENV: "production",
      CORS_ALLOWED_ORIGINS: "https://a.example",
    });
    expect(app.set).toHaveBeenCalledWith("trust proxy", 1);
  });

  it("does not throw in production without CORS_ALLOWED_ORIGINS and allows no origins", () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const app = fakeApp();
    expect(() => secure(app, { NODE_ENV: "production" })).not.toThrow();
    expect(app.enableCors).toHaveBeenCalledWith(expect.objectContaining({ origin: [] }));
    err.mockRestore();
  });

  it("trusts one hop by default when RAILWAY_ENVIRONMENT is set", () => {
    const app = fakeApp();
    secure(app, { RAILWAY_ENVIRONMENT: "production" });
    expect(app.set).toHaveBeenCalledWith("trust proxy", 1);
  });

  it("lets TRUST_PROXY_HOPS override the default, including 0", () => {
    const a = fakeApp();
    secure(a, { RAILWAY_ENVIRONMENT: "production", TRUST_PROXY_HOPS: "2" });
    expect(a.set).toHaveBeenCalledWith("trust proxy", 2);
    const b = fakeApp();
    secure(b, { NODE_ENV: "production", TRUST_PROXY_HOPS: "0" });
    expect(b.set).toHaveBeenCalledWith("trust proxy", 0);
  });

  it("treats a boot environment on Railway as production, with NODE_ENV unset", () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const app = fakeApp();
    secure(app, securityEnv({ RAILWAY_ENVIRONMENT: "staging" }));
    expect(app.set).toHaveBeenCalledWith("trust proxy", 1);
    expect(app.enableCors).toHaveBeenCalledWith(expect.objectContaining({ origin: [] }));
    err.mockRestore();
  });

  it("takes every setting it reads from the boot environment", () => {
    expect(
      securityEnv({
        NODE_ENV: "production",
        RAILWAY_ENVIRONMENT: "production",
        CORS_ALLOWED_ORIGINS: "https://a.example",
        TRUST_PROXY_HOPS: 0,
      }),
    ).toEqual({
      NODE_ENV: "production",
      RAILWAY_ENVIRONMENT: "production",
      CORS_ALLOWED_ORIGINS: "https://a.example",
      TRUST_PROXY_HOPS: "0",
    });
  });

  it("exposes limits", () => {
    expect(DEFAULT_JSON_LIMIT).toBe("1mb");
    // The largest receipt, a PDF: 4 x 1,024 x 1,024 bytes. No route takes a larger JSON body.
    expect(RECEIPT_RAW_LIMIT).toBe(4_194_304);
    expect(STRIPE_WEBHOOK_RAW_LIMIT).toBe(262_144);
  });
});

describe("receipt files", () => {
  // Through applySecurity, so the parser is tested where the app mounts it.
  const app = express();
  secure(
    {
      use: app.use.bind(app),
      enableCors: vi.fn(),
      getHttpAdapter: () => ({ getInstance: () => app }),
    },
    {},
  );
  app.use((req, res) => void res.json({ bytes: Buffer.isBuffer(req.body) }));
  const id = "5f0c6a1e-6f0b-4a37-9d0e-0a3c1f1f8a10";
  const reads = async (
    method: "put" | "post" | "patch",
    path: string,
    type = "application/pdf",
  ) => {
    const agent = request(app);
    const res = await agent[method](path).set("Content-Type", type).send(Buffer.from("%PDF"));
    return z.object({ bytes: z.boolean() }).parse(res.body).bytes;
  };

  it("reads the file on each route that takes one", async () => {
    expect(await reads("put", `/tax-records/${id}/receipt`)).toBe(true);
    expect(await reads("put", `/business/payments/${id}/receipt`)).toBe(true);
    expect(await reads("post", "/tax-records/read-receipt", "image/jpeg")).toBe(true);
    expect(await reads("post", "/v1/tax-records/read-receipt", "image/jpeg")).toBe(true);
  });

  it("leaves every other route, method and type alone", async () => {
    expect(await reads("post", "/tax-records")).toBe(false);
    expect(await reads("post", "/tax-records/bulk")).toBe(false);
    expect(await reads("patch", `/tax-records/${id}`)).toBe(false);
    // AI reads photos only.
    expect(await reads("post", "/tax-records/read-receipt")).toBe(false);
    // The record route takes any id, "read-receipt" included.
    expect(await reads("patch", "/tax-records/read-receipt")).toBe(false);
    expect(await reads("post", `/tax-records/${id}/receipt`)).toBe(false);
    expect(await reads("put", `/tax-records/${id}/receipt`, "text/html")).toBe(false);
  });
});
