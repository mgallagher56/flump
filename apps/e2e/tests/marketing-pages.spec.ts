import { expect, test as base } from "@playwright/test";
import type { Browser, Page } from "@playwright/test";
import { MARKETING_URL } from "../support/env";
import { sayGraphicsChip, sceneSettled } from "../support/graphicsChip";
import { holdIdle, motionRangeEntered, releaseIdle } from "../support/idleHold";
import { axeViolations, scrollToFoot, untilStill } from "../support/marketingMotion";
import { WEBGL_PROJECT, WEBGL_TAG } from "../support/webglLane";

/**
 * The files of an area page's charts and calculators, which load after the page (`utils/latePart.tsx`
 * in apps/marketing). Each is named, so any other late script still fails, the motion library above all.
 */
const LATE_PART =
  /\/assets\/(AmountBars|AreaCharts|BarChart|CurrencyInput|ExampleInset|ExampleLines|LineChart|SplitBar|TryItSection|UnverifiedLabel|ring|selfEmployedExample)-[\w-]+\.js$/;

/**
 * WebGL is off in this spec's browsers, except in the WebGL project (support/webglLane.ts), which
 * runs the tests tagged WEBGL_TAG one at a time after the rest. Headless Chromium draws WebGL in
 * software: a live scene froze its page for seconds and kept the runner's CPU busy until the power
 * policy gave up on it, so the test beside it was starved (10 Dec 2026, MK14 below timed out after
 * 29.5 s of slow steps). Tagged: the tests where a scene runs, and every test that checks three.js
 * does not load, which only means something when the browser has WebGL. The project's pages say they
 * have a graphics chip, or the power policy would keep every scene still (support/graphicsChip.ts).
 */
const test = base.extend<object, object>({
  launchOptions: [
    async ({ launchOptions }, use, workerInfo) => {
      await use(
        workerInfo.project.name === WEBGL_PROJECT
          ? launchOptions
          : { ...launchOptions, args: [...(launchOptions.args ?? []), "--disable-3d-apis"] },
      );
    },
    { scope: "worker" },
  ],
  browser: [
    async ({ browser }, use, workerInfo) => {
      if (workerInfo.project.name === WEBGL_PROJECT) {
        const open = browser.newContext.bind(browser);
        browser.newContext = async (options) => {
          const context = await open(options);
          await sayGraphicsChip(context);
          return context;
        };
      }
      await use(browser);
    },
    { scope: "worker" },
  ],
});

declare global {
  interface Window {
    /** The data-motion attribute as the body first appeared, recorded by an init script. */
    motionAtBody?: string | null;
  }
}

/*
 * The marketing pages built to the approved prototypes after the home page (OTHER-PAGES-PLAN
 * section 5, slices P0 to P3), one row per page, by scene level:
 *
 * - `live` (S1: features, areas, AI connection): still glass orbs in the first band that go live
 *   with three.js where the power policy allows, stopped by the header's "Reduce motion";
 * - `still` (S0: pricing, preview, security, contact, not found): still orbs only, three.js never
 *   reachable, nothing moving on its own, so no pause control; entrances play once;
 * - `legal` (terms, privacy, cookies, accessibility): still orbs in the header band only and no
 *   script after first paint, so neither GSAP nor three.js ever loads.
 *
 * These checks follow the standing rules, not any layout: the page with no JavaScript, reduced
 * motion, the header's "Reduce motion", what loads, a full scroll with no error at three
 * widths, and axe in both themes once every moment has finished. The built marketing site is the
 * one the smoke suite starts.
 */

type SceneLevel = "live" | "still" | "legal";

interface PageRow {
  name: string;
  path: string;
  /** The h1, as the approved prototype has it. */
  h1: string;
  scene: SceneLevel;
  /** How many children of `main` the page has at least (its bands). */
  bands: number;
  /** The page's decoration, as the server renders it: a selector and its glass orb count. */
  orbs: { selector: string; count: number };
}

const HERO_ORBS = { selector: '[data-testid="hero-stage"]', count: 4 } as const;
const LEGAL_ORBS = { selector: "[data-legal-orbs]", count: 3 } as const;

