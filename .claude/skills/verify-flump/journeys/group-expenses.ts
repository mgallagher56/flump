/**
 * group-expenses: on /app/split-costs make a group of three, add a cost paid by you and one paid by
 * someone else, and see who owes what to the penny. Then record a payment, delete a cost and put it
 * back, make the share link and read the group signed out through it, and turn the link off.
 * Expects a run started with `up --admin`; any persona in pounds works.
 * Groups are not on the /api allow-list, so the saved state is proved by a reload and by the share link.
 */
import { expect, journey, open, openArea } from "../scripts/lib.ts";

const GROUP = `Verify Lisbon ${Date.now().toString(36)}`;

await journey("group-expenses", async (j) => {
  const { page, step, save } = j;
  await openArea(j, "Group expenses", "/app/split-costs");

  const balance = page.locator("#split-your-balance");
  const settle = page.getByRole("region", { name: "Settle up" });
  const costs = page.getByRole("region", { name: "Costs", exact: true });

  await step("make a group with Priya and Tom", async () => {
    await open(page, "/app/split-costs");
    await expect(page.getByRole("heading", { level: 1, name: "Group expenses" })).toBeVisible();
    await page.getByRole("button", { name: "New group" }).first().click();
    const dialog = page.getByRole("dialog", { name: "New group" });
    await dialog.getByRole("textbox", { name: "Group name" }).fill(GROUP);
    await dialog.getByRole("textbox", { name: "Your name in this group" }).fill("Robin");
    await dialog.getByRole("textbox", { name: "Name of person 2" }).fill("Priya");
    await dialog.getByRole("textbox", { name: "Name of person 3" }).fill("Tom");
    await dialog.getByRole("button", { name: "Create group" }).click();
    await expect(page.getByRole("heading", { level: 1, name: GROUP })).toBeVisible();
    await expect(costs).toContainText("No costs yet");
  });

  const addCost = async (amount: string, what: string, paidBy: string) => {
    await page.getByRole("button", { name: "Add a cost" }).first().click();
    const dialog = page.getByRole("dialog", { name: "Add a cost" });
    await dialog.getByRole("textbox", { name: "Amount", exact: true }).fill(amount);
    await dialog.getByRole("textbox", { name: "What was it for?" }).fill(what);
    await dialog.getByRole("combobox", { name: "Paid by" }).selectOption({ label: paidBy });
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(costs).toContainText(what);
  };

  // £90 between three is £30 each, so the other two owe the reader £60.
  await step("add a £90 dinner you paid for: you are owed £60", async () => {
    await addCost("90", "Dinner", "Robin");
    await expect(balance).toContainText("You are owed");
    await expect(balance).toContainText("£60.00");
    await expect(balance).toContainText("Your cost is £30.00.");
  });

  // £30 between three is £10 each. Robin is owed 60 - 10 = £50, Priya owes 30 - 20 = £10, Tom
  // owes 30 + 10 = £40.
  await step("add £30 of tickets Priya paid for: you are owed £50", async () => {
    await addCost("30", "Tickets", "Priya");
    await expect(balance).toContainText("£50.00");
    await expect(balance).toContainText("Your cost is £40.00.");
    await expect(settle).toContainText("Priya pays you");
    await expect(settle).toContainText("£10.00");
    await expect(settle).toContainText("Tom pays you");
    await expect(settle).toContainText("£40.00");
  });

  await step("mark Tom's £40 as paid: only Priya's £10 is left", async () => {
    await settle.getByRole("button", { name: "Mark as paid: Tom pays you" }).click();
    const dialog = page.getByRole("dialog", { name: "Record a payment" });
    await expect(dialog.getByRole("textbox", { name: "Amount" })).toHaveValue(/^40(\.00)?$/);
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(balance).toContainText("£10.00");
    await expect(settle).not.toContainText("Tom pays you");
  });

  // Without the tickets: 60 - 40 already paid = £20.
  await step("delete the tickets: you are owed £20", async () => {
    await costs.getByRole("button", { name: "Tickets" }).click();
    await page
      .getByRole("dialog", { name: "Edit cost" })
      .getByRole("button", { name: "Delete cost" })
      .click();
    const confirm = page.getByRole("alertdialog", { name: "Delete Tickets?" });
    await confirm.getByRole("button", { name: "Delete cost" }).click();
    await expect(confirm).toHaveCount(0);
    await expect(costs).not.toContainText("Tickets");
    await expect(balance).toContainText("£20.00");
  });

  await step("put the tickets back from the activity: £10 again", async () => {
    await page.getByRole("button", { name: "Activity" }).click();
    await page.getByRole("button", { name: "Put it back: Tickets" }).click();
    await expect(costs).toContainText("Tickets");
    await expect(balance).toContainText("£10.00");
  });

  await step("reload: the figures are the same, and the list of groups agrees", async () => {
    await page.reload();
    await expect(balance).toContainText("£10.00");
    save("balance.txt", (await balance.textContent()) ?? "");
    await open(page, "/app/split-costs");
    const row = page.getByRole("listitem").filter({ hasText: GROUP });
    await expect(row).toContainText("3 people, 2 costs");
    await expect(row).toContainText("£10.00");
    await row.getByRole("link", { name: GROUP }).click();
    await expect(page.getByRole("heading", { level: 1, name: GROUP })).toBeVisible();
  });

  let link = "";
  const share = page.getByRole("dialog", { name: "Share with the group" });
  await step("make the share link", async () => {
    await page.getByRole("button", { name: "Share", exact: true }).click();
    await share.getByRole("button", { name: "Make a link" }).click();
    const box = share.getByRole("textbox");
    await expect(box).toHaveValue(/\/split\//);
    link = await box.inputValue();
  });

  // A context of its own: no session, as for someone with no Flump account.
  const guests = await page.context().browser()?.newContext();
  if (!guests) {
    throw new Error("no browser to open the share link in");
  }
  const guest = await guests.newPage();

  await step("signed out, the link shows the group", async () => {
    await guest.goto(link);
    await expect(guest.getByRole("main")).toContainText(GROUP);
    await expect(guest.getByRole("main")).toContainText("Dinner");
    await guest.screenshot({ path: `${j.dir}/share-link-signed-out.png`, fullPage: true });
  });

  await step("turn the link off: it no longer shows the group", async () => {
    await share.getByRole("button", { name: "Turn off the link" }).click();
    const confirm = page.getByRole("alertdialog", { name: /Turn off/ });
    await confirm.getByRole("button", { name: "Turn off the link" }).click();
    await expect(confirm).toHaveCount(0);
    await guest.goto(link);
    await expect(
      guest.getByRole("heading", { level: 1, name: "This link does not work" }),
    ).toBeVisible();
    await expect(guest.getByText(GROUP)).toHaveCount(0);
    await guest.screenshot({ path: `${j.dir}/share-link-off.png`, fullPage: true });
  });
  await guests.close();
});
