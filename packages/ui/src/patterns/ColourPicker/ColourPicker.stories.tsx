import { wheelColour } from "@flump/tokens/own-colour";
import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import { expect, fireEvent, fn, within } from "storybook/test";
import { ColourPicker } from "./ColourPicker";

const meta: Meta<typeof ColourPicker> = {
  title: "3. Patterns/ColourPicker",
  component: ColourPicker,
  parameters: { layout: "padded" },
  args: {
    point: { hue: 325, strength: 0.7 },
    colour: "#d5a0d8",
    onChange: fn(),
    hueText: String,
    labels: {
      hue: "Colour",
      strength: "Strength",
      sample: "How your colour looks in light and dark",
      light: "Light",
      dark: "Dark",
      button: "Button",
    },
  },
  render: function Moving(args) {
    const [point, setPoint] = useState(args.point);
    return <ColourPicker {...args} colour={wheelColour(point)} onChange={setPoint} point={point} />;
  },
};

export default meta;
type Story = StoryObj<typeof ColourPicker>;

export const Orchid: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const hue = canvas.getByRole("slider", { name: "Colour" });
    await expect(hue).toHaveValue("325");
    const mark = canvas.getByTestId("colour-wheel").firstElementChild;
    const before = mark?.getAttribute("style");
    await fireEvent.change(hue, { target: { value: "90" } });
    await expect(hue).toHaveValue("90");
    await expect(mark?.getAttribute("style")).not.toBe(before);
  },
};
export const OrchidDark: Story = { globals: { theme: "dark" } };
export const NoStrength: Story = { args: { point: { hue: 0, strength: 0 } } };
