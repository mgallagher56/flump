// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { buildHeadMeta, splitHoistables } from "./headMeta";

const base = {
  helmet: { title: "<title>T</title>", meta: '<meta name="d" />', link: "" },
  appUrlScript: "<script>x</script>",
  siteUrl: "https://flump.example",
  url: "/pricing?x=1",
  status: 200,
};

describe("buildHeadMeta", () => {
  it("includes helmet output, canonical and the app url script in order", () => {
    const out = buildHeadMeta(base);
    const order = [
      "<title>T</title>",
      '<meta name="d" />',
      'rel="canonical"',
      "<script>x</script>",
    ];
    const idx = order.map((o) => out.indexOf(o));
    expect(idx.every((i) => i >= 0)).toBe(true);
    expect([...idx].sort((a, b) => a - b)).toEqual(idx);
    expect(out).toContain('href="https://flump.example/pricing"');
  });

  it("omits the canonical and og:url without SITE_URL", () => {
    const out = buildHeadMeta({ ...base, siteUrl: undefined });
    expect(out).not.toContain("canonical");
    expect(out).not.toContain("og:url");
  });

  it("emits og:url matching the canonical, once", () => {
    const out = buildHeadMeta(base);
    expect(out.match(/property="og:url"/g)).toHaveLength(1);
    expect(out).toContain('<meta property="og:url" content="https://flump.example/pricing" />');
  });

  it("omits og:url for non-https SITE_URL and 404s", () => {
    expect(buildHeadMeta({ ...base, siteUrl: "http://flump.example" })).not.toContain("og:url");
    expect(buildHeadMeta({ ...base, status: 404, url: "/nope" })).not.toContain("og:url");
  });

  it("emits the share image from SITE_URL once, on every page a 404 included", () => {
    for (const out of [buildHeadMeta(base), buildHeadMeta({ ...base, status: 404, url: "/x" })]) {
      expect(out.match(/property="og:image"/g)).toHaveLength(1);
      expect(out.match(/name="twitter:image"/g)).toHaveLength(1);
      expect(out).toContain(
        '<meta property="og:image" content="https://flump.example/share-image.png" />',
      );
      // The generator draws 1200 by 630 (apps/e2e/scripts/generate-site-images.ts).
      expect(out).toContain('<meta property="og:image:width" content="1200" />');
      expect(out).toContain('<meta property="og:image:height" content="630" />');
    }
  });

  it("omits the share image without an https SITE_URL", () => {
    expect(buildHeadMeta({ ...base, siteUrl: undefined })).not.toContain("og:image");
    expect(buildHeadMeta({ ...base, siteUrl: "http://flump.example" })).not.toContain("image");
  });

  it("omits the canonical on 404 responses", () => {
    expect(buildHeadMeta({ ...base, status: 404, url: "/nope" })).not.toContain("canonical");
    expect(buildHeadMeta({ ...base, status: 404 })).not.toContain("canonical");
  });

  it("tolerates a missing helmet", () => {
    expect(buildHeadMeta({ ...base, helmet: undefined })).toContain("<script>x</script>");
  });
});

describe("splitHoistables", () => {
  it("splits only the leading run of title/meta/link tags", () => {
    const html =
      '<title>A &amp; B</title><meta name="d" content="x"/><link rel="x" href="/y"/><div><title>svg</title><meta name="z"/></div>';
    const { hoisted, rest } = splitHoistables(html);
    expect(hoisted).toBe(
      '<title>A &amp; B</title><meta name="d" content="x"/><link rel="x" href="/y"/>',
    );
    expect(rest).toBe('<div><title>svg</title><meta name="z"/></div>');
  });

  it("returns the html untouched when it does not start with hoistables", () => {
    expect(splitHoistables("<div>x</div>")).toEqual({ hoisted: "", rest: "<div>x</div>" });
  });
});
