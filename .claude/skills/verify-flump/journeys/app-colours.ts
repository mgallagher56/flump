/**
 * app-colours: on the free plan the colours wait. With Flump Plus, given from Settings as an admin
 * can, pick each colour, see it on Home in both themes, and see it go and come back with Plus.
 * Expects a run started with `up --admin` and the homeowner persona on the free plan.
 */
import { expect, journey, open, openArea } from "../scripts/lib.ts";

const GENERAL = "/app/settings?tab=general";

await journey("app-colours", async (j) => {
  const { page, step } = j;
  await openArea(j, "Flump Plus", "/app/plus");
  await openArea(j, "App colours", "/");
  const root = page.locator("html");
  const sheet = page.locator('link[rel="stylesheet"][href*="app-colours"]');
  const tag = page.locator("#plus-tag");
  const pick = (name: string) => page.getByRole("radio", { name, exact: true });
  const canvas = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const setPlus = async (name: string) => {
    await open(page, "/app/settings?tab=plan");
    await page.getByRole("switch", { name: /^Give this account Plus/ }).click();
    await expect(page.getByTestId("plan-name")).toHaveText(name);
  };

  await step("on the free plan every colour but mint waits", async () => {
    await expect(async () => {
      await open(page, GENERAL);
      await expect(pick("Mint")).toBeChecked({ timeout: 1000 });
    }).toPass({ intervals: [2000], timeout: 75_000 });
    await expect(pick("Sky")).toBeDisabled();
    await expect(page.getByTestId("plus-prompt")).toContainText("part of Flump Plus");
    await expect(tag).toHaveCount(0);
  });

  await step("a page on mint does not load the colours", async () => {
    await open(page, "/");
    await expect(sheet).toHaveCount(0);
  });
  const mint = await canvas();

  await step("with Flump Plus the tag shows by the logo", async () => {
    await setPlus("Flump Plus");
    await open(page, GENERAL);
    await expect(tag).toHaveText("Plus");
  });

  for (const name of ["Violet", "Rose", "Honey", "Stone", "Sky"]) {
    await step(`pick ${name}`, async () => {
      await open(page, GENERAL);
      await pick(name).check({ force: true });
      await expect(root).toHaveAttribute("data-colour", name.toLowerCase());
    });
    for (const theme of ["light", "dark"] as const) {
      await step(`${name} on Home, ${theme}`, async () => {
        await page.evaluate((next) => localStorage.setItem("flump-theme", next), theme);
        await open(page, "/");
        await expect(root).toHaveAttribute("data-theme", theme);
        await expect(root).toHaveAttribute("data-colour", name.toLowerCase());
        await expect(sheet).toHaveCount(1);
        if (theme === "light") {
          expect(await canvas()).not.toBe(mint);
        }
      });
    }
    await page.evaluate(() => localStorage.setItem("flump-theme", "light"));
  }

  /** The controls in the top bar that touch or cover each other, by name. */
  const crowded = () =>
    page.evaluate(() => {
      const bar = document.querySelector("header");
      const parts = [...(bar?.querySelectorAll("a, button, #plus-tag") ?? [])]
        .filter((part) => !part.parentElement?.closest("a, button"))
        .map((part) => ({
          name: part.getAttribute("aria-label") ?? part.textContent,
          box: part.getBoundingClientRect(),
        }))
        // The picture and its menu are one button in two halves.
        .filter(({ name, box }) => name !== "Your account menu" && box.width > 1 && box.top < 60)
        .sort((a, b) => a.box.left - b.box.left);
      return parts.flatMap(({ name, box }, at) => {
        const next = parts[at + 1];
        return next && next.box.left < box.right ? [`${name} and ${next.name}`] : [];
      });
    });

  for (const width of [320, 360, 390, 768, 1024, 1160, 1280, 1344, 1440]) {
    await step(`the bar has room at ${width}px`, async () => {
      await page.setViewportSize({ width, height: 900 });
      await open(page, "/app/budget");
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      );
      expect(await crowded()).toEqual([]);
      // Too little room on the smallest phones and where the area links fill the bar.
      await expect(tag).toBeVisible({ visible: width !== 320 && width !== 1024 });
    });
  }

  await step("when Plus ends the app is mint again, and the choice is kept", async () => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await setPlus("Flump");
    await open(page, "/");
    await expect(root).not.toHaveAttribute("data-colour");
    await expect(tag).toHaveCount(0);
    await setPlus("Flump Plus");
    await expect(root).toHaveAttribute("data-colour", "sky");
  });

  await step("go back to mint", async () => {
    await open(page, GENERAL);
    await pick("Mint").check({ force: true });
    await expect(root).not.toHaveAttribute("data-colour");
  });
});
