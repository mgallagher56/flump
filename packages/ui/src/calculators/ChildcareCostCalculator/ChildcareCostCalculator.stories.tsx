import { CHILDCARE } from "@flump/copy/childcare";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "@storybook/test";
import { ChildcareCostCalculator } from "./ChildcareCostCalculator";

const meta: Meta<typeof ChildcareCostCalculator> = {
  title: "5. Calculators/ChildcareCostCalculator",
  tags: ["visual"],
  component: ChildcareCostCalculator,
  parameters: { layout: "padded" },
  args: {
    onSaveAndContinue: fn(),
    persistSeed: false,
    now: new Date("2026-12-22T12:00:00Z"),
  },
};

export default meta;
type Story = StoryObj<typeof ChildcareCostCalculator>;

const play: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const outcomes = within(canvas.getByTestId("childcare-outcomes"));
  await expect(outcomes.getByText("£401")).toBeInTheDocument();

  // Northern Ireland brings its own funded hours (855) and its subsidy.
  await userEvent.selectOptions(
    canvas.getByRole("combobox", { name: CHILDCARE.nation }),
    "northernIreland",
  );
  await expect(canvas.getByRole("switch", { name: CHILDCARE.niSubsidy })).toBeChecked();
  // 1,145 x £7 = £8,015, less 15% (£1,202.25), less 20% (£1,362.55): £5,450.20, £454 a month.
  await expect(await outcomes.findByText("£454")).toBeInTheDocument();
};

export const Default: Story = { play };

export const Light: Story = { ...Default, globals: { theme: "light" } };

export const Dark: Story = { ...Default, globals: { theme: "dark" } };

/** The working and conditions open, with both Northern Ireland limits reached. */
export const DetailsOpen: Story = {
  args: {
    embedded: true,
    initialValues: {
      nation: "northernIreland",
      hoursPerWeek: 50,
      weeksPerYear: 52,
      hourlyRate: 9,
      fundedHoursPerYear: 0,
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: CHILDCARE.workingTitle }));
    await userEvent.click(canvas.getByRole("button", { name: CHILDCARE.conditionsTitle }));
    await expect(canvas.getByText("£18,964", { selector: "td" })).toBeInTheDocument();
  },
};

export const Mobile: Story = {
  globals: { viewport: { value: "mobile1" } },
};
