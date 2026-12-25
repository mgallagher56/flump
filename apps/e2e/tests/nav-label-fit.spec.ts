import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";
import { AUTH_STATE } from "../support/auth";
import { MARKETING_URL } from "../support/env";
import { waitForHydration } from "../support/page";

/**
 * "Debt and borrowing" (owner ruling 2026-11-15) fits the navigation without truncation or
 * wrapping: the desktop top bar at 1024, 1280, 1344 and 1440 wide (1344 is where the wide controls start, 1440 the Add label), the tablet side menu at 768 and the phone's
 * grid of every page at 320 wide. Every top bar link has at least 12px each side of its text (owner report
 * 2026-11-18), and "Home" is a nav item at every width (owner ruling). Below 1024 there is
 * one menu, no inline links beside it (owner, 18 Dec 2026): from 768 the side menu, always open
 * (owner, 23 Dec 2026).
 */
const LABEL = "Debt and borrowing";
/** The page inside the group is "Cards and loans" (owner wording, 18 November 2026). */
const PAGE_TITLE = "Cards and loans";

interface Fit {
  /** The text is on one line: its box is no taller than one and a half line heights. */
  lines: number;
  /** Nothing is cut off: the content is no wider than its box. */
  clipped: boolean;
  /** CSS that would hide an overflow with an ellipsis. */
  ellipsis: boolean;
  left: number;
  right: number;
}

const measure = (item: Locator): Promise<Fit> =>
  item.evaluate((el) => {
    // The innermost element that holds the label's own text.
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let holder: Element = el;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if ((node.textContent ?? "").includes("Debt and borrowing") && node.parentElement) {
        holder = node.parentElement;
        break;
      }
    }
    const style = getComputedStyle(holder);
    const lineHeight =
      Number.parseFloat(style.lineHeight) || Number.parseFloat(style.fontSize) * 1.5;
    const range = document.createRange();
    range.selectNodeContents(holder);
    const text = range.getBoundingClientRect();
    // The link, button or row that holds the label: an inline span has no width of its own to
    // overflow, so cut-off text is measured on its box.
    const control = el.closest("a, button, li") ?? el;
    const box = control.getBoundingClientRect();
    const controlStyle = getComputedStyle(control);
    const padding =
      Number.parseFloat(controlStyle.paddingLeft) + Number.parseFloat(controlStyle.paddingRight);
    return {
      lines: Math.round(text.height / lineHeight),
      // The text is wider than the room inside its control, or the control hides its overflow.
      clipped:
        text.width > box.width - padding + 1 || control.scrollWidth > control.clientWidth + 1,
      ellipsis:
        [style.textOverflow, controlStyle.textOverflow].includes("ellipsis") &&
        (holder.scrollWidth > holder.clientWidth || control.scrollWidth > control.clientWidth),
      left: box.left,
      right: box.right,
    };
  });

const expectNoPageOverflow = async (page: Page) => {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, "horizontal page overflow").toBeLessThanOrEqual(0);
};

const visibleHrefs = (scope: Locator) =>
  scope
    .locator("a[href]")
    .evaluateAll((els) =>
      els
        .filter((el) => el.getBoundingClientRect().width > 0)
        .map((el) => el.getAttribute("href") ?? ""),
    );

