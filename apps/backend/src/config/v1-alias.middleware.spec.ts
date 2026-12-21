import express from "express";
import request from "supertest";
import { describe, expect, it } from "vite-plus/test";
import { UNVERSIONED_SUNSET, v1AliasMiddleware } from "./v1-alias.middleware";

const makeApp = () => {
  const app = express();
  app.use(v1AliasMiddleware);
  // As applySecurity: the receipt bytes parser on the tax routes, mounted after the alias.
  app.use("/tax-records", express.raw({ type: ["application/pdf"], limit: "1kb" }));
  app.use(express.json({ limit: "10b" }));
  app.use((req, res) =>
    res.json({
      url: req.url,
      original: req.originalUrl,
      query: req.query,
      bodyLen: JSON.stringify(req.body ?? {}).length,
      rawLen: req.body instanceof Uint8Array ? req.body.byteLength : null,
    }),
  );
  return app;
};

describe("v1AliasMiddleware", () => {
  it("serves /v1/<path> as /<path>, keeping the query string", async () => {
    const res = await request(makeApp()).get("/v1/accounts/abc?x=1");
    expect(res.body.url).toBe("/accounts/abc?x=1");
    expect(res.body.query).toEqual({ x: "1" });
    expect(res.body.original).toBe("/v1/accounts/abc?x=1");
  });

  it("matches the prefix case-insensitively, like Express routing", async () => {
    expect((await request(makeApp()).get("/V1/accounts")).body.url).toBe("/accounts");
  });

  it("leaves unversioned paths alone", async () => {
    expect((await request(makeApp()).get("/accounts")).body.url).toBe("/accounts");
  });

  it("maps /v1 and /v1?x to the root", async () => {
    expect((await request(makeApp()).get("/v1")).body.url).toBe("/");
    expect((await request(makeApp()).get("/v1?x=1")).body.url).toBe("/?x=1");
  });

  it("does not touch look-alike prefixes", async () => {
    expect((await request(makeApp()).get("/v10/accounts")).body.url).toBe("/v10/accounts");
    expect((await request(makeApp()).get("/v1x")).body.url).toBe("/v1x");
  });

  describe("deprecation headers (docs/api/versioning.md)", () => {
    it("marks an unversioned request deprecated and links its /v1 successor, path only", async () => {
      const res = await request(makeApp()).get("/accounts/abc?secret=1");
      expect(res.headers.deprecation).toBe("true");
      expect(res.headers.link).toBe('</v1/accounts/abc>; rel="successor-version"');
      // No sunset date has been announced yet.
      expect(UNVERSIONED_SUNSET).toBeNull();
      expect(res.headers.sunset).toBeUndefined();
    });

    it("sends no deprecation headers on /v1", async () => {
      const res = await request(makeApp()).get("/v1/accounts/abc");
      expect(res.headers.deprecation).toBeUndefined();
      expect(res.headers.link).toBeUndefined();
    });

    it("does not deprecate the health probes, the MCP endpoint or the root", async () => {
      for (const path of ["/health", "/health/ready", "/mcp", "/"]) {
        const res = await request(makeApp()).get(path);
        expect(res.headers.deprecation, path).toBeUndefined();
      }
    });

    it("does not deprecate the OAuth protected resource metadata, whose place is fixed at the root", async () => {
      for (const path of [
        "/.well-known/oauth-protected-resource",
        "/.well-known/oauth-protected-resource/mcp",
        "/.well-known/oauth-protected-resource/v1/mcp",
      ]) {
        const res = await request(makeApp()).get(path);
        expect(res.headers.deprecation, path).toBeUndefined();
      }
      // Anything else under .well-known is not exempt.
      const other = await request(makeApp()).get("/.well-known/oauth-protected-resource/other");
      expect(other.headers.deprecation).toBe("true");
    });
  });

  it("applies the tax-records receipt parser to /v1/tax-records", async () => {
    const pdf = Buffer.from("%PDF-1.4 ".repeat(20));
    const v1 = await request(makeApp())
      .put("/v1/tax-records/abc/receipt")
      .set("Content-Type", "application/pdf")
      .send(pdf);
    expect(v1.status).toBe(200);
    expect(v1.body.rawLen).toBe(pdf.length);
    const other = await request(makeApp())
      .put("/v1/accounts/abc")
      .set("Content-Type", "application/pdf")
      .send(pdf);
    expect(other.body.rawLen).toBeNull();
  });
});
