import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { AUTH_STATE } from "../../support/auth";
import { linkSpecHeaders } from "../../support/client-address";
import { waitForHydration } from "../../support/page";
import { applyPersona } from "../../support/personas";

// Its own client address, so the per-address ceiling counts this file alone (client-address.ts).
test.use({ storageState: AUTH_STATE, extraHTTPHeaders: linkSpecHeaders(import.meta.filename) });

type Account = {
  id: string;
  name: string;
  balance: number | string;
  interestRate?: number | string | null;
  ownership?: string;
  sharePercent?: number | null;
};

const api = (page: Page, path: string, method = "GET", body?: unknown) =>
  page.evaluate(
    async ({ path, method, body }) => {
      const response = await fetch(`/api${path}`, {
        method,
        headers: { "Content-Type": "application/json", "x-flump-request": "1" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      if (!response.ok) {
        throw new Error(`${method} ${path} ${response.status}`);
      }
      return (await response.json()) as unknown;
    },
    { path, method, body },
  );

const findEasy = async (page: Page) => {
  const accounts = (await api(page, "/accounts")) as Array<Account>;
  const easy = accounts.find((a) => a.name === "Easy access savings");
  if (!easy) {
    throw new Error("homeowner persona has no Easy access savings account");
  }
  return easy;
};

// L67 (SD-1, JO-1): editing only the rate of a joint savings account, opened from its Savings row, leaves its
// balance alone. The edit form holds the whole balance (7,600), never the 40% share (3,040).
test("L67 a rate-only edit of a joint savings account keeps its balance", async ({ page }) => {
  await page.goto("/app");
  await applyPersona(page, "homeowner");

  const easy = await findEasy(page);
  const before = {
    ownership: easy.ownership ?? "sole",
    sharePercent: easy.sharePercent ?? null,
    interestRate:
      easy.interestRate === null || easy.interestRate === undefined
        ? null
        : Number(easy.interestRate),
  };
  const whole = Number(easy.balance);
  // 7,600 x 40% = 3,040, shown in whole pounds.
  const share = `£${Math.round(whole * 0.4).toLocaleString("en-GB")}`;

  try {
    await api(page, `/accounts/${easy.id}`, "PATCH", { ownership: "joint", sharePercent: 40 });

    await page.goto("/app/savings");
    await waitForHydration(page);
    const row = page.locator("[data-list-row]").filter({ hasText: "Easy access savings" });
    await expect(row).toContainText(share);

    await row.getByRole("link", { name: "Easy access savings" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Easy access savings" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Edit account" });
    await expect(dialog.getByLabel("Balance", { exact: true })).toHaveValue(
      new RegExp(whole.toLocaleString("en-GB")),
    );
    await expect(dialog).toContainText("This is the whole balance. Your share is 40% of it.");
    await dialog.getByLabel("Interest rate (AER)").fill("4.1");
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(dialog).toBeHidden();

    await page.goto("/app/savings");
    await expect(row).toContainText(share);
    expect(Number((await findEasy(page)).balance)).toBe(whole);
  } finally {
    await api(page, `/accounts/${easy.id}`, "PATCH", before);
  }
});