test.describe("the Debt and borrowing nav label fits", () => {
  test.use({ storageState: AUTH_STATE });

  for (const width of [1024, 1280, 1344, 1440]) {
    test(`top bar at ${width} wide: one line, not cut off, inside the header`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/app/debt");
      await waitForHydration(page);
      const header = page.locator("header").first();
      const item = header.getByText(LABEL, { exact: true }).first();
      await expect(item).toBeVisible();
      const fit = await measure(item);
      expect(fit.lines, "lines of text").toBe(1);
      expect(fit.clipped, "label cut off").toBe(false);
      expect(fit.ellipsis, "label truncated").toBe(false);
      expect(fit.left).toBeGreaterThanOrEqual(0);
      expect(fit.right).toBeLessThanOrEqual(width);
      // No nav item sits on top of another: every top-level item's box ends before the next starts.
      const boxes = await header
        .locator("nav")
        .first()
        .locator(":scope a, :scope button")
        .evaluateAll((els) =>
          els
            .map((el) => el.getBoundingClientRect())
            .filter((r) => r.width > 0 && r.height > 0)
            .map((r) => ({ left: r.left, right: r.right, top: r.top }))
            .sort((a, b) => a.left - b.left),
        );
      const tops = boxes.map((b) => b.top);
      expect(Math.max(...tops) - Math.min(...tops), "nav items on one row").toBeLessThan(8);
      for (let i = 1; i < boxes.length; i += 1) {
        expect(
          (boxes[i]?.left ?? 0) + 1,
          `nav item ${i} overlaps the one before it`,
        ).toBeGreaterThanOrEqual(boxes[i - 1]?.right ?? 0);
      }
      // The list fits inside the nav, so no item runs under the controls at the end of the bar.
      const spill = await header
        .locator("nav")
        .first()
        .evaluate((nav) => {
          const list = nav.querySelector("ul");
          const last = list?.lastElementChild?.getBoundingClientRect();
          return (last?.right ?? 0) - nav.getBoundingClientRect().right;
        });
      expect(spill, "nav list spills past the nav").toBeLessThanOrEqual(0.5);
      await expectNoPageOverflow(page);
      await expect(page.getByRole("heading", { level: 1, name: PAGE_TITLE })).toBeVisible();
    });
  }

  for (const width of [768, 1023]) {
    test(`top bar at ${width} wide: the side menu is the one menu, no inline links or menu button`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/");
      await waitForHydration(page);
      const header = page.locator("header").first();
      await expect(page.getByRole("navigation", { name: "Main menu" })).toBeVisible();
      await expect(header.getByRole("button", { name: "Open navigation menu" })).toBeHidden();
      await expect(header.locator('nav[aria-label="Primary"]')).toBeHidden();
      await expectNoPageOverflow(page);
    });
  }

  for (const width of [1024, 1280, 1344, 1440]) {
    test(`top bar at ${width} wide: Home is a nav item and every link has room inside its fill`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/");
      await waitForHydration(page);
      const nav = page.locator("header").first().locator('nav[aria-label="Primary"]');
      const home = nav.getByRole("link", { name: "Home", exact: true });
      await expect(home).toBeVisible();
      await expect(home).toHaveAttribute("aria-current", "page");
      const paddings = await nav.locator(":scope li > :is(a, button)").evaluateAll((els) =>
        els
          .filter((el) => el.getBoundingClientRect().width > 0)
          .map((el) => {
            const style = getComputedStyle(el);
            return Math.min(
              Number.parseFloat(style.paddingLeft),
              Number.parseFloat(style.paddingRight),
            );
          }),
      );
      expect(paddings.length).toBeGreaterThan(0);
      expect(Math.min(...paddings), "link padding each side").toBeGreaterThanOrEqual(12);
      const clipped = await nav
        .locator(":scope li > :is(a, button)")
        .evaluateAll((els) =>
          els.some(
            (el) => el.getBoundingClientRect().width > 0 && el.scrollWidth > el.clientWidth + 1,
          ),
        );
      expect(clipped, "a label is cut off").toBe(false);
      // Nothing spills out of the nav into the controls at the end of the bar.
      const spill = await nav.evaluate((el) => {
        const last = el.querySelector("ul")?.lastElementChild?.getBoundingClientRect();
        return (last?.right ?? 0) - el.getBoundingClientRect().right;
      });
      expect(spill, "nav list spills past the nav").toBeLessThanOrEqual(0.5);
      await expectNoPageOverflow(page);
    });
  }

  test("tablet at 768 wide: Debt and borrowing sits whole in the side menu", async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 800 });
    await page.goto("/app/debt");
    await waitForHydration(page);
    const menu = page.getByRole("navigation", { name: "Main menu" });
    const fit = await measure(menu.getByText(LABEL, { exact: true }).filter({ visible: true }));
    expect(fit.lines).toBeLessThanOrEqual(2);
    expect(fit.clipped).toBe(false);
    expect(fit.ellipsis).toBe(false);
  });

  test("tablet at 768 wide, menu collapsed: every destination is an icon or in its area's row, once", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 768, height: 800 });
    await page.goto("/app/accounts");
    await waitForHydration(page);
    const menu = page.getByRole("navigation", { name: "Main menu" });
    await menu.getByRole("button", { name: "Collapse menu" }).click();
    await expect(menu.getByRole("button", { name: "Expand menu" })).toBeVisible();
    const icons = await visibleHrefs(menu);
    const hrefs = [...icons];
    const listEachOther = new Set(["/app/profile", "/app/settings"]);
    for (const icon of icons) {
      await page.goto(icon);
      await waitForHydration(page);
      const row = await visibleHrefs(page.getByRole("navigation", { name: / pages$/ }));
      hrefs.push(...row.filter((href) => href !== icon && !listEachOther.has(href)));
    }
    expect(new Set(hrefs).size, "a page listed twice").toBe(hrefs.length);
    for (const path of [
      "/",
      "/app/accounts",
      "/app/budget",
      "/app/take-home",
      "/app/savings",
      "/app/pension",
      "/app/debt",
      "/app/mortgage",
      "/app/mortgage-estimates",
      "/app/settings",
      "/app/profile",
      "/tools",
      "/learn",
      "/learn/help",
    ]) {
      expect(hrefs, `${path} reachable at 768`).toContain(path);
    }
  });

  test.describe("phone", () => {
    test.use({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true });

    test("the grid More opens at 320 wide: one line, not cut off", async ({ page }) => {
      await page.goto("/app/debt");
      await waitForHydration(page);
      await page
        .locator('nav[aria-label="Main navigation"]')
        .getByRole("button", { name: "More pages" })
        .tap();
      const grid = page.getByRole("dialog", { name: "All features" });
      // It grows in: measure once it fills the screen.
      await expect.poll(async () => (await grid.boundingBox())?.width).toBe(320);
      const rows = grid.getByText(LABEL, { exact: true });
      const count = await rows.count();
      expect(count).toBeGreaterThan(0);
      for (let i = 0; i < count; i += 1) {
        const fit = await measure(rows.nth(i));
        expect(fit.lines, `grid heading ${i} lines`).toBe(1);
        expect(fit.clipped, `grid heading ${i} cut off`).toBe(false);
        expect(fit.ellipsis, `grid heading ${i} truncated`).toBe(false);
        expect(fit.right).toBeLessThanOrEqual(320);
      }
      const cut = await grid
        .getByRole("link")
        .evaluateAll((tiles) =>
          tiles.filter((el) => el.scrollWidth > el.clientWidth).map((el) => el.textContent),
        );
      expect(cut, "tiles with a name cut off").toEqual([]);
      await expectNoPageOverflow(page);
      // The page title fits too.
      await page.keyboard.press("Escape");
      const h1 = page.getByRole("heading", { level: 1, name: PAGE_TITLE });
      await expect(h1).toBeVisible();
      const box = await h1.boundingBox();
      expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(320);
    });
  });

  // Every bottom-bar item, the "More" button included, takes the same box: width, height, icon
  // and label (owner report 2026-11-18: More was 30px wide beside 73px links).
  for (const width of [320, 375, 390, 430]) {
    test.describe(`bottom bar at ${width} wide`, () => {
      test.use({ viewport: { width, height: 800 }, hasTouch: true, isMobile: true });

      test("every item, More included, has the same box, icon, label and a 44px target", async ({
        page,
      }) => {
        await page.goto("/app/accounts");
        await waitForHydration(page);
        const items = await page
          .locator('nav[aria-label="Main navigation"] li > :is(a, button)')
          .evaluateAll((els) =>
            els.map((el) => {
              const box = el.getBoundingClientRect();
              const icon = el.querySelector("svg")?.getBoundingClientRect();
              const label = el.querySelector("[data-nav-label]");
              const labelStyle = label ? getComputedStyle(label) : null;
              const style = getComputedStyle(el);
              return {
                tag: el.tagName,
                left: box.left,
                right: box.right,
                width: box.width,
                height: box.height,
                icon: icon ? `${Math.round(icon.width)}x${Math.round(icon.height)}` : "none",
                label: labelStyle
                  ? `${labelStyle.fontFamily}|${labelStyle.fontSize}|${labelStyle.fontWeight}`
                  : "none",
                gap: style.rowGap,
              };
            }),
          );
        expect(items).toHaveLength(5);
        expect(items.at(-1)?.tag, "More is the last item").toBe("BUTTON");
        const widths = items.map((item) => item.width);
        expect(Math.max(...widths) - Math.min(...widths), "item widths").toBeLessThanOrEqual(1);
        for (const item of items) {
          expect(item.height, "touch target height").toBeGreaterThanOrEqual(44);
          expect(item.width, "touch target width").toBeGreaterThanOrEqual(44);
        }
        expect(new Set(items.map((item) => item.icon)).size, "icon sizes").toBe(1);
        expect(new Set(items.map((item) => item.label)).size, "label styles").toBe(1);
        expect(new Set(items.map((item) => item.gap)).size, "icon to label gap").toBe(1);
        // Evenly spaced: each item starts where the one before it ends.
        for (let i = 1; i < items.length; i += 1) {
          expect(
            Math.abs((items[i]?.left ?? 0) - (items[i - 1]?.right ?? 0)),
            `space before item ${i}`,
          ).toBeLessThanOrEqual(1);
        }
        await expectNoPageOverflow(page);
      });
    });
  }
});

