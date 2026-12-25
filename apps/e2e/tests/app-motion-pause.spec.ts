import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { AUTH_STATE } from "../support/auth";
import { waitForHydration } from "../support/page";

/**
 * The app's one ambient motion, the page header orbs' drift (A4, G6), and its stop (R5, WCAG
 * 2.2.2): the header's "Pause motion" stops every orb at once, the choice survives a reload
 * (applied before paint), and under the device's reduced motion nothing moves and no button shows.
 * A wide page that opens with a card has no button, because its orbs rest behind it. Self Assessment stands for every page whose orbs stay beside its title.
 */

const ORB_PAGE = "/app/self-assessment";

/**
 * How many orbs are moving (the moving layers) and how many of their animations play: none means
 * every orb is still or held. Each moving orb plays two (across, and up or down a quarter cycle
 * apart), so a stuck second animation shows.
 */
function runningOrbs(page: Page): Promise<{ orbs: number; animations: number }> {
  return page.evaluate(() => {
    const running = document
      .getAnimations()
      .filter(
        (a) =>
          a.playState === "running" &&
          a.effect instanceof KeyframeEffect &&
          a.effect.target instanceof Element &&
          a.effect.target.closest("[data-orb-group]") !== null,
      );
    const orbs = new Set(
      running.map((a) => (a.effect instanceof KeyframeEffect ? a.effect.target : null)),
    );
    return { orbs: orbs.size, animations: running.length };
  });
}

/** Every orb's animation, running or held: none means the orbs are at rest. */
function orbAnimationNames(page: Page): Promise<Array<string>> {
  return page
    .locator("main header [data-orb-group] [data-orb]")
    .evaluateAll((orbs) => orbs.map((orb) => getComputedStyle(orb).animationName));
}

test.describe("Pause motion in the app header", () => {
  test.use({ storageState: AUTH_STATE, viewport: { width: 1280, height: 900 } });

  test("stops every orb at once, and the choice survives a reload", async ({ page }) => {
    await page.goto(ORB_PAGE);
    await waitForHydration(page);
    const group = page.locator("main header [data-orb-group]");
    await expect(group).toHaveAttribute("aria-hidden", "true");
    await expect(group.locator("[data-orb]")).toHaveCount(3);
    // Moving to start: the three orbs drift.
    await expect.poll(() => runningOrbs(page)).toEqual({ orbs: 3, animations: 6 });

    const pause = page.getByRole("banner").getByRole("button", { name: "Pause motion" });
    await expect(pause).toHaveAttribute("aria-pressed", "false");
    await pause.click();
    await expect(pause).toHaveAttribute("aria-pressed", "true");
    // The tooltip is the name in both states (WCAG 2.5.3); aria-pressed carries the state.
    await expect(pause).toHaveAttribute("title", "Pause motion");
    await expect(page.locator("html")).toHaveAttribute("data-motion", "reduce");
    await expect.poll(() => runningOrbs(page)).toEqual({ orbs: 0, animations: 0 });
    expect(new Set(await orbAnimationNames(page))).toEqual(new Set(["none"]));

    await page.reload();
    // Before hydration: the pre-paint script has already applied the choice.
    await expect(page.locator("html")).toHaveAttribute("data-motion", "reduce");
    expect(await runningOrbs(page)).toEqual({ orbs: 0, animations: 0 });
    await waitForHydration(page);
    await expect(
      page.getByRole("banner").getByRole("button", { name: "Pause motion" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(await runningOrbs(page)).toEqual({ orbs: 0, animations: 0 });
    expect(new Set(await orbAnimationNames(page))).toEqual(new Set(["none"]));

    // Pressed again, the orbs move again.
    await page.getByRole("banner").getByRole("button", { name: "Pause motion" }).click();
    await expect(page.locator("html")).not.toHaveAttribute("data-motion", "reduce");
    await expect.poll(() => runningOrbs(page)).toEqual({ orbs: 3, animations: 6 });
  });

  test("a stored pause looks pressed, with the Play glyph, before any script of the app runs", async ({
    page,
  }) => {
    // The stored choice, as an earlier visit leaves it; the inline pre-paint script reads it.
    await page.addInitScript(() => localStorage.setItem("flump-motion", "reduce"));
    // No app script loads, so the page stays as the server drew it, never hydrated.
    await page.route("**/*", (route) =>
      route.request().resourceType() === "script" ? route.abort() : route.continue(),
    );
    await page.goto(ORB_PAGE);
    await expect(page.locator("html")).toHaveAttribute("data-motion", "reduce");
    const pause = page.getByRole("banner").getByRole("button", { name: "Pause motion" });
    await expect(pause).toBeVisible();
    // The server cannot know the choice, so aria-pressed waits for hydration; the look does not.
    await expect(pause).toHaveAttribute("aria-pressed", "false");
    await expect(pause.locator('[data-glyph="play"]')).toBeVisible();
    await expect(pause.locator('[data-glyph="pause"]')).toBeHidden();
    const look = await pause.evaluate((button) => {
      const probe = document.createElement("span");
      probe.style.color = "var(--colors-primary)";
      document.body.append(probe);
      const primary = getComputedStyle(probe).color;
      probe.remove();
      const style = getComputedStyle(button);
      return { primary, border: style.borderTopColor, ink: style.color };
    });
    expect(look.border).toBe(look.primary);
    expect(look.ink).toBe(look.primary);
  });

  test("on a page that opens with a card the orbs rest behind it, so only a phone has the button", async ({
    page,
  }) => {
    await page.goto("/app/accounts");
    await waitForHydration(page);
    await expect(page.locator("[data-hero-figure]")).toBeVisible();
    expect(await runningOrbs(page)).toEqual({ orbs: 0, animations: 0 });
    await expect(page.getByRole("button", { name: "Pause motion" })).toHaveCount(0);

    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(() => runningOrbs(page)).toEqual({ orbs: 3, animations: 6 });
    await expect(page.getByRole("button", { name: "Pause motion" })).toBeVisible();
  });

  test("on wide Settings a tab that opens with a card has its orbs behind it, so no button", async ({
    page,
  }) => {
    await page.goto("/app/settings");
    await waitForHydration(page);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await runningOrbs(page)).toEqual({ orbs: 0, animations: 0 });
    await expect(page.getByRole("button", { name: "Pause motion" })).toHaveCount(0);

    await page.goto("/app/settings?tab=what-you-use");
    await expect.poll(() => runningOrbs(page)).toEqual({ orbs: 3, animations: 6 });
    await expect(page.getByRole("button", { name: "Pause motion" })).toBeVisible();

    await page.goto("/app/settings");
    await page.setViewportSize({ width: 820, height: 900 });
    await expect.poll(() => runningOrbs(page)).toEqual({ orbs: 3, animations: 6 });
    await expect(page.getByRole("button", { name: "Pause motion" })).toBeVisible();
  });
});

test.describe("under the device's reduced motion", () => {
  test.use({
    storageState: AUTH_STATE,
    viewport: { width: 1280, height: 900 },
    reducedMotion: "reduce",
  });

  test("no orb moves and there is no Pause motion to press", async ({ page }) => {
    await page.goto(ORB_PAGE);
    await waitForHydration(page);
    await expect(page.locator("main header [data-orb-group] [data-orb]")).toHaveCount(3);
    expect(await runningOrbs(page)).toEqual({ orbs: 0, animations: 0 });
    expect(new Set(await orbAnimationNames(page))).toEqual(new Set(["none"]));
    await expect(page.getByRole("button", { name: "Pause motion" })).toHaveCount(0);
  });
});
