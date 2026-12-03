import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "@storybook/test";
import { domAs } from "../../testing";
import { TextInput } from "./TextInput";

const onChange = fn();

const meta: Meta<typeof TextInput> = {
  title: "2. Primitives/TextInput",
  component: TextInput,
  parameters: { layout: "padded" },
  args: { "aria-label": "Employer name", placeholder: "Acme Ltd", onChange },
};

export default meta;
type Story = StoryObj<typeof TextInput>;

const play: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const input = canvas.getByLabelText("Employer name");
  await userEvent.type(input, "Acme");
  await expect(onChange).toHaveBeenCalled();
  await expect(input).toHaveValue("Acme");
};

export const Light: Story = { globals: { theme: "light" }, play };

export const Dark: Story = { globals: { theme: "dark" }, play };

export const Invalid: Story = {
  args: { invalid: true, defaultValue: "???" },
  globals: { theme: "light" },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByLabelText("Employer name")).toBeInvalid();
  },
};

export const Small: Story = { args: { size: "sm" }, globals: { theme: "light" } };

export const Disabled: Story = {
  args: { disabled: true, defaultValue: "Locked" },
  globals: { theme: "dark" },
};

export const Percentage: Story = {
  args: { "aria-label": "Interest rate", suffix: "%", inputMode: "decimal", placeholder: "4.5" },
  globals: { theme: "light" },
};

/** App redesign 2.8: the field is pressed in (a shade at the top, a lit lower edge). */
const insetPlay =
  (base: Story): Story["play"] =>
  async (ctx) => {
    await base.play?.(ctx);
    const field = within(ctx.canvasElement).getByRole("textbox");
    const frame = domAs(field.parentElement, HTMLElement);
    await expect(getComputedStyle(frame).boxShadow.match(/inset/g)?.length).toBe(2);
  };

export const InsetLight: Story = { ...Light, play: insetPlay(Light) };
export const InsetDark: Story = { ...Dark, play: insetPlay(Dark) };
