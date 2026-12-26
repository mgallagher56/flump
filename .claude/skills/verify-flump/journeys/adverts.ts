/**
 * adverts: somebody arrives on the website from one of our adverts, is asked once whether a cookie
 * may keep the advert's name, and accepts. Signing up saves the name with the account and ends the
 * cookie; Settings shows it, the owner's counts include it, and removing it takes it out of both.
 *
 * `/signup` leaves for WorkOS, which a local run does not have, so the journey checks the address
 * the button goes to and then comes back signed in by `/login`, as the callback would.
 *
 * Needs a run with no persona (seeding agrees to the terms):
 *   verify-flump up --no-seed --admin
 *   verify-flump drive adverts <run-id>
 */
import { expect, hydrated, journey, MARKETING_URL, open, WEB_URL } from "../scripts/lib.ts";

const ADVERT = "meta-budget-jan";
const FROM_ADVERT = `${MARKETING_URL}/?campaign=${ADVERT}`;

await journey(
  "adverts",
  async ({ page, step, save }) => {
    const card = page.getByRole("region", { name: "Is our marketing working?" });
    const advertCookie = async () =>
      (await page.context().cookies(MARKETING_URL)).find((c) => c.name === "flump_advert");
    /** Where the browser asks to go when "sign up" is pressed, without leaving the page. */
    const signUpAddress = async () => {
      let address = "";
      await page.route(`${WEB_URL}/signup**`, async (route) => {
        address = route.request().url();
        await route.abort();
      });
      await page.locator(`main a[href^="${WEB_URL}/signup"]`).first().click();
      await expect.poll(() => address).not.toBe("");
      await page.unroute(`${WEB_URL}/signup**`);
      return new URL(address).search;
    };

    await step("the website asks nobody who did not come from an advert", async () => {
      await page.goto(`${MARKETING_URL}/`);
      await page.waitForLoadState("networkidle");
      await expect(card).toHaveCount(0);
      expect(await signUpAddress()).toBe("");
    });

    await step("somebody from an advert is asked, and nothing is kept yet", async () => {
      await page.goto(FROM_ADVERT);
      await expect(card).toBeVisible();
      const [reject, accept] = await Promise.all(
        ["Reject", "Accept"].map((name) => card.getByRole("button", { name }).boundingBox()),
      );
      expect([reject?.width, reject?.height]).toEqual([accept?.width, accept?.height]);
      expect(await advertCookie()).toBeUndefined();
    });

    await step(
      "on a phone, the home page's section buttons stay clear of the answers",
      async () => {
        const desktop = page.viewportSize();
        for (const width of [320, 390, 560]) {
          await page.setViewportSize({ width, height: 844 });
          await page.goto(FROM_ADVERT);
          await expect(card).toBeVisible();
          await page.mouse.wheel(0, 2500);
          const control = page.getByRole("navigation", { name: "Sections" });
          await expect(control.locator("..")).toHaveCSS("opacity", "1");
          const [below, above] = await Promise.all([card.boundingBox(), control.boundingBox()]);
          expect((above?.y ?? 0) + (above?.height ?? 0)).toBeLessThanOrEqual(below?.y ?? 0);
        }
        if (desktop) {
          await page.setViewportSize(desktop);
        }
        await page.goto(FROM_ADVERT);
        await expect(card).toBeVisible();
      },
    );

    await step("with no answer, sign-up carries the name in its address", async () => {
      expect(await signUpAddress()).toBe(`?campaign=${ADVERT}`);
      expect(await advertCookie()).toBeUndefined();
    });

    await step("More about this opens the cookies page, still asking", async () => {
      await page.goto(FROM_ADVERT);
      await card.getByRole("link", { name: "More about this" }).click();
      await expect(page).toHaveURL(/\/cookies\?campaign=meta-budget-jan#adverts$/);
      await expect(page).toHaveTitle("Cookies and browser storage | Flump");
      await expect(card).toBeVisible();
    });

    await step("Reject keeps only the word no, and nobody is asked again", async () => {
      await card.getByRole("button", { name: "Reject" }).click();
      await expect(card).toHaveCount(0);
      await expect(page.locator("#main")).toBeFocused();
      expect((await advertCookie())?.value).toBe("no");
      await page.goto(FROM_ADVERT);
      await page.waitForLoadState("networkidle");
      await expect(card).toHaveCount(0);
      expect(await signUpAddress()).toBe("");
    });

    await step("the cookies page takes the no back", async () => {
      await page.goto(`${MARKETING_URL}/cookies#adverts`);
      await page.waitForLoadState("networkidle");
      const button = page.getByRole("button", { name: "Don't remember which advert I came from" });
      await expect(button).toHaveAttribute("aria-pressed", "true");
      await button.click();
      await expect(
        page.getByText("This browser remembers nothing about our adverts."),
      ).toBeVisible();
      expect(await advertCookie()).toBeUndefined();
    });

    await step("Accept keeps the advert's name for 30 days", async () => {
      await page.goto(FROM_ADVERT);
      await card.getByRole("button", { name: "Accept" }).click();
      await expect(card).toHaveCount(0);
      const cookie = await advertCookie();
      save("cookie.json", cookie);
      expect(cookie?.value).toBe(ADVERT);
      expect(((cookie?.expires ?? 0) - Date.now() / 1000) / 86_400).toBeCloseTo(30, 1);
      expect(await signUpAddress()).toBe("");
    });

    await step("signing up and agreeing saves the name and ends the cookie", async () => {
      await page.goto("/login");
      await expect(page).toHaveURL(/\/terms-acceptance\?next=/);
      await hydrated(page);
      await page.getByRole("button", { name: "Agree and continue" }).click();
      await page.waitForURL(/\/app\/(welcome|onboarding)$/);
      expect(await advertCookie()).toBeUndefined();
    });

    const security = async () => {
      await open(page, "/app/settings?tab=security");
      return page.getByRole("table", { name: "What each advert brought" });
    };

    await step("the owner's counts include the new account", async () => {
      const table = await security();
      await expect(table.getByRole("row").nth(1)).toContainText(ADVERT);
      await expect(table.getByRole("row").nth(1).getByRole("cell").nth(1)).toContainText("1");
    });

    await step("Privacy choices names the advert", async () => {
      await open(page, "/app/settings?tab=data");
      await page.getByRole("button", { name: "Privacy choices" }).click();
      await expect(page.getByRole("dialog").getByText(`"${ADVERT}"`)).toBeVisible();
    });

    await step("removing it says so and keeps focus", async () => {
      await page.getByRole("button", { name: "Remove the advert's name" }).click();
      await expect(
        page.getByText("Your account no longer holds the name of an advert."),
      ).toBeFocused();
    });

    await step("it has gone from the account and from the counts", async () => {
      await security();
      await expect(
        page.getByText("Nobody has created an account from an advert yet."),
      ).toBeVisible();
      await open(page, "/app/settings?tab=data");
      await page.getByRole("button", { name: "Privacy choices" }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await expect(page.getByText("The advert that brought you")).toHaveCount(0);
    });
  },
  { signedIn: false },
);
