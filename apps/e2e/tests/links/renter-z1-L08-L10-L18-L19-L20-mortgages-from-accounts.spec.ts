import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";
import { openAddAccount, saveAddAccount } from "../../support/add-account-dialog";
import { AUTH_STATE } from "../../support/auth";
import { backendCall } from "../../support/backend";
import { linkSpecHeaders } from "../../support/client-address";
import { accountsPageRow, accountsRowOnPage, listAccounts, pageApi } from "../../support/links-api";
import { waitForHydration } from "../../support/page";
import { applyPersona, existingUserSwitches, RENTER } from "../../support/personas";

// Its own client address, so the per-address ceiling counts this file alone (client-address.ts).
test.use({ storageState: AUTH_STATE, extraHTTPHeaders: linkSpecHeaders(import.meta.filename) });

// Named "renter-z1-" so it runs last, after the other renter specs (files run in name order, one
// at a time): the user is already the renter, so it spends no reset on a persona switch.

/** Opens Add account on "Home or property", named, as a home or a rental. */
async function openAddHome(page: Page, name: string, kind: "home" | "rental"): Promise<Locator> {
  const dialog = await openAddAccount(page);
  await dialog.getByLabel("Account type", { exact: true }).selectOption("Home or property");
  await dialog.getByLabel("Name", { exact: true }).fill(name);
  await dialog.getByLabel("Home or rental", { exact: true }).selectOption(kind);
  return dialog;
}

/** Turns on "There is a mortgage on it" and names the mortgage. */
async function addMortgage(dialog: Locator, name: string): Promise<void> {
  await dialog.getByRole("switch", { name: "There is a mortgage on it" }).check();
  await dialog.getByLabel("Mortgage name", { exact: true }).fill(name);
}

