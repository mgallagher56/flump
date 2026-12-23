import { expect, test } from "@playwright/test";
import { AUTH_STATE } from "../support/auth";
import { waitForHydration } from "../support/page";

/**
 * What the header costs a person who tabs through it: every Tab from the start of the page to the
 * first control in the content, without Skip to content. The interaction cost run uses that link
 * (e2e README, "Interaction cost"), so this holds the header's own cost. Exact, with no headroom: a
 * control added to the bar is a stop for everyone, on every page.
 *
 * On /app/debt at 1280px: 17. Before the area tabs and the All features button (main at 688eb6a) it
 * was 13; the three pages in the row and the one button are the other four.
 */
const HEADER_STOPS = 17;

test.describe("the header with the keyboard", () => {
  test.use({ storageState: AUTH_STATE, viewport: { width: 1280, height: 800 } });

  test("takes no more Tab stops than it did", async ({ page }) => {
    await page.goto("/app/debt");
    await waitForHydration(page);
    const inContent = () =>
      page.evaluate(() => Boolean(document.activeElement?.closest("#main-content")));
    let stops = 0;
    while (!(await inContent()) && stops < 60) {
      await page.keyboard.press("Tab");
      stops += 1;
    }
    expect(stops).toBeLessThanOrEqual(HEADER_STOPS);
  });
});