const PAGES: ReadonlyArray<PageRow> = [
  { name: "features index", path: "/features", h1: "Everything Flump does" },
  { name: "accounts", path: "/features/accounts", h1: "Accounts and net worth" },
  { name: "budget", path: "/features/budget", h1: "Budget and breathing room" },
  { name: "pay", path: "/features/pay", h1: "Income and take-home pay" },
  {
    name: "savings and retirement",
    path: "/features/savings-and-pension",
    h1: "Savings and retirement",
  },
  { name: "debt and borrowing", path: "/features/debt-and-borrowing", h1: "Debt and borrowing" },
  { name: "Connect AI", path: "/features/ai-connection", h1: "Connect AI" },
]
  .map((row): PageRow => ({ ...row, scene: "live", bands: 3, orbs: HERO_ORBS }))
  .concat([
    { name: "pricing", path: "/pricing", h1: "Pricing", scene: "still", bands: 2, orbs: HERO_ORBS },
    {
      name: "security",
      path: "/security",
      h1: "Security and privacy",
      scene: "still",
      bands: 3,
      orbs: HERO_ORBS,
    },
    {
      name: "how we check our figures",
      path: "/how-we-check-our-figures",
      h1: "How we check our figures",
      scene: "still",
      bands: 5,
      orbs: HERO_ORBS,
    },
    {
      name: "contact",
      path: "/contact",
      h1: "Contact Flump",
      scene: "still",
      bands: 2,
      orbs: HERO_ORBS,
    },
    {
      name: "not found",
      path: "/not-a-page",
      h1: "We cannot find that page",
      scene: "still",
      bands: 1,
      orbs: { selector: '[data-testid="not-found-orb"]', count: 1 },
    },
    {
      name: "terms",
      path: "/terms",
      h1: "Terms of use",
      scene: "legal",
      bands: 1,
      orbs: LEGAL_ORBS,
    },
    {
      name: "privacy",
      path: "/privacy",
      h1: "Privacy notice",
      scene: "legal",
      bands: 1,
      orbs: LEGAL_ORBS,
    },
    {
      name: "cookies",
      path: "/cookies",
      h1: "Cookies and browser storage",
      scene: "legal",
      bands: 1,
      orbs: LEGAL_ORBS,
    },
    {
      name: "accessibility",
      path: "/accessibility",
      h1: "Accessibility statement",
      scene: "legal",
      bands: 1,
      orbs: LEGAL_ORBS,
    },
  ]);

/** Text only three.js's renderer holds, so a script that has it is three.js however it is named. */
const THREE_MARKER = "WebGLRenderer";

/** Everything a band's moment brings in: still once every moment has finished. */
const MOMENT_PARTS = "main :is(h1, h2, h3, p, li, figure, [data-arrive-item], [data-deal-item])";

async function openPage(
  browser: Browser,
  path: string,
  options: Parameters<Browser["newContext"]>[0],
): Promise<Page> {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  await page.goto(`${MARKETING_URL}${path}`);
  return page;
}

/*
 * The close on the area and AI connection pages (`TicketClose`): prototype 10's gathered stack of
 * the home hero's pieces (owner, 28 Nov 2026), each piece tagged "Example" in real text, still
 * under reduced motion. The features index has no close.
 */
for (const row of PAGES.filter((page) => page.path.startsWith("/features/"))) {
  test(`marketing ${row.name}: the close shows the gathered stack, still under reduced motion`, async ({
    browser,
  }) => {
    const page = await openPage(browser, row.path, {
      reducedMotion: "reduce",
      viewport: { width: 1280, height: 900 },
    });
    const close = page.getByTestId("feature-final-cta");
    await close.scrollIntoViewIfNeeded();
    const stack = close.locator("[data-close-stack]");
    await expect(stack).toBeVisible();
    await expect(stack).toHaveAttribute("aria-hidden", "true");
    await expect(stack.locator("[data-close-piece]")).toHaveCount(6);
    await expect(stack.getByText("Example", { exact: true })).toHaveCount(6);
    const places = () =>
      stack
        .locator("[data-close-piece]")
        .evaluateAll((els) =>
          els.map(
            (el) => `${el.hasAttribute("style")} ${JSON.stringify(el.getBoundingClientRect())}`,
          ),
        );
    const before = await places();
    await untilStill(page, "[data-close-piece]");
    expect(await places()).toEqual(before);
    expect(before.every((place) => place.startsWith("false "))).toBe(true);
    await page.context().close();
  });
}

