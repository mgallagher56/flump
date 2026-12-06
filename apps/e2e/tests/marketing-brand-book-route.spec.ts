import { expect, test } from "@playwright/test";
import { MARKETING_URL } from "../support/env";

/*
 * The brand book on the built marketing site at an unlisted address (apps/marketing/server/brandBook.ts):
 * it answers with both noindex signals, its images and videos load, its own scripts run under the
 * site's unchanged CSP, and no marketing page, the sitemap or robots.txt names it.
 */

const BOOK = `${MARKETING_URL}/brand-book/`;
const ROBOTS = "noindex, nofollow";

test("the bare address redirects to the slash address, marked noindex", async ({ request }) => {
  const res = await request.get(`${MARKETING_URL}/brand-book`, { maxRedirects: 0 });
  expect(res.status()).toBe(301);
  expect(res.headers().location).toBe("/brand-book/");
  expect(res.headers()["x-robots-tag"]).toBe(ROBOTS);
});

test("the page answers 200 with the noindex header and meta tag", async ({ request }) => {
  const res = await request.get(BOOK);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("text/html");
  expect(res.headers()["x-robots-tag"]).toBe(ROBOTS);
  const html = await res.text();
  expect(html).toContain('<meta name="robots" content="noindex, nofollow">');
  expect(html).toContain("<title>Flump brand book</title>");
  expect(res.headers()["cache-control"]).toBe("no-store");
});

const withoutNonce = (csp: string) => csp.replace(/'nonce-[^']+'/, "'nonce-X'");

test("the page has the site's unchanged CSP and every script carries that request's nonce", async ({
  request,
}) => {
  const home = await request.get(`${MARKETING_URL}/`);
  const book = await request.get(BOOK);
  const csp = book.headers()["content-security-policy"] ?? "";
  expect(withoutNonce(csp)).toBe(withoutNonce(home.headers()["content-security-policy"] ?? ""));
  const nonce = csp.match(/'nonce-([^']+)'/)?.[1];
  expect(nonce, "a nonce in the CSP").toBeTruthy();
  const tags = (await book.text()).match(/<script\b[^>]*>/gi) ?? [];
  expect(tags.length).toBeGreaterThan(0);
  for (const tag of tags) {
    expect(tag).toBe(`<script nonce="${nonce}">`);
  }
  // A second request gets a fresh nonce: nothing is served with one baked in.
  const again = (await request.get(BOOK)).headers()["content-security-policy"] ?? "";
  expect(again.match(/'nonce-([^']+)'/)?.[1]).not.toBe(nonce);
});

test("an image and a video source resolve under the page, marked noindex", async ({ request }) => {
  const html = await (await request.get(BOOK)).text();
  const image = html.match(/<img\b[^>]*\bsrc="(assets\/[^"]+\.(?:jpg|png))"/)?.[1];
  const video = html.match(/<source\b[^>]*\bsrc="(assets\/[^"]+\.webm)"/)?.[1];
  expect(image, "an <img> in the page").toBeTruthy();
  expect(video, "a video <source> in the page").toBeTruthy();
  for (const [rel, type] of [
    [image, "image/"],
    [video, "video/webm"],
  ] as const) {
    const res = await request.get(new URL(rel as string, BOOK).toString());
    expect(res.status(), rel).toBe(200);
    expect(res.headers()["content-type"], rel).toContain(type);
    expect(res.headers()["x-robots-tag"], rel).toBe(ROBOTS);
    expect((await res.body()).length, rel).toBeGreaterThan(1000);
  }
});

test("its scripts run under the site's CSP with no console error", async ({ page }) => {
  const problems: Array<string> = [];
  page.on("console", (m) => {
    if (m.type() === "error") {
      problems.push(`console: ${m.text()}`);
    }
  });
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  const res = await page.goto(BOOK);
  expect(res?.headers()["content-security-policy"]).toMatch(/script-src 'self' 'nonce-[^']+'/);
  // The head script marks the root as soon as it runs; the page script wires the theme buttons.
  await expect(page.locator("html")).toHaveClass(/js-motion/);
  await page.locator('[data-theme-choice="dark"]').first().click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  // Each screen has a light and a dark copy; only the current theme's copy is shown.
  const firstImage = page.locator('img[src^="assets/"]:visible').first();
  await firstImage.scrollIntoViewIfNeeded();
  await expect
    .poll(() => firstImage.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);
  expect(problems).toEqual([]);
});

test("no marketing page, the 404 page, the sitemap or robots.txt names it", async ({ request }) => {
  const seen = new Set<string>();
  const queue404 = "/no-such-page-for-the-brand-book-check";
  const queue = ["/", queue404];
  const linking: Array<string> = [];
  // About 22 pages; a cap of 30 keeps the crawl well inside the server's 120-a-minute SSR limit,
  // which the other marketing specs share.
  while (queue.length > 0 && seen.size < 30) {
    const path = queue.shift() as string;
    if (seen.has(path)) {
      continue;
    }
    seen.add(path);
    const res = await request.get(`${MARKETING_URL}${path}`);
    // A rate-limited or failing page would hide its links, so it fails the test rather than being skipped.
    expect(res.status(), path).toBe(path === queue404 ? 404 : 200);
    if (!(res.headers()["content-type"] ?? "").includes("text/html")) {
      continue;
    }
    const html = await res.text();
    for (const [, href] of html.matchAll(/\bhref="([^"]*)"/g)) {
      if (/brand[-_ ]?book/i.test(href as string)) {
        linking.push(`${path} -> ${href}`);
      }
      const url = new URL(href as string, `${MARKETING_URL}${path}`);
      if (url.origin === MARKETING_URL && !/\.[a-z0-9]+$/i.test(url.pathname)) {
        queue.push(url.pathname);
      }
    }
  }
  expect(linking).toEqual([]);
  // The crawl reached the site's pages, not just the home page.
  expect(seen.size).toBeGreaterThan(10);

  const sitemap = await request.get(`${MARKETING_URL}/sitemap.xml`);
  // Served only when indexing is allowed; when it is, it must not list the book.
  if (sitemap.status() === 200) {
    expect(await sitemap.text()).not.toContain("brand-book");
  } else {
    expect(sitemap.status()).toBe(404);
  }

  const robots = await (await request.get(`${MARKETING_URL}/robots.txt`)).text();
  expect(robots).not.toContain("brand-book");
});
