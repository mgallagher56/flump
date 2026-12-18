import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "@storybook/test";
import { useState } from "react";
import { controlProps, FormField } from "../FormField/FormField";
import { DecimalInput } from "./DecimalInput";

const meta: Meta<typeof DecimalInput> = {
  title: "2. Primitives/DecimalInput",
  component: DecimalInput,
  parameters: { layout: "padded" },
};

export default meta;
type Story = StoryObj<typeof DecimalInput>;

const Hours = () => {
  const [value, setValue] = useState<number | null>(null);
  return (
    <FormField label="Usual hours a week">
      {(field) => (
        <DecimalInput
          {...controlProps(field)}
          max={168}
          min={0}
          onValueChange={setValue}
          suffix="hours"
          value={value}
        />
      )}
    </FormField>
  );
};

export const Default: Story = {
  render: () => <Hours />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const [input] = canvas.getAllByLabelText("Usual hours a week");
    if (!input) {
      return;
    }
    await userEvent.type(input, "37.5");
    await userEvent.tab();
    await expect(input).toHaveValue("37.5");
  },
};
