import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { IDLE, LISBON, TODAY } from "../../splitCosts.fixtures";
import { CostDialog } from "./CostDialog";

const meta: Meta<typeof CostDialog> = {
  title: "3. Patterns/Group expenses/CostDialog",
  component: CostDialog,
  args: {
    cost: "new",
    formKey: "new",
    group: LISBON,
    today: TODAY,
    state: IDLE,
    onCancel: fn(),
    idFor: (typed) => typed.id,
    onSave: fn(),
    onDelete: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof CostDialog>;

/** An amount, a name and Save are enough. */
export const Default: Story = {
  play: async ({ args, canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.type(body.getByRole("textbox", { name: "Amount" }), "30");
    await userEvent.type(body.getByRole("textbox", { name: "What was it for?" }), "Taxi");
    await expect(body.getAllByText("£10.00")).toHaveLength(3);
    await userEvent.click(body.getByRole("button", { name: "Save" }));
    await expect(args.onSave).toHaveBeenCalledOnce();
  },
};

export const Dark: Story = { globals: { theme: "dark" } };

/** A saved cost paid in euros. */
export const AnotherCurrency: Story = { args: { cost: LISBON.costs[0] } };

export const ByShares: Story = {
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.type(body.getByRole("textbox", { name: "Amount" }), "40");
    await userEvent.click(body.getByRole("radio", { name: "By shares" }));
    // Two shares for Sam and one each for the others: 20.00, 10.00 and 10.00.
    const shares = body.getByRole("textbox", { name: "Shares for Sam" });
    await userEvent.clear(shares);
    await userEvent.type(shares, "2");
    await expect(body.getByText("£20.00")).toBeInTheDocument();
    await expect(body.getAllByText("£10.00")).toHaveLength(2);
  },
};
