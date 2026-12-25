import { exampleHomeCharts } from "@flump/finance-engine/home-charts-example";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, screen, userEvent, within } from "storybook/test";
import { HomeChartsSection } from "./HomeChartsSection";

const meta: Meta<typeof HomeChartsSection> = {
  title: "3. Patterns/Home charts/HomeChartsSection",
  component: HomeChartsSection,
  parameters: { layout: "padded" },
  args: {
    canCustomise: true,
    data: exampleHomeCharts(),
    pageHasNotice: false,
    saved: { homeCharts: null, homeDefaultCharts: null },
    onSave: fn(async () => undefined),
  },
};

export default meta;
type Story = StoryObj<typeof HomeChartsSection>;

/** The three charts everyone starts with. */
export const Defaults: Story = {};

const openPicker: Story["play"] = async ({ canvasElement }) => {
  await userEvent.click(within(canvasElement).getByRole("button", { name: "Add a chart" }));
  await expect(await screen.findByRole("dialog", { name: "Add a chart" })).toBeVisible();
};

export const Adding: Story = { play: openPicker };

/** Without Flump Plus the picker shows every kind, with a note in place of the buttons. */
export const AddingWithoutPlus: Story = { args: { canCustomise: false }, play: openPicker };

/** The editor, with a preview that follows each choice. */
export const Changing: Story = {
  play: async (context) => {
    await openPicker(context);
    await userEvent.click(screen.getByRole("button", { name: /^Own and owe/ }));
    const editor = within(await screen.findByRole("dialog", { name: "Own and owe" }));
    await userEvent.click(editor.getByRole("radio", { name: "6 months" }));
    await expect(editor.getByRole("figure")).toHaveTextContent("This compares now with June 2026.");
  },
};

export const ChangingDark: Story = { ...Changing, globals: { theme: "dark" } };

/** Every chart taken off. */
export const NoneShown: Story = { args: { saved: { homeCharts: [] } } };