// L10, L08, L19, L20 and L18 (system audit slice 4) in one sequence on the renter persona, who has no
// property, so the Accounts dialog offers the value field. One persona switch and no deletes:
// account deletes and resets share the backend's "destructive" limit of 10 an hour, and the next
// spec's persona switch clears what this one adds. The link project runs one test at a time.
test("L10 L08 L19 L20 L18 mortgages added on Accounts are what the Mortgage page reads", async ({
  page,
}) => {
  await page.goto("/app");
  await applyPersona(page, "renter");

  // L10: a home value typed with a new mortgage is saved in one step as the home, linked to the
  // mortgage. Loan to value: 186,000 / 310,000 = 0.6, so 60%. Before slice 4 the browser made two
  // calls and nothing said which property the mortgage was on.
  // Since "Two rows, one form" (owner, 10 December 2026) a mortgage is added through the one
  // "Home or property" entry: the home's name and value, then the mortgage switch and its fields.
  let dialog = await openAddHome(page, "L10 home", "home");
  await dialog.getByLabel("What it is worth (optional)", { exact: true }).fill("310000");
  await addMortgage(dialog, "L10 mortgage");
  await dialog.getByLabel("Amount owed", { exact: true }).fill("186000");
  // A rate and years left, so the Mortgage page shows its saved figures rather than asking for them.
  await dialog.getByLabel("Interest rate (optional)", { exact: true }).fill("4.5");
  await dialog.getByLabel("Years left (optional)", { exact: true }).fill("25");
  await saveAddAccount(dialog);
  let accounts = await listAccounts(page);
  const l10 = accounts.find((a) => a.name === "L10 mortgage");
  const home = accounts.find((a) => a.type === "Property");
  expect(home).toMatchObject({ balance: 310_000, accountSubtype: "home" });
  expect(l10?.linkedAccountId).toBe(home?.id);
  await page.goto("/app/mortgage");
  await expect(page.locator("#mortgage-saved")).toContainText("60%");

  // L08: a mortgage added on Accounts carries the rate, payment, term and repayment type the
  // Mortgage page reads. Before slice 4 the Accounts dialog had no rate, payment or term. (The
  // page opens on the first residential mortgage, L10's, so this one is checked as stored.)
  // With no value typed, the combined form saves the mortgage on its own, as the old Mortgage type
  // did; the property name it asks for is not saved.
  dialog = await openAddHome(page, "L08 home", "home");
  await addMortgage(dialog, "L08 mortgage");
  await dialog.getByLabel("Amount owed", { exact: true }).fill("120000");
  await dialog.getByLabel("Interest rate (optional)", { exact: true }).fill("4.5");
  await dialog.getByLabel("Monthly payment (optional)", { exact: true }).fill("700");
  await dialog.getByLabel("How it is repaid (optional)", { exact: true }).selectOption("repayment");
  await dialog.getByLabel("Years left (optional)", { exact: true }).fill("20");
  await saveAddAccount(dialog);
  accounts = await listAccounts(page);
  expect(accounts.find((a) => a.name === "L08 mortgage")).toMatchObject({
    balance: -120_000,
    interestRate: 4.5,
    monthlyContribution: 700,
    termMonths: 240,
    repaymentType: "repayment",
  });

  // L19 and L20 (HM-4, DB-1, decision 4 A): a buy-to-let mortgage added with the rental's value
  // stores the value once, as a rental linked to the mortgage, and the Mortgage page's buy-to-let
  // tab shows the account. Before slice 4 the tab read the profile and asked again.
  // The old "Kind of mortgage" select is gone by design: the mortgage's kind follows the
  // property's, so choosing Rental property makes it buy to let (btl_mortgage).
  // Buy to let is offered once the landlord section is switched on (owner, 16 Dec 2026), as someone
  // adding a let property does first; its intro is marked seen so the sheet does not cover the page.
  const seeded = existingUserSwitches(RENTER.profile);
  const pagesOn = (extra: Array<string>) => ({
    enabledPages: [...seeded.enabledPages, ...extra],
    introsSeen: [...seeded.introsSeen, ...extra],
  });
  await pageApi(page, "/user-profile", "PATCH", pagesOn(["landlord"]));
  await page.reload();
  dialog = await openAddHome(page, "L19 rental", "rental");
  await dialog.getByLabel("What it is worth (optional)", { exact: true }).fill("235000");
  await addMortgage(dialog, "L19 BTL mortgage");
  await dialog.getByLabel("Amount owed", { exact: true }).fill("150000");
  await dialog.getByLabel("Interest rate (optional)", { exact: true }).fill("5");
  await dialog
    .getByLabel("How it is repaid (optional)", { exact: true })
    .selectOption("interest-only");
  await saveAddAccount(dialog);
  accounts = await listAccounts(page);
  const btl = accounts.find((a) => a.name === "L19 BTL mortgage");
  const rental = accounts.find((a) => a.type === "Property" && a.accountSubtype === "rental");
  expect(rental?.balance).toBe(235_000);
  expect(btl?.linkedAccountId).toBe(rental?.id);
  await page.goto("/app/mortgage");
  await waitForHydration(page);
  const saved = page.locator("#mortgage-saved");
  await expect(saved).not.toContainText("£150,000");
  await page.getByRole("tab", { name: "Buy to let" }).click();
  await expect(saved).toContainText("£150,000");
  // Back to the persona's own switches, so later specs see the renter as seeded.
  await pageApi(page, "/user-profile", "PATCH", pagesOn([]));

  // L18 as decision 14 option B restates it: a property and its mortgage are linked; the
  // mortgage's share is copied to the property when the pair is set up, and either may then differ
  // (unequal owners with a joint mortgage). Before slice 4 there was no link, and a mortgage's share
  // overwrote its property's.
  const pair = await backendCall<{ mortgage: { id: string }; property: { id: string } }>(
    "/accounts/mortgage-with-property",
    "POST",
    {
      mortgage: { name: "L18 mortgage", balance: 100_000, ownership: "joint", sharePercent: 40 },
      property: { name: "L18 home", balance: 200_000 },
    },
  );
  accounts = await listAccounts(page);
  const pairProperty = () => accounts.find((a) => a.id === pair.property.id);
  const pairMortgage = () => accounts.find((a) => a.id === pair.mortgage.id);
  expect(pairMortgage()?.linkedAccountId).toBe(pair.property.id);
  expect(pairProperty()).toMatchObject({ ownership: "joint", sharePercent: 40 });
  await expect(await accountsPageRow(page, "L18 home")).toContainText("Joint, 40%");
  await expect(await accountsRowOnPage(page, "L18 mortgage")).toContainText("Joint, 40%");
  await pageApi(page, `/accounts/${pair.mortgage.id}`, "PATCH", { sharePercent: 50 });
  accounts = await listAccounts(page);
  expect(pairMortgage()?.sharePercent).toBe(50);
  expect(pairProperty()?.sharePercent).toBe(40);
  await expect(await accountsPageRow(page, "L18 mortgage")).toContainText("Joint, 50%");
  await expect(await accountsRowOnPage(page, "L18 home")).toContainText("Joint, 40%");
});
