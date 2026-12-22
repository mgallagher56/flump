import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { ChildBenefit } from "./ChildBenefit";

const meta: Meta<typeof ChildBenefit> = {
  title: "3. Patterns/Take-home/ChildBenefit",
  component: ChildBenefit,
  tags: ["visual"],
  parameters: { layout: "padded" },
  args: {
    savedChildren: 2,
    startingIncome: 70_000,
    householdHigherIncome: null,
    taxYear: "2026/27",
    showNotice: false,
    onSave: fn(async () => undefined),
  },
  // Closed on the page; opened here so the stories show what is inside. The decorator renders
  // light and dark side by side.
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    for (const toggle of canvas.getAllByRole("button", { name: "Child Benefit" })) {
      if (toggle.getAttribute("aria-expanded") === "false") {
        await userEvent.click(toggle);
      }
    }
    // The section is hidden until its opening animation starts to show it.
    await waitFor(() =>
      expect(canvas.getAllByLabelText("Children you get Child Benefit for")[0]).toBeVisible(),
    );
  },
};

export default meta;
type Story = StoryObj<typeof ChildBenefit>;

export const WithCharge: Story = {
  play: async (context) => {
    await meta.play?.(context);
    // Half of £2,382 at £70,000.
    await expect(within(context.canvasElement).getAllByText("£1,191")[0]).toBeVisible();
  },
};

export const NoCharge: Story = { args: { savedChildren: 1, startingIncome: 38_000 } };

export const NothingSaved: Story = { args: { savedChildren: 0 } };

export const OtherMemberHigher: Story = {
  args: { householdHigherIncome: "other", showNotice: true },
};
