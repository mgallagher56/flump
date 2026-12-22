/**
 * brand-book-screens: retakes the 28 screen captures in docs/brand/assets/screens that the brand
 * book shows, from a live run: four marketing pages and three signed-in web pages, at 1280 and
 * 375 wide, light and dark. Each is the viewport only, saved as a JPEG under the book's own file
 * name at the size the book declares (renderHelpers.ts renderScreenFrame): a 1280x800 viewport at
 * 0.75 scale (960x600) and a 375x760 phone viewport at 2x (750x1520).
 *
 * Run: verify-flump drive brand-book-screens [run-id]   (the default homeowner persona)
 * Then `bun run brand-book`, look at the book, and commit the screens that changed.
 * BRAND_BOOK_SCREENS_OUT=<dir> writes somewhere else, to compare before replacing.
 */
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "@playwright/test";
import type { BrowserContext } from "@playwright/test";
import { THEME_STORAGE_KEY } from "../../../../packages/ui/src/hooks/themeScript.ts";
import { hydrated, MARKETING_URL, optionalEnv, STORAGE_STATE, WEB_URL } from "../scripts/lib.ts";

const OUT = resolve(
  optionalEnv("BRAND_BOOK_SCREENS_OUT") ??
    join(import.meta.dirname, "../../../../docs/brand/assets/screens"),
);

interface Shot {
  name: string;
  base: string;
  path: string;
  signedIn: boolean;
}

const SHOTS: Array<Shot> = [
  { name: "marketing-home", base: MARKETING_URL, path: "/", signedIn: false },
  { name: "marketing-features", base: MARKETING_URL, path: "/features", signedIn: false },
  {
    name: "marketing-feature-budget",
    base: MARKETING_URL,
    path: "/features/budget",
    signedIn: false,
  },
  {
    name: "marketing-ai-connection",
    base: MARKETING_URL,
    path: "/features/ai-connection",
    signedIn: false,
  },
  { name: "web-dashboard", base: WEB_URL, path: "/", signedIn: true },
  { name: "web-budget", base: WEB_URL, path: "/app/budget", signedIn: true },
  { name: "web-pension", base: WEB_URL, path: "/app/pension", signedIn: true },
];

const SIZES = [
  { suffix: "1280", viewport: { width: 1280, height: 800 }, scale: 0.75, phone: false },
  { suffix: "375", viewport: { width: 375, height: 760 }, scale: 2, phone: true },
] as const;
const THEMES = ["light", "dark"] as const;

mkdirSync(OUT, { recursive: true });
// The GPU on, so the marketing pages draw their live orbs rather than the software fallback.
const browser = await chromium.launch({
  args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"],
});
const problems: Array<string> = [];
try {
  for (const shot of SHOTS) {
    for (const size of SIZES) {
      for (const theme of THEMES) {
        const file = `${shot.name}-${size.suffix}-${theme}.jpg`;
        const context: BrowserContext = await browser.newContext({
          viewport: size.viewport,
          deviceScaleFactor: size.scale,
          isMobile: size.phone,
          hasTouch: size.phone,
          colorScheme: theme,
          storageState: shot.signedIn ? STORAGE_STATE : undefined,
        });
        await context.addInitScript(
          ([key, value]) => localStorage.setItem(key as string, value as string),
          [THEME_STORAGE_KEY, theme],
        );
        const page = await context.newPage();
        page.on("pageerror", (e) => problems.push(`${file}: ${e.message}`));
        const res = await page.goto(`${shot.base}${shot.path}`, { waitUntil: "networkidle" });
        if (!res?.ok()) {
          throw new Error(`${shot.base}${shot.path} answered ${res?.status()}`);
        }
        // A signed-out web page would capture the sign-in screen instead of the persona's figures.
        const landed = new URL(page.url());
        // Signed out, the web app's home redirects to the marketing site's, which has the same path.
        if (`${landed.origin}${landed.pathname}` !== `${shot.base}${shot.path}`) {
          throw new Error(`${shot.path} redirected to ${page.url()}: is the run signed in?`);
        }
        if (shot.signedIn) {
          await hydrated(page);
        }
        await page.evaluate(() => document.fonts.ready);
        // Let the entrances and the opening scene settle; the book shows each page at rest.
        await page.waitForTimeout(3500);
        if (!shot.signedIn) {
          // Marketing cards under the first screen's edge appear on the first scroll, once. Without
          // it the phone captures show a heading over an empty panel.
          await page.evaluate(() => window.scrollTo({ top: 400, behavior: "instant" }));
          await page.waitForTimeout(1500);
          await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
          await page.waitForTimeout(1500);
        }
        await page.screenshot({ path: join(OUT, file), type: "jpeg", quality: 82 });
        console.log(`ok   ${file}`);
        await context.close();
      }
    }
  }
} finally {
  await browser.close();
}
// Listed, not fatal: React recovers from a hydration error and the settled page is what is saved.
// Look at those captures before committing them.
if (problems.length > 0) {
  console.warn(`Page errors while capturing:\n${problems.join("\n")}`);
}
