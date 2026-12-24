import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";
import { openAddAccount } from "../support/add-account-dialog";
import { AUTH_STATE } from "../support/auth";
import { backendCall } from "../support/backend";
import { listAccounts, pageApi } from "../support/links-api";
import { settle, waitForHydration } from "../support/page";
import { applyPersona, MOVED_TO_IRELAND } from "../support/personas";

/**
 * A person outside the UK (plan "Opening Flump beyond the UK", step 10): someone who moved to
 * Ireland, whose profile still holds the UK answers and switches saved before the move. Areas built
 * on UK rules are refused, and every other page works in euros with no UK figure or rule on it.
 *
 * Runs last, in its own project (playwright.config.ts), one test at a time: the first moves the one
 * user to Ireland and the last moves them back. Ireland is open in this suite's backend only.
 * The backend refusing each UK-only route is covered in apps/backend/test/authz/authz.features.spec.ts.
 */
test.use({ storageState: AUTH_STATE });
test.describe.configure({ mode: "serial" });

const UK_ONLY_PAGES = [
  "/app/pension",
  "/app/retirement",
  "/app/self-assessment",
  "/app/self-assessment/rental",
  "/app/mortgage-estimates",
  "/tools",
  "/tools/uk-100k-tax-trap-calculator",
  // The old Self Assessment address: a redirect to a refused page, never raw data.
  "/app/tax",
];

/** Words and signs that belong to UK money rules, so none may show on a page open elsewhere. */
const UK_WORDS =
  /£|GBP|\bISAs?\b|\bLISA\b|\bSIPP\b|\bHMRC\b|GOV\.UK|MoneyHelper|National Insurance|Self Assessment|State Pension|Personal Allowance|student loan|council tax|stamp duty|tax year|tax records?|tax code|tax receipts|buy-to-let/i;

/**
 * The open pages, each with figures worked out by hand from the persona (MOVED_TO_IRELAND):
 *   own:  2,400 + 9,000 + 360,000 + 40,000 = 411,400
 *   owe:  240,000 + 1,500 = 241,500, so net worth is 411,400 - 241,500 = 169,900
 *   since last month: 30 + 320 + 400 + 460 up, and 480 + 45 paid off = 1,735
 *   spending: 1,240 + 120 + 50 + 450 + 140 + 200 + 75 = 2,275
 *   left over: 3,600 - 2,275 - 300 saved = 1,025
 *   home equity: 360,000 - 240,000 = 120,000
 */
const OPEN_PAGES: ReadonlyArray<{ path: string; shows: ReadonlyArray<string> }> = [
  { path: "/", shows: ["€169,900", "€1,735", "€2,275", "€240,000"] },
  { path: "/app/accounts", shows: ["€169,900", "€411,400", "€241,500", "€2,400"] },
  { path: "/app/accounts/history", shows: ["€169,900", "Up€1,735"] },
  { path: "/app/budget", shows: ["€1,025", "€3,600", "€2,275", "€300"] },
  { path: "/app/take-home", shows: ["€3,600", "The take-home pay you entered"] },
  { path: "/app/savings", shows: ["€9,000", "€300"] },
  { path: "/app/debt", shows: ["€1,500", "€75"] },
  { path: "/app/mortgage", shows: ["€1,240", "€240,000", "€120,000"] },
  // Nothing logged yet, so no figures: the rate's own label names the currency.
  { path: "/app/invoicing", shows: ["Default hourly rate (€)"] },
  { path: "/app/imports", shows: ["No imports yet"] },
  { path: "/app/profile", shows: ["Your budget uses your take-home pay."] },
  { path: "/app/settings?tab=what-you-use", shows: ["Home and mortgage"] },
  { path: "/app/settings?tab=connect-ai", shows: ["What AI can use"] },
  { path: "/app/settings?tab=data", shows: ["Delete your financial data"] },
];

async function open(page: Page, path: string) {
  const response = await page.goto(path);
  await waitForHydration(page);
  await settle(page);
  return response;
}

/** Only what a person can read counts (`useInnerText`), not the page's data or folded text. */
async function expectNoUkWords(part: Locator, where: string): Promise<void> {
  await expect(part, `UK words on ${where}`).not.toContainText(UK_WORDS, { useInnerText: true });
}

/**
 * Opens each folded part of the page in turn (estimates, details, longer lists) and reads the page
 * with it open. A part is opened once, also when opening another closes it again.
 */
