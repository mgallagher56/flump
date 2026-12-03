import { expect, journey, open } from "../../../../../.claude/skills/verify-flump/scripts/lib.ts";

await journey(
  "proto-finish-setup",
  async ({ page, step }) => {
    await step("open setup", async () => {
      await page.goto("/login");
      await open(page, "/app/onboarding");
      const agree = page.getByRole("button", { name: "Agree and continue" });
      if (await agree.isVisible().catch(() => false)) {
        await agree.click();
        await page.waitForLoadState("networkidle");
        await open(page, "/app/onboarding");
      }
      await expect(page.getByRole("heading", { level: 1, name: "Set up Flump" })).toBeVisible();
    });
    await step("income", async () => {
      const r = page.getByRole("region", { name: "You and income" });
      await r.getByRole("textbox", { name: "Your age" }).fill("31");
      await r.getByRole("radio", { name: /^Employed/ }).check();
      await r.getByRole("textbox", { name: /^Yearly salary before tax/ }).fill("36,000");
      await r.getByRole("combobox", { name: /^Where do you pay tax/ }).selectOption("England");
      await page.getByRole("button", { name: "Next", exact: true }).click();
    });
    await step("housing", async () => {
      const r = page.getByRole("region", { name: "Housing and spending" });
      await r.getByRole("radio", { name: "Renting", exact: true }).check();
      await r.getByRole("textbox", { name: /^Monthly rent/ }).fill("900");
      await r.getByRole("textbox", { name: /^Other monthly spending/ }).fill("600");
      await page.getByRole("button", { name: "Next", exact: true }).click();
    });
    await step("skip savings", async () => {
      await page
        .getByRole("region", { name: "Savings and debt" })
        .getByRole("button", { name: "Skip this step" })
        .click();
    });
    await step("finish", async () => {
      await page.getByRole("button", { name: "Finish and open dashboard" }).click();
      await expect(page.getByText("Details saved", { exact: true })).toBeVisible();
    });
  },
  { signedIn: false },
);
