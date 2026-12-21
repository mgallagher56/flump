import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "@storybook/test";
import {
  SECTION24_COPY,
  Section24Calculator,
  section24CarriedForward,
} from "./Section24Calculator";

const meta: Meta<typeof Section24Calculator> = {
  title: "5. Calculators/Section24Calculator",
  tags: ["visual"],
  component: Section24Calculator,
  parameters: { layout: "padded" },
  args: { onSaveAndContinue: fn(), persistSeed: false },
};

export default meta;
type Story = StoryObj<typeof Section24Calculator>;

const play: Story["play"] = async ({ canvasElement, args }) => {
  const canvas = within(canvasElement);
  const outcomes = within(canvas.getByTestId("section-24-outcomes"));
  await expect(outcomes.getByText("£4,800")).toBeInTheDocument();

  // Typing in the rent pill recalculates the outcome.
  const rent = canvas.getByLabelText(`${SECTION24_COPY.rentalIncome} input`);
  await userEvent.clear(rent);
  await userEvent.type(rent, "30000");
  await userEvent.tab();
  await expect(await outcomes.findByText("£9,600")).toBeInTheDocument();

  // Other allowable costs sit behind a quiet drawer button named for them.
  const otherCosts = canvas.getByRole("button", {
    name: SECTION24_COPY.otherCosts,
  });
  await expect(otherCosts).toHaveAttribute("aria-expanded", "false");
  await userEvent.click(otherCosts);
  await expect(otherCosts).toHaveAttribute("aria-expanded", "true");
  await expect(canvas.getByLabelText(SECTION24_COPY.allowableExpenses)).toBeInTheDocument();

  await userEvent.click(canvas.getByRole("button", { name: /Continue to sign up/ }));
  await expect(args.onSaveAndContinue).toHaveBeenCalledWith(
    expect.objectContaining({ annualIncome: 60_000 }),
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
    await expect(canvas.queryByText(SECTION24_COPY.title)).not.toBeInTheDocument();
    // No heading is left to skip a level: the explainer is a quiet drawer, closed by default.
    await expect(canvas.queryByRole("heading", { level: 3 })).not.toBeInTheDocument();
    const explainer = canvas.getByRole("button", {
      name: SECTION24_COPY.explainerTitle,
    });
    await expect(explainer).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(explainer);
    await expect(explainer).toHaveAttribute("aria-expanded", "true");
  },
};

/** Under Section 24 tax can exceed the cash the property makes: the loss shows with a minus sign. */
export const CashLoss: Story = {
  args: { initialMortgageInterest: 13_000 },
  play: async ({ canvasElement }) => {
    const outcomes = within(within(canvasElement).getByTestId("section-24-outcomes"));
    await expect(outcomes.getByText("-£800")).toBeInTheDocument();
  },
};

/** Rent within the £1,000 property allowance: no tax (ITTOIA 2005 s.783B). */
export const SmallRent: Story = {
  args: {
    initialRentalIncome: 900,
    initialAllowableExpenses: 100,
    initialMortgageInterest: 0,
    initialOtherIncome: 30_000,
  },
  play: async ({ canvasElement }) => {
    const outcomes = within(within(canvasElement).getByTestId("section-24-outcomes"));
    await expect(outcomes.getByText("£0")).toBeInTheDocument();
    await expect(outcomes.getByText("£800")).toBeInTheDocument();
  },
};

/**
 * Interest that cannot all be used: no other income, so only £3,430 counts and £1,570 carries
 * forward. Adding £1,000 brought in from earlier years carries £2,570 forward.
 */
export const CarriedForward: Story = {
  args: {
    initialRentalIncome: 18_000,
    initialAllowableExpenses: 2000,
    initialMortgageInterest: 5000,
    initialOtherIncome: 0,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(section24CarriedForward("£1,570"))).toBeInTheDocument();
    await userEvent.click(
      canvas.getByRole("button", { name: SECTION24_COPY.broughtForwardDrawer }),
    );
    const input = canvas.getByLabelText(`${SECTION24_COPY.broughtForward} input`);
    await userEvent.clear(input);
    await userEvent.type(input, "1000");
    await userEvent.tab();
    await expect(await canvas.findByText(section24CarriedForward("£2,570"))).toBeInTheDocument();
  },
};

export const CarriedForwardDark: Story = {
  ...CarriedForward,
  globals: { theme: "dark" },
};

export const Mobile: Story = {
  globals: { viewport: { value: "mobile1" } },
};
