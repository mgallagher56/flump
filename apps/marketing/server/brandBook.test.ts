// @vitest-environment node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import express from "express";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { BRAND_BOOK_FILE, brandBookRouter, stampScriptNonce } from "./brandBook";
import { copyBrandBook } from "./copyBrandBook";
import { buildSitemap, canonicalPath } from "./sitemap";

const here = import.meta.dirname;
const PAGE = "<!DOCTYPE html><head><script>a()</script></head><body><script>b()</script></body>";

let dir: string;
const servers: Array<{ close: () => void }> = [];

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "brand-book-"));
  fs.writeFileSync(path.join(dir, BRAND_BOOK_FILE), PAGE);
  fs.mkdirSync(path.join(dir, "assets", "video"), { recursive: true });
  fs.writeFileSync(path.join(dir, "assets", "logo.jpg"), "jpg-bytes");
  fs.writeFileSync(path.join(dir, "assets", "video", "hero.webm"), "webm-bytes");
});

afterEach(() => {
  for (const s of servers.splice(0)) {
    s.close();
  }
  fs.rmSync(dir, { recursive: true, force: true });
});

async function start(opts: { cacheHtml: boolean; nonce?: string }) {
  const app = express();
  app.use((_req, res, next) => {
    if (opts.nonce) {
      res.locals.nonce = opts.nonce;
    }
    next();
  });
  app.use(brandBookRouter({ dir, cacheHtml: opts.cacheHtml }));
  app.use((_req, res) => {
    res.status(404).type("html").end("<html>catch-all</html>");
  });
  const server = await new Promise<import("node:http").Server>((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  servers.push(server);
  const address = server.address();
  if (typeof address !== "object" || address === null) {
    throw new Error("expected the test server to listen on a TCP port");
  }
  const port = address.port;
  return `http://127.0.0.1:${port}`;
}

describe("brand book route", () => {
  it("redirects the bare address to the slash address, so relative assets resolve under it", async () => {
    const base = await start({ cacheHtml: true });
    const res = await fetch(`${base}/brand-book`, { redirect: "manual" });
    expect(res.status).toBe(301);
    expect(res.headers.get("location")).toBe("/brand-book/");
    expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });

  it("serves the page with the noindex header and the request nonce on every inline script", async () => {
    const base = await start({ cacheHtml: true, nonce: "abc123" });
    const res = await fetch(`${base}/brand-book/`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/html; charset=utf-8");
    expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = await res.text();
    expect(body).toBe(
      '<!DOCTYPE html><head><script nonce="abc123">a()</script></head><body><script nonce="abc123">b()</script></body>',
    );
  });

  it("serves the page unchanged when there is no nonce (development)", async () => {
    const base = await start({ cacheHtml: false });
    expect(await (await fetch(`${base}/brand-book/`)).text()).toBe(PAGE);
  });

  it("serves an image and a video from assets/ with the noindex header and their media types", async () => {
    const base = await start({ cacheHtml: true });
    const img = await fetch(`${base}/brand-book/assets/logo.jpg`);
    expect(img.status).toBe(200);
    expect(img.headers.get("content-type")).toBe("image/jpeg");
    expect(img.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(await img.text()).toBe("jpg-bytes");
    const video = await fetch(`${base}/brand-book/assets/video/hero.webm`);
    expect(video.status).toBe(200);
    expect(video.headers.get("content-type")).toBe("video/webm");
    expect(video.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });

  it("leaves a missing asset to the catch-all, still marked noindex", async () => {
    const base = await start({ cacheHtml: true });
    const res = await fetch(`${base}/brand-book/assets/nope.jpg`);
    expect(res.status).toBe(404);
    expect(await res.text()).toBe("<html>catch-all</html>");
    expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });

  it("does not serve files beside the page or outside assets/", async () => {
    fs.writeFileSync(path.join(dir, "README.md"), "secret-ish");
    const base = await start({ cacheHtml: true });
    for (const p of [
      "/brand-book/README.md",
      `/brand-book/${BRAND_BOOK_FILE}`,
      "/brand-book/assets/%2e%2e/README.md",
      "/brand-book/assets/..%2fREADME.md",
    ]) {
      const res = await fetch(`${base}${p}`);
      expect(await res.text(), p).toBe("<html>catch-all</html>");
    }
  });

  it("does not touch other addresses", async () => {
    const base = await start({ cacheHtml: true });
    for (const p of ["/", "/brand-bookish", "/assets/logo.jpg"]) {
      const res = await fetch(`${base}${p}`);
      expect(res.status, p).toBe(404);
      expect(res.headers.get("x-robots-tag"), p).toBeNull();
    }
  });

  it("stops the production server at boot when the build has no brand book", () => {
    fs.rmSync(path.join(dir, BRAND_BOOK_FILE));
    expect(() => brandBookRouter({ dir, cacheHtml: true })).toThrow(/ENOENT/);
  });

  it("falls through in development when docs/brand has no page", async () => {
    fs.rmSync(path.join(dir, BRAND_BOOK_FILE));
    const base = await start({ cacheHtml: false });
    const res = await fetch(`${base}/brand-book/`);
    expect(res.status).toBe(404);
    expect(await res.text()).toBe("<html>catch-all</html>");
  });
});

describe("stampScriptNonce", () => {
  it("adds the nonce to bare script tags only", () => {
    expect(stampScriptNonce('<script>x</script><script type="m">y</script>', ' nonce="n"')).toBe(
      '<script nonce="n">x</script><script type="m">y</script>',
    );
  });

  it("returns the page unchanged with no nonce", () => {
    expect(stampScriptNonce(PAGE, "")).toBe(PAGE);
  });
});

describe("copyBrandBook", () => {
  it("replaces the destination with the page and the assets folder only", () => {
    fs.writeFileSync(path.join(dir, "README.md"), "not copied");
    const dest = fs.mkdtempSync(path.join(os.tmpdir(), "brand-book-dest-"));
    fs.writeFileSync(path.join(dest, "stale.txt"), "old");
    try {
      copyBrandBook(dir, dest);
      expect(fs.readdirSync(dest).sort()).toEqual(["BRAND-BOOK.html", "assets"]);
      expect(fs.readFileSync(path.join(dest, "assets", "video", "hero.webm"), "utf8")).toBe(
        "webm-bytes",
      );
    } finally {
      fs.rmSync(dest, { recursive: true, force: true });
    }
  });

  it("refuses when the assets folder is missing", () => {
    fs.rmSync(path.join(dir, "assets"), { recursive: true });
    expect(() => copyBrandBook(dir, path.join(dir, "out"))).toThrow(/missing .*assets/);
  });
});

describe("the brand book stays unlisted", () => {
  it("is not in the sitemap and has no canonical page", () => {
    expect(buildSitemap("https://flump.example")).not.toContain("brand-book");
    expect(canonicalPath("/brand-book")).toBeUndefined();
    expect(canonicalPath("/brand-book/")).toBeUndefined();
  });

  it("is named by no marketing page, layout, nav, footer or 404 source", () => {
    const hits: Array<string> = [];
    const walk = (folder: string) => {
      for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
        const full = path.join(folder, entry.name);
        if (entry.isDirectory()) {
          walk(full);
        } else if (/brand[-_ ]?book/i.test(fs.readFileSync(full, "utf8"))) {
          hits.push(full);
        }
      }
    };
    walk(path.resolve(here, "../src"));
    walk(path.resolve(here, "../public"));
    expect(hits).toEqual([]);
  });
});
