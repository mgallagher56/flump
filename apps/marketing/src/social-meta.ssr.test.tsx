// @vitest-environment node
import { SITE_TAGLINE } from "@flump/copy/brand";
import { describe, expect, it } from "vite-plus/test";
import { buildHeadMeta, splitHoistables } from "../server/headMeta";
import { render } from "./entry-server";

const PAGES = [
  "/",
  "/pricing",
  "/security",
  "/how-we-check-our-figures",
  "/mobile-app",
  "/features",
  "/features/accounts",
  "/features/budget",
  "/features/pay",
  "/features/savings-and-pension",
  "/features/debt-and-borrowing",
  "/features/ai-connection",
  "/contact",
  "/privacy",
  "/terms",
  "/cookies",
  "/accessibility",
];

const SINGLE = [
  'name="description"',
  'property="og:title"',
  'property="og:description"',
  'property="og:type"',
  'property="og:site_name"',
  'property="og:locale"',
  'name="twitter:card"',
  'name="twitter:title"',
  'name="twitter:description"',
];

// react-helmet-async 3 on React 19 renders tags as a leading run of the app HTML (helmet context
// is empty); server.ts splits that run into <head>. head is what lands in <head>, body the rest.
const parts = (url: string, siteUrl: string | undefined) => {
  const { html, helmet, status } = render(url);
  const { hoisted, rest } = splitHoistables(html);
  const head = buildHeadMeta({ hoisted, helmet, appUrlScript: "", siteUrl, url, status });
  return { head, body: rest };
};
const head = (url: string, siteUrl: string | undefined) => parts(url, siteUrl).head;

const stripSvg = (s: string) => s.replaceAll(/<svg[\s\S]*?<\/svg>/g, "");
const count = (haystack: string, needle: string) => haystack.split(needle).length - 1;

describe("SSR social meta per page", () => {
  for (const url of PAGES) {
    it(`${url} emits each tag exactly once, with og:url from SITE_URL`, () => {
      const out = head(url, "https://flump.example");
      expect(count(out, "<title")).toBe(1);
      const { body } = parts(url, "https://flump.example");
      expect(stripSvg(body)).not.toMatch(/<(title|meta|link)\b/);
      for (const key of SINGLE) {
        expect(count(out, key)).toBe(1);
      }
      expect(count(out, 'property="og:url"')).toBe(1);
      expect(count(out, 'property="og:image"')).toBe(1);
      expect(count(out, 'rel="canonical"')).toBe(1);
      expect(out).toContain('content="en_GB"');
      expect(out).toContain('name="twitter:card" content="summary_large_image"');
      expect(out).toContain('property="og:type" content="website"');
      const og = /property="og:url" content="([^"]+)"/.exec(out)?.[1];
      const canonical = /rel="canonical" href="([^"]+)"/.exec(out)?.[1];
      expect(og).toBe(canonical);
    });

    it(`${url} omits og:url and canonical without SITE_URL but keeps the rest`, () => {
      const out = head(url, undefined);
      expect(out).not.toContain("og:url");
      expect(out).not.toContain("canonical");
      for (const key of SINGLE) {
        expect(count(out, key)).toBe(1);
      }
    });
  }

  it("og:title matches the page title", () => {
    const out = head("/pricing", undefined);
    expect(out).toContain("<title>Pricing | Flump</title>");
    expect(out).toContain('property="og:title" content="Pricing | Flump"');
  });

  it("carries the tagline in the home title, share titles and description", () => {
    const out = head("/", undefined);
    expect(out).toContain("<title>Flump: finance without the fog</title>");
    expect(out).toContain('property="og:title" content="Flump: finance without the fog"');
    expect(out).toContain('name="twitter:title" content="Flump: finance without the fog"');
    expect(out).toMatch(/name="description" content="Flump: finance without the fog\. /);
  });

  it("keeps the NotFoundPage title in head with noindex", () => {
    const out = head("/does-not-exist", undefined);
    expect(out).toContain("<title>We cannot find that page | Flump</title>");
    expect(out).toContain('name="robots" content="noindex"');
  });

  it("describes the share image with the site tagline", () => {
    expect(head("/", "https://flump.example")).toContain(
      `<meta property="og:image:alt" content="${SITE_TAGLINE}" />`,
    );
  });

  it("does not emit og:url on a 404", () => {
    const out = head("/does-not-exist", "https://flump.example");
    expect(out).not.toContain("og:url");
    expect(out).not.toContain("canonical");
  });
});
