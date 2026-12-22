import { afterEach, beforeAll, expect } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

/**
 * Story screenshots (apps/e2e/README.md "Visual regression"). Loaded only for a story screenshot
 * run (STORYBOOK_VISUAL=1, from scripts/visual-docker.sh), which runs just the stories tagged
 * `visual`: after each one renders and its play passes, the rendered story is compared with its
 * baseline in apps/e2e/visual/__stories__/<theme>/ (one flat folder per theme). Baselines come only from
 * `bun run test:visual:docker:update`.
 */
const theme: unknown = import.meta.env.VITE_SB_THEME;

beforeAll(() => {
  // The grain layer is pre-rendered noise tiles (packages/ui/src/assets/grain): it carries no
  // layout, and its speckle made every baseline several times larger. Shots are taken without it.
  const style = document.createElement("style");
  style.textContent =
    ":root, [data-theme], .dark { --grain-standard: none !important; --grain-figure: none !important; }";
  document.head.append(style);
});

/**
 * Stories shot as their first screen only. The marketing home journey reacts to how much of it is
 * on screen, in script (scroll triggers, the 3D scene and stop moments start within a few screens
 * of the viewport, after a debounce), so a page-high viewport is a state no visitor sees and its
 * picture changed from run to run. Its whole page is covered by the marketing-home page shot
 * (apps/e2e/visual/pages.spec.ts), which scrolls a normal viewport.
 */
const FIRST_SCREEN_ONLY = [/^6-pages-marketing-homepage--/];

/** Two frames, so layout and any resize handlers have caught up with a viewport change. */
const settle = (): Promise<void> =>
  new Promise((done) => {
    requestAnimationFrame(() => requestAnimationFrame(() => done()));
  });

const VIEWPORT_UNIT = /\d(?:s|l|d)?v(?:h|w|min|max|b|i)\b/;
const CUSTOM_PROPERTY = /var\(\s*(--[\w-]+)/g;
const SIZE_PROPS = [
  "height",
  "min-height",
  "max-height",
  "top",
  "bottom",
  "margin-top",
  "margin-bottom",
  "padding-top",
  "padding-bottom",
  "row-gap",
  "grid-template-rows",
  "grid-auto-rows",
];

/** Every style rule in the document's sheets, nested ones included. */
function styleRules(): Array<CSSStyleRule> {
  const found: Array<CSSStyleRule> = [];
  const visit = (rules: CSSRuleList): void => {
    for (const rule of Array.from(rules)) {
      if (rule instanceof CSSStyleRule) {
        found.push(rule);
      }
      if (rule instanceof CSSGroupingRule) {
        visit(rule.cssRules);
      }
    }
  };
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      visit(sheet.cssRules);
    } catch {
      // A cross-origin sheet cannot be read; Storybook serves every sheet from its own origin.
    }
  }
  return found;
}

/**
 * Pins every size the stylesheets give in viewport units, directly or through a custom property
 * that holds them (the home journey's --journey-* sizes), on elements inside `root`, to its value
 * now, so growing the viewport for the shot leaves the layout as it is at the normal viewport.
 * Only those few rules are matched against the story: matching every rule held the browser's main
 * thread long enough for the next story file's frame to time out. Returns a function that takes
 * the pins off again.
 */
function pinViewportSizes(root: Element): () => void {
  const rules = styleRules();
  const viewportVars = new Set<string>();
  for (const rule of rules) {
    for (const name of Array.from(rule.style)) {
      if (name.startsWith("--") && VIEWPORT_UNIT.test(rule.style.getPropertyValue(name))) {
        viewportVars.add(name);
      }
    }
  }
  const followsViewport = (value: string): boolean =>
    VIEWPORT_UNIT.test(value) ||
    Array.from(value.matchAll(CUSTOM_PROPERTY)).some((match) => viewportVars.has(match[1] ?? ""));

  const pinned: Array<{ element: HTMLElement; prop: string; before: string; priority: string }> =
    [];
  for (const rule of rules) {
    const props = SIZE_PROPS.filter((prop) => followsViewport(rule.style.getPropertyValue(prop)));
    if (props.length === 0) {
      continue;
    }
    let matches: Array<Element>;
    try {
      matches = [root, ...Array.from(root.querySelectorAll(rule.selectorText))].filter((el) =>
        el.matches(rule.selectorText),
      );
    } catch {
      // A selector querySelectorAll cannot take (a nested rule's "&"): nothing to pin from it.
      continue;
    }
    for (const element of matches) {
      if (!(element instanceof HTMLElement)) {
        continue;
      }
      const computed = getComputedStyle(element);
      for (const prop of props) {
        pinned.push({
          element,
          prop,
          before: element.style.getPropertyValue(prop),
          priority: element.style.getPropertyPriority(prop),
        });
        element.style.setProperty(prop, computed.getPropertyValue(prop), "important");
      }
    }
  }
  return () => {
    for (const { element, prop, before, priority } of pinned.reverse()) {
      element.style.setProperty(prop, before, priority);
    }
  };
}

