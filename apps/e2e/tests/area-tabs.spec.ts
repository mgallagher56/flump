import { expect, test } from "@playwright/test";
import { AUTH_STATE } from "../support/auth";
import { waitForHydration } from "../support/page";

/**
 * The pages of an area are a row of links under the top bar, not a menu (owner, 23 December 2026).
 * Debt and borrowing has three pages for the seeded user.
 */
test.describe("the row of an area's pages", () => {
  test.use({ storageState: AUTH_STATE });

  test("the area opens on its first page, and the row moves between its pages", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");
    await waitForHydration(page);
    const primary = page.getByRole("navigation", { name: "Primary" });
    await primary.getByRole("link", { name: "Debt and borrowing", exact: true }).click();
    await expect(page).toHaveURL(/\/app\/debt$/);

    const row = page.getByRole("navigation", { name: "Debt and borrowing pages" });
    await expect(row.locator('[aria-current="page"]')).toHaveText("Cards and loans");
    await row.getByRole("link", { name: "Mortgage", exact: true }).click();
    await expect(page).toHaveURL(/\/app\/mortgage$/);
    await expect(row.locator('[aria-current="page"]')).toHaveText("Mortgage");
    // The area stays marked in the bar on every one of its pages.
    await expect(
      primary.getByRole("link", { name: "Debt and borrowing", exact: true }),
    ).toHaveAttribute("aria-current", "page");

    await page.goBack();
    await expect(row.locator('[aria-current="page"]')).toHaveText("Cards and loans");
  });

  for (const width of [320, 390, 1024, 1440, 1920]) {
    test(`starts in line with the page title at ${width}px, and never widens the page`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/app/debt");
      await waitForHydration(page);
      const row = page.getByRole("navigation", { name: "Debt and borrowing pages" });
      const first = await row.getByRole("link").first().boundingBox();
      const title = await page.getByRole("heading", { level: 1 }).boundingBox();
      expect(first?.height, "a full touch target").toBeGreaterThanOrEqual(44);
      expect(Math.abs((first?.x ?? 0) - (title?.x ?? -99))).toBeLessThanOrEqual(1);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ),
      ).toBeLessThanOrEqual(0);
    });
  }

  test("steps aside where the side menu lists the area's pages", async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 800 });
    await page.goto("/app/debt");
    await waitForHydration(page);
    await expect(
      page
        .getByRole("navigation", { name: "Main menu" })
        .getByRole("link", { name: "Mortgage", exact: true }),
    ).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Debt and borrowing pages" })).toBeHidden();
  });
});
