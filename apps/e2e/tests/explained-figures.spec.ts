import { expect, test } from "@playwright/test";
import { AUTH_STATE } from "../support/auth";
import { waitForHydration } from "../support/page";

const ROUTES = [
  "/",
  "/app/accounts",
  "/app/accounts/history",
  "/app/budget",
  "/app/take-home",
  "/app/debt",
  "/app/savings",
  "/app/pension",
] as const;

/**
 * Normalises numbers for loose total-vs-displayed matching (for instance "£1,234" or "8%").
 */
const numberTokens = (text: string): string[] =>
  text.match(/[£−-]?\d[\d,.]*%?/g)?.map((t) => t.replace(/^−/, "-")) ?? [];

test.describe("Explained figures (G15 / W5)", () => {
  test.use({ storageState: AUTH_STATE, viewport: { width: 1280, height: 900 } });

  test("budget overview removes the E16 budget-equation chip in favour of FigureWorking", async ({
    page,
  }) => {
    await page.goto("/app/budget");
    await waitForHydration(page);
    await expect(page.getByTestId("budget-equation")).toHaveCount(0);
    await expect(page.locator("[data-figure-working-trigger]").first()).toBeVisible();
  });

  for (const route of ROUTES) {
    test(`every rendered FigureWorking trigger on ${route} opens without shifting layout, shows total, and returns focus on Escape`, async ({
      page,
    }) => {
      await page.goto(route);
      await waitForHydration(page);

      const triggers = page.locator("[data-figure-working-trigger]");
      const count = await triggers.count();
      expect(count).toBeGreaterThan(0);

      for (let i = 0; i < count; i += 1) {
        const trigger = triggers.nth(i);
        await expect(trigger).toHaveAttribute("aria-label", /^How .+ is worked out$/);
        const beforeBox = await trigger.boundingBox();
        expect(beforeBox).not.toBeNull();

        await trigger.click();
        const body = page.locator("[data-figure-working-body]");
        await expect(body).toBeVisible();
        await expect(page.getByText("How this is worked out")).toBeVisible();

        const bodyText = (await body.textContent()) ?? "";
        expect(bodyText.trim().length).toBeGreaterThan(0);
        // Either a pound/percent equation token or formatted sentence is rendered.
        expect(numberTokens(bodyText).length).toBeGreaterThan(0);

        const openBox = await trigger.boundingBox();
        expect(openBox).not.toBeNull();
        if (beforeBox && openBox) {
          expect(Math.abs(openBox.x - beforeBox.x)).toBeLessThanOrEqual(1);
          expect(Math.abs(openBox.y - beforeBox.y)).toBeLessThanOrEqual(1);
        }

        await page.keyboard.press("Escape");
        await expect(body).toBeHidden();
        await expect(trigger).toBeFocused();
      }
    });
  }
});
