import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

/**
 * The phone quick actions button (below md, owner 10 Dec 2026). Pages show no in-page main button
 * on a phone: their main actions are in its menu under "On this page", with the person's quick
 * actions under it.
 */
export const quickActionsButton = (page: Page): Locator =>
  page.getByRole("button", { name: "Quick actions" });

/** One entry of the open quick actions menu. */
export const quickActionsItem = (page: Page, name: string | RegExp): Locator =>
  page.getByRole("menu", { name: "Quick actions" }).getByRole("menuitem", { name, exact: true });

/** Opens the quick actions menu and chooses an entry, as a person on a phone does. */
export async function chooseQuickAction(page: Page, name: string | RegExp): Promise<void> {
  await quickActionsButton(page).click();
  const item = quickActionsItem(page, name);
  await expect(item).toBeVisible();
  await item.click();
}
