import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, waitFor, within } from "@storybook/test";
import { css } from "../../../styled-system/css";
import { domAs } from "../../testing";
import { Card } from "../Card/Card";
import { StatusBadge } from "../StatusBadge/StatusBadge";
import { DataList } from "./DataList";
import type { DataListItem } from "./DataList";
import { dataListRowLink } from "./DataList.styles";

const panel = css({
  backgroundColor: "surface.card",
  borderRadius: "xl",
  borderWidth: "1px",
  borderStyle: "solid",
  borderColor: "border.subtle",
  padding: { base: "4", md: "6" },
  width: "min(560px, 92vw)",
});

const BANKS = [
  "Monzo",
  "Starling",
  "Nationwide",
  "Halifax",
  "Santander",
  "NatWest",
  "Barclays",
  "HSBC",
  "Lloyds",
  "Marcus",
  "Chase",
  "First Direct",
];

const accounts: Array<DataListItem> = BANKS.map((bank, i) => ({
  id: bank,
  label: `${bank} ${i % 3 === 0 ? "joint current account" : i % 3 === 1 ? "easy access saver" : "cash ISA"}`,
  secondary: i % 4 === 0 ? "Updated 3 days ago" : "Updated today",
  value: (i + 1) * 1234.56 * (i === 5 ? -1 : 1),
  valueProps: { fractionDigits: 2 },
}));

const meta: Meta<typeof DataList> = {
  title: "2. Primitives/DataList",
  component: DataList,
  parameters: { layout: "centered" },
  decorators: [
    (Story) => (
      <div className={panel}>
        <Story />
      </div>
    ),
  ],
  args: {
    items: accounts,
    label: "Accounts",
    noun: { one: "account", other: "accounts" },
  },
};

export default meta;
type Story = StoryObj<typeof DataList>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByRole("listitem")).toHaveLength(8);
    await expect(canvas.getByRole("button", { name: "Show all 12 accounts" })).toBeInTheDocument();
  },
};

const interactiveCard = css({ width: "min(560px, 92vw)" });

const linkedAccounts: Array<DataListItem> = BANKS.slice(0, 3).map((bank, i) => ({
  id: bank,
  label: (
    <a className={dataListRowLink()} data-focus-managed="" href={`#${bank}`}>
      {bank}
    </a>
  ),
  secondary: "Current account",
  value: (i + 1) * 1234.56,
  valueProps: { fractionDigits: 2 },
}));

/**
 * Rows that open something, in a list that runs to its card's edges (the Accounts list). Tabbing
 * to the first row's link rings the row, inset from the card's corners.
 */
export const Interactive: Story = {
  args: { interactive: true, items: linkedAccounts },
  decorators: [
    (Story) => (
      <Card className={interactiveCard} grain="standard" material="glass" padding="none">
        <Story />
      </Card>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.tab();
    const link = canvas.getByRole("link", { name: "Monzo" });
    await expect(link).toHaveFocus();
    // The link draws the ring on its row-wide ::after, not round its text.
    await expect(getComputedStyle(link).outlineStyle).toBe("none");
    await expect(getComputedStyle(link, "::after").outlineStyle).toBe("solid");
    // 4px in from the row, on the hover layer's edge.
    await expect(getComputedStyle(link, "::after").outlineOffset).toBe("-4px");
  },
};

/** A long list that opens: its button keeps the card's padding, in line with the rows' words. */
export const InteractiveShowAll: Story = {
  ...Interactive,
  args: { interactive: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const button = canvas.getByRole("button", { name: "Show all 12 accounts" });
    const footer = domAs(button.parentElement, HTMLElement);
    const row = domAs(canvas.getAllByRole("listitem")[0], HTMLElement);
    const inset = button.getBoundingClientRect().left - footer.getBoundingClientRect().left;
    await expect(inset).toBe(Number.parseFloat(getComputedStyle(row).paddingLeft));
    await expect(inset).toBeGreaterThan(0);
    await expect(
      footer.getBoundingClientRect().bottom - button.getBoundingClientRect().bottom,
    ).toBeGreaterThan(0);
  },
};

/** The same insets for a list in a card's full width whose rows open nothing. */
export const InsetShowAll: Story = { ...InteractiveShowAll, args: { inset: true } };

export const ShowAllWithPointer: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Show all 12 accounts" }));
    await waitFor(() => expect(canvas.getAllByRole("listitem")).toHaveLength(12));
    await expect(canvas.queryByRole("button")).toBeNull();
  },
};

export const ShowAllWithKeyboard: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.tab();
    const button = canvas.getByRole("button", { name: "Show all 12 accounts" });
    await expect(button).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(canvas.getAllByRole("listitem")).toHaveLength(12));
    // Focus lands on the first row that was not visible before, so the reading position holds.
    await expect(canvas.getByText(/^Lloyds/).closest("li")).toHaveFocus();
  },
};

export const UnderTheCap: Story = {
  args: { items: accounts.slice(0, 5) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByRole("listitem")).toHaveLength(5);
    await expect(canvas.queryByRole("button")).toBeNull();
  },
};

export const MixedValues: Story = {
  args: {
    items: [
      { id: "1", label: "Mortgage payment", secondary: "Due on the 1st", value: -1450 },
      { id: "2", label: "Pension contribution", secondary: "Workplace scheme", value: null },
      {
        id: "3",
        label: "Council tax",
        valueDisplay: (
          <StatusBadge showIcon variant="warning">
            Due in 3 days
          </StatusBadge>
        ),
        valueSecondary: "£182.00",
      },
      {
        id: "4",
        label: "Salary after tax",
        value: 3120.4,
        valueProps: { fractionDigits: 2, tone: "positive", signDisplay: "always" },
        valueSecondary: "Monthly",
      },
    ],
  },
};

/** The row that sums the rows above it carries a stronger top line and a semibold label and figure. */
export const WithTotal: Story = {
  args: {
    label: "What changes each month",
    items: [
      { id: "pay", label: "Pay before tax", value: 417, valueProps: { signDisplay: "always" } },
      { id: "tax", label: "Income tax", value: -83, valueProps: { signDisplay: "always" } },
      { id: "ni", label: "National Insurance", value: -33, valueProps: { signDisplay: "always" } },
      {
        id: "net",
        label: "Take-home pay",
        value: 301,
        valueProps: { signDisplay: "always" },
        total: true,
      },
    ],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByRole("listitem")).toHaveLength(4);
    await expect(canvas.getByText("Take-home pay")).toBeInTheDocument();
  },
};

export const LongContent: Story = {
  args: {
    items: [
      {
        id: "1",
        label:
          "Vanguard LifeStrategy 80% Equity Fund accumulation units held in a stocks and shares ISA",
        secondary:
          "Updated 3 days ago from your linked provider, balance is an estimate until the next sync",
        value: 1_234_567.89,
        valueProps: { fractionDigits: 2 },
      },
      { id: "2", label: "Emergency fund", secondary: "Marcus easy access saver", value: 6200 },
    ],
  },
};

export const Empty: Story = {
  args: { items: [] },
};
