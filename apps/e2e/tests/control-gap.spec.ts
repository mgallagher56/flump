import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { AUTH_STATE } from "../support/auth";
import { scanControlGaps } from "../support/controlGaps";
import type { ControlGap } from "../support/controlGaps";
import { settle, waitForHydration } from "../support/page";
import { KNOWN_CONTROL_GAPS } from "./control-gap.known";

/**
 * Two boxes or controls that sit too close read as cramped (spacing review, owner 10 Dec 2026:
 * "Hide details" almost touching its table, the budget setup's add buttons flush under their
 * panel). Each page is measured as loaded and with its closed "Show" and "View" sections opened,
 * at desktop and phone widths. A new pair under 12px apart stacked (8px side by side) fails here.
 *
 * `control-gap.known.ts` lists the pairs that are close on purpose, each with its reason. An entry
 * its page no longer shows fails that page's test, so the list only shrinks.
 */
const PAGES = [
  "/app",
  "/app/accounts",
  "/app/accounts/history",
  "/app/budget",
  "/app/take-home",
  "/app/savings",
  "/app/pension",
  "/app/retirement",
  "/app/debt",
  "/app/mortgage",
  "/app/mortgage-estimates",
  "/app/self-assessment",
];

const WIDTHS = [1280, 390];

const key = (path: string, width: number, gap: ControlGap) =>
  `${path} @${width} ${gap.axis}: ${gap.a} -> ${gap.b}`;

/** Opens every closed "Show ..." or "View ..." section, the details a page keeps folded away. */
const openSections = async (page: Page) => {
  const closed = page.locator('main button[aria-expanded="false"]').filter({
    hasText: /^\s*(Show|View)\b/,
  });
  // By id, since each press can move or rename the others. One without an id stays closed.
  const ids = await closed.evaluateAll((buttons) => buttons.map((button) => button.id));
  for (const id of ids.filter(Boolean)) {
    const button = page.locator(`[id="${id}"]`);
    if ((await button.isVisible()) && (await button.getAttribute("aria-expanded")) === "false") {
      await button.click();
      await expect(button).toHaveAttribute("aria-expanded", "true");
    }
  }
};

for (const width of WIDTHS) {
  test.describe(`control gaps at ${width}px`, () => {
    // Sections open at once, with no fade, so nothing is measured half drawn.
    test.use({
      storageState: AUTH_STATE,
      viewport: { width, height: 900 },
      reducedMotion: "reduce",
    });

    for (const path of PAGES) {
      test(`${path} keeps boxes and controls apart`, async ({ page }) => {
        await page.goto(path);
        await waitForHydration(page);
        await settle(page);
        const found = new Map<string, ControlGap>();
        for (const gap of await page.evaluate(scanControlGaps, null)) {
          found.set(key(path, width, gap), gap);
        }
        await openSections(page);
        await settle(page);
        for (const gap of await page.evaluate(scanControlGaps, null)) {
          found.set(key(path, width, gap), gap);
        }
        const unexpected = [...found.entries()].flatMap(([name, gap]) =>
          Object.hasOwn(KNOWN_CONTROL_GAPS, name) ? [] : [`${name} (${gap.gap}px)`],
        );
        expect(unexpected, "boxes or controls too close together").toEqual([]);
        // The known list only shrinks: a listed pair this page no longer shows must be removed.
        const prefix = `${path} @${width} `;
        const stale = Object.keys(KNOWN_CONTROL_GAPS).filter(
          (name) => name.startsWith(prefix) && !found.has(name),
        );
        expect(stale, "fixed pairs to remove from control-gap.known.ts").toEqual([]);
      });
    }
  });
}