async function expectNoUkWordsFoldedAway(page: Page, where: string): Promise<void> {
  const main = page.getByRole("main");
  const folded = main.locator(
    'button[aria-expanded="false"]:not([aria-haspopup]):not([data-e2e-opened]):visible',
  );
  while ((await folded.count()) > 0) {
    const button = await folded.first().elementHandle();
    const name = await button?.innerText();
    await button?.evaluate((element) => element.setAttribute("data-e2e-opened", ""));
    await button?.click();
    await settle(page);
    await expectNoUkWords(main, `${where}, with "${name}" open`);
  }
}

test("moving to Ireland closes the UK-only pages, which say they are only for the UK", async ({
  page,
}) => {
  // The backend and the web server each reuse one read of a person's areas for 30 seconds, so a
  // move can take a minute to show. The time limit covers that wait and the pages after it.
  test.setTimeout(120_000);
  await page.goto("/app");
  await applyPersona(page, "movedtoireland");
  await expect
    .poll(async () => (await page.request.get("/app/pension")).status(), {
      message: "the Pension page closes after the move",
      intervals: [5000],
      timeout: 70_000,
    })
    .toBe(404);

  for (const path of UK_ONLY_PAGES) {
    await test.step(path, async () => {
      const response = await open(page, path);
      expect(response?.status()).toBe(404);
      await expect(
        page.getByRole("heading", { level: 1, name: "This page is only for the UK" }),
      ).toBeVisible();
      await expect(page.getByRole("main")).not.toContainText(/£|€|coming soon/i);
      // Still signed in: the header keeps the person's own menu (the page was refused before any
      // loader ran).
      const header = page.getByRole("banner");
      await expect(header.getByRole("button", { name: "Account menu" })).toBeVisible();
      await expect(header.getByRole("link", { name: "Sign in" })).toHaveCount(0);
    });
  }
});

test("the open pages show euros and nothing from UK rules", async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto("/app");
  const home = (await listAccounts(page)).find(({ balance }) => Math.abs(balance) === 360_000);
  const pages = [...OPEN_PAGES, { path: `/app/accounts/${home?.id}`, shows: ["€360,000"] }];
  for (const { path, shows } of pages) {
    await test.step(path, async () => {
      const response = await open(page, path);
      expect(response?.status()).toBe(200);
      const main = page.getByRole("main");
      for (const text of shows) {
        await expect(main).toContainText(text);
      }
      await expectNoUkWords(page.locator("body"), path);
      await expectNoUkWordsFoldedAway(page, path);
      // No way in to a closed page is offered, in the menus or on the page.
      for (const closed of UK_ONLY_PAGES) {
        await expect(page.locator(`a[href^="${closed}"]`), `links to ${closed}`).toHaveCount(0);
      }
    });
  }
});

test("the account form offers no UK-only type or kind, and asks for amounts in euros", async ({
  page,
}) => {
  const dialog = await openAddAccount(page);
  const type = dialog.getByRole("combobox", { name: "Account type" });
  const types = await type.getByRole("option").allInnerTexts();
  expect(types).toContain("Savings");
  expect(types.join()).not.toMatch(/student loan/i);
  for (const option of await type.getByRole("option").all()) {
    const value = await option.getAttribute("value");
    if (!value) {
      continue;
    }
    await type.selectOption(value);
    await expect(dialog).toContainText("€");
    await expectNoUkWords(dialog, `the ${value} form`);
  }
});

test("moving back to the UK keeps every amount and what was saved before", async ({ page }) => {
  await page.goto("/app");
  const abroad = await listAccounts(page);
  await pageApi(page, "/user-profile", "PATCH", { country: "GB" });

  // Relabelled, never converted: the same figures, now in pounds.
  const home = await listAccounts(page);
  expect(home.map(({ name, balance }) => ({ name, balance }))).toEqual(
    abroad.map(({ name, balance }) => ({ name, balance })),
  );
  const profile = await backendCall("/user-profile");
  expect(profile).toMatchObject({
    country: "GB",
    currency: "GBP",
    taxRegion: MOVED_TO_IRELAND.profile.taxRegion,
    studentLoanPlans: MOVED_TO_IRELAND.profile.studentLoanPlans,
    annualSalary: MOVED_TO_IRELAND.profile.annualSalary,
  });
  await open(page, "/");
  const main = page.getByRole("main");
  await expect(main).toContainText("£169,900");
  await expect(main).not.toContainText("€");
});
