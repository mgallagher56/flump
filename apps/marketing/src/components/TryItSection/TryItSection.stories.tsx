import type { Meta, StoryObj } from "@storybook/react";
import { MemoryRouter } from "react-router-dom";
import { expect, userEvent, within } from "storybook/test";
import { TryItSection } from "./TryItSection";

const meta: Meta<typeof TryItSection> = {
  title: "3. Patterns/Marketing/TryItSection",
  component: TryItSection,
  decorators: [
    (Story) => (
      <MemoryRouter>
        <Story />
      </MemoryRouter>
    ),
  ],
  parameters: { layout: "fullscreen" },
  args: { area: "debt-and-borrowing" },
};

export default meta;
type Story = StoryObj<typeof TryItSection>;

/** Debt payoff shows first; the toggle swaps in the mortgage calculator, one at a time. */
const assertDebt: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const debtTab = canvas.getByRole("tab", { name: "Debt payoff" });
  await expect(debtTab).toHaveAttribute("aria-selected", "true");
  await expect(canvas.getByRole("heading", { name: "Two ways to pay off debts" })).toBeVisible();
  await expect(canvas.getAllByRole("listitem")).toHaveLength(2);
  await expect(canvas.queryByText(/^In the app,/)).not.toBeInTheDocument();
  const toggle = canvas.getByRole("button", { name: "Change the debt details" });
  await userEvent.click(toggle);
  await expect(toggle).toHaveAttribute("aria-expanded", "true");

  await userEvent.click(canvas.getByRole("tab", { name: "ISA or overpay mortgage" }));
  await expect(
    canvas.getByRole("heading", { name: "Stocks and Shares ISA or overpay mortgage" }),
  ).toBeVisible();
  await expect(
    canvas.queryByRole("heading", { name: "Two ways to pay off debts" }),
  ).not.toBeInTheDocument();
  await expect(canvas.getByRole("group", { name: "Mortgage details" })).toBeVisible();
  await expect(canvas.getByRole("group", { name: "ISA details" })).toBeVisible();
  await userEvent.click(debtTab);
  await expect(canvas.getByRole("heading", { name: "Two ways to pay off debts" })).toBeVisible();
};

export const Light: Story = { globals: { theme: "light" }, play: assertDebt };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: assertDebt,
};

const assertPay: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getAllByRole("slider")).toHaveLength(2);
  await expect(canvas.queryByText(/^In the app,/)).not.toBeInTheDocument();
};

export const PayLight: Story = {
  args: { area: "pay" },
  globals: { theme: "light" },
  play: assertPay,
};

export const PayDark: Story = {
  args: { area: "pay" },
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: assertPay,
};