test.describe("web top bar on a phone, signed out", () => {
  // Pause motion, the theme button, "Sign in" and the menu button around the logo: the fullest
  // phone bar. It overran 375px when Pause motion joined it.
  test.use({ storageState: { cookies: [], origins: [] } });
  // At large text on a small phone "Sign in" leaves the bar for the menu.
  for (const { width, text, name, signIn } of [
    { width: 320, text: 100, name: false, signIn: true },
    { width: 367, text: 100, name: false, signIn: true },
    { width: 368, text: 100, name: true, signIn: true },
    { width: 390, text: 100, name: true, signIn: true },
    { width: 375, text: 125, name: false, signIn: true },
    { width: 320, text: 125, name: false, signIn: false },
    { width: 320, text: 200, name: false, signIn: false },
  ]) {
    test(`at ${width} wide and ${text}% text the bar fits, with its side padding`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/tools");
      await waitForHydration(page);
      await page.addStyleTag({ content: `html { font-size: ${text}% !important; }` });
      const header = page.locator("header").first();
      await expect(header.getByRole("button", { name: "Pause motion" })).toBeVisible();
      await expect(header.getByRole("link", { name: "Sign in" })).toBeVisible({ visible: signIn });
      await expect(header.getByTestId("home-logo-name")).toBeVisible({ visible: name });
      const menuButton = header.getByRole("button", { name: "Open navigation menu" });
      await expect(menuButton).toBeVisible();
      // The menu button is first, its icon on the page's edge; the last control ends at the padding.
      expect((await menuButton.boundingBox())?.x ?? -1).toBeGreaterThanOrEqual(0);
      const end = await header
        .locator("a, button")
        .evaluateAll((controls) =>
          Math.max(...controls.map((control) => control.getBoundingClientRect().right)),
        );
      expect(end).toBeLessThanOrEqual(width - 16 + 0.5);
      await expectNoPageOverflow(page);
    });
  }
});

