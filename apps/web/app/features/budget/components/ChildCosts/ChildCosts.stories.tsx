import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { ChildCosts } from "./ChildCosts";

const meta: Meta<typeof ChildCosts> = {
  title: "3. Patterns/Budget/ChildCosts",
  component: ChildCosts,
  parameters: { layout: "padded" },
  args: {
    entries: [{ name: "Nursery", category: "expenses" }],
    onAdd: fn(async () => undefined),
  },
};

export default meta;
type Story = StoryObj<typeof ChildCosts>;

/** Opened, with nursery already in the budget and uniform just added. */
export const Default: Story = {
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Costs for children" }));
    await expect(canvas.queryByRole("button", { name: "Add childcare or nursery" })).toBeNull();
    await userEvent.click(canvas.getByRole("button", { name: "Add school uniform" }));
    await expect(args.onAdd).toHaveBeenCalledTimes(1);
    const added = await canvas.findByText("School uniform added under Children.");
    // The panel fades in as it opens, so on a slow machine it can still be clear at this point.
    await waitFor(() => expect(added).toBeVisible());
  },
};
