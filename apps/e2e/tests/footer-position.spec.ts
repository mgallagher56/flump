import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { AUTH_STATE } from "../support/auth";
import { waitForHydration } from "../support/page";

/**
 * A page shorter than the screen still ends with its footer at the foot of the screen (owner, 23
 * December 2026). The window is taller than the page's content, so the footer only gets there if
 * the layout puts it there.
 */
const HEIGHT = 3000;

/** How far the footer's bottom edge sits from the bottom of the document and of the window. */
async function footerGaps(page: Page, path: string) {
  await page.goto(path);
  await waitForHydration(page);
  // By element: a signed-out page draws its footer inside <main>, where it is no landmark.
  const footer = page.locator("footer").last();
  await expect(footer).toBeVisible();
  return await footer.evaluate((el) => {
    const bottom = el.getBoundingClientRect().bottom + window.scrollY;
    return {
      belowFooter: Math.round(document.documentElement.scrollHeight - bottom),
      fromScreenFoot: Math.round(window.innerHeight - bottom),
    };
  });
}

const AT_THE_FOOT = { belowFooter: 0, fromScreenFoot: 0 };

test.describe("footer on a short page, signed in", () => {
  test.use({ storageState: AUTH_STATE, viewport: { width: 390, height: HEIGHT } });

  test("the app footer ends at the bottom of the screen", async ({ page }) => {
    expect(await footerGaps(page, "/app/accounts/history")).toEqual(AT_THE_FOOT);
  });
});

test.describe("footer on a short page, beside the tablet's side menu", () => {
  test.use({ storageState: AUTH_STATE, viewport: { width: 800, height: HEIGHT } });

  test("the footer ends at the bottom of the screen, and the menu at the footer", async ({
    page,
  }) => {
    expect(await footerGaps(page, "/app/accounts/history")).toEqual(AT_THE_FOOT);
    const menu = await page.locator("nav[data-side-menu]").boundingBox();
    const footer = await page.locator("footer").last().boundingBox();
    expect(Math.round((menu?.y ?? 0) + (menu?.height ?? 0))).toBe(Math.round(footer?.y ?? -1));
  });
});

test.describe("footer on a short page, signed out", () => {
  test.use({ viewport: { width: 1280, height: HEIGHT } });

  test("the calculators footer ends at the bottom of the screen", async ({ page }) => {
    expect(await footerGaps(page, "/tools")).toEqual(AT_THE_FOOT);
  });
});
