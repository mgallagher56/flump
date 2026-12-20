import type { SampleHouseholdKey } from "@flump/finance-engine";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "@storybook/test";
import { useState } from "react";
import { PreviewFrame } from "../PreviewFrame/PreviewFrame";
import { SavingsPensionPreview } from "./SavingsPensionPreview";
import type { SavingsPensionPreviewProps } from "./SavingsPensionPreview";

/** The preview inside its frame, with the household switcher the marketing pages use. */
const SwitchingPreview = ({ id, household: initial = "renter" }: SavingsPensionPreviewProps) => {
  const [household, setHousehold] = useState<SampleHouseholdKey>(initial);
  return (
    <PreviewFrame
      household={household}
      id={`frame-${id}`}
      onHouseholdChange={setHousehold}
      title="Savings and retirement"
    >
      <SavingsPensionPreview household={household} id={id} />
    </PreviewFrame>
  );
};

const meta: Meta<typeof SavingsPensionPreview> = {
  title: "3. Patterns/SavingsPensionPreview",
  component: SavingsPensionPreview,
  parameters: {
    layout: "padded",
  },
  render: (args) => <SwitchingPreview {...args} />,
};

export default meta;
type Story = StoryObj<typeof SavingsPensionPreview>;

// The renter's pot is 31,000 and the homeowner's 21,000, so switching changes the pots list.
const switchPlay: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getByText("Cash ISA")).toBeVisible();
  await expect(canvas.getByText("£31,000")).toBeVisible();
  await userEvent.click(canvas.getByRole("button", { name: "Paying a mortgage" }));
  await expect(canvas.getByText("Cash and emergency savings")).toBeVisible();
  await expect(canvas.getByText("£21,000")).toBeVisible();
  await expect(canvas.getByRole("list", { name: "Pension pots" })).toBeVisible();
  await expect(canvas.getByText("Estimated interest over the next 12 months")).toBeVisible();
};

// The employer pays in at 4%: 35,000 x 4% / 12 = 116.67, shown as £117. With the employee's 5%
// (145.83) the total is 262.50, shown as £263.
const homeownerPlay: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getByText("Cash and emergency savings")).toBeVisible();
  await expect(canvas.getByText("Paid in by the employer")).toBeVisible();
  await expect(canvas.getByText("£117")).toBeVisible();
  await expect(canvas.getByText("£263")).toBeVisible();
};

export const Renter: Story = {
  args: { id: "story-sp-renter", household: "renter" },
  globals: { theme: "light" },
  play: switchPlay,
};

export const RenterDark: Story = {
  args: { id: "story-sp-renter-dark", household: "renter" },
  globals: { theme: "dark" },
  play: switchPlay,
};

export const Homeowner: Story = {
  args: { id: "story-sp-owner", household: "homeowner" },
  globals: { theme: "light" },
  play: homeownerPlay,
};

export const HomeownerDark: Story = {
  args: { id: "story-sp-owner-dark", household: "homeowner" },
  globals: { theme: "dark" },
  play: homeownerPlay,
};
