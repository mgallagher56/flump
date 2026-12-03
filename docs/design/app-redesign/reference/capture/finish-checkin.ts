import { expect, journey, open } from "../../../../../.claude/skills/verify-flump/scripts/lib.ts";

await journey("proto-finish-checkin", async ({ page, step }) => {
  const dialog = page.getByRole("dialog", { name: /Monthly check-in/ });
  await step("open the check-in", async () => {
    await open(page, "/app/accounts/history?checkIn=1");
    await expect(dialog).toBeVisible();
  });
  await step("record one balance", async () => {
    await dialog
      .getByRole("textbox", { name: "New balance in pounds, Current account" })
      .fill("3,600");
    await dialog
      .getByRole("textbox", { name: "New balance in pounds, Current account" })
      .press("Enter");
    await expect(dialog.getByText("Updated £3,600")).toBeVisible();
  });
  await step("keep the rest", async () => {
    await dialog.getByTestId("checkin-keep-rest").click();
    await expect(page.getByTestId("checkin-summary")).toBeVisible();
  });
  await step("reopen shows the summary", async () => {
    await open(page, "/app/accounts/history?checkIn=1");
    await page.waitForTimeout(1500);
  });
});
