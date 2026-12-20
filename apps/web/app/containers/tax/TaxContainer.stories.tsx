import type { TaxRecord } from "@flump/finance-engine";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, within } from "storybook/test";
import TaxContainer from "./TaxContainer";

const record = (
  id: string,
  name: string,
  source: TaxRecord["source"],
  type: TaxRecord["type"],
  category: string,
  amount: number,
  frequency: TaxRecord["frequency"],
  date: string,
  extra: Partial<TaxRecord> = {},
): TaxRecord => ({
  id,
  userId: "user-1",
  name,
  source,
  type,
  category,
  amount,
  frequency,
  date,
  endDate: null,
  notes: null,
  receiptFilename: null,
  receiptMimeType: null,
  receiptData: null,
  hasReceipt: false,
  createdAt: `${date}T00:00:00Z`,
  updatedAt: `${date}T00:00:00Z`,
  ...extra,
});

/** A landlord who also freelances, with enough records to paginate the records table. */
const records: Array<TaxRecord> = [
  record("r1", "Flat rent", "rental", "income", "rental_income", 1150, "monthly", "2026-04-06"),
  record(
    "r2",
    "Service charge",
    "rental",
    "expense",
    "services_costs",
    46,
    "monthly",
    "2026-04-06",
  ),
  record(
    "r3",
    "Mortgage interest",
    "rental",
    "expense",
    "mortgage_interest",
    545,
    "monthly",
    "2026-04-06",
  ),
  record(
    "r4",
    "Letting agent fees",
    "rental",
    "expense",
    "legal_management_fees",
    92,
    "monthly",
    "2026-04-06",
  ),
  record(
    "r5",
    "Boiler repair",
    "rental",
    "expense",
    "repairs_maintenance",
    380,
    "one-off",
    "2026-07-14",
    {
      hasReceipt: true,
      receiptFilename: "boiler-invoice.pdf",
      receiptMimeType: "application/pdf",
    },
  ),
  record(
    "r6",
    "Landlord insurance",
    "rental",
    "expense",
    "rent_rates_insurance",
    240,
    "annual",
    "2026-05-01",
  ),
  record(
    "r7",
    "Design retainer",
    "self-employed",
    "income",
    "self_employed_income",
    1800,
    "monthly",
    "2026-04-30",
  ),
  record("r8", "Laptop", "self-employed", "expense", "office_costs", 1299, "one-off", "2026-06-02"),
  record(
    "r9",
    "Train to client",
    "self-employed",
    "expense",
    "travel_costs",
    64.5,
    "one-off",
    "2026-09-18",
  ),
  record(
    "r10",
    "Accountancy software",
    "self-employed",
    "expense",
    "legal_finance_fees",
    12,
    "monthly",
    "2026-04-06",
  ),
  record(
    "r11",
    "Easy-access saver interest",
    "savings",
    "income",
    "savings_interest",
    48,
    "monthly",
    "2026-04-30",
  ),
  record(
    "r12",
    "Index fund dividend",
    "savings",
    "income",
    "dividend_income",
    620,
    "annual",
    "2026-09-01",
  ),
  record("r13", "Flat rent", "rental", "income", "rental_income", 1100, "monthly", "2025-04-06", {
    endDate: "2026-04-05",
  }),
];

const loaderData = {
  records,
  userProfile: {
    annualSalary: 52_000,
    propertyOwnershipShare: 50,
    country: "GB",
    enabledPages: ["accounts", "budget", "tax"],
    dashboardWidgets: ["accounts", "budget", "tax"],
    // The section's first-visit intro is already seen: these stories are about the page, and the
    // intro has its own stories (SectionIntro).
    introsSeen: ["tour", "tax"],
  },
  accounts: [],
};

/** A PAYE-only person who has not turned the section on. */
const optedOutLoaderData = {
  records: [],
  userProfile: {
    annualSalary: 52_000,
    propertyOwnershipShare: 100,
    country: "GB",
    enabledPages: ["accounts", "budget", "savings", "pension"],
    dashboardWidgets: ["accounts", "budget"],
  },
  accounts: [],
};

/** The Storybook preview renders every story side by side in light and dark. */
const meta = {
  title: "6. Pages/Tax",
  tags: ["visual"],
  component: TaxContainer,
  parameters: { layout: "fullscreen", router: { loaderData } },
} satisfies Meta<typeof TaxContainer>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Opted in with records: hero, two KPIs, the one notice and the sources list. */
export const OptedInWithData: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect((await canvas.findAllByText(/^Income outside PAYE$/)).length).toBeGreaterThan(0);
    await expect((await canvas.findAllByText("Estimated bill")).length).toBeGreaterThan(0);
    await expect(
      (await canvas.findAllByRole("button", { name: "Add income or expense" })).length,
    ).toBeGreaterThan(0);
  },
};

export const RecordsDrawer: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const [drawer] = await canvas.findAllByRole("button", { name: /^Records$/ });
    await userEvent.click(drawer);
    await expect((await canvas.findAllByRole("table")).length).toBeGreaterThan(0);
  },
};

/**
 * "How the estimate is worked out" opens in a dialog, portalled to the page's body. The visual
 * run draws it in both themes, as the page's other stories.
 */
export const WorkingsDialog: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const [trigger] = await canvas.findAllByRole("button", {
      name: "How the estimate is worked out",
    });
    await userEvent.click(trigger);
    const dialog = await within(document.body).findByRole("dialog", {
      name: "How the estimate is worked out",
    });
    await expect(
      within(dialog).getByRole("heading", { name: "PAYE salary before tax" }),
    ).toBeTruthy();
    await expect(within(dialog).getByText("Estimated tax bill")).toBeTruthy();
  },
};

/** A let flat with a buy-to-let mortgage and a taxable saver: "Figures to check" offers both. */
const figureAccounts = [
  {
    id: "p1",
    name: "Flat 2",
    type: "Property",
    accountSubtype: "rental",
    ownership: "joint",
    sharePercent: 50,
    balance: 230_000,
  },
  {
    id: "m1",
    name: "Flat 2 mortgage",
    type: "Mortgage",
    accountSubtype: null,
    linkedAccountId: "p1",
    interestRate: 4.29,
    balance: -150_000,
    details: Array.from({ length: 13 }, (_, i) => ({
      year: i < 9 ? 2026 : 2027,
      month: ((i + 3) % 12) + 1,
      value: -150_000,
    })),
  },
  {
    id: "s1",
    name: "Easy access",
    type: "Saving",
    ownership: "joint",
    sharePercent: 50,
    interestRate: 4,
    details: [{ year: 2026, month: 4, value: 40_000 }],
  },
];

/** "Figures to check" above the open records drawer. */
export const FiguresToCheck: Story = {
  parameters: { router: { loaderData: { ...loaderData, accounts: figureAccounts } } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect((await canvas.findAllByText("Figures to check")).length).toBeGreaterThan(0);
    const [drawer] = await canvas.findAllByRole("button", { name: /^Records$/ });
    await userEvent.click(drawer);
    await expect((await canvas.findAllByRole("table")).length).toBeGreaterThan(0);
  },
};

/** Opted in, nothing added yet: one prompt to add income, no figures. */
export const OptedInEmpty: Story = {
  parameters: { router: { loaderData: { ...loaderData, records: [] } } },
};

/** Not opted in: one empty state with one button. */
export const OptedOut: Story = {
  parameters: { router: { loaderData: optedOutLoaderData } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      (await canvas.findAllByRole("button", { name: "Turn on Self Assessment" })).length,
    ).toBeGreaterThan(0);
    await expect(canvasElement.textContent).not.toContain("£");
  },
};
