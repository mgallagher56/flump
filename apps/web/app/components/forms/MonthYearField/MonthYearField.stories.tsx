import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import type { ComponentProps } from "react";
import { MonthYearField } from "./MonthYearField";

const Held = (props: ComponentProps<typeof MonthYearField>) => {
  const [value, setValue] = useState(props.value);
  return <MonthYearField {...props} value={value} onChange={setValue} />;
};

const meta: Meta<typeof MonthYearField> = {
  title: "2. Forms/MonthYearField",
  component: MonthYearField,
  tags: ["visual"],
  parameters: { layout: "padded" },
  args: {
    emptyLabel: "Choose a month",
    id: "began",
    label: "Paid from",
    pick: (month) => `2026-${month}`,
    value: null,
    years: ["2026", "2025", "2024"],
  },
  render: (args) => <Held {...args} />,
};

export default meta;
type Story = StoryObj<typeof MonthYearField>;

export const Empty: Story = {};
export const Chosen: Story = { args: { value: "2025-04" } };
export const WithError: Story = { args: { error: "Choose a month." } };
