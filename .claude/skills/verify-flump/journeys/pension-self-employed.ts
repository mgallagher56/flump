/**
 * pension-self-employed: open Pension as a self-employed person, see the payments into their own
 * pot with no employer or rate, try a higher monthly payment and check the result by hand, see that
 * nothing was saved, then read what the pot form and Child Benefit say about the top-up.
 * Expects the selfemployed persona (£46,000, Wales, one personal pension paid £300 a month).
 * Run: verify-flump seed selfemployed <run-id>, then
 * verify-flump drive pension-self-employed <run-id>
 */
import { expect, journey, open } from "../scripts/lib.ts";

// Worked by hand. The pot takes £300 a month with the top-up, so the person pays 300 x 0.8 = £240.
// Paying £400 puts 400 / 0.8 = £500 in: £200 more. Income of £46,000 is under the higher rate, so
// the top-up is all the relief: take-home falls by the £160 paid and £40 is covered.

await journey("pension-self-employed", async ({ page, step }) => {
  const zone = page.getByRole("region", { name: "Estimate a change" });
  const goingIn = page.locator("[data-kpi-card]").filter({ hasText: "Going in each month" });

  await step("open Pension: the pot's payment, and nothing about an employer", async () => {
    await open(page, "/app/pension");
    await expect(goingIn).toContainText("£300");
    await expect(goingIn).toContainText("Payments into your pots");
    const details = page.locator("#pension-details");
    await expect(details).toContainText("£46,000 a year");
    await expect(details).not.toContainText(/employer|salary sacrifice/i);
  });

  await step(
    "pay £400 instead of £240: £160 less take-home, £200 more into the pension",
    async () => {
      await page.getByRole("button", { name: "Show estimate: change what you pay in" }).click();
      const input = zone.getByRole("textbox", { name: /You pay in each month/ });
      await expect(input).toHaveValue(/240/);
      await input.click();
      await page.keyboard.press("ControlOrMeta+A");
      await page.keyboard.type("400");
      await page.keyboard.press("Tab");
      await expect(zone).toContainText("That makes £500 a month with it.");
      await expect(zone).toContainText("-£160 a month");
      await expect(zone).toContainText("+£200 a month");
      await expect(zone).toContainText(
        "Covered by the provider's top-up and any extra tax relief: £40 a month.",
      );
    },
  );

  await step("reload: nothing was saved", async () => {
    await open(page, "/app/pension");
    await expect(goingIn).toContainText("£300");
    await expect(zone).toContainText("Starting from the £240 a month you pay in now");
  });

  await step("adding a pot: the form says to count the top-up", async () => {
    await page.getByRole("button", { name: "Add pension pot" }).first().click();
    await expect(page.getByRole("dialog")).toContainText(
      "If you pay £80 and the provider adds £20, enter £100.",
    );
    await page.keyboard.press("Escape");
  });

  await step("Child Benefit starts from the saved income and says what is not off it", async () => {
    await open(page, "/app/take-home");
    await page.getByRole("button", { name: "Child Benefit", exact: true }).click();
    await page
      .getByRole("combobox", { name: "Children you get Child Benefit for" })
      .selectOption("1");
    await expect(
      page.getByRole("textbox", { name: "Higher income a year before tax" }),
    ).toHaveValue("46,000");
    await expect(page.getByTestId("child-benefit-income-note")).toContainText(
      "from your saved income before any pension payments",
    );
  });
});
