/**
 * your-year: on /app/accounts/your-year read the change over the year, check it is the sum of each
 * account's change, then hide a part and see it stay hidden.
 * Expects a run started with `up --admin` and a persona with past months of balances (every
 * persona has six; early in a year they fall mostly in the year before).
 */
import { expect, journey, open, openArea } from "../scripts/lib.ts";

/** "+£1,820" or "−£40" as a number. */
const signed = (text: string): number => {
  const amount = Number(/£([\d,]+)/.exec(text)?.[1]?.replaceAll(",", ""));
  return /[-−][\s\u2060]*£/.test(text) ? -amount : amount;
};

await journey("your-year", async (j) => {
  const { page, step, save } = j;
  await openArea(j, "Your year", "/app/accounts/your-year");
  const hero = page.getByTestId("hero-figure");
  let change = Number.NaN;

  await step("open it from net worth history", async () => {
    await open(page, "/app/accounts/history");
    await page.getByRole("link", { name: "See your history year by year" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Your year" })).toBeVisible();
    await expect(hero).toContainText("Net worth change in");
    change = signed((await hero.textContent()) ?? "");
    expect(change).not.toBeNaN();
  });

  await step("the change is the sum of each account's change", async () => {
    await page.getByRole("button", { name: "Show each account" }).click();
    const rows = page.locator("#snapshot-change-accounts [data-list-row]");
    await expect(rows.first()).toBeVisible();
    // The last cell is the account's effect on net worth, so a debt that falls counts up.
    const effects = await rows.evaluateAll((all) =>
      all.map((row) => row.querySelector("td:last-child [aria-hidden]")?.textContent ?? ""),
    );
    const sum = effects.reduce((total, effect) => total + signed(effect), 0);
    save("accounts.json", { change, sum, effects });
    expect(sum).toBe(change);
  });

  const chart = page.getByRole("region", { name: "Net worth by month" });
  const choose = page.getByRole("button", { name: "Choose what shows here" });
  const sheet = page.getByRole("dialog", { name: "Choose what shows here" });
  const toggle = sheet.getByRole("checkbox", { name: "Net worth by month" });

  await step("hide the chart: it stays hidden after a reload", async () => {
    await expect(chart).toBeVisible();
    await choose.click();
    await toggle.uncheck();
    await sheet.getByRole("button", { name: "Done" }).click();
    await expect(chart).toHaveCount(0);
    await page.reload();
    await expect(hero).toBeVisible();
    await expect(chart).toHaveCount(0);
  });

  await step("show the chart again", async () => {
    await open(page, "/app/accounts/your-year");
    await choose.click();
    await toggle.check();
    await sheet.getByRole("button", { name: "Done" }).click();
    await expect(chart).toBeVisible();
  });
});
