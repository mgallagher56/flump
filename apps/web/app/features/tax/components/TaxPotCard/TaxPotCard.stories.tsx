import { calculateUKTax, selectTaxPot } from "@flump/finance-engine";
import type { TaxPotAccount } from "@flump/finance-engine";
import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import { expect, fn, userEvent, within } from "storybook/test";
import { TaxPotCard } from "./TaxPotCard";

const estimate = (taxYear: string, bill: number) => ({
  ...calculateUKTax(taxYear, [], 0, 100),
  netAdditionalTaxToPay: bill,
  payeTaxDue: 0,
});

const accounts: Array<TaxPotAccount> = [
  { id: "saver", name: "Savings pot", type: "Saving", balance: 3650, currency: "GBP" },
  { id: "current", name: "Everyday account", type: "Current", balance: 820, currency: "GBP" },
];

/** 22 December 2026, with £3,000 for 2025/26 and £2,600 for 2026/27 unless a story says otherwise. */
const potOf = (
  accountId: string | null,
  bills: Record<string, number> = { "2025/26": 3000, "2026/27": 2600 },
  balance = 3650,
  offered = accounts,
  paymentsOnAccount = false,
) =>
  selectTaxPot({
    years: ["2025/26", "2026/27"],
    estimates: {
      results: Object.fromEntries(
        Object.entries(bills).map(([year, bill]) => [year, estimate(year, bill)]),
      ),
      missing: {},
      refused: {},
    },
    currentTaxYear: "2026/27",
    today: "2026-12-22",
    accounts: offered.map((a) => (a.id === "saver" ? { ...a, balance } : a)),
    accountId,
    paymentsOnAccount,
  });

const meta: Meta<typeof TaxPotCard> = {
  title: "3. Patterns/Tax/TaxPotCard",
  component: TaxPotCard,
  tags: ["visual"],
  parameters: { layout: "padded" },
  args: {
    pot: potOf("saver"),
    currentTaxYear: "2026/27",
    onSave: fn(async () => undefined),
    onSaveCovers: fn(async () => undefined),
  },
};

export default meta;
type Story = StoryObj<typeof TaxPotCard>;

export const PartWay: Story = {
  play: async ({ canvasElement }) => {
    // £1,950 left of the second bill over 13 months.
    await expect(within(canvasElement).getAllByText("£150")[0]).toBeVisible();
  },
};

export const WithPaymentsOnAccount: Story = {
  render: function IncludesPayments(args) {
    const [included, setIncluded] = useState(false);
    return (
      <TaxPotCard
        {...args}
        pot={potOf("saver", { "2026/27": 3492 }, 892, accounts, included)}
        onSaveCovers={async (next) => {
          await args.onSaveCovers(next);
          setIncluded(next);
        }}
      />
    );
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("radio", { name: "Bills and payments on account" }));
    await expect(args.onSaveCovers).toHaveBeenCalledWith(true);
    // 5,238 - 892 = 4,346 over 13 = 335, and 1,746 over 19 = 92.
    await expect((await canvas.findAllByText("£427"))[0]).toBeVisible();
  },
};

export const NoAccountChosen: Story = { args: { pot: potOf(null) } };

/** The one thing to do here: pick an account and save it. */
export const Saved: Story = {
  render: function SavesAnAccount(args) {
    const [accountId, setAccountId] = useState<string | null>(null);
    return (
      <TaxPotCard
        {...args}
        pot={potOf(accountId)}
        onSave={async (id) => {
          await args.onSave(id);
          setAccountId(id);
        }}
      />
    );
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.selectOptions(
      canvas.getByLabelText("Account to count as your tax pot"),
      "Savings pot",
    );
    await userEvent.click(canvas.getByRole("button", { name: "Save account" }));
    await expect(args.onSave).toHaveBeenCalledWith("saver");
    await expect(canvas.getByTestId("tax-pot-status")).toHaveTextContent("Tax pot account saved");
  },
};

export const NoChoices: Story = { args: { pot: potOf(null, undefined, undefined, []) } };

export const Covered: Story = {
  args: { pot: potOf("saver", { "2025/26": 3000, "2026/27": 2600 }, 6000) },
};

export const NoEstimateYet: Story = { args: { pot: potOf("saver", {}) } };
