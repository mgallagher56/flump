import { randomUUID } from "node:crypto";
import { connectAiApp, rowsOf, textOf } from "../../../../apps/e2e/support/mcp.ts";
import type { ToolResult } from "../../../../apps/e2e/support/mcp.ts";
import { expect, journey, open } from "../scripts/lib.ts";

const CHANGED = "Current account";
const NEW_BALANCE = 3600;

await journey("check-in-through-ai", async (j) => {
  const { page, step, save } = j;
  const call = await connectAiApp();
  const main = page.getByRole("main");

  const readThisMonth = async (name: string) => {
    const { thisMonth } = await call("list_check_ins");
    save(`check-ins-${name}.json`, thisMonth);
    return thisMonth as ToolResult;
  };
  const stage = (changes: Array<ToolResult>) =>
    call("stage_changes", { idempotencyKey: `verify-${randomUUID()}`, changes });

  await step("the balances the accounts were added with this month are deleted first", async () => {
    const month = textOf(await readThisMonth("seeded"), "month");
    const balances = await call("list_balances", { fromMonth: month, toMonth: month });
    const deletes = await stage(
      rowsOf(balances, "rows").map((row, index) => ({
        ref: `d${index}`,
        kind: "balance",
        action: "delete",
        id: row.id,
        version: row.version,
      })),
    );
    save("staged-deletes.json", deletes);
    expect(deletes).toMatchObject({ status: "staged", changeErrors: [] });
    await open(page, `/app/imports/${textOf(deletes, "batchId")}`);
    await page.getByTestId("import-commit").click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: /delete/i })
      .click();
    await expect(page.getByTestId("import-undo")).toBeVisible();
  });

  let month = "";
  let accounts: Array<ToolResult> = [];
  await step("an AI app sees which accounts still need a balance", async () => {
    const thisMonth = await readThisMonth("before");
    expect(thisMonth.completed).toBe(false);
    month = textOf(thisMonth, "month");
    accounts = rowsOf(thisMonth, "accountsToRecord");
    expect(accounts.map((account) => account.label)).toContain(CHANGED);
  });

  await step("a check-in without the balances is refused", async () => {
    const alone = await stage([{ ref: "c", kind: "check_in", action: "add", fields: { month } }]);
    save("staged-alone.json", alone);
    expect(JSON.stringify(rowsOf(alone, "changeErrors"))).toContain("balances_missing");
  });

  let batchId = "";
  await step("it proposes each balance and the check-in; nothing is saved yet", async () => {
    const staged = await stage([
      ...accounts.map((account, index) => ({
        ref: `b${index}`,
        kind: "balance",
        action: "add",
        fields: {
          accountId: account.id,
          month,
          value: account.label === CHANGED ? NEW_BALANCE : account.savedBalance,
        },
      })),
      { ref: "c", kind: "check_in", action: "add", fields: { month } },
    ]);
    save("staged.json", staged);
    expect(staged).toMatchObject({ status: "staged", changeErrors: [] });
    batchId = textOf(staged, "batchId");
    expect((await readThisMonth("staged")).completed).toBe(false);
  });

  await step("the review shows the balances and the check-in", async () => {
    await open(page, `/app/imports/${batchId}`);
    await expect(main).toContainText(CHANGED);
    await expect(main).toContainText("3,600");
    await expect(main).toContainText(/check-in/i);
  });

  await step("saved, the check-in is done and Home stops asking for it", async () => {
    await page.getByTestId("import-commit").click();
    await expect(page.getByTestId("import-undo")).toBeVisible();
    const after = await readThisMonth("saved");
    expect(after.completed).toBe(true);
    expect(after.accountsToRecordCount).toBe(0);
    await open(page, "/");
    await expect(page.getByRole("heading", { level: 1, name: "Your money" })).toBeVisible();
    await expect(
      page.getByRole("link", { name: /^(Start monthly|Continue) check-in$/ }),
    ).toHaveCount(0);
  });

  await step("undo takes back the balances and the check-in", async () => {
    await open(page, `/app/imports/${batchId}`);
    await page.getByTestId("import-undo").click();
    await page.getByRole("alertdialog").getByRole("button", { name: /^Undo/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: /undone/ })).toBeVisible();
    const after = await readThisMonth("undone");
    expect(after.completed).toBe(false);
    expect(after.accountsToRecordCount).toBe(accounts.length);
  });
});
