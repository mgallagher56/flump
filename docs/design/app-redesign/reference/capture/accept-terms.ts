import { expect, journey, open } from "../../../../../.claude/skills/verify-flump/scripts/lib.ts";

await journey(
  "proto-accept-terms",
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
  },
  { signedIn: false },
);
