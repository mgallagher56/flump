import AxeBuilder from "@axe-core/playwright";
import { expect } from "@playwright/test";
import type { BrowserContext, Page } from "@playwright/test";

/**
 * Makes the context a browser without WebGL: a canvas gives no WebGL context, so the scene's power
 * policy (`useScenePower`) keeps the still image, reason `no-webgl`, as for such a visitor.
 *
 * Only for the axe tests in marketing-pages.spec.ts (coordinator, 1 Dec 2026), not for general use:
 * every other test keeps WebGL, and the home axe test keeps the live canvas. Headless Chromium draws
 * WebGL in software (SwiftShader): on the features index, starting the scene blocked the page for
 * 2.2s in one scroll step locally (each other step 40ms), CI's runner is about four times slower,
 * and the scene's frames then kept its CPU busy, so the axe test hit its 30s limit inside axe. The
 * page's DOM and accessibility tree are the same without WebGL apart from the canvas (checked on all
 * seven live-scene pages).
 */
export async function withoutWebgl(context: BrowserContext): Promise<void> {
  await context.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      kind: string,
      ...rest: Array<unknown>
    ) {
      if (kind === "webgl" || kind === "webgl2" || kind === "experimental-webgl") {
        return null;
      }
      return (original as (...args: Array<unknown>) => RenderingContext | null).call(
        this,
        kind,
        ...rest,
      );
    } as typeof original;
  });
}

/*
 * Condition waits for the marketing pages' motion, shared by `marketing-home.spec.ts` (where PR 985
 * wrote them) and `marketing-pages.spec.ts`: scroll inside the page, then wait until what moves has
 * stopped moving, never a fixed sleep.
 */

/**
 * Scrolls `by` pixels in `steps` steps `gap` ms apart, inside the page. Scroll events drive every
 * trigger, so this sets off what a wheel does; Playwright's wheel waits for each scroll to be
 * acknowledged, about 0.4 s a step while the scene draws, so a run of wheels took most of a
 * test's time.
 */
export async function scrollInSteps(
  page: Page,
  by: number,
  steps: number,
  gap: number,
): Promise<void> {
  await page.evaluate(
    async (run) => {
      for (let step = 0; step < run.steps; step++) {
        window.scrollBy({ top: run.by / run.steps, behavior: "instant" });
        await new Promise((resolve) => {
          setTimeout(resolve, run.gap);
        });
      }
    },
    { by, steps, gap },
  );
}

/**
 * Waits until nothing in `selector` has changed for 1.2 s (more than a changeover's beat, 0.69 s):
 * each element's opacity (times its ancestors'), place on the page, visibility and, for a counting
 * figure, its text. A moment left running or stuck moving fails at `timeout`.
 */
export async function untilStill(page: Page, selector: string, timeout = 15_000): Promise<void> {
  let last = "";
  let since = Date.now();
  await expect
    .poll(
      async () => {
        const now = await page.locator(selector).evaluateAll((els) =>
          els
            .map((el) => {
              let opacity = 1;
              for (let node: Element | null = el; node; node = node.parentElement) {
                opacity *= Number(getComputedStyle(node).opacity);
              }
              const r = el.getBoundingClientRect();
              const text = el.hasAttribute("data-count") ? el.textContent : "";
              return `${opacity.toFixed(2)},${Math.round(r.left)},${Math.round(r.top + scrollY)},${getComputedStyle(el).visibility},${text}`;
            })
            .join(";"),
        );
        if (now !== last) {
          last = now;
          since = Date.now();
        }
        return Date.now() - since;
      },
      { timeout, intervals: [200], message: `${selector} still moving` },
    )
    .toBeGreaterThanOrEqual(1200);
}

/** Scrolls from the top to the page's foot a screen at a time, re-reading its length on the way. */
export async function scrollToFoot(page: Page): Promise<void> {
  for (let guard = 0; guard < 40; guard++) {
    const left = await page.evaluate(
      () => document.documentElement.scrollHeight - window.innerHeight - window.scrollY,
    );
    if (left <= 1) {
      return;
    }
    await scrollInSteps(page, Math.min(left, 700), 4, 40);
  }
}

/** axe at WCAG 2.2 AA in the page's current theme. Returns each violation as "rule: targets". */
export async function axeViolations(page: Page): Promise<Array<string>> {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  return results.violations.map(
    (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`,
  );
}

/**
 * axe on a page whose moments have all finished, once in each theme: light, then the page switched
 * to dark in place (the theme follows the system setting live), so one load and one full scroll
 * serve both. Home's axe test uses it; the marketing-pages axe tests run one theme per test
 * (coordinator, 1 Dec 2026), since the features index's two passes after one scroll ran past the
 * test's limit on CI. Transitions are switched off first, so the new theme's colours apply at
 * once: waiting for them to end instead never returned on home, whose off-screen bands skip
 * rendering (`content-visibility: auto`), so a colour transition there never runs. axe reads only
 * the final colours. Returns each violation as "rule: targets", prefixed with its theme.
 */
export async function axeBothThemes(page: Page): Promise<Array<string>> {
  const found: Array<string> = [];
  await page.addStyleTag({ content: "*, *::before, *::after { transition: none !important; }" });
  for (const theme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: theme });
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    for (const violation of await axeViolations(page)) {
      found.push(`${theme} ${violation}`);
    }
  }
  return found;
}
