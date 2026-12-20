import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import { PaymentsOnAccountCard } from "./PaymentsOnAccountCard";

/** The Storybook preview renders every story side by side in light and dark. */
const meta: Meta<typeof PaymentsOnAccountCard> = {
  title: "3. Patterns/Tax/PaymentsOnAccountCard",
  component: PaymentsOnAccountCard,
  tags: ["autodocs"],
  args: { annualSelfAssessmentTax: 4800, taxYear: "2026/27" },
};

export default meta;
type Story = StoryObj<typeof PaymentsOnAccountCard>;

export const WithPaymentsOnAccount: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("Due 31 January 2028")).toBeTruthy();
    await expect(canvas.getByText("Due 31 July 2028")).toBeTruthy();
    await expect(
      canvas.getByRole("radio", { name: "Payments on account (expected)" }),
    ).toBeChecked();
  },
};

/** The same bill viewed as one payment: the July date goes. */
export const AllAtOnceChosen: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("radio", { name: "All at once" }));
    await expect(canvas.getByText("£4,800")).toBeTruthy();
    await expect(canvas.queryByText("Due 31 July 2028")).toBeNull();
  },
};

export const UnderThreshold: Story = {
  args: { annualSelfAssessmentTax: 800 },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("radio", { name: "All at once (expected)" })).toBeChecked();
  },
};
