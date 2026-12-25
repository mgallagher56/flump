import { NO_BUDGET_PICKS } from "@flump/finance-engine/budget";
import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import { expect, userEvent, within } from "storybook/test";
import { BudgetPickList } from "./BudgetPickList";
import type { BudgetPickListProps } from "./BudgetPickList";

const Ticking = (props: BudgetPickListProps) => {
  const [picks, setPicks] = useState(props.picks);
  return <BudgetPickList {...props} picks={picks} onPicksChange={setPicks} />;
};

const meta: Meta<typeof BudgetPickList> = {
  title: "3. Patterns/Budget/BudgetPickList",
  component: BudgetPickList,
  parameters: { layout: "padded" },
  args: {
    disabled: false,
    entries: [],
    onPicksChange: () => undefined,
    picks: NO_BUDGET_PICKS,
    ukRules: true,
  },
  render: (args) => <Ticking {...args} />,
};

export default meta;
type Story = StoryObj<typeof BudgetPickList>;

export const NothingTicked: Story = {};

export const WholeSectionTicked: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const all = canvas.getAllByRole("button", { name: "Select all in Home" })[0];
    if (!all) {
      throw new Error("Select all missing");
    }
    await userEvent.click(all);
    await expect(canvas.getAllByRole("button", { name: "Clear all in Home" })[0]).toBeDefined();
    await expect(canvas.getAllByRole("checkbox", { name: "Home insurance" })[0]).toBeChecked();
  },
};

export const Saving: Story = {
  args: { disabled: true, picks: { ticked: new Set(["Fuel"]), own: [] } },
};

export const SomeTicked: Story = {
  args: {
    entries: [{ name: "Rent", category: "housing" }],
    picks: { ticked: new Set(["Home insurance", "Fuel", "Allotment"]), own: ["Allotment"] },
  },
};

export const OutsideTheUk: Story = { args: { ukRules: false } };
