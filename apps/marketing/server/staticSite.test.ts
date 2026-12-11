// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { AI_CONNECTION } from "../src/utils/featureAreas";
import { buildCsp } from "./security";
import {
  headersFile,
  inlineScriptHashes,
  scriptHash,
  pageOutputFile,
  redirectsFile,
  uniqueHashes,
} from "./staticSite";

// Known SHA-256 digests, base64, worked out outside this code:
// - the empty string: the standard empty-input digest e3b0c442...b855, in base64;
// - "alert('Hello, world.');": the example hash in MDN's Content-Security-Policy script-src page.
const EMPTY = "sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU=";
const HELLO = "sha256-qznLcsROx4GACP2dm0UCKCzCG+HiZ1guq6ZZDob/Tng=";

describe("pageOutputFile", () => {
  it("puts the home page at index.html and every other page in its own folder", () => {
    expect(pageOutputFile("/")).toBe("index.html");
    expect(pageOutputFile("/pricing")).toBe("pricing/index.html");
    expect(pageOutputFile("/features/budget")).toBe("features/budget/index.html");
  });

  it("refuses a path that is not absolute or climbs out of the output", () => {
    expect(() => pageOutputFile("pricing")).toThrow("Not a page path");
    expect(() => pageOutputFile("/../etc")).toThrow("Not a page path");
  });
});

describe("inlineScriptHashes", () => {
  it("hashes each inline script's text exactly as written", () => {
    expect(inlineScriptHashes("<script></script>")).toEqual([EMPTY]);
    expect(inlineScriptHashes("<script>alert('Hello, world.');</script>")).toEqual([HELLO]);
  });

  it("hashes a script with other attributes but skips one with a src", () => {
    const html = [
      `<script type="module" src="/assets/index.js"></script>`,
      `<script data-x="1">alert('Hello, world.');</script>`,
      `<SCRIPT SRC="/a.js"></SCRIPT>`,
    ].join("");
    expect(inlineScriptHashes(html)).toEqual([HELLO]);
  });

  it("finds scripts in any tag case and with any end tag form, as the browser does", () => {
    const html = "<SCRIPT>alert('Hello, world.');</script\t\n bar><Script>x()</SCRIPT >";
    expect(inlineScriptHashes(html)).toEqual([HELLO, scriptHash("x()")]);
  });

  it("changes when one character of the script changes", () => {
    expect(inlineScriptHashes("<script>alert('Hello, world!');</script>")).not.toEqual([HELLO]);
  });

  it("collects each hash once across documents, sorted", () => {
    const docs = ["<script>alert('Hello, world.');</script><script></script>", "<script></script>"];
    expect(uniqueHashes(docs)).toEqual([EMPTY, HELLO].sort());
  });
});

const ruleFor = (file: string, path: string): Array<string> => {
  const block = file
    .trimEnd()
    .split("\n\n")
    .find((b) => b.split("\n")[0] === path);
  return block ? block.split("\n").slice(1) : [];
};

describe("headersFile", () => {
  const csp = buildCsp({ isProd: true, scriptHashes: [HELLO] });

  it("sends the server's security headers and the hashed CSP on every path", () => {
    const site = ruleFor(headersFile({ csp, indexingAllowed: true }), "/*");
    expect(site).toEqual([
      "  Strict-Transport-Security: max-age=31536000; includeSubDomains",
      `  Content-Security-Policy: ${csp}`,
      "  X-Frame-Options: DENY",
      "  X-Content-Type-Options: nosniff",
      "  Referrer-Policy: strict-origin-when-cross-origin",
      "  Permissions-Policy: camera=(), microphone=(), geolocation=()",
    ]);
    // The whole directive: 'self' and the hash, no 'unsafe-inline'.
    expect(csp).toContain(`; script-src 'self' '${HELLO}'; `);
  });

  it("marks every path noindex until indexing is allowed", () => {
    const closed = headersFile({ csp, indexingAllowed: false });
    expect(ruleFor(closed, "/*")).toContain("  X-Robots-Tag: noindex, nofollow");
    // The site-wide rule already covers the brand book, so it has no rule of its own.
    expect(ruleFor(closed, "/brand-book/*")).toEqual([]);
  });

  it("keeps the brand book noindex once the site is indexed", () => {
    const open = headersFile({ csp, indexingAllowed: true });
    expect(ruleFor(open, "/*").some((line) => line.includes("X-Robots-Tag"))).toBe(false);
    expect(ruleFor(open, "/brand-book")).toEqual(["  X-Robots-Tag: noindex, nofollow"]);
    expect(ruleFor(open, "/brand-book/*")).toEqual(["  X-Robots-Tag: noindex, nofollow"]);
  });

  it("caches hashed assets for a year and types the icon and the health check", () => {
    const file = headersFile({ csp, indexingAllowed: false });
    expect(ruleFor(file, "/assets/*")).toEqual([
      "  Cache-Control: public, max-age=31536000, immutable",
    ]);
    expect(ruleFor(file, "/favicon.ico")).toEqual(["  Content-Type: image/x-icon"]);
    expect(ruleFor(file, "/healthz")).toEqual([
      "  Content-Type: application/json",
      "  Cache-Control: no-store",
    ]);
  });
});

describe("redirectsFile", () => {
  const appUrl = "https://app.flump.test";
  const lines = redirectsFile({ appUrl, pagePaths: ["/", "/pricing"] })
    .trim()
    .split("\n");

  it("sends the old addresses on with a 301, with or without the trailing slash", () => {
    expect(lines).toContain(`/mcp ${AI_CONNECTION.path} 301`);
    expect(lines).toContain(`/mcp/ ${AI_CONNECTION.path} 301`);
    expect(lines).toContain(`/tools ${appUrl}/tools 301`);
    expect(
      lines.some((l) => /^\/tools\/[a-z0-9-]+ https:\/\/app\.flump\.test\/tools\//.test(l)),
    ).toBe(true);
  });

  it("sends the bare brand book address to its folder and serves the folder's page", () => {
    expect(lines).toContain("/brand-book /brand-book/ 301!");
    expect(lines).toContain("/brand-book/ /brand-book/index.html 200");
  });

  it("rewrites each page address to its file, home once", () => {
    expect(lines).toContain("/ /index.html 200");
    expect(lines.filter((l) => l.startsWith("/ "))).toHaveLength(1);
    expect(lines).toContain("/pricing /pricing/index.html 200");
    expect(lines).toContain("/pricing/ /pricing/index.html 200");
  });

  it("lists every redirect before the first rewrite, so a rewrite never shadows one", () => {
    const lastRedirect = lines.findLastIndex((l) => / 301!?$/.test(l));
    const firstRewrite = lines.findIndex((l) => l.endsWith(" 200"));
    expect(lastRedirect).toBeLessThan(firstRewrite);
  });
});