/*
 * The soft cards' corners, from the radius tokens (STYLE-GUIDE section 5; coordinator, 28 Nov
 * 2026): the close card `showcase` (28px), the "What you see" cards and the Connect AI use cards `panel` (20px), the
 * features groups and goal cards `tray` (24px; the prototype's goal cards are 22px).
 */
const CORNERS: ReadonlyArray<{ path: string; card: string; selector: string; px: number }> = [
  {
    path: "/features",
    card: "feature group",
    selector: "section[aria-labelledby^='group-']",
    px: 24,
  },
  { path: "/features", card: "goal card", selector: "#start-here [data-arrive-item] > *", px: 24 },
  { path: "/features/pay", card: "fact card", selector: "#what-you-see li > *", px: 20 },
  {
    path: "/features/pay",
    card: "close card",
    selector: "[data-testid='feature-final-cta']",
    px: 28,
  },
  {
    path: "/features/ai-connection",
    card: "use card",
    selector: "#what-you-can-do li > *",
    px: 20,
  },
  {
    path: "/features/ai-connection",
    card: "close card",
    selector: "[data-testid='feature-final-cta']",
    px: 28,
  },
];

for (const corner of CORNERS) {
  test(`marketing ${corner.path}: the ${corner.card} has a ${corner.px}px corner`, async ({
    browser,
  }) => {
    const page = await openPage(browser, corner.path, {
      reducedMotion: "reduce",
      viewport: { width: 1280, height: 900 },
    });
    const radii = await page
      .locator(corner.selector)
      .evaluateAll((els) => els.map((el) => getComputedStyle(el).borderTopLeftRadius));
    expect(radii.length).toBeGreaterThan(0);
    expect(new Set(radii)).toEqual(new Set([`${corner.px}px`]));
    await page.context().close();
  });
}

/*
 * No invite request anywhere: every page has no "Request an invite" text and no link to the contact page's old `#beta` section, and the home
 * page is checked here too since its spec is about motion and layout.
 */
const OTHER_PATHS = [
  "/",
  "/pricing",
  "/contact",
  "/security",
  "/how-we-check-our-figures",
  "/privacy",
  "/terms",
  "/cookies",
  "/accessibility",
  "/not-a-page",
] as const;

async function expectNoInviteRequest(page: Page): Promise<void> {
  await expect(page.getByText(/request an invite/i)).toHaveCount(0);
  await expect(page.locator('a[href*="#beta"]')).toHaveCount(0);
  await expect(page.locator("#beta")).toHaveCount(0);
}

for (const path of OTHER_PATHS) {
  test(`marketing ${path}: no invite request and no link to #beta`, async ({ browser }) => {
    const page = await openPage(browser, path, {
      reducedMotion: "reduce",
      viewport: { width: 1280, height: 900 },
    });
    await expect(page.locator("main")).toBeVisible();
    await expectNoInviteRequest(page);
    await page.context().close();
  });
}

/*
 * The background bubbles are glass orbs like the journey's, not flat circles with a rim line
 * (owner, 28 Nov 2026): every bubble on the home page, an area page and the AI connection page
 * draws its glass layers (highlight, sheen, caustic and body, one radial gradient each) and no
 * 1px inset ring, in both themes.
 */
for (const theme of ["light", "dark"] as const) {
  test(`marketing bubble fields in ${theme}: glass layers and no rim line`, async ({ browser }) => {
    const context = await browser.newContext({
      colorScheme: theme,
      reducedMotion: "reduce",
      viewport: { width: 1440, height: 900 },
    });
    const page = await context.newPage();
    for (const path of ["/", "/features/pay", "/features/ai-connection"]) {
      await page.goto(`${MARKETING_URL}${path}`);
      const looks = await page.locator("[data-bubble-field] span").evaluateAll((els) =>
        els.map((el) => {
          const style = getComputedStyle(el);
          return {
            layers: style.backgroundImage.split("radial-gradient(").length - 1,
            ring: /0px 0px 0px 1px inset|inset 0px 0px 0px 1px/.test(style.boxShadow),
          };
        }),
      );
      expect(looks.length, path).toBeGreaterThan(2);
      expect(
        looks.filter((look) => look.ring || look.layers < 4),
        path,
      ).toEqual([]);
    }
    await context.close();
  });
}