test.describe("marketing top bar", () => {
  // Below 1024 the header shows the menu button and no inline links, so the navigation never
  // shows twice (phone audit P72); from 1024 the inline links show and must fit.
  for (const width of [768, 1023]) {
    test(`at ${width} wide the header shows the menu button and no inline links`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(`${MARKETING_URL}/`);
      const header = page.locator("header").first();
      await expect(header.getByRole("button", { name: "Open navigation menu" })).toBeVisible();
      await expect(header.locator('nav[aria-label="Primary"]')).toBeHidden();
      await expectNoPageOverflow(page);
    });
  }
  for (const width of [1024, 1280, 1344]) {
    test(`at ${width} wide every link has room inside its fill and the bar fits`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(`${MARKETING_URL}/`);
      const nav = page.locator("header").first().locator('nav[aria-label="Primary"]');
      await expect(nav).toBeVisible();
      const links = await nav.locator(":scope li > :is(a, button)").evaluateAll((els) =>
        els
          .filter((el) => el.getBoundingClientRect().width > 0)
          .map((el) => {
            const style = getComputedStyle(el);
            return {
              padding: Math.min(
                Number.parseFloat(style.paddingLeft),
                Number.parseFloat(style.paddingRight),
              ),
              clipped: el.scrollWidth > el.clientWidth + 1,
            };
          }),
      );
      expect(links.length).toBeGreaterThan(0);
      expect(Math.min(...links.map((l) => l.padding))).toBeGreaterThanOrEqual(12);
      expect(
        links.some((l) => l.clipped),
        "a label is cut off",
      ).toBe(false);
      const spill = await nav.evaluate((el) => {
        const last = el.querySelector("ul")?.lastElementChild?.getBoundingClientRect();
        return (last?.right ?? 0) - el.getBoundingClientRect().right;
      });
      expect(spill, "nav list spills past the nav").toBeLessThanOrEqual(0.5);
      await expectNoPageOverflow(page);
    });
  }
});
