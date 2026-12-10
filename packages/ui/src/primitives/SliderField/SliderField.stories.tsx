import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "@storybook/test";
import { useState } from "react";
import { InfoTip } from "../InfoTip/InfoTip";
import { SliderField } from "./SliderField";
import type { SliderFieldProps } from "./SliderField";

// SliderField is controlled, so a static `value` arg would reset the pill after every keystroke
// (typing "150" into a pill fixed at 50 yields 501, clamped to 500). Keep real state in the story.
const StatefulSliderField = ({ value, onChange, ...rest }: SliderFieldProps) => {
  const [current, setCurrent] = useState(value);
  return (
    <SliderField
      {...rest}
      value={current}
      onChange={(next) => {
        setCurrent(next);
        onChange(next);
      }}
    />
  );
};

const meta: Meta<typeof SliderField> = {
  title: "2. Primitives/SliderField",
  component: SliderField,
  parameters: {
    layout: "centered",
  },
  args: {
    label: "Monthly Debt Overpayment",
    value: 50,
    min: 0,
    max: 500,
    step: 10,
    unitPrefix: "£",
    unitSuffix: "/mo",
    onChange: fn(),
  },
  render: (args) => <StatefulSliderField {...args} />,
};

export default meta;
type Story = StoryObj<typeof SliderField>;

export const Default: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const label = canvas.getByText("Monthly Debt Overpayment");
    await expect(label).toBeInTheDocument();

    const input = canvas.getByLabelText("Monthly Debt Overpayment input");
    await userEvent.clear(input);
    await userEvent.type(input, "150");
    await expect(args.onChange).toHaveBeenCalledWith(150);
  },
};

export const Percentage: Story = {
  args: {
    label: "Salary Sacrifice %",
    value: 8,
    min: 0,
    max: 50,
    step: 0.5,
    unitPrefix: "",
    unitSuffix: "%",
  },
};

/** An info button after the label; its text is named in the slider's aria-describedby. */
export const WithInfoTip: Story = {
  args: { label: "Extra each month", describedBy: "slider-story-help" },
  render: (args) => (
    <StatefulSliderField
      {...args}
      labelAddon={
        <InfoTip descriptionId="slider-story-help" term="Extra each month">
          Your lender&apos;s terms set out any limit on overpayments.
        </InfoTip>
      }
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: "About Extra each month" })).toBeVisible();
    await expect(canvas.getByRole("slider")).toHaveAttribute(
      "aria-describedby",
      "slider-story-help",
    );
  },
};

export const WithInfoTipDark: Story = {
  ...WithInfoTip,
  globals: { theme: "dark" },
};

export const Dark: Story = {
  globals: { theme: "dark" },
  args: { value: 120 },
};

export const FocusWithinPill: Story = {
  args: { value: 100 },
  globals: { theme: "light" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const pillInput = canvas.getByLabelText("Monthly Debt Overpayment input");
    const slider = canvas.getByRole("slider");
    await expect(slider).toHaveAttribute("aria-valuetext", "£100/mo");
    for (let i = 0; i < 5 && document.activeElement !== pillInput; i++) {
      await userEvent.tab();
    }
    await expect(pillInput).toHaveFocus();
    await expect(pillInput.parentElement?.className).toContain("focusWithin:");
  },
};

export const Currency: Story = {
  args: {
    label: "Mortgage balance",
    value: 250_000,
    min: 0,
    max: 600_000,
    step: 1000,
    format: "currency",
    unitPrefix: "",
    unitSuffix: "",
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const input = canvas.getByLabelText<HTMLInputElement>("Mortgage balance input");
    await expect(input.value).toBe("£250,000");
    await userEvent.clear(input);
    await userEvent.type(input, "9,999,999");
    await userEvent.tab();
    // Clamps to max on blur and reformats.
    await expect(input.value).toBe("£600,000");
  },
};

export const KeyboardSteps: Story = {
  args: { value: 100, min: 0, max: 500, step: 10 },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const slider = canvas.getByRole<HTMLInputElement>("slider");
    slider.focus();
    await userEvent.keyboard("{ArrowRight}");
    await expect(slider.value).toBe("110");
    await userEvent.keyboard("{ArrowLeft}{ArrowLeft}");
    await expect(slider.value).toBe("90");
    await userEvent.keyboard("{Home}");
    await expect(slider.value).toBe("0");
    await userEvent.keyboard("{End}");
    await expect(slider.value).toBe("500");
    await userEvent.keyboard("{PageDown}");
    await expect(Number(slider.value)).toBeLessThan(500);
    await userEvent.keyboard("{PageUp}");
    await expect(slider.value).toBe("500");
  },
};

/** Fine steps low down, bigger ones higher up: £25 to £2,000, then £100 to £10,000. */
export const SteppedBands: Story = {
  args: {
    label: "Monthly saving",
    format: "currency",
    value: 1975,
    min: 0,
    max: 10_000,
    unitPrefix: "",
    unitSuffix: "",
    bands: [
      { upTo: 2000, step: 25 },
      { upTo: 10_000, step: 100 },
    ],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const slider = canvas.getByRole<HTMLInputElement>("slider");
    slider.focus();
    await userEvent.keyboard("{ArrowRight}");
    await expect(slider).toHaveAttribute("aria-valuenow", "2000");
    await userEvent.keyboard("{ArrowRight}");
    await expect(slider).toHaveAttribute("aria-valuenow", "2100");
    await userEvent.keyboard("{End}");
    await expect(slider).toHaveAttribute("aria-valuenow", "10000");
  },
};

export const SteppedBandsDark: Story = {
  ...SteppedBands,
  globals: { theme: "dark" },
};

export const NotSet: Story = {
  args: {
    value: null,
    label: "Interest rate",
    min: 0,
    max: 15,
    step: 0.1,
    format: "percent",
    unitPrefix: "",
    unitSuffix: "",
  },
  play: async ({ canvasElement }) => {
    const input = within(canvasElement).getByLabelText<HTMLInputElement>("Interest rate input");
    await expect(input.value).toBe("");
  },
};

export const Disabled: Story = {
  args: { disabled: true, value: 200, helperText: "Locked while the plan is fixed." },
};

export const LongLabel: Story = {
  args: {
    label: "Monthly overpayment you could comfortably afford after essential bills",
    value: 250,
    helperText: "Based on your sample surplus of £610 a month.",
  },
};

const spacedSuffixArgs: Partial<SliderFieldProps> = {
  label: "Time horizon",
  value: 5,
  min: 1,
  max: 40,
  step: 1,
  unitPrefix: "",
  unitSuffix: " years",
};

const spacedSuffixPlay: Story["play"] = async ({ canvasElement }) => {
  const suffix = within(canvasElement).getByText(" years", { normalizer: (s) => s });
  // The leading space survives in the flex pill, so it reads "5 years", not "5years" (R2-8).
  await expect(suffix.textContent).toBe(" years");
  await expect(getComputedStyle(suffix).whiteSpace).toBe("pre");
};

/** A suffix with its own leading space keeps it in the pill. */
export const SpacedSuffix: Story = {
  args: spacedSuffixArgs,
  globals: { theme: "light" },
  play: spacedSuffixPlay,
};

export const SpacedSuffixDark: Story = {
  args: spacedSuffixArgs,
  globals: { theme: "dark" },
  play: spacedSuffixPlay,
};
