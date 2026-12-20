import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { NetWorthEditButton } from "./NetWorthEditButton";

const meta: Meta<typeof NetWorthEditButton> = {
  title: "3. Patterns/Dashboard/NetWorthEditButton",
  component: NetWorthEditButton,
  parameters: { layout: "padded" },
  args: {
    countProperty: true,
    countStudentLoan: true,
    countPension: false,
    choices: { property: true, studentLoan: false, pension: true },
    onSave: fn(async () => {}),
  },
};

export default meta;
type Story = StoryObj<typeof NetWorthEditButton>;

// The Storybook decorator renders light and dark side by side, so queries use the first match.
export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getAllByRole("button", { name: "Change what counts" })[0]);
    const dialog = within(canvasElement.ownerDocument.body).getByRole("dialog", {
      name: "What counts in your net worth",
    });
    await expect(within(dialog).getAllByRole("switch")).toHaveLength(2);
  },
};

export const HomeValueMissing: Story = {
  args: { homeValueMissing: true },
};
