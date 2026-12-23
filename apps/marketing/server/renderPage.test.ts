// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { parsedInlineScripts } from "./parsedScripts";
import { pageDocument } from "./renderPage";
import type { PageDocumentInput } from "./renderPage";
import { THEME_MARKER } from "./security";

const TEMPLATE = `<html><head><!--head-meta-->${THEME_MARKER}theme()</script></head><body><div id="root"><!--app-html--></div></body></html>`;

const input = (overrides: Partial<PageDocumentInput> = {}): PageDocumentInput => ({
  template: TEMPLATE,
  rendered: { html: "<title>Pricing</title><main>Plans</main>", helmet: null, status: 200 },
  url: "/pricing",
  appUrl: "https://app.flump.test",
  siteUrl: undefined,
  fontPreload: "<link rel=fonts>",
  pagePreload: "<link rel=page>",
  nonceAttr: "",
  ...overrides,
});

describe("pageDocument", () => {
  it("puts the app in the root and the hoisted title, preloads and app address in the head", () => {
    const html = pageDocument(input());
    expect(html).toContain('<div id="root"><main>Plans</main></div>');
    const head = html.slice(0, html.indexOf("</head>"));
    const order = [
      "<link rel=fonts>",
      "<title>Pricing</title>",
      '<script>window.__FLUMP_APP_URL__="https://app.flump.test";</script>',
      "<link rel=page>",
      "<script>theme()</script>",
    ].map((part) => head.indexOf(part));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it("holds the first paint for the home hero, on the page that has it and no other", () => {
    const hold = '<link rel="expect" href="#home-hero-end" blocking="render">';
    const home = pageDocument(
      input({
        rendered: { html: '<section>Hero<span id="home-hero-end"></span></section>', helmet: null },
      }),
    );
    expect(home.slice(0, home.indexOf("</head>"))).toContain(hold);
    expect(pageDocument(input())).not.toContain('rel="expect"');
  });

  it("stamps the server's nonce on both inline scripts", () => {
    const html = pageDocument(input({ nonceAttr: ' nonce="n1"' }));
    expect(html).toContain('<script nonce="n1">window.__FLUMP_APP_URL__=');
    expect(html).toContain('<script nonce="n1">theme()</script>');
    expect(html).not.toContain(THEME_MARKER);
  });

  it("leaves the inline scripts bare for the static build, whose CSP lists their hashes", () => {
    const html = pageDocument(input());
    expect(parsedInlineScripts(html)).toHaveLength(2);
    expect(html).not.toContain("nonce");
    expect(html).not.toContain(THEME_MARKER);
  });

  it("escapes the app address as a JSON string, so it cannot close the script", () => {
    const html = pageDocument(input({ appUrl: 'https://a.test/"x' }));
    expect(html).toContain(String.raw`window.__FLUMP_APP_URL__="https://a.test/\"x";`);
  });

  it.each([
    ["the static build", ""],
    ["the server", ' nonce="n1"'],
  ])("escapes < in the app address in %s, so </script> cannot close the script", (_, nonceAttr) => {
    const html = pageDocument(
      input({ appUrl: "https://a.test/</script><script>alert(1)//", nonceAttr }),
    );
    expect(html).toContain(
      String.raw`window.__FLUMP_APP_URL__="https://a.test/\u003c/script>\u003cscript>alert(1)//";</script>`,
    );
    expect(html).not.toContain("<script>alert(1)");
    expect(html.match(/<\/script>/g)).toHaveLength(2);
  });
});
