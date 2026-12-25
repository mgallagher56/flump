import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { AUTH_STATE } from "../support/auth";
import { connectAiApp, rowsOf, textOf } from "../support/mcp";
import type { CallTool, ToolResult } from "../support/mcp";
import { waitForHydration } from "../support/page";
import { clearToNewUser, monthKey, taxYearStart } from "../support/personas";
import { paceReads } from "../support/read-budget";

/**
 * Someone who has not finished set-up fills Flump through a connected AI app (owner, 24 Dec 2026):
 * five reviews, each staged through the real /mcp endpoint, then opened from the Imports list and
 * saved by the person. The app reads everything back, and Home opens rather than set-up. The
 * figures are made up.
 *
 * Runs last in the `new-user` project: it clears the one user (one reset), and the outside-uk
 * project seeds its own persona after it.
 */
// Narrow enough for the page to be tight with the side menu open, so a button that slides off the
// edge of the list or the review fails here.
test.use({ storageState: AUTH_STATE, viewport: { width: 1000, height: 800 } });

const NOW = new Date();
const MONTHS = [monthKey(NOW, 2), monthKey(NOW, 1), monthKey(NOW, 0)] as const;
const [, LAST_MONTH] = MONTHS;
const WORK_DAY = `${LAST_MONTH}-10`;
const TAX_YEAR_START = Number(taxYearStart(new Date(WORK_DAY)).slice(0, 4));
const TAX_YEAR = `${TAX_YEAR_START}/${String(TAX_YEAR_START + 1).slice(2)}`;
const INVOICE_DAY = `${LAST_MONTH}-28`;

const ACCOUNTS = [
  { ref: "acc1", name: "Harbour everyday", type: "Current", balances: [1000, 1100, 1200] },
  { ref: "acc2", name: "Harbour saver", type: "Saving", balances: [4000, 4500, 5000] },
  { ref: "acc3", name: "Harbour card", type: "Credit Card", balances: [300, 250, 200] },
];
// By hand, this month: own 1,200 + 5,000 = 6,200, owe 200, so 6,000.
const NET_WORTH = 6000;
// Two months back: 1,000 + 4,000 - 300 = 4,700. Last month: 1,100 + 4,500 - 250 = 5,350.
const PAST_NET_WORTH = [4700, 5350];

const add = (kind: string, ref: string, fields: ToolResult) => ({
  ref,
  kind,
  action: "add",
  fields,
});

/** Sends each part of one review in its own call, saying more is to come on all but the last. */
async function stage(
  call: CallTool,
  tool: "stage_import" | "stage_changes",
  parts: ReadonlyArray<ToolResult>,
): Promise<string> {
  let batchId: string | undefined;
  for (const [at, part] of parts.entries()) {
    const result = await call(tool, {
      ...part,
      idempotencyKey: `load-${randomUUID()}`,
      more: at < parts.length - 1,
      ...(batchId !== undefined && { batchId }),
    });
    expect(result).toMatchObject({ status: "staged", validationErrors: [], changeErrors: [] });
    batchId = textOf(result, "batchId");
  }
  if (batchId === undefined) {
    throw new Error("A review needs at least one part");
  }
  return batchId;
}

async function openReview(page: Page, batchId: string): Promise<void> {
  await page.goto("/app/imports");
  await waitForHydration(page);
  const review = page.getByTestId(`import-open-${batchId}`);
  await expect(review).toHaveText(/^Review: /);
  await expect(review).toBeInViewport({ ratio: 1 });
  await review.click();
}

/** Opens the waiting import from the Imports list and saves what it holds. */
async function reviewAndSave(page: Page, batchId: string, button: string): Promise<void> {
  await openReview(page, batchId);
  const save = page.getByTestId("import-commit");
  await expect(save).toHaveText(button);
  // Down only, as a person scrolls: a button off to the side stays out of view.
  await page.mouse.move(500, 400);
  await page.mouse.wheel(0, 20_000);
  await expect(save).toBeInViewport({ ratio: 1 });
  await save.click();
  await expect(page.getByTestId("import-undo")).toBeVisible();
}

