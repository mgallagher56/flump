/**
 * imports-discard: from /app/imports discard an import left for review, and see that it is cleared
 * without saving any of it.
 * Expects the everything persona, which has an import waiting.
 * Run: verify-flump up --persona everything, then verify-flump drive imports-discard <run-id>
 * Imports are not on the /api allow-list, so the state is proved by a reload and in net worth history.
 */
import { expect, journey, open } from "../scripts/lib.ts";

await journey("imports-discard", async ({ page, step }) => {
  const waiting = page.getByRole("link", { name: /^Review: / });
  let id = "";
  let name = "";
  let before = 0;

  await step("the list shows an import to review", async () => {
    await open(page, "/app/imports");
    await expect(waiting.first()).toBeVisible();
    before = await waiting.count();
    name = ((await waiting.first().textContent()) ?? "").replace("Review: ", "");
    id = (await waiting.first().getAttribute("id")) ?? "";
    expect(id).toMatch(/^import-open-/);
  });

  const discarded = () => page.getByRole("row").filter({ has: page.getByTestId(id) });

  await step("discard it", async () => {
    await page.getByRole("button", { name: `Discard ${name}` }).click();
    const dialog = page.getByRole("alertdialog", { name: "Discard this import?" });
    await dialog.getByRole("button", { name: "Discard import" }).click();
    await expect(discarded()).toContainText("Discarded");
  });

  await step("reload: it is still discarded, and there is one fewer to review", async () => {
    await open(page, "/app/imports");
    await expect(discarded()).toContainText("Discarded");
    await expect(discarded()).toContainText("Cleared without saving");
    await expect(waiting).toHaveCount(before - 1);
  });

  await step("net worth history has no balance for its month", async () => {
    const month = /[A-Z][a-z]+ \d{4}$/.exec(name)?.[0] ?? "";
    expect(month).not.toBe("");
    await open(page, "/app/accounts/history");
    await page.getByRole("button", { name: "Show data: net worth by month" }).click();
    const months = page.getByRole("row").filter({ hasText: /[A-Z][a-z]+ \d{4}/ });
    await expect(months.first()).toBeVisible();
    const recorded = months.filter({ hasText: month }).filter({ hasText: "Recorded" });
    await expect(recorded).toHaveCount(0);
  });
});
