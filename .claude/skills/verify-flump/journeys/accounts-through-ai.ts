import { randomUUID } from "node:crypto";
import { connectAiApp, rowsOf, textOf } from "../../../../apps/e2e/support/mcp.ts";
import type { CallTool } from "../../../../apps/e2e/support/mcp.ts";
import { expect, journey, open } from "../scripts/lib.ts";

const FROM = "Cash ISA";
const TO = `Harbour ISA ${Date.now().toString(36)}`;
const CLOSING = "Easy access savings";

const stage = (call: CallTool, target: { id: string; version: string }, fields: object) =>
  call("stage_changes", {
    idempotencyKey: `verify-${randomUUID()}`,
    changes: [
      {
        ref: "a",
        kind: "account",
        action: "edit",
        id: target.id,
        version: target.version,
        fields: { ...fields },
      },
    ],
  });

await journey("accounts-through-ai", async (j) => {
  const { page, step, save } = j;
  const call = await connectAiApp();

  const listed = async (list: string, name: string) => {
    const read = await call("list_accounts");
    save(`list-${list}.json`, read);
    const row = rowsOf(read, list).find((account) => account.label === name);
    expect(row, `${name} is in ${list}`).toBeDefined();
    return { id: textOf(row ?? {}, "id"), version: textOf(row ?? {}, "version") };
  };
  const saveReview = async (batchId: string) => {
    await open(page, `/app/imports/${batchId}`);
    await page.getByTestId("import-commit").click();
    await expect(page.getByTestId("import-undo")).toBeVisible();
  };
  const undo = async (batchId: string) => {
    await open(page, `/app/imports/${batchId}`);
    await page.getByTestId("import-undo").click();
    await page.getByRole("alertdialog").getByRole("button", { name: /^Undo/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: /undone/ })).toBeVisible();
  };
  const main = page.getByRole("main");

  let renamed = "";
  await step("an AI app proposes a new name; nothing changes yet", async () => {
    const staged = await stage(call, await listed("accounts", FROM), { name: TO });
    save("staged-name.json", staged);
    expect(staged).toMatchObject({ status: "staged", changeErrors: [] });
    renamed = textOf(staged, "batchId");
    await listed("accounts", FROM);
  });

  await step("the review shows the old name and the new one", async () => {
    await open(page, `/app/imports/${renamed}`);
    await expect(main).toContainText(FROM);
    await expect(main).toContainText(TO);
  });

  await step("saved, Accounts shows the new name", async () => {
    await saveReview(renamed);
    await open(page, "/app/accounts");
    await expect(main).toContainText(TO);
    await expect(main).not.toContainText(FROM);
  });

  let closed = "";
  await step("an AI app proposes closing an account, and the review says so", async () => {
    const staged = await stage(call, await listed("accounts", CLOSING), { closed: true });
    save("staged-close.json", staged);
    expect(staged).toMatchObject({ status: "staged", changeErrors: [] });
    closed = textOf(staged, "batchId");
    await open(page, `/app/imports/${closed}`);
    await expect(main).toContainText(CLOSING);
    await expect(main).toContainText("Closed");
  });

  await step("saved, the connector lists it as closed", async () => {
    await saveReview(closed);
    await listed("closedAccounts", CLOSING);
    await open(page, "/app/accounts");
  });

  await step("undo opens it again and puts the old name back", async () => {
    await undo(closed);
    await listed("accounts", CLOSING);
    await undo(renamed);
    await listed("accounts", FROM);
    await open(page, "/app/accounts");
    await expect(main).toContainText(FROM);
  });
});
