import type { FigureWorking as FigureWorkingModel } from "@flump/finance-engine";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, waitFor, within } from "@storybook/test";
import { css } from "../../../styled-system/css";
import { FigureWorking } from "./FigureWorking";

const netWorthWorking: FigureWorkingModel = {
  kind: "sum",
  figureLabel: "net worth",
  parts: [
    { labelKey: "own", label: "what you own", sign: "+", amount: 952650 },
    { labelKey: "owe", label: "what you owe", sign: "-", amount: 310950 },
  ],
  total: 641700,
  notes: ["Accounts you have chosen not to count, such as a student loan, are left out."],
};

const budgetLeftOverWorking: FigureWorkingModel = {
  kind: "sum",
  figureLabel: "left over each month",
  parts: [
    { labelKey: "moneyIn", label: "money in", sign: "+", amount: 6560 },
    { labelKey: "goingOut", label: "going out", sign: "-", amount: 6140 },
  ],
  total: 420,
  resultLabel: "left over each month",
  notes: [
    "Money in is your income after tax. Going out is the bills, spending and savings in your budget.",
  ],
};

const penceFallbackWorking: FigureWorkingModel = {
  kind: "sum",
  figureLabel: "paying each month",
  parts: [
    { labelKey: "a", label: "Rewards credit card", sign: "+", amount: 100.4 },
    { labelKey: "b", label: "Car finance", sign: "+", amount: 100.4 },
  ],
  total: 200.8,
  resultLabel: "a month",
};

const formulaWorking: FigureWorkingModel = {
  kind: "formula",
  figureLabel: "paid into ISAs this tax year",
  sentence: "£500 a month \u00d7 8 months since 6 April = £4,000 paid into adult ISAs.",
  notes: ["Lump sums, transfers and Junior ISAs are not counted."],
};

const meta: Meta<typeof FigureWorking> = {
  title: "2. Primitives/FigureWorking",
  component: FigureWorking,
  parameters: { layout: "centered" },
  args: {
    working: netWorthWorking,
  },
  decorators: [
    (Story) => (
      <div className={css({ paddingY: "32", paddingX: "40" })}>
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof FigureWorking>;

export const Default: Story = {
  args: { defaultOpen: true },
};

export const BudgetLeftOver: Story = {
  args: { working: budgetLeftOverWorking, defaultOpen: true },
};

export const PenceFallback: Story = {
  args: { working: penceFallbackWorking, defaultOpen: true },
};

export const FormulaSentence: Story = {
  args: { working: formulaWorking, defaultOpen: true },
};

export const OpensAndReturnsFocus: Story = {
  args: { working: netWorthWorking },
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.tab();
    const trigger = within(canvasElement).getByRole("button", {
      name: "How net worth is worked out",
    });
    await expect(trigger).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    const dialog = await body.findByRole("dialog", { name: "How this is worked out" });
    await expect(dialog).toHaveTextContent("£952,650 what you own");
    await expect(dialog).toHaveTextContent("minus");
    await expect(dialog).toHaveTextContent("equals");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(body.queryByRole("dialog")).toBeNull());
    await expect(trigger).toHaveFocus();
  },
};

export const ForcedColours: Story = {
  args: { working: budgetLeftOverWorking, defaultOpen: true },
  parameters: {
    chromatic: { forcedColors: "active" },
  },
};

export const NarrowViewport: Story = {
  args: { working: budgetLeftOverWorking, defaultOpen: true },
  decorators: [
    (Story) => (
      <div className={css({ maxWidth: "320px", fontSize: "lg", padding: "4" })}>
        <Story />
      </div>
    ),
  ],
};

export const Dark: Story = { ...Default, globals: { theme: "dark" } };
