import { randomUUID } from "node:crypto";
import { connectAiApp, rowsOf, textOf } from "../../../../apps/e2e/support/mcp.ts";
import type { ToolResult } from "../../../../apps/e2e/support/mcp.ts";
import { getUkMonth } from "../../../../packages/format/src/ukClock.ts";
import { expect, journey, open } from "../scripts/lib.ts";

const ACCOUNT = "Easy access savings";
const LINE = `Rainy day ${Date.now().toString(36)}`;
const GOAL = "New boiler";
const NEW_PAY = 61_000;
const THIS_MONTH = getUkMonth(new Date());

const profileOf = ({ profile }: ToolResult): ToolResult =>
  typeof profile === "object" && profile !== null && !Array.isArray(profile) ? profile : {};

await journey("links-through-ai", async (j) => {
  const { page, step, save } = j;
  const call = await connectAiApp();
  const main = page.getByRole("main");

  const stage = (changes: Array<ToolResult>) =>
    call("stage_changes", { idempotencyKey: `verify-${randomUUID()}`, changes });
  const line = async () => {
    const read = await call("list_budget_entries");
    save("budget.json", read);
    return rowsOf(read, "rows").find((row) => row.name === LINE);
  };
  const goal = async () => {
    const read = await call("list_savings_goals");
    save("goals.json", read);
    return rowsOf(read, "rows").find((row) => row.label === GOAL);
  };

  const undo = async (id: string) => {
    await open(page, `/app/imports/${id}`);
    await page.getByTestId("import-undo").click();
    await page.getByRole("alertdialog").getByRole("button", { name: /^Undo/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: /undone/ })).toBeVisible();
  };

  let accountId = "";
  let batchId = "";
  await step("an AI app proposes a linked budget line and a named goal", async () => {
    const accounts = await call("list_accounts");
    const account = rowsOf(accounts, "accounts").find((row) => row.label === ACCOUNT);
    accountId = textOf(account ?? {}, "id");
    const staged = await stage([
      {
        ref: "b",
        kind: "budget_entry",
        action: "add",
        fields: {
          name: LINE,
          category: "savings",
          amount: 0,
          isEssential: false,
          linkKind: "savings",
          linkAccountId: accountId,
        },
      },
      {
        ref: "g",
        kind: "savings_goal",
        action: "add",
        fields: { accountId, targetAmount: 9000, targetDate: "2028-06-30", label: GOAL },
      },
    ]);
    save("staged.json", staged);
    expect(staged).toMatchObject({ status: "staged", changeErrors: [] });
    batchId = textOf(staged, "batchId");
    expect(await line()).toBeUndefined();
    expect(await goal()).toBeUndefined();
  });

  await step("a debt link to a savings account is refused", async () => {
    const wrong = await stage([
      {
        ref: "x",
        kind: "budget_entry",
        action: "add",
        fields: {
          name: "Wrong link",
          category: "savings",
          amount: 0,
          isEssential: false,
          linkKind: "debt",
          linkAccountId: accountId,
        },
      },
    ]);
    save("staged-wrong-link.json", wrong);
    expect(rowsOf(wrong, "changeErrors")).toHaveLength(1);
  });

  await step("the review names the line, its account and the goal", async () => {
    await open(page, `/app/imports/${batchId}`);
    await expect(main).toContainText(LINE);
    await expect(main).toContainText(ACCOUNT);
    await expect(main).toContainText(GOAL);
  });

  await step("saved, the line reads the account's monthly amount in Budget", async () => {
    await page.getByTestId("import-commit").click();
    await expect(page.getByTestId("import-undo")).toBeVisible();
    expect(await line()).toMatchObject({ linkKind: "savings", linkAccountId: accountId });
    expect(await goal()).toMatchObject({ accountId, targetAmountGbp: 9000 });
    await open(page, "/app/budget");
    await expect(main).toContainText(/Saved\s*£500/);
  });

  await step("undo takes both away", async () => {
    await undo(batchId);
    expect(await line()).toBeUndefined();
    expect(await goal()).toBeUndefined();
  });

  let payBatch = "";
  await step("an AI app proposes new pay and the month it began", async () => {
    const before = await call("get_profile_and_plan");
    save("profile-before.json", before);
    const staged = await stage([
      {
        ref: "p",
        kind: "profile_finance",
        action: "edit",
        version: textOf(profileOf(before), "version"),
        fields: { annualSalary: NEW_PAY, payPaidFrom: THIS_MONTH },
      },
    ]);
    save("staged-pay.json", staged);
    expect(staged).toMatchObject({ status: "staged", changeErrors: [] });
    payBatch = textOf(staged, "batchId");
    await open(page, `/app/imports/${payBatch}`);
    await expect(main).toContainText("61,000");
    await expect(main).toContainText("Paid from");
  });

  await step("saved, the new pay shows, and undo puts the old pay back", async () => {
    await page.getByTestId("import-commit").click();
    await expect(page.getByTestId("import-undo")).toBeVisible();
    expect(profileOf(await call("get_profile_and_plan")).annualSalaryGbp).toBe(NEW_PAY);
    await open(page, "/app/profile");
    await undo(payBatch);
    expect(profileOf(await call("get_profile_and_plan")).annualSalaryGbp).toBe(58_000);
  });
});
