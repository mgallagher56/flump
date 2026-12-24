/**
 * imports: from /app/imports open the import left for review, save it, see it saved in
 * the list, then undo it. `imports-discard` covers the other way out.
 * Expects the everything persona, which has imports waiting.
 * Run: verify-flump up --persona everything, then verify-flump drive imports <run-id>
 * Imports are not on the /api allow-list, so each state is proved by a reload and on the list page.
 */
import { expect, journey, open } from "../scripts/lib.ts";

const balances = (n: number) => (n === 1 ? "1 monthly balance" : `${n} monthly balances`);

await journey("imports", async ({ page, step, save }) => {
  const result = page.locator("#import-result");
  let id = "";
  let count = 0;

  const waiting = page.getByRole("link", { name: /^Review: / });
  let before = 0;
  let month = "";
  /** Whether net worth history has a recorded balance for the import's month. The persona has none. */
  const isRecorded = async (yes: boolean) => {
    await open(page, "/app/accounts/history");
    const data = page.getByRole("button", { name: "Show data: net worth by month" });
    await data.click();
    const months = page.getByRole("row").filter({ hasText: /[A-Z][a-z]+ \d{4}/ });
    await expect(months.first()).toBeVisible();
    // Without a balance the month is absent, or carried forward from an earlier import.
    const recorded = months.filter({ hasText: month }).filter({ hasText: "Recorded" });
    await expect(recorded).toHaveCount(yes ? 1 : 0);
  };

  await step("the list shows imports to review", async () => {
    await open(page, "/app/imports");
    await expect(page.getByRole("heading", { level: 1, name: "Imports" })).toBeVisible();
    await expect(waiting.first()).toBeVisible();
    before = await waiting.count();
    const name = (await waiting.first().textContent()) ?? "";
    month = /[A-Z][a-z]+ \d{4}$/.exec(name)?.[0] ?? "";
    expect(month).not.toBe("");
    await isRecorded(false);
    await open(page, "/app/imports");
  });

  await step("open it: nothing is saved yet", async () => {
    await waiting.first().click();
    await expect(page.getByRole("heading", { level: 1, name: "Review import" })).toBeVisible();
    id = page.url().split("/").at(-1) ?? "";
    const commit = page.getByTestId("import-commit");
    await expect(commit).toHaveText(/^Save \d+ monthly balances?$/);
    count = Number(/\d+/.exec((await commit.textContent()) ?? "")?.[0]);
    save("plan.txt", (await page.getByTestId("import-plan").textContent()) ?? "");
  });

  await step("save it", async () => {
    await page.getByTestId("import-commit").click();
    await expect(page.getByRole("heading", { level: 1, name: "Import saved" })).toBeVisible();
    await expect(result).toContainText(new RegExp(`\\b${count} new balances? saved`));
    save("saved.txt", (await result.textContent()) ?? "");
  });

  const row = () => page.getByRole("row").filter({ has: page.getByTestId(`import-open-${id}`) });
  await step("the list says it is saved", async () => {
    await open(page, "/app/imports");
    await expect(row()).toContainText(`${count} saved`);
    await expect(waiting).toHaveCount(before - 1);
  });

  await step("net worth history records the imported month", async () => {
    await isRecorded(true);
  });

  await step("undo it", async () => {
    await open(page, `/app/imports/${id}`);
    await page.getByTestId("import-undo").click();
    const dialog = page.getByRole("alertdialog", { name: "Undo this import?" });
    await dialog.getByRole("button", { name: "Undo import" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Import undone" })).toBeVisible();
    await expect(result).toContainText(`${count} removed`);
    save("undone.txt", (await result.textContent()) ?? "");
    await open(page, "/app/imports");
    await expect(row()).toContainText("Undone");
    await expect(row()).toContainText(balances(count));
    await isRecorded(false);
  });
});