afterEach(async (context) => {
  if (context.task.result?.state === "fail") {
    return;
  }
  // A story named "... Dark" pins `globals: { theme: "dark" }` (all 70 do, 4 December 2026), so it
  // looks the same in both runs: shoot it once. Give a dark-named story that does not pin the
  // theme another name, or it loses its dark shot.
  if (theme === "dark" && /\bdark\b/i.test(context.task.name)) {
    return;
  }
  await document.fonts.ready;
  const root = document.querySelector("#storybook-root") ?? document.body;
  // The story renders in an iframe sized to the test viewport, and Chromium paints only what is
  // inside it: an element shot of a taller story came out blank outside one viewport-high window
  // (wherever the play had scrolled to). So grow the viewport to the story's full height and go
  // back to the top before the shot, then restore it for the next story. Sizes written in viewport
  // units (min-height 100vh, the home journey's stops) are first pinned to what they are at the
  // normal viewport, as a full-page shot keeps them, or the page would grow with the viewport.
  const { innerWidth: width, innerHeight: height } = window;
  const { meta } = context.task;
  const storyId = "storyId" in meta && typeof meta.storyId === "string" ? meta.storyId : "";
  if (root instanceof HTMLElement && FIRST_SCREEN_ONLY.some((id) => id.test(storyId))) {
    window.scrollTo(0, 0);
    const { maxHeight, overflow } = root.style;
    root.style.maxHeight = `${height}px`;
    root.style.overflow = "hidden";
    try {
      await expect(page.elementLocator(root)).toMatchScreenshot("story", {
        screenshotOptions: { animations: "disabled", caret: "hide" },
      });
    } finally {
      root.style.maxHeight = maxHeight;
      root.style.overflow = overflow;
    }
    return;
  }
  // A panel still opening is not yet its full height, and the shot runs animations to their end:
  // finish them before measuring, or the picture stops where the panel had got to.
  for (const animation of document.getAnimations()) {
    if (animation.effect?.getComputedTiming().endTime !== Infinity) {
      animation.finish();
    }
  }
  const unpin = pinViewportSizes(root);
  // The shot covers the root's box, so that is the height to fit. Measure again after each resize,
  // in case something the pins did not reach still follows the viewport.
  let shotHeight = height;
  for (let attempt = 0; attempt < 3; attempt++) {
    const needed = Math.ceil(root.getBoundingClientRect().height);
    if (needed <= shotHeight) {
      break;
    }
    shotHeight = needed;
    await page.viewport(width, shotHeight);
    await settle();
  }
  if (Math.ceil(root.getBoundingClientRect().height) > shotHeight) {
    await page.viewport(width, height);
    unpin();
    throw new Error(
      `${context.task.name}: the story keeps growing with the viewport, so it cannot be shot whole. ` +
        "Find the size that follows the viewport and add its property to SIZE_PROPS in visual.setup.ts.",
    );
  }
  window.scrollTo(0, 0);
  try {
    // As the page shots do (apps/e2e/playwright.visual.config.ts): animations run to their end
    // state and the caret is hidden, so a story mid-animation never differs from its baseline.
    await expect(page.elementLocator(root)).toMatchScreenshot("story", {
      screenshotOptions: { animations: "disabled", caret: "hide" },
    });
  } finally {
    if (shotHeight !== height) {
      await page.viewport(width, height);
    }
    unpin();
  }
});
