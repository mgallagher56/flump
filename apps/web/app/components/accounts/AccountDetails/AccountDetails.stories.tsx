import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import AccountDetails from "./AccountDetails";

const meta: Meta<typeof AccountDetails> = {
  title: "3. Patterns/Accounts/AccountDetails",
  component: AccountDetails,
  tags: ["autodocs"],
};

export default meta;
type Story = StoryObj<typeof AccountDetails>;

const mockLoaderData = {
  account: { id: "acc-1", name: "Main Savings", type: "Saving" },
  accountDetails: [
    { id: 1, account_id: "acc-1", month: 1, year: 2026, value: 5000 },
    { id: 2, account_id: "acc-1", month: 2, year: 2026, value: 5100 },
    { id: 3, account_id: "acc-1", month: 3, year: 2026, value: 5300 },
  ],
};

const twelveMonths = {
  account: { id: "acc-1", name: "Main Savings", type: "Saving" },
  accountDetails: Array.from({ length: 12 }, (_, i) => ({
    id: i + 1,
    account_id: "acc-1",
    month: i + 1,
    year: 2025,
    value: 5000 + i * 120,
  })),
};

export const ChartWithData: Story = {
  parameters: {
    router: { loaderData: twelveMonths },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByRole("tab")).toBeNull();
    // Balance history starts open, and closes to how many months are recorded.
    const toggle = canvas.getByRole("button", { name: "Balance history" });
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await userEvent.click(toggle);
    await expect(canvas.getByText("12 months recorded")).toBeInTheDocument();
    await userEvent.click(toggle);
    await userEvent.click(canvas.getByRole("button", { name: "Show data" }));
    await expect(
      canvas.getByRole("table", { name: "Main Savings balance history by month" }),
    ).toBeDefined();
  },
};

export const ViewMode: Story = {
  parameters: {
    // E8 waiver: color-contrast
    a11y: { config: { rules: [{ id: "color-contrast", enabled: false }] } },
    router: {
      loaderData: mockLoaderData,
    },
  },
};
