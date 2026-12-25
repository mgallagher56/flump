import { expect, test } from "@playwright/test";
import type { Page, Route } from "@playwright/test";
import { AUTH_STATE } from "../support/auth";
import { waitForHydration } from "../support/page";

const sideMenu = (page: Page) => page.getByRole("navigation", { name: "Main menu" });
const width = async (page: Page) => Math.round((await sideMenu(page).boundingBox())?.width ?? 0);

/**
 * The menu tablets keep open beside the page, which collapses to a strip of icons alone
 * (owner, 23 December 2026: "I meant collapses to icons without text").
 */
test.describe("the tablet side menu", () => {
  test.use({ storageState: AUTH_STATE, viewport: { width: 768, height: 1024 } });

  test("moves between areas with no menu to open first, one area unfolded at a time", async ({
    page,
  }) => {
    await page.goto("/app/pension");
    await waitForHydration(page);
    const menu = sideMenu(page);
    await expect(menu.locator('[aria-current="page"]')).toHaveText("Pension");
    await menu.getByRole("button", { name: "Debt and borrowing" }).click();
    await expect(menu.getByRole("link", { name: "Pension", exact: true })).toBeHidden();
    await menu.getByRole("link", { name: "Mortgage", exact: true }).click();
    await expect(page).toHaveURL(/\/app\/mortgage$/);
    await expect(menu.locator('[aria-current="page"]')).toHaveText("Mortgage");
  });

  test("collapses to icons alone, gives the page the room, and stays so on the next load", async ({
    page,
  }) => {
    await page.goto("/app/budget");
    await waitForHydration(page);
    const menu = sideMenu(page);
    const main = page.locator("main");
    const before = (await main.boundingBox())?.width ?? 0;
    expect(await width(page)).toBe(240);
    await menu.getByRole("button", { name: "Collapse menu" }).click();
    await expect.poll(() => width(page)).toBe(64);
    expect(((await main.boundingBox())?.width ?? 0) - before).toBeGreaterThan(170);
    await expect(menu.getByRole("button", { name: "Expand menu" })).toBeFocused();
    // Each area shows as one icon alone, named to screen readers and on hover.
    await expect(menu.getByRole("link", { name: "Mortgage", exact: true })).toHaveCount(0);
    const debt = menu.getByRole("link", { name: "Debt and borrowing", exact: true });
    const name = debt.getByText("Debt and borrowing", { exact: true }).locator("..");
    expect((await name.boundingBox())?.width).toBeLessThanOrEqual(1);
    await debt.hover();
    await expect(page.getByRole("tooltip")).toHaveText("Debt and borrowing");
    const icons = await menu
      .getByRole("link")
      .evaluateAll((links) =>
        links.map((a) =>
          a.querySelector("svg, img")?.outerHTML.replaceAll(/id="[^"]*"|url\([^)]*\)/g, ""),
        ),
      );
    expect(icons).not.toContain(undefined);
    expect(new Set(icons).size).toBe(icons.length);

    // Collapsed in the first frame of the next page: the page never draws at the other width.
    await page.addInitScript(() => {
      const seen: Array<number> = [];
      const look = () => {
        const nav = document.querySelector("[data-side-menu]");
        if (nav) {
          seen.push(Math.round(nav.getBoundingClientRect().width));
          document.documentElement.setAttribute("data-menu-widths", seen.join(" "));
        }
        if (seen.length < 30) {
          requestAnimationFrame(look);
        }
      };
      requestAnimationFrame(look);
    });
    await page.goto("/app/savings");
    await waitForHydration(page);
    const widths = await page.locator("html").getAttribute("data-menu-widths");
    expect([...new Set(widths?.split(" "))]).toEqual(["64"]);

    await sideMenu(page).getByRole("button", { name: "Expand menu" }).click();
    await expect.poll(() => width(page)).toBe(240);
    await page.reload();
    await waitForHydration(page);
    expect(await width(page)).toBe(240);
  });

  test("collapsed, an area's icon opens its first page, a row leads to the rest, and the icons stay put", async ({
    page,
  }) => {
    await page.goto("/");
    await waitForHydration(page);
    const menu = sideMenu(page);
    await menu.getByRole("button", { name: "Collapse menu" }).click();
    const debt = menu.getByRole("link", { name: "Debt and borrowing", exact: true });
    const before = await debt.boundingBox();
    await debt.click();
    await expect(page).toHaveURL(/\/app\/debt$/);
    const row = page.getByRole("navigation", { name: "Debt and borrowing pages" });
    await row.getByRole("link", { name: "Mortgage", exact: true }).click();
    await expect(page).toHaveURL(/\/app\/mortgage$/);
    await expect(debt).toHaveAttribute("aria-current", "true");
    expect(await debt.boundingBox()).toEqual(before);

    await menu.getByRole("link", { name: "Tools and guides", exact: true }).click();
    await expect(page).toHaveURL(/\/tools$/);
    const tools = page.getByRole("navigation", { name: "Tools and guides pages" });
    await tools.getByRole("link", { name: "Money guides", exact: true }).click();
    await expect(page).toHaveURL(/\/learn$/);
    await menu.getByRole("button", { name: "Expand menu" }).click();
    await expect(tools).toBeHidden();
  });

  // docs/agents/ui-laws.md, Single-Row KPI Strip: two to a row only where the open menu leaves the
  // page narrower than a 640px window's.
  test("a figure strip sits two to a row beside the open menu, and in one row once there is room", async ({
    page,
  }) => {
    await page.goto("/app/mortgage-estimates");
    await waitForHydration(page);
    const rows = () =>
      page
        .locator("main [data-kpi-card]")
        .evaluateAll(
          (cards) => new Set(cards.map((card) => card.getBoundingClientRect().top)).size,
        );
    expect(await page.locator("main [data-kpi-card]").count()).toBe(3);
    await expect.poll(rows).toBe(2);
    await page.setViewportSize({ width: 895, height: 1024 });
    await expect.poll(rows).toBe(2);
    await page.setViewportSize({ width: 896, height: 1024 });
    await expect.poll(rows).toBe(1);
    await page.setViewportSize({ width: 768, height: 1024 });
    await sideMenu(page).getByRole("button", { name: "Collapse menu" }).click();
    await expect.poll(rows).toBe(1);
  });

  for (const [size, shown] of [
    [767, false],
    [768, true],
    [1023, true],
    [1024, false],
  ] as const) {
    test(`${shown ? "shows" : "does not show"} at ${size}px, and the page never scrolls sideways`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: size, height: 900 });
      await page.goto("/app/budget");
      await waitForHydration(page);
      await expect(sideMenu(page)).toBeVisible({ visible: shown });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ),
      ).toBeLessThanOrEqual(0);
    });
  }

  test("the menu the server sent stays on the page, and works, once its code loads", async ({
    page,
  }) => {
    const held: Array<Route> = [];
    await page.route(/\/assets\/SideMenu-[^/]+\.js/, (route) => {
      held.push(route);
    });
    await page.goto("/app/budget", { waitUntil: "commit" });
    const menu = sideMenu(page);
    await menu.evaluate((el) => el.setAttribute("data-from-server", ""));
    await expect.poll(() => held.length).toBe(1);
    await held[0]?.continue();
    await waitForHydration(page);
    await menu.getByRole("button", { name: "Collapse menu" }).click();
    await expect.poll(async () => await width(page)).toBe(64);
    await expect(menu).toHaveAttribute("data-from-server", "");
  });

  test("if its code cannot be fetched the page still works, and so do the menu's links", async ({
    page,
  }) => {
    await page.route(/\/assets\/SideMenu-[^/]+\.js/, async (route) => await route.abort());
    await page.goto("/app/budget");
    await waitForHydration(page);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Your budget/);
    await sideMenu(page).getByRole("link", { name: "Income", exact: true }).click();
    await expect(page).toHaveURL(/\/app\/take-home$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Income/);
  });

  test("at 200% text the menu leaves the page most of the window, and nothing is cut off", async ({
    page,
  }) => {
    await page.goto("/app/pension");
    await waitForHydration(page);
    await page.addStyleTag({ content: "html { font-size: 200%; }" });
    const spill = () =>
      page.evaluate(() => {
        const menu = document.querySelector("[data-side-menu]");
        const root = document.documentElement;
        return Math.max(
          (menu?.scrollWidth ?? 0) - (menu?.clientWidth ?? 0),
          root.scrollWidth - root.clientWidth,
        );
      });
    // A width in vw can end on part of a pixel, which counts as one more.
    expect(await spill()).toBeLessThanOrEqual(1);
    expect(await width(page)).toBeLessThan(768 * 0.41);

    await sideMenu(page).getByRole("button", { name: "Collapse menu" }).click();
    await expect.poll(() => width(page)).toBeLessThan(768 * 0.2);
    expect(await spill()).toBeLessThanOrEqual(1);
  });

  test("on a short window every row can be reached, and the page behind does not move", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1000, height: 500 });
    await page.goto("/app/budget");
    await waitForHydration(page);
    const signOut = sideMenu(page).getByRole("button", { name: "Sign out" });
    // Not hover(): it scrolls the page to its target first, which is what this test measures.
    await page.mouse.move(100, 300);
    await page.mouse.wheel(0, 2000);
    await expect(signOut).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });
});
