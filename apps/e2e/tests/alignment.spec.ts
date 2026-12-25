import { expect, test } from "@playwright/test";
import { scanAlignment } from "../support/alignment";
import { AUTH_STATE } from "../support/auth";
import { settle, waitForHydration } from "../support/page";

/**
 * Words and icons that sit a few pixels off the edge or the line their neighbours share make a page
 * look lopsided (alignment sweep, owner 25 December 2026). `scanAlignment` says what counts. Give a
 * small borderless button on an edge `flush`, put opening rows in a card with `padding="none"`, and
 * set an icon against one line of words.
 */
const PAGES = [
  "/",
  "/app/accounts",
  "/app/accounts/history",
  "/app/budget",
  "/app/take-home",
  "/app/savings",
  "/app/pension",
  "/app/retirement",
  "/app/debt",
  "/app/mortgage",
  "/app/mortgage-estimates",
  "/app/self-assessment",
  "/app/invoicing",
  "/app/split-costs",
  "/app/business",
  "/app/profile",
  "/app/settings",
  "/tools/uk-debt-snowball-vs-avalanche-calculator",
];

for (const width of [1440, 390]) {
  test.describe(`alignment at ${width}px`, () => {
    test.use({
      storageState: AUTH_STATE,
      viewport: { width, height: 900 },
      reducedMotion: "reduce",
    });

    for (const path of PAGES) {
      test(`${path} keeps its words and icons on their neighbours' lines`, async ({ page }) => {
        await page.goto(path);
        await waitForHydration(page);
        await settle(page);
        // An error page or a redirect would have nothing out of line.
        await expect(page).toHaveURL((url) => url.pathname === path);
        await expect(page.locator("main h1").first()).toBeVisible();
        expect(await page.evaluate(scanAlignment)).toEqual([]);
      });
    }
  });
}
