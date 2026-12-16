import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { BtlOverview } from "./BtlOverview";

const meta: Meta<typeof BtlOverview> = {
  title: "3. Patterns/Mortgage/BtlOverview",
  component: BtlOverview,
  parameters: { layout: "padded" },
  args: {
    properties: [
      { id: "r1", name: "Flat 2", yieldPct: 6 },
      { id: "r2", name: "Harbour Street", yieldPct: null },
    ],
    onManage: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof BtlOverview>;

export const Populated: Story = {
  play: async ({ canvasElement, args }) => {
    await expect(within(canvasElement).getByText("Gross yield 6.0%")).toBeTruthy();
    await expect(
      within(canvasElement).getAllByText(
        "Add rent in Self Assessment, linked to a property, to see that property's yield.",
      ),
    ).toHaveLength(1);
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Edit on Accounts" }));
    await expect(args.onManage).toHaveBeenCalled();
  },
};

export const NoProperties: Story = {
  args: { properties: [], onAddProperty: fn() },
  play: async ({ canvasElement, args }) => {
    await expect(within(canvasElement).getByText("No rental property saved yet")).toBeTruthy();
    await userEvent.click(
      within(canvasElement).getByRole("button", { name: "Add the property you let" }),
    );
    await expect(args.onAddProperty).toHaveBeenCalled();
    await expect(args.onManage).not.toHaveBeenCalled();
  },
};

export const Dark: Story = { globals: { theme: "dark" } };
