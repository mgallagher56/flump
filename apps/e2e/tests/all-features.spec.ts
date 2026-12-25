import { expect, test } from "@playwright/test";
import { AUTH_STATE } from "../support/auth";
import { waitForHydration } from "../support/page";

/**
 * The grid of every page, from the top bar on wide screens (owner, 23 December 2026: "a full screen
 * modal on most screens, and contained on very large screens").
 */
test.describe("the All features grid", () => {
  test.use({ storageState: AUTH_STATE });

  test("reaches a page in another area with one page load, and the keyboard comes back", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/app/pension");
    await waitForHydration(page);
    const button = page.getByRole("button", { name: "All features" });
    const grid = page.getByRole("dialog", { name: "All features" });
    await button.focus();
    await page.keyboard.press("Enter");
    await expect(grid.locator('[aria-current="page"]')).toHaveText("Pension");
    await page.keyboard.press("Escape");
    await expect(grid).toBeHidden();
    await expect(button).toBeFocused();

    await button.click();
    await grid.getByRole("link", { name: "Mortgage", exact: true }).click();
    await expect(page).toHaveURL(/\/app\/mortgage$/);
    await expect(page.getByRole("heading", { level: 1, name: "Your mortgage" })).toBeVisible();
    await expect(grid).toBeHidden();
  });

  for (const { width, height, contained } of [
    { width: 1024, height: 768, contained: false },
    { width: 1799, height: 900, contained: false },
    { width: 1800, height: 1000, contained: true },
  ]) {
    test(`at ${width}px it ${contained ? "is a window of its own" : "fills the screen"}, and shows every page at once`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await page.goto("/app/debt");
      await waitForHydration(page);
      await page.getByRole("button", { name: "All features" }).click();
      const grid = page.getByRole("dialog", { name: "All features" });
      await expect(grid).toBeVisible();
      const size = () =>
        grid.evaluate((el) => {
          const { width: w, height: h } = el.getBoundingClientRect();
          return { w: Math.round(w), h: Math.round(h), hidden: el.scrollHeight - el.clientHeight };
        });
      if (contained) {
        await expect.poll(async () => (await size()).w).toBe(1120);
        expect((await size()).h).toBeLessThan(height * 0.86);
      } else {
        await expect.poll(size).toEqual({ w: width, h: height, hidden: 0 });
      }
      expect((await size()).hidden).toBe(0);
    });
  }

  // The phone's own opener: More in the bottom bar (tests/phone-chrome.spec.ts covers the rest).
  for (const { width, text, perRow } of [
    { width: 390, text: "100%", perRow: 3 },
    { width: 320, text: "100%", perRow: 2 },
    { width: 390, text: "200%", perRow: 1 },
  ]) {
    test(`on a phone ${width}px wide at ${text} text it scrolls down only, with no name cut off`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 700 });
      await page.goto("/app/debt");
      await waitForHydration(page);
      await page.addStyleTag({ content: `html { font-size: ${text}; }` });
      await page.getByRole("button", { name: "More pages" }).click();
      const grid = page.getByRole("dialog", { name: "All features" });
      await expect.poll(async () => (await grid.boundingBox())?.width).toBe(width);
      // It slides in from the left: measured on the way, everything is further left than it ends up.
      await grid.evaluate((el) =>
        Promise.all(el.getAnimations().map((animation) => animation.finished)),
      );
      const tiles = await grid.getByRole("link").evaluateAll((links) =>
        links.map((el) => {
          const box = el.getBoundingClientRect();
          return {
            name: el.textContent,
            top: Math.round(box.top),
            right: box.right,
            big: Math.min(box.width, box.height) >= 44,
            cut: el.scrollWidth > el.clientWidth,
          };
        }),
      );
      expect(tiles.filter((tile) => !tile.big || tile.cut || tile.right > width)).toEqual([]);
      const firstRow = tiles.filter((tile) => tile.top === tiles[0]?.top);
      expect(firstRow).toHaveLength(perRow);
      // The footer keeps to one line, which scrolls sideways where the text is too large for it.
      const last = grid.getByRole("button", { name: "Send feedback" });
      await last.scrollIntoViewIfNeeded();
      await expect(last).toBeInViewport({ ratio: 1 });
      const fits = await last.evaluate((el) => {
        const box = el.getBoundingClientRect();
        return {
          big: Math.min(box.width, box.height) >= 44,
          cut: el.scrollWidth > el.clientWidth,
        };
      });
      expect(fits).toEqual({ big: true, cut: false });
    });
  }

  test("on a short window the page it starts on is in view", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 500 });
    await page.goto("/learn/help");
    await waitForHydration(page);
    await page.getByRole("button", { name: "All features" }).click();
    const current = page
      .getByRole("dialog", { name: "All features" })
      .getByRole("link", { name: "Where to get help with money", exact: true });
    await expect(current).toBeFocused();
    await expect(current).toBeInViewport({ ratio: 1 });
  });

  test("is not offered below 1024px, where the side menu lists every page", async ({ page }) => {
    await page.setViewportSize({ width: 1023, height: 800 });
    await page.goto("/app/debt");
    await waitForHydration(page);
    await expect(page.getByRole("button", { name: "All features" })).toBeHidden();
  });
});
