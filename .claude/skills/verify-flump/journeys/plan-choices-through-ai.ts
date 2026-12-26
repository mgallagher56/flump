import { randomUUID } from "node:crypto";
import { connectAiApp, rowsOf, textOf } from "../../../../apps/e2e/support/mcp.ts";
import type { ToolResult } from "../../../../apps/e2e/support/mcp.ts";
import { expect, journey, open, openArea } from "../scripts/lib.ts";

const POT = "Easy access savings";

const partOf = (read: ToolResult, key: string): ToolResult => {
  const part = read[key];
  return typeof part === "object" && part !== null && !Array.isArray(part) ? part : {};
};

await journey("plan-choices-through-ai", async (j) => {
  const { page, step, save } = j;
  const call = await connectAiApp();
  const main = page.getByRole("main");

  const profile = async (name: string) => {
    const read = await call("get_profile_and_plan");
    save(`profile-${name}.json`, read);
    return partOf(read, "profile");
  };
  const stage = async (version: string, fields: ToolResult) => {
    const staged = await call("stage_changes", {
      idempotencyKey: `verify-${randomUUID()}`,
      changes: [{ ref: "p", kind: "profile_finance", action: "edit", version, fields }],
    });
    save(`staged-${Object.keys(fields).join("-")}.json`, staged);
    return staged;
  };

  await step("while the areas are off, an AI app is told nothing and refused", async () => {
    const before = await profile("areas-off");
    expect(before).toMatchObject({ breathingRoomTargetMonths: null, taxPotAccountId: null });
    await expect(
      stage(textOf(before, "version"), { breathingRoomTargetMonths: 6 }),
    ).rejects.toThrow("not available yet");
  });

  await openArea(j, "Breathing room target", "/app/budget");
  await openArea(j, "Tax pot", "/app/self-assessment");
  await openArea(j, "Year plan", "/app/year-plan");

  let batchId = "";
  await step(
    "it proposes a Breathing room target and a tax pot; nothing is saved yet",
    async () => {
      const accounts = rowsOf(await call("list_accounts"), "accounts");
      const pot = accounts.find((account) => account.label === POT);
      const fields = { breathingRoomTargetMonths: 6, taxPotAccountId: textOf(pot ?? {}, "id") };
      await expect(async () => {
        const staged = await stage(textOf(await profile("areas-on"), "version"), fields);
        expect(staged).toMatchObject({ status: "staged", changeErrors: [] });
        batchId = textOf(staged, "batchId");
      }).toPass({ intervals: [10_000], timeout: 75_000 });
      expect(await profile("staged")).toMatchObject({ breathingRoomTargetMonths: null });
    },
  );

  await step("the review names the account and the months", async () => {
    await open(page, `/app/imports/${batchId}`);
    await expect(main).toContainText(POT);
    await expect(main).toContainText(/Breathing room target.*6/);
  });

  await step("saved, both are in force", async () => {
    await page.getByTestId("import-commit").click();
    await expect(page.getByTestId("import-undo")).toBeVisible();
    expect(await profile("saved")).toMatchObject({ breathingRoomTargetMonths: 6 });
    await open(page, "/app/budget");
  });

  await step("undo takes both away", async () => {
    await open(page, `/app/imports/${batchId}`);
    await page.getByTestId("import-undo").click();
    await page.getByRole("alertdialog").getByRole("button", { name: /^Undo/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: /undone/ })).toBeVisible();
    expect(await profile("undone")).toMatchObject({
      breathingRoomTargetMonths: null,
      taxPotAccountId: null,
    });
  });

  await step("it reads the same left over as the Year plan page", async () => {
    const plan = await call("get_year_plan");
    save("year-plan.json", plan);
    expect(JSON.stringify(plan)).toContain('"leftOverGbp":1485');
    await open(page, "/app/year-plan");
    await expect(page.locator("#year-plan-left-over")).toHaveText("£1,485");
  });
});
