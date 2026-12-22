import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { PlusPage } from "./PlusPage";

const TICK = "I have read the key terms. I want Flump Plus to start today and to pay now.";

const meta: Meta<typeof PlusPage> = {
  title: "6. Pages/Plus/PlusPage",
  tags: ["visual"],
  component: PlusPage,
  parameters: { layout: "fullscreen" },
  args: {
    entitlements: { plus: false, until: null, source: null, shared: false },
    onCheckout: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof PlusPage>;

export const Options: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("heading", { level: 1, name: "Flump Plus" })).toBeDefined();
    await expect(canvas.getByRole("button", { name: "Continue to payment" })).toBeDisabled();
  },
};

export const OptionsDark: Story = { ...Options, globals: { theme: "dark" } };

/** Monthly chosen and ticked: the key terms sit right above the open button. */
export const MonthlyTicked: Story = {
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("radio", { name: /Monthly/ }));
    const button = canvas.getByRole("button", { name: "Continue to payment" });
    await expect(button).toBeDisabled();
    await userEvent.click(canvas.getByRole("checkbox", { name: TICK }));
    await expect(button).toBeEnabled();
    await userEvent.click(button);
    await expect(args.onCheckout).toHaveBeenCalledWith("monthly");
  },
};

export const MonthlyTickedDark: Story = { ...MonthlyTicked, globals: { theme: "dark" } };

export const AlreadyPlus: Story = {
  args: { outcome: "already_plus" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("radio", { name: /Annual/ }));
    await expect(canvas.getByTestId("plus-already")).toHaveTextContent(
      "You already have Flump Plus.",
    );
  },
};

export const HasPlus: Story = {
  args: { entitlements: { plus: true, until: null, source: "stripe", shared: false } },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByRole("heading", { name: "You have Flump Plus" }),
    ).toBeDefined();
  },
};

export const HasPlusDark: Story = { ...HasPlus, globals: { theme: "dark" } };
