import { CHILD_BENEFIT } from "@flump/copy/childBenefit";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, waitFor, within } from "@storybook/test";
import { ChildBenefitCalculator } from "./ChildBenefitCalculator";

const meta: Meta<typeof ChildBenefitCalculator> = {
  title: "5. Calculators/ChildBenefitCalculator",
  tags: ["visual"],
  component: ChildBenefitCalculator,
  parameters: { layout: "padded" },
  args: {
    onSaveAndContinue: fn(),
    persistSeed: false,
    now: new Date("2026-12-22T12:00:00Z"),
  },
};

export default meta;
type Story = StoryObj<typeof ChildBenefitCalculator>;

const play: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const outcomes = within(canvas.getByTestId("child-benefit-outcomes"));
  // £44.95 x 53 = £2,382.35; 25% of £2,382 is £595.50, rounded down.
  await expect(outcomes.getByText("£595")).toBeInTheDocument();
  await userEvent.selectOptions(
    canvas.getByRole("combobox", { name: CHILD_BENEFIT.children }),
    "3",
  );
  // £62.85 x 53 = £3,331.05; 25% of £3,331 is £832.75, rounded down.
  await expect(await outcomes.findByText("£832")).toBeInTheDocument();
};

export const Default: Story = { play };

export const Light: Story = { ...Default, globals: { theme: "light" } };

export const Dark: Story = { ...Default, globals: { theme: "dark" } };

/** Under the charge's first step, with the working open: "None", and nothing left to work out. */
export const NoCharge: Story = {
  args: { embedded: true, initialValues: { children: 1, higherIncome: 45_000 } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: CHILD_BENEFIT.working }));
    await waitFor(() => expect(canvas.getByRole("link")).toBeVisible());
    await expect(canvas.getByText(CHILD_BENEFIT.none)).toBeInTheDocument();
  },
};

/** No income given: no charge is shown, never £0. */
export const NoIncome: Story = {
  args: { embedded: true, initialValues: { higherIncome: null } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(CHILD_BENEFIT.incomeNeeded)).toBeInTheDocument();
    await expect(canvas.queryByText("Child Benefit charge a year")).toBeNull();
  },
};

export const Mobile: Story = {
  globals: { viewport: { value: "mobile1" } },
};
