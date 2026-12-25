import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { AUTH_STATE } from "../support/auth";
import { waitForHydration } from "../support/page";

/**
 * Phone navigation marks the right page (R3 chrome). At 390 wide every signed-in app route marks
 * exactly the bottom-bar tab that owns it (the tab of an area's first page owns the whole area), or
 * no tab at all, and its own tile in the grid More opens, if it has one. No route may mark an unrelated tab or tile.
 *
 * `bar` is the bottom-bar label that must be current (or null for none). `grid` is the only tile that
 * may be current in the grid of every page, which More opens (owner, 23 December 2026).
 */
interface Case {
  path: string;
  bar: string | null;
  grid: string | null;
  /** The grid lists this page only when the page is switched on for the seeded user. */
  optional?: true;
}

const CASES: Array<Case> = [
  { path: "/", bar: "Home", grid: "Home" },
  // Accounts is not a default tab (owner, 12 Dec 2026).
  { path: "/app/accounts", bar: null, grid: "Accounts" },
  { path: "/app/accounts/history", bar: null, grid: "Accounts" },
  { path: "/app/budget", bar: "Budget", grid: "Budget" },
  { path: "/app/take-home", bar: "Income", grid: "Income" },
  // Self Assessment lives under Income; the grid lists it only when the page is switched on.
  { path: "/app/self-assessment", bar: "Income", grid: "Self Assessment", optional: true },
  { path: "/app/savings", bar: "Savings", grid: "Savings" },
  // Pension lives under Savings, whose tab stands for the area, as Income's does.
  { path: "/app/pension", bar: "Savings", grid: "Pension" },
  { path: "/app/debt", bar: null, grid: "Cards and loans" },
  { path: "/app/mortgage", bar: null, grid: "Mortgage" },
  // In the profile menu, not the grid (owner, 25 December 2026).
  { path: "/app/profile", bar: null, grid: null },
  { path: "/app/settings", bar: null, grid: null },
  { path: "/app/settings?tab=connect-ai", bar: null, grid: null },
  { path: "/app/imports", bar: null, grid: null },
  { path: "/tools", bar: null, grid: "Calculators" },
  { path: "/learn", bar: null, grid: "Money guides" },
  { path: "/learn/help", bar: null, grid: "Where to get help with money" },
];

const BAR = 'nav[aria-label="Main navigation"]';
const GRID = '[data-testid="all-features"]';

const currentLabels = (page: Page, scope: string) =>
  page
    .locator(`${scope} [aria-current="page"]`)
    .evaluateAll((els) =>
      els
        .filter((el) => el.getClientRects().length > 0)
        .map((el) => (el.textContent ?? "").replaceAll(/\s+/g, " ").trim()),
    );

/** How a bar tab draws: its fill and text colour. */
const look = (page: Page, name: string) =>
  page
    .locator(BAR)
    .getByRole("link", { name })
    .evaluate((el) => {
      const style = getComputedStyle(el);
      return `${style.backgroundColor} ${style.color}`;
    });

test.describe("phone navigation marks the current page", () => {
  test.use({
    storageState: AUTH_STATE,
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });

  for (const each of CASES) {
    test(`${each.path} marks ${each.bar ?? "no tab"} in the bar and ${each.grid ?? "nothing"} in the grid`, async ({
      page,
    }) => {
      await page.goto(each.path);
      await waitForHydration(page);
      await expect(page.locator(BAR)).toBeVisible();

      const bar = await currentLabels(page, BAR);
      expect(bar, `bottom bar current item on ${each.path}`).toEqual(each.bar ? [each.bar] : []);

      await page.locator(BAR).getByRole("button", { name: "More pages" }).tap();
      const grid = page.locator(GRID);
      await expect(grid).toBeVisible();
      const marked = await currentLabels(page, GRID);
      // Nothing but the expected tile may be current.
      expect(
        marked.filter((label) => label !== each.grid),
        `grid current tiles on ${each.path}`,
      ).toEqual([]);
      if (each.grid) {
        const tile = grid.getByRole("link", { name: each.grid, exact: true });
        if (!each.optional || (await tile.count()) > 0) {
          await expect(tile).toHaveAttribute("aria-current", "page");
        }
      }
    });
  }

  test("leaving Budget by the Housing row clears Budget as current on Mortgage", async ({
    page,
  }) => {
    // Reported in budget round 4: Budget stayed current after this client-side move.
    await page.goto("/app/budget");
    await waitForHydration(page);
    expect(await currentLabels(page, BAR)).toEqual(["Budget"]);
    await page.locator('main a[href="/app/mortgage"]').first().tap();
    await expect(page).toHaveURL(/\/app\/mortgage$/);
    await expect(page.locator(`${BAR} [aria-current="page"]`)).toHaveCount(0);
    // Read the moment Budget stops being current, not polled: the fill used to fade out, so an
    // early frame still showed Budget filled. It must already draw like Income.
    expect(await look(page, "Budget"), "Budget straight after leaving Budget").toBe(
      await look(page, "Income"),
    );
    await expect(page.getByRole("heading", { level: 1, name: "Your mortgage" })).toBeVisible();
  });

  test("a tap on More while the next page fades in opens the menu", async ({ page }) => {
    await page.goto("/");
    await waitForHydration(page);
    // Notes on <html> that the page itself was faded in, so this keeps testing a tap during it.
    await page.evaluate(() => {
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (...args) {
        if (this.tagName === "MAIN") {
          document.documentElement.dataset.pageFaded = "true";
        }
        return animate.apply(this, args);
      };
    });
    const bar = page.locator(BAR);
    const more = await bar.getByRole("button", { name: "More pages" }).boundingBox();
    if (!more) {
      throw new Error("The bottom bar has no More button");
    }
    await bar.getByRole("link", { name: "Budget" }).tap();
    await expect(page).toHaveURL(/\/app\/budget$/);
    // A finger, not `locator.tap()`, which would wait for the page to stop fading and try again.
    // Browser view transitions lost this tap: it landed on the page under the bar.
    await page.touchscreen.tap(more.x + more.width / 2, more.y + more.height / 2);
    await expect(page.locator(GRID)).toBeVisible();
    await expect(page.locator("html[data-page-faded]")).toHaveCount(1);
  });

  test("a tab tapped on one page does not look current on the next", async ({ page }) => {
    await page.goto("/");
    await waitForHydration(page);
    const bar = page.locator(BAR);
    await bar.getByRole("link", { name: "Budget" }).tap();
    await expect(page).toHaveURL(/\/app\/budget$/);
    await waitForHydration(page);

    // Move on in the app without moving the finger (as a link in the page would): the touch point
    // stays over Budget, where a touch browser keeps `:hover`.
    await bar.getByRole("button", { name: "More pages" }).dispatchEvent("click");
    const grid = page.locator(GRID);
    await grid.getByRole("link", { name: "Mortgage", exact: true }).dispatchEvent("click");
    await expect(page).toHaveURL(/\/app\/mortgage$/);

    await expect(page.locator(`${BAR} [aria-current="page"]`)).toHaveCount(0);
    // The finger is still over Budget's slot: it must draw like its neighbours, not darker.
    expect(await look(page, "Budget")).toBe(await look(page, "Income"));
  });
});
