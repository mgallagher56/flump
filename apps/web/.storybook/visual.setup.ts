import { afterEach, beforeAll, expect } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

/**
 * Story screenshots (apps/e2e/README.md "Visual regression"). Loaded only for a story screenshot
 * run (STORYBOOK_VISUAL=1, from scripts/visual-docker.sh), which runs just the stories tagged
 * `visual`: after each one renders and its play passes, the rendered story is compared with its
 * baseline in apps/e2e/visual/__stories__/<theme>/. Baselines come only from
 * `bun run test:visual:docker:update`.
 */
const theme = import.meta.env.VITE_SB_THEME;

beforeAll(() => {
  // The grain layer is pre-rendered noise tiles (packages/ui/src/assets/grain): it carries no
  // layout, and its speckle made every baseline several times larger. Shots are taken without it.
  const style = document.createElement("style");
  style.textContent =
    ":root, [data-theme], .dark { --grain-standard: none !important; --grain-figure: none !important; }";
  document.head.append(style);
});

afterEach(async (context) => {
  if (context.task.result?.state === "fail") {
    return;
  }
  // A story that pins its own dark theme ("... Dark") looks the same in both runs: shoot it once.
  if (theme === "dark" && /\bdark\b/i.test(context.task.name)) {
    return;
  }
  await document.fonts.ready;
  const root = document.querySelector("#storybook-root") ?? document.body;
  await expect(page.elementLocator(root)).toMatchScreenshot("story");
});
