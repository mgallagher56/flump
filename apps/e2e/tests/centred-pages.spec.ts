import { expect, test } from "@playwright/test";
import { AUTH_STATE } from "../support/auth";
import { waitForHydration } from "../support/page";

test.describe("a narrower page sits in the middle, title included (owner, 25 December 2026)", () => {
  test.use({ storageState: AUTH_STATE });

  for (const [path, content] of [
    ["/app/settings?tab=connect-ai", "main [role=tabpanel] > *"],
    ["/learn/help", "main h2"],
    ["/learn/money-habits", "main h2"],
  ] as const) {
    for (const width of [1000, 1440, 1830]) {
      test(`${path} at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(path);
        await waitForHydration(page);
        if (width < 1024) {
          await page.getByRole("button", { name: "Collapse menu" }).click();
          await expect(page.getByRole("button", { name: "Expand menu" })).toBeVisible();
        }
        const box = await page.locator(content).first().boundingBox();
        const title = await page.getByRole("heading", { level: 1 }).boundingBox();
        const room = await page.locator("main").boundingBox();
        const left = (box?.x ?? 0) - (room?.x ?? 0);
        const right = (room?.width ?? 0) - left - (box?.width ?? 0);
        expect(Math.abs(left - right)).toBeLessThanOrEqual(1);
        expect(Math.abs((title?.x ?? 0) - (box?.x ?? -99))).toBeLessThanOrEqual(1);
      });
    }
  }
});

test.describe("an area's page links start where the page under them does", () => {
  test.use({ storageState: AUTH_STATE });

  for (const [path, links] of [
    ["/app/settings", "Profile pages"],
    ["/app/profile", "Profile pages"],
    ["/app/savings", /^Savings.* pages$/],
  ] as const) {
    for (const width of [390, 1120, 1440, 1830]) {
      test(`${path} at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(path);
        await waitForHydration(page);
        const first = page.getByRole("navigation", { name: links }).getByRole("link").first();
        const link = await first.boundingBox();
        const title = await page.getByRole("heading", { level: 1 }).boundingBox();
        expect(Math.abs((link?.x ?? 0) - (title?.x ?? -99))).toBeLessThanOrEqual(1);
      });
    }
  }
});
