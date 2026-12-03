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
const numberTokens = (text: string): Array<string> =>
  text.match(/[+−-]?£?\d[\d,.]*%?/g)?.map((t) => t.replace(/^−/, "-")) ?? [];

const workingIdToFigureId = (workingId: string): string =>
  workingId === "widget-pension-rate-share-working"
    ? "widget-card-pension"
    : workingId.replace(/-working$/, "");

const parsePoundAmounts = (text: string): Array<number> => {
  const matches = text.match(/[+−-]?£\d[\d,]*(?:\.\d{1,2})?/g) ?? [];
  return matches.map((raw) => {
    const neg = raw.startsWith("-") || raw.startsWith("−");
    const num = Number.parseFloat(raw.replaceAll(/[^0-9.]/g, ""));
    return neg ? -num : num;
  });
};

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
        await expect(trigger).toHaveAttribute("aria-label", /^How .+ (?:is|are) worked out$/);
        const workingId = await trigger.getAttribute("data-working-id");
        expect(workingId).toMatch(/^.+-working$/);
        const resolvedWorkingId = workingId as string;
        const figureId = workingIdToFigureId(resolvedWorkingId);

        const figureContainer = page.locator(`#${figureId}`);
        await expect(figureContainer).toHaveCount(1);
        const innerValue = figureContainer.locator(
          "[data-hero-value], [data-kpi-value], [data-widget-figure]",
        );
        const valueEl = (await innerValue.count()) > 0 ? innerValue.first() : figureContainer;

        // Verify the trigger button adds no vertical shift or height change to its figure box.
        const boxShift = await trigger.evaluate((btn, id) => {
          const root = document.getElementById(id);
          if (!root) {
            return null;
          }
          const target =
            root.querySelector("[data-hero-value], [data-kpi-value], [data-widget-figure]") ?? root;
          const withBtn = target.getBoundingClientRect();
          const prevDisplay = btn.style.display;
          btn.style.display = "none";
          try {
            const withoutBtn = target.getBoundingClientRect();
            return {
              yDelta: Math.abs(withBtn.y - withoutBtn.y),
              heightDelta: Math.abs(withBtn.height - withoutBtn.height),
            };
          } finally {
            btn.style.display = prevDisplay;
          }
        }, figureId);
        expect(boxShift).not.toBeNull();
        if (boxShift) {
          expect(boxShift.yDelta).toBeLessThanOrEqual(1);
          expect(boxShift.heightDelta).toBeLessThanOrEqual(1);
        }

        const displayedText = ((await valueEl.textContent()) ?? "").trim();
        const beforeBox = await trigger.boundingBox();
        expect(beforeBox).not.toBeNull();

        await trigger.click();
        const popover = page.getByTestId(resolvedWorkingId);
        const body = popover.locator("[data-figure-working-body]");
        await expect(body).toBeVisible();
        await expect(popover.getByText("How this is worked out")).toBeVisible();

        const bodyText = ((await body.textContent()) ?? "").trim();
        expect(bodyText.length).toBeGreaterThan(0);
        // Either a pound/percent equation token or formatted sentence is rendered.
        expect(numberTokens(bodyText).length).toBeGreaterThan(0);

        // Verify the popover RHS result agrees with the paired figure's displayed text.
        const eqIndex = bodyText.indexOf("=");
        const rhsText = eqIndex >= 0 ? bodyText.slice(eqIndex + 1) : bodyText;
        const dispPounds = parsePoundAmounts(displayedText);
        if (dispPounds.length > 0 && dispPounds[0] !== undefined) {
          const dispVal = dispPounds[0];
          const rhsPounds = parsePoundAmounts(rhsText);
          expect(rhsPounds.length).toBeGreaterThan(0);
          expect(
            rhsPounds.some((p) => Math.round(Math.abs(p)) === Math.round(Math.abs(dispVal))),
          ).toBe(true);
          if (dispVal < 0 && !rhsText.toLowerCase().includes("short")) {
            expect(rhsPounds.some((p) => p < 0)).toBe(true);
          }
        } else if (displayedText.includes("%")) {
          const dispPct = displayedText.match(/\d[\d.]*%/)?.[0];
          expect(dispPct).toBeDefined();
          if (dispPct) {
            expect(rhsText).toContain(dispPct);
          }
        } else {
          expect(bodyText.toLowerCase()).toContain(displayedText.toLowerCase());
        }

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
