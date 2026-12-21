import type { Page } from "@playwright/test";
import { isTransparentColour } from "@repo/ui/testing";

declare global {
  interface Window {
    // Set on the page by defineColourHelpers, for code that runs inside page.evaluate.
    flumpIsTransparentColour?: typeof isTransparentColour;
  }
}

/**
 * Puts `isTransparentColour` from @repo/ui/testing on the page as `flumpIsTransparentColour`, so
 * checks inside `page.evaluate` use the one rule for transparent fills. Chromium since Playwright
 * 1.66 writes transparent oklch tokens as `oklch(0 0 0 / 0)`, which a plain string compare with
 * `rgba(0, 0, 0, 0)` misses. Call it after each navigation and before the evaluate that needs it.
 * A devtools evaluate, so the page's Content Security Policy does not block it.
 */
export async function defineColourHelpers(page: Page): Promise<void> {
  await page.evaluate(`window.flumpIsTransparentColour = ${isTransparentColour.toString()};`);
}