async function expectHome(page: Page): Promise<void> {
  await page.goto("/");
  await waitForHydration(page);
  await expect(page.getByRole("heading", { level: 1, name: "Your money" })).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("group", { name: "Net worth" })).toContainText("£6,000");
}

test("someone new fills Flump through an AI app, saves each review, and Home opens", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await paceReads();
  await page.goto("/");
  await clearToNewUser(page);
  const call = await connectAiApp();

  await test.step("accounts and balances, in two calls", async () => {
    const batchId = await stage(call, "stage_import", [
      {
        accounts: ACCOUNTS.slice(0, 2).map(({ ref, name, type }) => ({ ref, name, type })),
        balances: ACCOUNTS.slice(0, 2).flatMap(({ ref, balances }) =>
          balances.map((value, at) => ({ accountRef: ref, month: MONTHS[at], value })),
        ),
      },
      {
        accounts: ACCOUNTS.slice(2).map(({ ref, name, type }) => ({ ref, name, type })),
        balances: ACCOUNTS.slice(2).flatMap(({ ref, balances }) =>
          balances.map((value, at) => ({ accountRef: ref, month: MONTHS[at], value })),
        ),
      },
    ]);
    await reviewAndSave(page, batchId, "Save 3 new accounts and 9 monthly balances");
    expect(await call("get_import_status", { batchId })).toMatchObject({ status: "committed" });
    expect(await call("get_financial_snapshot")).toMatchObject({ netWorthGbp: NET_WORTH });
    for (const [at, netWorthGbp] of PAST_NET_WORTH.entries()) {
      expect(await call("get_financial_snapshot", { asOfMonth: MONTHS[at] })).toMatchObject({
        netWorthGbp,
      });
    }
    await expectHome(page);
  });

  await test.step("budget, tax records and work log, in three calls", async () => {
    const batchId = await stage(call, "stage_changes", [
      {
        changes: [
          add("budget_entry", "b1", {
            name: "Day job",
            category: "income",
            amount: 2500,
            frequency: "monthly",
            isIncome: true,
          }),
          add("budget_entry", "b2", {
            name: "Food shop",
            category: "expenses",
            amount: 400,
            frequency: "monthly",
            isEssential: true,
          }),
          add("budget_entry", "b3", {
            name: "Cinema",
            category: "expenses",
            amount: 50,
            frequency: "monthly",
            isEssential: false,
          }),
        ],
      },
      {
        changes: [
          add("tax_record", "t1", {
            type: "income",
            source: "rental",
            category: "rental_income",
            name: "Flat 2 rent",
            amount: 950,
            date: WORK_DAY,
          }),
        ],
      },
      {
        changes: [
          ["w1", "Site plan", 10, 40],
          ["w2", "Site build", 5, 40],
          ["w3", "Site checks", 2, 50],
        ].map(([ref, description, hoursWorked, hourlyRate]) =>
          add("work_log", String(ref), { date: WORK_DAY, description, hoursWorked, hourlyRate }),
        ),
      },
    ]);
    await reviewAndSave(page, batchId, "Save 7 changes");
    const budget = rowsOf(await call("list_budget_entries"), "rows");
    expect(budget).toHaveLength(3);
    expect(budget).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "Day job", amountGbp: 2500, isIncome: true }),
        expect.objectContaining({ name: "Food shop", amountGbp: 400, isEssential: true }),
        expect.objectContaining({ name: "Cinema", amountGbp: 50, isEssential: false }),
      ]),
    );
    const records = rowsOf(await call("list_tax_records", { taxYear: TAX_YEAR }), "rows");
    expect(records).toEqual([
      expect.objectContaining({ category: "rental_income", amountGbp: 950, date: WORK_DAY }),
    ]);
  });

  const workLog = rowsOf(
    await call("list_work_log", { fromDate: WORK_DAY, toDate: WORK_DAY }),
    "rows",
  );
  expect(workLog).toHaveLength(3);
  // By hand: 10h x £40 = £400, 5h x £40 = £200, 2h x £50 = £100.
  expect(new Set(workLog.map((row) => row.amountGbp))).toEqual(new Set([400, 200, 100]));
  const idOf = (amount: number) => {
    const row = workLog.find((one) => one.amountGbp === amount);
    return row ? textOf(row, "id") : "";
  };

  await test.step("invoicing settings, and a draft of saved work", async () => {
    const { settingsVersion } = await call("list_invoices");
    const batchId = await stage(call, "stage_changes", [
      {
        changes: [
          {
            ref: "s1",
            kind: "invoicing_settings",
            action: "edit",
            version: settingsVersion,
            fields: { invoicePrefix: "HARBOUR-", defaultPaymentTermsDays: 14 },
          },
          add("invoice", "i1", {
            workLogEntryIds: [idOf(400), idOf(200)],
            clientName: "Quayside Ltd",
            issueDate: INVOICE_DAY,
            vatRatePct: 20,
          }),
        ],
      },
    ]);
    await reviewAndSave(page, batchId, "Save 2 changes");
  });

  await test.step("a past invoice under its own number, with work added in the same review", async () => {
    const batchId = await stage(call, "stage_changes", [
      {
        changes: [
          add("work_log", "w4", {
            date: WORK_DAY,
            description: "Site photos",
            hoursWorked: 1.5,
            hourlyRate: 60,
          }),
        ],
      },
      {
        changes: [
          add("invoice", "i2", {
            workLogEntryIds: ["w4", idOf(100)],
            invoiceNumber: "OLD-17",
            clientName: "Slipway Ltd",
            issueDate: INVOICE_DAY,
          }),
        ],
      },
    ]);
    await reviewAndSave(page, batchId, "Save 2 changes");
  });

  await test.step("the past invoice marked as paid, once ticked and confirmed", async () => {
    const invoice = rowsOf(await call("list_invoices"), "rows").find(
      (row) => row.invoiceNumber === "OLD-17",
    );
    const batchId = await stage(call, "stage_changes", [
      {
        changes: [
          {
            ref: "p1",
            kind: "invoice",
            action: "edit",
            id: invoice?.id,
            version: invoice?.version,
            fields: { status: "paid", paidDate: INVOICE_DAY },
          },
        ],
      },
    ]);
    await openReview(page, batchId);
    const save = page.getByTestId("import-commit");
    await expect(save).toBeDisabled();
    await page.getByTestId("change-tick-p1").check();
    await expect(save).toHaveText("Save 1 change");
    await save.click();
    const warning = page.getByRole("alertdialog", { name: "Issue 1 invoice and mark it as paid?" });
    await expect(warning).toContainText("OLD-17");
    await warning.getByRole("button", { name: "Confirm and save" }).click();
    await expect(page.getByTestId("import-undo")).toBeVisible();
  });

  await test.step("the app reads back what was saved", async () => {
    const invoices = rowsOf(await call("list_invoices"), "rows");
    // Due 14 days after the 28th, from the terms saved above.
    const due = new Date(`${INVOICE_DAY}T00:00:00Z`);
    due.setUTCDate(due.getUTCDate() + 14);
    const dueDate = due.toISOString().slice(0, 10);
    // By hand: £400 + £200 = £600, VAT at 20% is £120, so £720. 1.5h x £60 = £90, and £100, so £190.
    expect(invoices).toHaveLength(2);
    expect(invoices).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          invoiceNumber: "HARBOUR-0001",
          status: "draft",
          lineCount: 2,
          totalGbp: 720,
          dueDate,
          paidDate: null,
        }),
        expect.objectContaining({
          invoiceNumber: "OLD-17",
          status: "paid",
          lineCount: 2,
          totalGbp: 190,
          dueDate,
          paidDate: INVOICE_DAY,
        }),
      ]),
    );
    expect(await call("get_financial_snapshot")).toMatchObject({
      netWorthGbp: NET_WORTH,
      accountCount: ACCOUNTS.length,
    });
  });

  await test.step("Home still opens, not set-up", () => expectHome(page));
});