for (const row of PAGES) {
  test.describe(`marketing ${row.name}`, () => {
    if (row.scene === "live") {
      test("offers Get started in the hero and the close, and nothing else", async ({
        browser,
      }) => {
        const page = await openPage(browser, row.path, {
          reducedMotion: "reduce",
          viewport: { width: 1280, height: 900 },
        });
        await expectNoInviteRequest(page);
        const heroLinks = page.locator("main > :first-child [data-lit-ctas] a");
        await expect(heroLinks).toHaveText(["Get started"]);
        await expect(heroLinks.first()).toHaveAttribute("href", /\/signup$/);
        await expect(heroLinks.first()).toHaveAttribute("data-variant", "primary");
        // The features index has no close.
        if (row.path !== "/features") {
          const close = page.getByTestId("feature-final-cta");
          await expect(close.getByRole("link")).toHaveText(["Get started"]);
        }
        await page.context().close();
      });
    }

    test("is complete with no JavaScript: every band in reading order, nothing waiting to fade in, the still orbs in the hero (MK1, MK11)", async ({
      browser,
    }) => {
      const page = await openPage(browser, row.path, {
        javaScriptEnabled: false,
        viewport: { width: 390, height: 844 },
      });
      await expect(page.getByRole("heading", { level: 1, name: row.h1 })).toBeVisible();
      const tops = await page
        .locator("main > *")
        .evaluateAll((bands) => bands.map((band) => band.getBoundingClientRect().top));
      expect(tops.length).toBeGreaterThanOrEqual(row.bands);
      expect([...tops].sort((a, b) => a - b)).toEqual(tops);
      const faded = await page
        .locator("main h2, main h3, main p, main li")
        .evaluateAll((els) => els.filter((el) => Number(getComputedStyle(el).opacity) < 1).length);
      expect(faded).toBe(0);
      const orbs = page.locator(row.orbs.selector);
      await expect(orbs).toHaveAttribute("aria-hidden", "true");
      await expect(orbs.locator("[data-glass-orb]")).toHaveCount(row.orbs.count);
      if (row.orbs === HERO_ORBS) {
        await expect(orbs).toHaveAttribute("data-scene", "still");
      }
      await expect(page.locator("canvas")).toHaveCount(0);
      await page.context().close();
    });

    test(
      "with reduced motion loads no motion library and is still, with no pause control (MK12, MK14)",
      { tag: WEBGL_TAG },
      async ({ browser }) => {
        const context = await browser.newContext({
          reducedMotion: "reduce",
          viewport: { width: 1280, height: 900 },
        });
        // Listening before the page loads, so no request made on the way is missed.
        const scripts: Array<string> = [];
        context.on("request", (request) => {
          if (request.resourceType() === "script") {
            scripts.push(request.url());
          }
        });
        const page = await context.newPage();
        await page.goto(`${MARKETING_URL}${row.path}`);
        const preloaded = await page
          .locator('script[src], link[rel="modulepreload"]')
          .evaluateAll((els) =>
            els.map(
              (el) =>
                new URL(el.getAttribute("src") ?? el.getAttribute("href") ?? "", location.href)
                  .href,
            ),
          );
        await scrollToFoot(page);
        await page.waitForLoadState("networkidle");
        // Only the first-load scripts and the late parts: GSAP and three.js never download.
        expect(scripts.filter((url) => !preloaded.includes(url) && !LATE_PART.test(url))).toEqual(
          [],
        );
        await expect(page.locator("canvas")).toHaveCount(0);
        if (row.orbs === HERO_ORBS) {
          await expect(page.getByTestId("hero-stage")).toHaveAttribute("data-scene", "still");
        }
        await expect(page.locator("[data-enhanced]")).toHaveCount(0);
        // The system setting wins: the header's "Reduce motion" shows on, disabled, and says why.
        const reduce = page.getByRole("banner").getByRole("button", { name: "Reduce motion" });
        await expect(reduce).toHaveAttribute("aria-pressed", "true");
        await expect(reduce).toHaveAttribute("aria-disabled", "true");
        await expect(reduce).toHaveAccessibleDescription("On in your device settings");
        // Pressing it changes nothing (aria-disabled keeps it reachable, so the press is dispatched).
        await reduce.dispatchEvent("click");
        await expect(page.locator("html")).not.toHaveAttribute("data-motion", "reduce");
        await expect(reduce).toHaveAttribute("aria-pressed", "true");
        await expect(page.getByRole("button", { name: /^(Pause|Play) animation$/ })).toHaveCount(0);
        await page.context().close();
      },
    );

    if (row.scene === "live") {
      test(
        "the header's Reduce motion is reached by Tab and stops all ambient motion at once (MK14)",
        { tag: WEBGL_TAG },
        async ({ browser }) => {
          const page = await openPage(browser, row.path, {
            viewport: { width: 1280, height: 900 },
          });
          const reduce = page.getByRole("banner").getByRole("button", { name: "Reduce motion" });
          await expect(reduce).toHaveAttribute("aria-pressed", "false");
          // The scene has started, so the press below has a scene to stop.
          await sceneSettled(page, "hero-stage");
          for (let i = 0; i < 30; i++) {
            await page.keyboard.press("Tab");
            if (await reduce.evaluate((el) => el === document.activeElement)) {
              break;
            }
          }
          await expect(reduce).toBeFocused();
          await page.keyboard.press("Enter");
          await expect(reduce).toHaveAttribute("aria-pressed", "true");
          await expect(page.locator("html")).toHaveAttribute("data-motion", "reduce");
          const drift = await page
            .locator("[data-bubble-field] span")
            .evaluateAll((els) => els.map((el) => getComputedStyle(el).animationName));
          expect(drift.length).toBeGreaterThan(0);
          expect(new Set(drift)).toEqual(new Set(["none"]));
          await expect(page.getByTestId("hero-stage")).toHaveAttribute("data-scene", "still");
          await expect(page.locator("[data-enhanced]")).toHaveCount(0);
          // The hero's own pause control is gone: the header holds the one control.
          await expect(page.getByRole("button", { name: /^(Pause|Play) animation$/ })).toHaveCount(
            0,
          );
          await page.context().close();
        },
      );
    } else {
      test(
        `never loads three.js${row.scene === "legal" ? " or any script after first paint" : ""}, and has no pause control since nothing moves on its own (MK12, MK14)`,
        { tag: WEBGL_TAG },
        async ({ browser }) => {
          const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
          const loaded: Array<{ url: string; body: Promise<string> }> = [];
          context.on("response", (response) => {
            if (response.request().resourceType() === "script") {
              loaded.push({ url: response.url(), body: response.text().catch(() => "") });
            }
          });
          const page = await context.newPage();
          await page.goto(`${MARKETING_URL}${row.path}`);
          const preloaded = await page
            .locator('script[src], link[rel="modulepreload"]')
            .evaluateAll((els) =>
              els.map(
                (el) =>
                  new URL(el.getAttribute("src") ?? el.getAttribute("href") ?? "", location.href)
                    .href,
              ),
            );
          await scrollToFoot(page);
          await page.waitForLoadState("networkidle");
          const bodies = await Promise.all(loaded.map((script) => script.body));
          expect(loaded.length).toBeGreaterThan(0);
          expect(
            loaded.filter((_, i) => bodies[i]?.includes(THREE_MARKER)).map((script) => script.url),
          ).toEqual([]);
          if (row.scene === "legal") {
            expect(
              loaded.map((script) => script.url).filter((url) => !preloaded.includes(url)),
            ).toEqual([]);
          }
          await expect(page.locator("canvas")).toHaveCount(0);
          await expect(page.getByRole("button", { name: /^(Pause|Play) animation$/ })).toHaveCount(
            0,
          );
          await context.close();
        },
      );
    }

    if (row.scene === "legal") {
      // The prototype goes wide from 900px, where its big orbs run into the reading column; the
      // owner ruled the wide layout starts at 1000px ("Yes, from 1000px", 28 Nov 2026).
      for (const width of [900, 950, 999] as const) {
        test(`at ${width}px no header orb overlaps the reading column (MP8)`, async ({
          browser,
        }) => {
          const page = await openPage(browser, row.path, { viewport: { width, height: 900 } });
          const column = await page
            .getByRole("heading", { level: 1, name: row.h1 })
            .evaluate((h1) => {
              const column = h1.parentElement?.parentElement;
              if (!column) {
                throw new Error("The h1 has no reading column around it");
              }
              const r = column.getBoundingClientRect();
              return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
            });
          const orbs = await page.locator("[data-legal-orbs] [data-glass-orb]").evaluateAll((els) =>
            els
              .map((el) => el.getBoundingClientRect())
              .filter((r) => r.width > 0)
              .map((r) => ({ left: r.left, right: r.right, top: r.top, bottom: r.bottom })),
          );
          expect(orbs.length).toBeGreaterThan(0);
          const overlapping = orbs.filter(
            (o) =>
              o.left < column.right &&
              o.right > column.left &&
              o.top < column.bottom &&
              o.bottom > column.top,
          );
          expect(overlapping).toEqual([]);
          await page.context().close();
        });
      }
    }

    for (const width of [390, 1000, 1440] as const) {
      // A live-scene page scrolls with its scene running, so scene errors are caught too.
      const tag = row.scene === "live" ? [WEBGL_TAG] : [];
      test(
        `a full scroll at ${width}px throws nothing and logs no error`,
        { tag },
        async ({ browser }) => {
          const page = await openPage(browser, row.path, { viewport: { width, height: 900 } });
          const problems: Array<string> = [];
          page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
          page.on("console", (message) => {
            if (message.type() === "error") {
              problems.push(`console: ${message.text()}`);
            }
          });
          await scrollToFoot(page);
          await page.waitForLoadState("networkidle");
          if (row.scene === "live") {
            await sceneSettled(page, "hero-stage");
          }
          expect(problems).toEqual([]);
          await page.context().close();
        },
      );
    }

    // One test per theme (coordinator, 1 Dec 2026): each loads, scrolls and runs axe once. The
    // features index, the largest page, ran both passes after one scroll past the limit on CI.
    for (const theme of ["light", "dark"] as const) {
      test(`axe finds no violation once every moment has finished, ${theme}`, async ({
        browser,
      }) => {
        // Without WebGL (this spec's default; coordinator, 1 Dec 2026) a live-scene page keeps the
        // still image: the rest of the page is the same DOM either way. The home axe test keeps the
        // live canvas.
        const context = await browser.newContext({
          viewport: { width: 1280, height: 900 },
          colorScheme: theme,
        });
        const page = await context.newPage();
        await page.goto(`${MARKETING_URL}${row.path}`);
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        if (row.scene === "live") {
          // The still image for the reason expected, not a page that failed to draw.
          const stage = page.locator(row.orbs.selector);
          await expect(stage).toHaveAttribute("data-scene", "still");
          await expect(stage).toHaveAttribute("data-still-reason", "no-webgl");
        }
        await scrollToFoot(page);
        await untilStill(page, MOMENT_PARTS);
        expect(await axeViolations(page)).toEqual([]);
        await page.context().close();
      });
    }
  });
}

