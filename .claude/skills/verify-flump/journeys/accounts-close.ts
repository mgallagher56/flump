/**
 * accounts-close: close two accounts, see them counted in the shut section, open one from there,
 * then reopen both from the list.
 * Run: verify-flump drive accounts-close (homeowner)
 */
import type { Page } from "@playwright/test";
import { expect, journey, open } from "../scripts/lib.ts";

const NAMES = ["Credit card", "Easy access savings"] as const;

interface Account {
  id: string;
  name: string;
  balance: number | null;
  closedOn: string | null;
}

const section = (page: Page) => page.getByTestId("accounts-closed");
const title = (page: Page) => page.getByRole("button", { name: "Closed accounts" });

await journey("accounts-close", async ({ page, step, api, save }) => {
  const read = async () => {
    const accounts = (await api("/accounts")) as Array<Account>;
    return NAMES.map((name) => accounts.find((account) => account.name === name));
  };

  for (const name of NAMES) {
    await step(`close ${name} from its page`, async () => {
      await open(page, "/app/accounts");
      await page.getByRole("main").getByRole("link", { name, exact: true }).click();
      await page.getByRole("button", { name: "Close account" }).click();
      const question = page.getByRole("alertdialog", { name: `Close ${name}?` });
      await question.getByRole("button", { name: "Close account" }).click();
      await expect(page.getByTestId("account-closed")).toContainText("Closed on");
    });
  }

  await step("Accounts: the section is shut to its count", async () => {
    await open(page, "/app/accounts");
    await expect(section(page)).toContainText("2 accounts");
    await expect(title(page)).toHaveAttribute("aria-expanded", "false");
    save("closed.json", await read());
  });

  await step("opened: each has a Reopen button", async () => {
    await title(page).click();
    await expect(section(page).getByRole("button", { name: /^Reopen / })).toHaveCount(2);
  });

  await step("a row opens the account's page", async () => {
    await section(page).getByRole("link", { name: NAMES[0], exact: true }).click();
    await expect(page.getByRole("button", { name: "Reopen account" })).toBeVisible();
  });

  await step(
    "reopen the first: it goes back in the list, and focus stays by the section",
    async () => {
      await open(page, "/app/accounts");
      await page.getByRole("button", { name: `Reopen ${NAMES[0]}` }).click();
      await expect(page.getByText(`${NAMES[0]} reopened`).first()).toBeVisible();
      await expect(section(page).getByRole("listitem")).toHaveCount(1);
      await expect(title(page)).toBeFocused();
    },
  );

  await step("reopen the last: the section goes", async () => {
    await page.getByRole("button", { name: `Reopen ${NAMES[1]}` }).click();
    await expect(section(page)).toHaveCount(0);
    await expect(page.getByText(`${NAMES[1]} reopened`).first()).toBeVisible();
    await expect(
      page.getByRole("main").getByRole("link", { name: NAMES[1], exact: true }),
    ).toBeFocused();
    const reopened = await read();
    save("reopened.json", reopened);
    expect(reopened.map((account) => account?.closedOn)).toEqual([null, null]);
    expect(reopened.map((account) => Number(account?.balance))).toEqual([0, 0]);
  });
});
