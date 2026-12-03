import { expect, test } from "@playwright/test";
import { MARKETING_URL } from "../support/env";

/**
 * Web fonts arriving late barely move anything. The page preloads the Latin Inter and Plus Jakarta
 * Sans files, and until they arrive it draws with metric-matched fallback faces
 * (`@repo/ui/fonts.css`): Arial, or Liberation Sans on Linux, sized and spaced to the web font.
 *
 * Each font response is held for FONT_DELAY_MS, well after the first paint, and every layout shift
 * from load on is summed until the fonts are in use.
 *
 * A bound, not zero (coordinator, 1 Dec 2026): a fallback face matches the web font's width on
 * average, but each string is off by up to about 2% (104.5% to 106.6% of Arial's width), and
 * Chrome counts an inline element as shifted once it moves 3px, so a link after 150px of text can
 * still register. Zero would mean tuning faces to these pages, which the next page breaks.
 *
 * The bound comes from CI's Linux rendering (Liberation Sans, 1 Dec 2026): home 0.0000033, pricing
 * 0, so 0.001 is headroom over that noise while still catching a real reflow (before the salary
 * line's fixed break, home's dashboard grew 21px at the swap: 0.0048). It is not slack to spend: a
 * change that raises the measured shift should be fixed, not met by raising the bound. Google's
 * "good" CLS is under 0.1.
 */
const FONT_DELAY_MS = 1500;
const MAX_SHIFT = 0.001;

for (const path of ["/", "/pricing"]) {
  test(`${path}: web fonts arriving after the first paint move almost nothing`, async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    await page.route(/\.woff2(\?|$)/, async (route) => {
      await new Promise((resolve) => {
        setTimeout(resolve, FONT_DELAY_MS);
      });
      await route.continue();
    });
    await page.addInitScript(() => {
      const w = window as unknown as Record<string, unknown>;
      w.__shift = 0;
      w.__shiftSources = [] as Array<string>;
      // Kept on the window, so the reading below can take records not yet delivered.
      const observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as unknown as Array<{
          value: number;
          hadRecentInput: boolean;
          startTime: number;
          sources: Array<{
            node: Node | null;
            previousRect: DOMRectReadOnly;
            currentRect: DOMRectReadOnly;
          }>;
        }>) {
          if (entry.hadRecentInput) {
            continue;
          }
          w.__shift = (w.__shift as number) + entry.value;
          for (const { node, previousRect: a, currentRect: b } of entry.sources) {
            const el = node instanceof Element ? node : node?.parentElement;
            const box = (r: DOMRectReadOnly) =>
              `${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)}`;
            (w.__shiftSources as Array<string>).push(
              `${Math.round(entry.startTime)}ms ${el?.tagName ?? "?"}${el?.id ? `#${el.id}` : ""} ${el?.className.toString().slice(0, 40) ?? ""} ${box(a)} to ${box(b)}`,
            );
          }
        }
      });
      w.__shiftObserver = observer;
      observer.observe({ type: "layout-shift", buffered: true });
    });
    await page.goto(`${MARKETING_URL}${path}`);
    // The web fonts are in use: both families loaded, and two frames drawn with them.
    await expect
      .poll(
        () =>
          page.evaluate(
            () =>
              document.fonts.check('16px "Inter Variable"') &&
              document.fonts.check('700 16px "Plus Jakarta Sans Variable"') &&
              document.fonts.status === "loaded",
          ),
        { timeout: FONT_DELAY_MS + 10_000 },
      )
      .toBe(true);
    await page.evaluate(
      () =>
        new Promise((resolve) => {
          requestAnimationFrame(() => requestAnimationFrame(resolve));
        }),
    );
    const { shift, sources } = await page.evaluate(() => {
      const w = window as unknown as Record<string, unknown>;
      // Shifts recorded but not yet delivered to the callback count too.
      for (const entry of (
        w.__shiftObserver as PerformanceObserver
      ).takeRecords() as unknown as Array<{
        value: number;
        hadRecentInput: boolean;
      }>) {
        if (!entry.hadRecentInput) {
          w.__shift = (w.__shift as number) + entry.value;
        }
      }
      return { shift: w.__shift, sources: w.__shiftSources };
    });
    // The measured value, for setting the bound from CI's rendering.
    console.log(`${path} font-swap layout shift: ${shift}`);
    expect(shift, JSON.stringify(sources, null, 1)).toBeLessThan(MAX_SHIFT);
    await context.close();
  });
}
