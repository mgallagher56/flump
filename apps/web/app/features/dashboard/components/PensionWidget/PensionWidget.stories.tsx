import { selectPensionRateShare } from "@flump/finance-engine";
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
      employeePercent: 5,
      employerPercent: 3,
      potsWorking,
      rateShare: selectPensionRateShare(5, 3),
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

export const ContributionRate: Story = {
  args: { potInStrip: true },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getAllByText("8%")[0]).toBeDefined();
  },
};

const workingPlay: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const body = within(canvasElement.ownerDocument.body);
  const trigger = canvas.getAllByRole("button", {
    name: "How paid in as a share of pay is worked out",
  })[0];
  await expect(trigger).toHaveAttribute("data-working-id", "widget-pension-rate-share-working");
  if (!trigger) {
    throw new Error("Working trigger missing");
  }
  await userEvent.click(trigger);
  const dialog = await body.findByRole("dialog", { name: "How this is worked out" });
  await expect(dialog).toHaveTextContent(
    // The text content includes the spoken "equals" beside the sign.
    "Your contribution 5%+plus Employer contribution 3%=equals Paid in as a share of pay 8%",
  );
  await userEvent.keyboard("{Escape}");
  await waitFor(() => expect(body.queryByRole("dialog")).toBeNull());
};

export const WithWorking: Story = {
  args: { potInStrip: true },
  globals: { theme: "light" },
  play: workingPlay,
};

export const WithWorkingDark: Story = { ...WithWorking, globals: { theme: "dark" } };
