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
 * landscape phone, which these widths never are. From md the 20px goes: the owner found the gap
 * there too big (24 Dec 2026).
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

for (const { width, gap: GAP } of [
  { width: 1280, gap: 36 },
  { width: 390, gap: 56 },
]) {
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

/** The least height of a header with bubbles beside its title, so what follows starts below them. */
const LEAST = 72;

/**
 * From md every page's title starts at one height (owner, 22 Dec 2026), and its header ends with its
 * words. A 128px floor once held every page's first card at one height too, and left 130px of
 * nothing under a title with no description (owner, 24 Dec 2026).
 * Measured from the top of `main`: in an area with more than one page the row of its pages sits
 * above it (owner, 23 Dec 2026), and is there on every page of that area.
 */
test.describe("one height for titles, and no empty room under them", () => {
  test.use({ storageState: AUTH_STATE, viewport: { width: 1280, height: 900 } });

  test("the title is where it is on Accounts, and the header ends with its words", async ({
    page,
  }) => {
    const place = async (path: string) => {
      await page.goto(path);
      await waitForHydration(page);
      const header = page.locator("main header:has(h1)").first();
      await expect(header).toBeVisible();
      return await header.evaluate((el) => {
        const top = el.closest("main")?.getBoundingClientRect().top ?? Number.NaN;
        const box = el.getBoundingClientRect();
        const words = [...el.querySelectorAll("h1, p, a, button")].map(
          (part) => part.getBoundingClientRect().bottom,
        );
        return {
          title: Math.round((el.querySelector("h1")?.getBoundingClientRect().top ?? 0) - top),
          height: Math.round(box.height),
          words: Math.round(Math.max(...words) - box.top),
        };
      });
    };
    const accounts = await place("/app/accounts");
    for (const path of ["/", ...PAGES]) {
      const { title, height, words } = await place(path);
      expect(title, `${path} title`).toBe(accounts.title);
      expect(height, `${path} header's height`).toBeLessThanOrEqual(Math.max(LEAST, words) + 1);
    }
  });
});
