import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { AUTH_STATE } from "../support/auth";
import { scanControlGaps } from "../support/controlGaps";
import type { ControlGap } from "../support/controlGaps";
import { waitForHydration } from "../support/page";
import { KNOWN_CONTROL_GAPS } from "./control-gap.known";

/**
 * Two boxes or controls that sit too close read as cramped (spacing review, owner 10 Dec 2026:
 * "Hide details" almost touching its table, the budget setup's add buttons flush under their
 * panel). Each page is measured as loaded and with its closed "Show" and "View" sections opened,
 * at desktop and phone widths. A new pair under 12px apart stacked (8px side by side) fails here.
 *
 * `control-gap.known.ts` lists the pairs that are close on purpose, each with its reason. An entry
 * no page shows any more fails too, so the list only shrinks.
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
    }
  }
  await page.waitForLoadState("networkidle");
};

// One worker runs the file in order, so the last test sees what every page test found.
test.describe.configure({ mode: "default" });

const seen = new Set<string>();
const measured = new Set<string>();

for (const width of WIDTHS) {
  test.describe(`control gaps at ${width}px`, () => {
    test.use({ storageState: AUTH_STATE, viewport: { width, height: 900 } });

    for (const path of PAGES) {
      test(`${path} keeps boxes and controls apart`, async ({ page }) => {
        await page.goto(path);
        await waitForHydration(page);
        const found = new Map<string, ControlGap>();
        for (const gap of await page.evaluate(scanControlGaps, null)) {
          found.set(key(path, width, gap), gap);
        }
        await openSections(page);
        for (const gap of await page.evaluate(scanControlGaps, null)) {
          found.set(key(path, width, gap), gap);
        }
        for (const name of found.keys()) {
          seen.add(name);
        }
        measured.add(`${path} @${width}`);
        const unexpected = [...found.entries()].flatMap(([name, gap]) =>
          Object.hasOwn(KNOWN_CONTROL_GAPS, name) ? [] : [`${name} (${gap.gap}px)`],
        );
        expect(unexpected, "boxes or controls too close together").toEqual([]);
      });
    }
  });
}

test.describe("known control gaps", () => {
  test("every listed pair is still on its page", () => {
    // A failed page test restarts the worker, which loses what was measured: the page test's own
    // failure already reports that run, so the stale check waits for a run where every page passed.
    test.skip(
      measured.size < PAGES.length * WIDTHS.length,
      "not every page was measured in this worker",
    );
    const stale = Object.keys(KNOWN_CONTROL_GAPS).filter((name) => !seen.has(name));
    expect(stale, "fixed pairs to remove from control-gap.known.ts").toEqual([]);
  });
});
