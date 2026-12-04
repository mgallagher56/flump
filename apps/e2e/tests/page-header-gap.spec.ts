import { expect, test } from "@playwright/test";
import { AUTH_STATE } from "../support/auth";
import { waitForHydration } from "../support/page";

/**
 * Every app page puts the same space between its header and the first thing under it (P13: the
 * PageBody section gap, 36px since E17 5A). A page outside PageBody, or one whose header keeps its own bottom
 * margin, shows a different gap.
 *
 * Since the W1 app look the header also takes 20px below it (approved prototype, W1 spec section 4,
 * packages/ui/src/assets/app-look/app-look.css), so the gap is 36 + 20 = 56px. Not on a short
 * landscape phone, which these widths never are.
 */
const PAGES = [
  "/app/accounts",
  "/app/budget",
  "/app/take-home",
  "/app/savings",
  "/app/pension",
  "/app/debt",
  "/app/mortgage",
];

const GAP = 56;

for (const width of [1280, 390]) {
  test.describe(`header gap at ${width}px`, () => {
    test.use({ storageState: AUTH_STATE, viewport: { width, height: 900 } });

    for (const path of PAGES) {
      test(`${path} keeps ${GAP}px under its header`, async ({ page }) => {
        await page.goto(path);
        await waitForHydration(page);
        const header = page
          .locator("main header")
          .filter({ has: page.locator("h1") })
          .first();
        await expect(header).toBeVisible();
        const gap = await header.evaluate((el) => {
          // The next element drawn after the header, wherever it sits in the tree.
          const bottom = el.getBoundingClientRect().bottom;
          let node: Element | null = el;
          while (node && !node.nextElementSibling) {
            node = node.parentElement;
          }
          let next = node?.nextElementSibling ?? null;
          while (next) {
            const display = getComputedStyle(next).display;
            // A `display: contents` wrapper draws no box of its own: its first child is drawn next.
            if (display === "contents" && next.firstElementChild) {
              next = next.firstElementChild;
              continue;
            }
            const box = next.getBoundingClientRect();
            if (box.height > 0 && display !== "none") {
              return Math.round(box.top - bottom);
            }
            next = next.nextElementSibling;
          }
          return Number.NaN;
        });
        expect(gap, `${path} header gap at ${width}px`).toBe(GAP);
      });
    }
  });
}
