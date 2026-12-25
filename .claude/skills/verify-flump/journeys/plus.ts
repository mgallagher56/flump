/**
 * plus: on /app/plus choose a way to pay, see that plan's key terms and the button that stays off
 * until the box is ticked, and that payment cannot open without Stripe. Then give the account Plus
 * from Settings, as an admin can, and see every Plus page say so. Last, take it away again.
 * Expects a run started with `up --admin`; any UK persona on the free plan works.
 * No real or test payment is made: this stack has no Stripe key.
 */
import { expect, journey, open, openArea } from "../scripts/lib.ts";

const SETTINGS = "/app/settings?tab=plan";

await journey("plus", async (j) => {
  const { page, step } = j;
  await openArea(j, "Flump Plus", "/app/plus");
  const terms = page.getByTestId("plus-key-terms");
  const tick = page.getByTestId("plus-tick");
  const checkout = page.getByTestId("plus-checkout");

  await step("the page asks for a plan first", async () => {
    await open(page, "/app/plus");
    await expect(page.getByRole("heading", { level: 1, name: "Flump Plus" })).toBeVisible();
    await expect(checkout).toBeDisabled();
    await expect(page.getByText("Choose how you pay to continue.")).toBeVisible();
    await expect(terms).toHaveCount(0);
  });

  await step("scrolled past the opening, a bar offers Plus and leads to the form", async () => {
    const bar = page.getByTestId("plus-buy-bar");
    await expect(bar).toHaveCount(0);
    // Short, so that the table can fill the view: a new run has few parts open.
    await page.setViewportSize({ width: 1280, height: 500 });
    await page.getByRole("table", { name: "What is on each plan" }).scrollIntoViewIfNeeded();
    await expect(bar).toContainText("From £4.99 a month");
    await bar.getByRole("link", { name: "Get Flump Plus" }).click();
    await expect(page.getByRole("heading", { name: "Choose your plan" })).toBeFocused();
    await expect(bar).toHaveCount(0);
    await page.setViewportSize({ width: 1280, height: 900 });
    await expect(checkout).toBeInViewport();
  });

  await step("somebody who came to buy starts at the form", async () => {
    // Where sign-up sends them from the pricing page's "Get Flump Plus".
    await open(page, "/app/plus?order=1");
    await expect(page).toHaveURL(/\/app\/plus#plus-order$/);
    await expect(page.getByRole("heading", { name: "Choose your plan" })).toBeInViewport();
  });

  await step("Monthly shows its key terms, and the tick turns the button on", async () => {
    await page.getByRole("radio", { name: /^Monthly/ }).check();
    await expect(terms).toContainText("Flump Plus monthly.");
    await expect(terms).toContainText("get a full refund");
    await expect(checkout).toBeDisabled();
    await tick.check();
    await expect(checkout).toBeEnabled();
  });

  await step("Annual shows its own terms and needs a new tick", async () => {
    await page.getByRole("radio", { name: /^Annual/ }).check();
    await expect(terms).toContainText("Flump Plus annual.");
    await expect(tick).not.toBeChecked();
    await expect(checkout).toBeDisabled();
  });

  await step("with no Stripe here, payment does not open and the page says so", async () => {
    await tick.check();
    await checkout.click();
    await expect(page.getByTestId("plus-checkout-error")).toContainText(
      "You have not paid anything.",
    );
  });

  const give = page.getByRole("switch", { name: /^Give this account Plus/ });
  const plan = page.getByTestId("plan-name");

  await step("Settings: give this account Plus", async () => {
    await open(page, SETTINGS);
    await expect(plan).toHaveText("Flump");
    // It only moves once the server answers, which check() does not wait for.
    await give.click();
    await expect(plan).toHaveText("Flump Plus");
    await page.reload();
    await expect(plan).toHaveText("Flump Plus");
  });

  await step("the Plus page and the page after payment both say you have it", async () => {
    await open(page, "/app/plus/return");
    await expect(
      page.getByRole("heading", { level: 1, name: "You have Flump Plus" }),
    ).toBeVisible();
    await open(page, "/app/plus");
    await expect(page.getByTestId("plus-current")).toContainText("You have Flump Plus");
    await expect(checkout).toHaveCount(0);
  });

  await step("take Plus away: back to the free plan", async () => {
    await open(page, SETTINGS);
    await give.click();
    await expect(plan).toHaveText("Flump");
    await open(page, "/app/plus");
    await expect(checkout).toBeVisible();
  });
});
