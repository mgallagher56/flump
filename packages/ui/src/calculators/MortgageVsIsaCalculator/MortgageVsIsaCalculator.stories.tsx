import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "@storybook/test";
import { MORTGAGE_ISA_COPY, MortgageVsIsaCalculator } from "./MortgageVsIsaCalculator";

const meta: Meta<typeof MortgageVsIsaCalculator> = {
  title: "5. Calculators/MortgageVsIsaCalculator",
  tags: ["visual"],
  component: MortgageVsIsaCalculator,
  parameters: { layout: "padded" },
  args: { onSaveAndContinue: fn(), persistSeed: false },
};

export default meta;
type Story = StoryObj<typeof MortgageVsIsaCalculator>;

const play: Story["play"] = async ({ canvasElement, args }) => {
  const canvas = within(canvasElement);
  const outcomes = within(canvas.getByTestId("mortgage-isa-outcomes"));
  await expect(outcomes.getByText("£63,039")).toBeInTheDocument();

  // Typing in the extra-money pill recalculates the difference.
  const extra = canvas.getByLabelText(`${MORTGAGE_ISA_COPY.extra} input`);
  await userEvent.clear(extra);
  await userEvent.type(extra, "500");
  await userEvent.tab();
  await expect(await outcomes.findByText("£95,955")).toBeInTheDocument();

  // The years left and the assumed ISA growth sit under "Mortgage term and ISA growth".
  await userEvent.click(canvas.getByRole("button", { name: MORTGAGE_ISA_COPY.moreOptions }));
  await expect(canvas.getByLabelText(`${MORTGAGE_ISA_COPY.term} input`)).toBeInTheDocument();

  await userEvent.click(canvas.getByRole("button", { name: /Continue to sign up/ }));
  await expect(args.onSaveAndContinue).toHaveBeenCalledWith(
    expect.objectContaining({ monthlyContribution: 500 }),
  );
};

export const Default: Story = { play };

export const Light: Story = { ...Default, globals: { theme: "light" } };

export const Dark: Story = { ...Default, globals: { theme: "dark" } };

/** As on a tool page: the page shows the title and description, so the calculator does not. */
export const Embedded: Story = {
  args: { embedded: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByText(MORTGAGE_ISA_COPY.title)).not.toBeInTheDocument();
    // The working sits in a quiet drawer, closed by default.
    await expect(
      canvas.getByRole("button", { name: MORTGAGE_ISA_COPY.explainerTitle }),
    ).toHaveAttribute("aria-expanded", "false");
  },
};

export const Mobile: Story = {
  parameters: { viewport: { defaultViewport: "mobile1" } },
};

/**
 * Short form on a marketing page: "Extra money a month" first, then "Mortgage details" and "ISA
 * details", every slider in view and no drawer.
 */
const shortFormPlay: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.queryByText(MORTGAGE_ISA_COPY.title)).not.toBeInTheDocument();
  await expect(
    canvas.queryByRole("button", { name: /Continue to sign up/ }),
  ).not.toBeInTheDocument();
  await expect(canvas.queryByText(/Assumes ISA growth/)).not.toBeInTheDocument();
  await expect(
    canvas.queryByRole("button", { name: MORTGAGE_ISA_COPY.moreOptions }),
  ).not.toBeInTheDocument();

  const mortgage = canvas.getByRole("group", { name: MORTGAGE_ISA_COPY.mortgageGroup });
  const isa = canvas.getByRole("group", { name: MORTGAGE_ISA_COPY.isaGroup });
  await expect(within(mortgage).getAllByRole("slider")).toHaveLength(3);
  await expect(within(isa).getAllByRole("slider")).toHaveLength(1);
  await expect(canvas.getByLabelText(MORTGAGE_ISA_COPY.extra)).toBeVisible();

  const outcomes = within(canvas.getByTestId("mortgage-isa-outcomes"));
  await expect(outcomes.getByText("£99,388")).toBeInTheDocument();
  const term = within(mortgage).getByLabelText(`${MORTGAGE_ISA_COPY.term} input`);
  await userEvent.clear(term);
  await userEvent.type(term, "25");
  await userEvent.tab();
  await expect(outcomes.queryByText("£99,388")).not.toBeInTheDocument();
};

export const ShortFormLight: Story = {
  args: { shortForm: true },
  globals: { theme: "light" },
  play: shortFormPlay,
};

export const ShortFormDark: Story = {
  ...ShortFormLight,
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
};
