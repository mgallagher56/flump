import type { HouseholdHigherIncome } from "@flump/finance-engine";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, waitFor, within } from "@storybook/test";
import { useState } from "react";
import type { FC } from "react";
import {
  getMarginalRateExplorerDefaults,
  MarginalRateExplorer,
  MarginalRateExplorerStandalone,
} from "./MarginalRateExplorer";
import type { MarginalRateExplorerValues } from "./MarginalRateExplorer";

const meta: Meta<typeof MarginalRateExplorerStandalone> = {
  title: "5. Calculators/MarginalRateExplorer",
  tags: ["visual"],
  component: MarginalRateExplorerStandalone,
  parameters: { layout: "padded" },
  // Pinned so the £720 check does not move with the calendar.
  args: { initialValues: { taxYear: "2026/27" } },
};

export default meta;
type Story = StoryObj<typeof MarginalRateExplorerStandalone>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // Take-home shows in the headline card only; the table, in a closed drawer, lists the deductions.
    await userEvent.click(canvas.getByRole("button", { name: "Where the next £1,000 goes" }));
    await expect(
      within(canvas.getByRole("table", { name: "Where the next £1,000 goes" })).queryByText("£720"),
    ).not.toBeInTheDocument();
    // Region, pension type, student loans, the tax year and the extra pension sit under Salary and deduction options.
    await userEvent.click(canvas.getByRole("button", { name: "Salary and deduction options" }));
    await expect(canvas.getByLabelText("Where you pay tax")).toBeInTheDocument();
    // "Model a pension contribution" pre-fills the extra pension slider at £1,000.
    await userEvent.click(canvas.getByRole("button", { name: "Model a pension contribution" }));
    await waitFor(() =>
      expect(canvas.getByLabelText("Extra pension contribution input")).toHaveValue("£1,000"),
    );
    await expect(canvas.getByTestId("take-home-delta-pension")).toHaveTextContent(
      "An extra £1,000 a year into your pension",
    );
  },
};

/** On a tool page: no chart and no section heading, and the sign-up button sits under the result. */
export const Embedded: Story = {
  args: {
    embedded: true,
    ctaText: "Interactive preview",
    onSaveAndContinue: fn(),
    persistSeed: false,
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryAllByRole("figure")).toHaveLength(0);
    await expect(canvas.queryAllByRole("heading")).toHaveLength(0);
    // One tax year badge, at the top of the results.
    await expect(canvas.getAllByText(/^As at tax year/)).toHaveLength(1);
    await userEvent.click(canvas.getByRole("button", { name: "Interactive preview" }));
    await expect(args.onSaveAndContinue).toHaveBeenCalledWith(
      expect.objectContaining({ annualIncome: 39_000 }),
    );
  },
};

/** A date in a tax year with no rates yet: the panel says which year's rates are used. */
export const FallbackRates: Story = {
  args: { initialValues: undefined, now: new Date(Date.UTC(2040, 5, 1)) },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByTestId("tax-rates-status-banner")).toBeInTheDocument();
  },
};

export const HigherEarnerWithChildBenefit: Story = {
  args: {
    initialValues: {
      taxYear: "2026/27",
      grossPay: 65_000,
      childBenefit: true,
      children: 2,
      studentLoans: "plan2",
    },
  },
};

export const Scotland: Story = {
  args: {
    initialValues: { taxYear: "2026/27", region: "SCOTLAND", grossPay: 45_000 },
  },
};

export const Light: Story = { ...Default, globals: { theme: "light" } };

export const Dark: Story = { ...Default, globals: { theme: "dark" } };

export const Mobile: Story = {
  globals: { viewport: { value: "mobile1" } },
};

/**
 * A signed-in page with the household's answer to whose saved income is higher (E34 C6). Never on
 * a public tool page. £70,000, one child, 2026/27.
 */
const HouseholdAnswer: FC<{ answer: HouseholdHigherIncome }> = ({ answer }) => {
  const [values, setValues] = useState<MarginalRateExplorerValues>({
    ...getMarginalRateExplorerDefaults(new Date(Date.UTC(2026, 11, 21))),
    taxYear: "2026/27",
    grossPay: 70_000,
    childBenefit: true,
    children: 1,
  });
  return (
    <MarginalRateExplorer
      householdHigherIncome={answer}
      now={new Date(Date.UTC(2026, 11, 21))}
      values={values}
      onChange={(key, value) => setValues((v) => ({ ...v, [key]: value }))}
    />
  );
};

const openOptions = async (canvasElement: HTMLElement) => {
  const canvas = within(canvasElement);
  await userEvent.click(canvas.getByRole("button", { name: "Salary and deduction options" }));
  return canvas;
};

export const HouseholdChargeOnYou: Story = {
  render: () => <HouseholdAnswer answer="you" />,
  play: async ({ canvasElement }) => {
    const canvas = await openOptions(canvasElement);
    await expect(canvas.getByTestId("explorer-household-child-benefit")).toHaveTextContent(
      "Based on both saved incomes, any Child Benefit charge falls on you.",
    );
    // By hand: £1,000 less £400 tax, £20 NI and £72 more charge.
    await expect(canvas.getByTestId("explorer-outcomes")).toHaveTextContent("£508");
  },
};

export const HouseholdChargeOnOther: Story = {
  render: () => <HouseholdAnswer answer="other" />,
  play: async ({ canvasElement }) => {
    const canvas = await openOptions(canvasElement);
    await expect(canvas.getByTestId("explorer-household-child-benefit")).toHaveTextContent(
      "falls on the other member, so it is not included.",
    );
    await expect(canvas.getByTestId("explorer-outcomes")).toHaveTextContent("£580");
  },
};

export const HouseholdIncomesEqual: Story = {
  render: () => <HouseholdAnswer answer="equal" />,
  play: async ({ canvasElement }) => {
    const canvas = await openOptions(canvasElement);
    await expect(canvas.getByTestId("explorer-outcomes")).toHaveTextContent("£580");
    await userEvent.click(canvas.getByRole("switch", { name: "I claim it" }));
    await expect(canvas.getByTestId("explorer-outcomes")).toHaveTextContent("£508");
  },
};

export const HouseholdIncomesEqualDark: Story = {
  ...HouseholdIncomesEqual,
  globals: { theme: "dark" },
};
