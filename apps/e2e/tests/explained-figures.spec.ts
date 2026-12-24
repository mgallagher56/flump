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

/** The value element of a hero (HeroFigure), a strip card (KpiCard) or a section card (WidgetCard). */
const FIGURE_VALUE = "[data-hero-figure-value], [data-kpi-value], [data-widget-figure]";

/**
 * Workings whose id names no element, so their figure is the nearest one to the trigger. A hero
 * keeps its own element id ("hero-figure") while its working is named for the figure
 * ("home-net-worth-working"), and the Home pension card's rate-share working is named apart from
 * its card ("widget-card-pension"). Every other working id must name exactly one element.
 */
const WORKINGS_WITHOUT_NAMED_FIGURE: ReadonlySet<string> = new Set([
  "home-net-worth-working",
  "net-worth-history-working",
  "savings-total-working",
  "take-home-pay-working",
  "pension-total-working",
  "budget-left-over-working",
  "widget-pension-rate-share-working",
]);

/** The figure a trigger explains: the nearest ancestor of the trigger that holds a figure value. */
const FIGURE_OF_TRIGGER =
  "xpath=ancestor::*[.//*[@data-hero-figure-value or @data-kpi-value or @data-widget-figure]][1]";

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
      // Open every collapsible section first (collapsible sections spec, 9 Dec 2026): a closed
      // section keeps its content in the page, hidden, so its figures are checked open too.
      for (const toggle of await page
        .locator('[id$="-header-toggle"][aria-expanded="false"]')
        .all()) {
        await toggle.click();
      }

      const triggers = page.locator("[data-figure-working-trigger]");
      const count = await triggers.count();
      expect(count).toBeGreaterThan(0);

      for (let i = 0; i < count; i += 1) {
        const trigger = triggers.nth(i);
        await expect(trigger).toHaveAttribute("aria-label", /^How .+ (?:is|are) worked out$/);
        const workingId = await trigger.getAttribute("data-working-id");
        expect(workingId).toMatch(/^.+-working$/);
        const resolvedWorkingId = workingId ?? "";

        // A figure that carries the working's name as its element id ("budget-safe-to-spend" for
        // "budget-safe-to-spend-working") is the figure; it may sit inside another figure's card,
        // such as a hero's subline or a list total. Only the workings known to name no element
        // are paired with the nearest figure; any other missing or repeated id fails.
        const figureId = resolvedWorkingId.replace(/-working$/, "");
        const namedFigure = page.locator(`[id="${figureId}"]`);
        const namedCount = await namedFigure.count();
        expect(namedCount, `more than one element has the id "${figureId}"`).toBeLessThanOrEqual(1);
        let valueEl;
        if (namedCount === 1) {
          // Its value is a marked figure value or a [data-figure] figure inside it, else itself.
          const namedValue = namedFigure.locator(`${FIGURE_VALUE}, [data-figure]`);
          valueEl = (await namedValue.count()) > 0 ? namedValue.first() : namedFigure;
        } else {
          expect(
            WORKINGS_WITHOUT_NAMED_FIGURE.has(resolvedWorkingId),
            `no element has the id "${figureId}" for the working "${resolvedWorkingId}"`,
          ).toBe(true);
          const figureContainer = trigger.locator(FIGURE_OF_TRIGGER);
          await expect(figureContainer).toHaveCount(1);
          valueEl = figureContainer.locator(FIGURE_VALUE).first();
        }

        // Verify the trigger button adds no vertical shift or height change to its figure box.
        const triggerHandle = await trigger.elementHandle();
        const boxShift = await valueEl.evaluate((target, btn) => {
          if (!(target instanceof HTMLElement) || !(btn instanceof HTMLElement)) {
            return null;
          }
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
        }, triggerHandle);
        expect(boxShift).not.toBeNull();
        if (boxShift) {
          expect(boxShift.yDelta).toBeLessThanOrEqual(1);
          expect(boxShift.heightDelta).toBeLessThanOrEqual(1);
        }

        const displayedText = ((await valueEl.textContent()) ?? "").trim();
        // The click scrolls a trigger below the fold into view first; that scroll is not the
        // working opening, so the trigger is in view before its box is taken.
        await trigger.scrollIntoViewIfNeeded();
        const beforeBox = await trigger.boundingBox();
        expect(beforeBox).not.toBeNull();

        await trigger.click();
        // The working id names the popover's body; its title sits beside the body in the dialog.
        const popover = page.getByTestId(resolvedWorkingId);
        const body = popover.locator("[data-figure-working-body]");
        await expect(body).toBeVisible();
        await expect(
          page.getByRole("dialog", { name: "How this is worked out" }).filter({ has: popover }),
        ).toBeVisible();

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