/**
 * A desktop page that records what <html> carries when <body> first appears: nothing can paint
 * before then, so that is the state of the first paint. `press` uses the keyboard.
 */
async function openRecorded(browser: Browser) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.addInitScript(() => {
    const record = new MutationObserver(() => {
      if (!document.body) {
        return;
      }
      window.motionAtBody = document.documentElement.getAttribute("data-motion");
      record.disconnect();
    });
    record.observe(document, { childList: true, subtree: true });
  });
  const page = await context.newPage();
  const reduce = page.getByRole("banner").getByRole("button", { name: "Reduce motion" });
  return {
    context,
    page,
    reduce,
    atBody: () => page.evaluate(() => window.motionAtBody),
    press: async (pressed: "true" | "false") => {
      await reduce.focus();
      await page.keyboard.press("Enter");
      await expect(reduce).toHaveAttribute("aria-pressed", pressed);
    },
  };
}

test.describe(
  "marketing: the header's Reduce motion across pages (MK14)",
  { tag: WEBGL_TAG },
  () => {
    test("is remembered across a page change and a fresh load, applied before first paint", async ({
      browser,
    }) => {
      const { context, page, reduce, atBody, press } = await openRecorded(browser);
      await page.goto(`${MARKETING_URL}/features`);
      expect(await atBody()).toBeNull();
      await press("true");

      // A page change inside the site keeps it.
      const primary = page.getByRole("navigation", { name: "Primary" });
      await primary.getByRole("button", { name: "Features" }).click();
      await primary.getByRole("link", { name: /^Accounts/ }).click();
      await expect(page).toHaveURL(/\/features\/accounts$/);
      await expect(reduce).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator("html")).toHaveAttribute("data-motion", "reduce");

      // A fresh load has it from the first paint.
      await page.goto(`${MARKETING_URL}/features/pay`);
      expect(await atBody()).toBe("reduce");
      await expect(reduce).toHaveAttribute("aria-pressed", "true");

      // Off again: the next load is back to the system setting.
      await press("false");
      await page.reload();
      expect(await atBody()).toBeNull();
      await expect(reduce).toHaveAttribute("aria-pressed", "false");
      await sceneSettled(page, "hero-stage");
      await context.close();
    });

    test("pressed before the scene's idle moment, it stops three.js downloading on that page", async ({
      browser,
    }) => {
      const { context, page, press } = await openRecorded(browser);
      // The scene waits for the browser's first idle moment after load (MK12). Every idle callback
      // is held, so the press always lands inside that wait (support/idleHold.ts).
      await holdIdle(context);
      await page.goto(`${MARKETING_URL}/features`);
      const stage = page.getByTestId("hero-stage");
      // The power policy allows the live scene, and the stage's observer of the hero band has fired:
      // loadHeroOrbScene is waiting for the held idle moment.
      await expect(stage).toHaveAttribute("data-still-reason", "loading");
      await expect
        .poll(() => motionRangeEntered(page, 'section:has([data-testid="hero-stage"])'))
        .toBe(true);
      const scripts: Array<string> = [];
      context.on("request", (request) => {
        if (request.resourceType() === "script") {
          scripts.push(new URL(request.url()).pathname);
        }
      });
      await press("true");
      await releaseIdle(page);
      await page.waitForLoadState("networkidle");
      expect(scripts.filter((path) => /heroOrbScene|three/.test(path))).toEqual([]);
      await expect(page.locator("canvas")).toHaveCount(0);
      await expect(stage).toHaveAttribute("data-scene", "still");
      await context.close();
    });

    test("with it on, a fresh load requests no motion library and every band is still", async ({
      browser,
    }) => {
      const { context, page, reduce, press } = await openRecorded(browser);
      await page.goto(`${MARKETING_URL}/features/budget`);
      await press("true");
      const scripts: Array<string> = [];
      context.on("request", (request) => {
        if (request.resourceType() === "script") {
          scripts.push(request.url());
        }
      });
      await page.goto(`${MARKETING_URL}/features/pay`);
      const preloaded = await page
        .locator('script[src], link[rel="modulepreload"]')
        .evaluateAll((els) =>
          els.map(
            (el) =>
              new URL(el.getAttribute("src") ?? el.getAttribute("href") ?? "", location.href).href,
          ),
        );
      await expect(reduce).toHaveAttribute("aria-pressed", "true");
      await scrollToFoot(page);
      await page.waitForLoadState("networkidle");
      // Only the first-load scripts and the late parts: GSAP and three.js never download.
      expect(scripts.filter((url) => !preloaded.includes(url) && !LATE_PART.test(url))).toEqual([]);
      await expect(page.locator("canvas")).toHaveCount(0);
      await expect(page.getByTestId("hero-stage")).toHaveAttribute("data-scene", "still");
      await expect(page.locator("[data-enhanced]")).toHaveCount(0);
      const faded = await page
        .locator("main h2, main h3, main p, main li")
        .evaluateAll((els) => els.filter((el) => Number(getComputedStyle(el).opacity) < 1).length);
      expect(faded).toBe(0);
      await context.close();
    });
  },
);
