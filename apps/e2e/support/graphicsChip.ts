import { expect } from "@playwright/test";
import type { BrowserContext, Page } from "@playwright/test";

/**
 * Makes every page of `target` say it draws WebGL with a graphics chip, so its 3D scene runs.
 * Headless Chromium draws WebGL on the processor (SwiftShader), where the power policy keeps the
 * still image (`readWebgl`, MK11): a scene took seconds to start there, and a page closed meanwhile
 * left that work in the browser, so the next test's page waited up to 10 s for it (22 Dec 2026).
 * Only for a test about the scene itself; one that lets it start ends after `sceneSettled`.
 */
export async function sayGraphicsChip(target: Page | BrowserContext): Promise<void> {
  await target.addInitScript(() => {
    type Reader = {
      getParameter: (this: unknown, name: number) => string | number | object | null;
    };
    const readers: Array<Reader> = [
      WebGLRenderingContext.prototype,
      WebGL2RenderingContext.prototype,
    ];
    for (const reader of readers) {
      const read = reader.getParameter;
      reader.getParameter = function (name) {
        // UNMASKED_RENDERER_WEBGL
        return name === 0x92_46 ? "Test graphics chip" : read.call(this, name);
      };
    }
  });
}

/**
 * Waits until the scene behind `testId` runs, or has run and been given up as too slow, so its
 * start-up work is done and none is left for the next test's page.
 */
export async function sceneSettled(
  page: Page,
  testId: "hero-stage" | "journey-stage",
): Promise<void> {
  await expect
    .poll(
      () =>
        page
          .getByTestId(testId)
          .evaluate((stage) => stage.dataset.stillReason ?? stage.dataset.scene),
      { timeout: 30_000 },
    )
    .toMatch(/^(live|slow-frames)$/);
}
