import type { FigureWorking } from "@flump/finance-engine";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { PensionWidget } from "./PensionWidget";

const potsWorking: FigureWorking = {
  kind: "sum",
  figureLabel: "pension pots",
  parts: [
    { labelKey: "p1", label: "Workplace pension", sign: "+", amount: 20_000 },
    { labelKey: "p2", label: "Personal pension", sign: "+", amount: 10_000 },
  ],
  total: 30_000,
};

const meta: Meta<typeof PensionWidget> = {
  title: "3. Patterns/Dashboard/PensionWidget",
  component: PensionWidget,
  parameters: { layout: "padded" },
  args: {
    data: {
      totalPensionBalance: 30_000,
      potsCount: 2,
      potsWorking,
    },
  },
};

export default meta;
type Story = StoryObj<typeof PensionWidget>;

export const PotTotal: Story = {
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getAllByText("£30,000")[0]).toBeDefined();
  },
};

export const NoPension: Story = {
  args: { data: { totalPensionBalance: 0, potsCount: 0 } },
  play: async ({ canvasElement }) => {
    const link = within(canvasElement).getByRole("link", { name: /Add a pension/ });
    await expect(link).toHaveAttribute("href", "/app/pension?add=1");
  },
};

const workingPlay: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const body = within(canvasElement.ownerDocument.body);
  const trigger = canvas.getAllByRole("button", { name: /pension pots/ })[0];
  if (!trigger) {
    throw new Error("Working trigger missing");
  }
  await userEvent.click(trigger);
  const dialog = await body.findByRole("dialog", { name: "How this is worked out" });
  await expect(dialog).toHaveTextContent("Workplace pension");
  await userEvent.keyboard("{Escape}");
  await waitFor(() => expect(body.queryByRole("dialog")).toBeNull());
};

export const WithWorking: Story = {
  globals: { theme: "light" },
  play: workingPlay,
};

export const WithWorkingDark: Story = { ...WithWorking, globals: { theme: "dark" } };
