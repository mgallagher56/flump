import type { BuildRetirementPlanInputArgs } from "@flump/finance-engine";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { RetirementPlanner } from "./RetirementPlanner";

const meta: Meta<typeof RetirementPlanner> = {
  title: "3. Patterns/Retirement/RetirementPlanner",
  component: RetirementPlanner,
  parameters: {
    layout: "fullscreen",
  },
};

export default meta;
type Story = StoryObj<typeof RetirementPlanner>;

const planArgs: BuildRetirementPlanInputArgs = {
  plan: {
    retirementAge: 62,
    planToAge: 90,
    target: { kind: "typed", yearlyAmount: 26_000 },
    housingOverride: null,
    statePensionAge: 67,
    statePensionAnnualForecastGbp: null,
    statePensionQualifyingYears: 35,
    growthRates: { lower: 0.02, middle: 0.05, higher: 0.08 },
    inflationRate: 0.02,
    cashSavingsNominalRate: null,
    realRentGrowthRate: 0,
    excludedAccountIds: [],
  },
  birthYear: 1984,
  now: new Date("2026-11-17T12:00:00Z"),
  housingStatus: "own_outright",
  accounts: [
    {
      id: "11111111-1111-4111-8111-111111111111",
      name: "Workplace Pension",
      type: "Pension",
      balance: 95_000,
      monthlyContribution: 450,
    },
    {
      id: "22222222-2222-4222-8222-222222222222",
      name: "Stocks ISA",
      type: "ISA",
      balance: 30_000,
      monthlyContribution: 200,
    },
  ],
  budgetEntries: [
    {
      id: "33333333-3333-4333-8333-333333333333",
      category: "essentials",
      name: "Groceries and bills",
      amount: 850,
      frequency: "monthly",
      isIncome: false,
      isEssential: true,
    },
  ],
};

const baseArgs = {
  planArgs,
  accountDetails: [
    { accountId: "11111111-1111-4111-8111-111111111111", year: 2026, month: 10, value: 94_000 },
    { accountId: "11111111-1111-4111-8111-111111111111", year: 2026, month: 11, value: 95_000 },
  ],
  etag: '"2026-11-16T10:00:00.000Z"',
};

export const Light: Story = {
  args: baseArgs,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("Your retirement")).toBeInTheDocument();
    // The plan details sit first, closed to their summary; "Estimate a change" starts closed below.
    const details = canvas.getByRole("button", { name: "Your plan details" });
    await expect(details).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(canvas.getByRole("button", { name: "Show estimate: change your plan" }));
    await expect(canvas.getByText("From State Pension age (67)")).toBeInTheDocument();
    await userEvent.click(canvas.getByRole("radio", { name: "8% a year" }));
    await expect(
      canvas.getByRole("button", { name: "Reset to saved figures" }),
    ).toBeInTheDocument();
  },
};

/** Retiring at 50: pensions join at 57, so the line under the hero and a second row say so. */
export const BeforePensionAge: Story = {
  args: {
    ...baseArgs,
    planArgs: { ...planArgs, plan: planArgs.plan && { ...planArgs.plan, retirementAge: 50 } },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(/^Pensions are counted from age 57/)).toBeInTheDocument();
    await userEvent.click(canvas.getByRole("button", { name: "Show estimate: change your plan" }));
    await expect(canvas.getByText("From age 57, with pensions")).toBeInTheDocument();
  },
};

/** A changed figure fades in. Wait for it, or the accessibility check measures it half faded. */
const figuresSettled = (el: HTMLElement) =>
  waitFor(() =>
    expect(el.getAnimations({ subtree: true }).every((fade) => fade.playState !== "running")).toBe(
      true,
    ),
  );

const byMonthPlay: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await userEvent.click(canvas.getByRole("radio", { name: "A month" }));
  await expect(canvas.getByText(/^Estimated monthly income from age/)).toBeInTheDocument();
  await expect(canvas.getByText(/^A month here is one twelfth/)).toBeInTheDocument();
  await figuresSettled(canvasElement);
};

/** Figures by the month (the `retirementMonthly` area, off for everyone for now). */
export const ByMonth: Story = {
  args: baseArgs,
  decorators: [
    (Story) => (
      <RolloutFeaturesContext.Provider value={["retirement", "retirementMonthly"]}>
        <Story />
      </RolloutFeaturesContext.Provider>
    ),
  ],
  play: byMonthPlay,
};

export const ByMonthDark: Story = {
  ...ByMonth,
  parameters: {
    themes: { themeOverride: "dark" },
  },
};

const lowerPayPlay: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await userEvent.click(canvas.getByRole("button", { name: /Show estimate: change your plan/ }));
  await userEvent.type(canvas.getByLabelText("Lower pay from age"), "60");
  await userEvent.type(canvas.getByLabelText("Yearly pay before tax from then"), "20000");
  await expect(canvas.getByText(/^Your State Pension figure is not changed/)).toBeInTheDocument();
  await figuresSettled(canvasElement);
};

/** Lower pay before retirement in the what-if (the `retirementLowerPay` area, off for now). */
export const LowerPay: Story = {
  args: {
    ...baseArgs,
    planArgs: {
      ...planArgs,
      workplacePension: { annualSalary: 42_000, employeePercent: 5, employerPercent: 3 },
    },
  },
  decorators: [
    (Story) => (
      <RolloutFeaturesContext.Provider value={["retirement", "retirementLowerPay"]}>
        <Story />
      </RolloutFeaturesContext.Provider>
    ),
  ],
  play: lowerPayPlay,
};

export const LowerPayDark: Story = {
  ...LowerPay,
  parameters: {
    themes: { themeOverride: "dark" },
  },
};

/** Spending that changes with age (the `retirementSpendingByAge` area, off for now). */
export const SpendingByAge: Story = {
  args: {
    ...baseArgs,
    planArgs: {
      ...planArgs,
      plan: planArgs.plan && {
        ...planArgs.plan,
        spendingSteps: [
          { fromAge: 75, yearlyAmount: 24_000 },
          { fromAge: 85, yearlyAmount: 20_000 },
        ],
      },
    },
  },
  decorators: [
    (Story) => (
      <RolloutFeaturesContext.Provider value={["retirement", "retirementSpendingByAge"]}>
        <Story />
      </RolloutFeaturesContext.Provider>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Your plan details" }));
    await expect(canvas.getByRole("group", { name: "Change 2" })).toBeInTheDocument();
    await expect(canvas.getByText(/^At age 85: estimate/)).toBeInTheDocument();
  },
};

export const SpendingByAgeDark: Story = {
  ...SpendingByAge,
  parameters: {
    themes: { themeOverride: "dark" },
  },
};

/** A Lifetime ISA that joins at 60, with its bonus counted (`retirementLifetimeIsa`, off for now). */
export const LifetimeIsa: Story = {
  args: {
    ...baseArgs,
    planArgs: {
      ...planArgs,
      accounts: [
        ...planArgs.accounts,
        {
          id: "lifetime-isa",
          name: "Lifetime ISA",
          type: "Saving",
          accountSubtype: "lifetime_isa",
          balance: 20_000,
          monthlyContribution: 400,
          interestRate: 4,
        },
      ],
      plan: planArgs.plan && { ...planArgs.plan, retirementAge: 58 },
    },
  },
  decorators: [
    (Story) => (
      <RolloutFeaturesContext.Provider value={["retirement", "retirementLifetimeIsa"]}>
        <Story />
      </RolloutFeaturesContext.Provider>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByText(/^Your Lifetime ISA is counted from age 60, .* a year from age 60\.$/),
    ).toBeInTheDocument();
  },
};

/** Final salary pensions (the `retirementFinalSalary` area, off for now). */
export const FinalSalary: Story = {
  args: {
    ...baseArgs,
    planArgs: {
      ...planArgs,
      plan: planArgs.plan && {
        ...planArgs.plan,
        finalSalaryPensions: [
          { fromAge: 67, yearlyAmount: 10_000, risesWithPrices: true, paidFromSalary: true },
          { fromAge: 70, yearlyAmount: 2400, risesWithPrices: false, paidFromSalary: false },
        ],
      },
    },
  },
  decorators: [
    (Story) => (
      <RolloutFeaturesContext.Provider value={["retirement", "retirementFinalSalary"]}>
        <Story />
      </RolloutFeaturesContext.Provider>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Your plan details" }));
    await expect(canvas.getByRole("group", { name: "Pension 2" })).toBeInTheDocument();
    await expect(canvas.getByText(/is counted from age 70/)).toBeInTheDocument();
  },
};

export const Dark: Story = {
  args: baseArgs,
  parameters: {
    themes: { themeOverride: "dark" },
  },
};

export const MissingDetails: Story = {
  args: {
    ...baseArgs,
    planArgs: {
      ...planArgs,
      plan: { ...planArgs.plan, retirementAge: null, planToAge: null, statePensionAge: null },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByText(
        "To see an estimate, add your retirement age and how long your money should last.",
      ),
    ).toBeInTheDocument();
  },
};

const workplaceArgs = {
  ...baseArgs,
  planArgs: {
    ...planArgs,
    workplacePension: {
      annualSalary: 48_000,
      employeePercent: 6,
      employerPercent: 4,
      isSalarySacrifice: true,
      passEmployerNi: true,
    },
  },
};

export const WorkplacePension: Story = {
  args: workplaceArgs,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Show estimate: change your plan" }));
    await expect(canvas.getByDisplayValue("6")).toBeInTheDocument();
    await expect(canvas.getByRole("figure", { name: "Pot each year" })).toBeInTheDocument();
    await userEvent.click(
      canvas.getByLabelText("Base contributions on pay that counts for your pension"),
    );
    await expect(canvas.getByText(/Change from your saved plan/)).toBeInTheDocument();
    await expect(
      canvas.getByRole("link", { name: /Pension guidance from MoneyHelper/ }),
    ).toBeInTheDocument();
  },
};

export const WorkplacePensionDark: Story = {
  args: workplaceArgs,
  parameters: {
    themes: { themeOverride: "dark" },
  },
};

/** Rates never answered: the drawer says they are not set and not included. */
export const WorkplacePensionRatesNotSet: Story = {
  args: {
    ...baseArgs,
    planArgs: {
      ...planArgs,
      workplacePension: {
        annualSalary: 48_000,
        employeePercent: 0,
        employerPercent: 0,
        notSet: ["pensionPercent", "pensionEmployerPercent"],
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Show estimate: change your plan" }));
    await userEvent.click(
      canvas.getByRole("button", { name: /Assumptions, pots and year by year/ }),
    );
    await expect(canvas.getByText(/are not set, so they are not included/)).toBeInTheDocument();
    await userEvent.click(
      canvas.getByLabelText("Base contributions on pay that counts for your pension"),
    );
    await expect(canvas.queryByText("Edited. Not saved.")).toBeNull();
  },
};

/** A rate saved with no salary: the drawer says the contributions are not included (leftovers 1). */
export const WorkplaceSalaryNotSet: Story = {
  args: {
    ...baseArgs,
    planArgs: { ...planArgs, workplacePension: null },
    workplaceSalaryNotSet: true,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Show estimate: change your plan" }));
    await userEvent.click(
      canvas.getByRole("button", { name: /Assumptions, pots and year by year/ }),
    );
    await expect(
      canvas.getByText(/your salary is not set, so your contributions are not included/),
    ).toBeInTheDocument();
    await expect(
      canvas.getByRole("link", { name: "Add your salary on the Pension page" }),
    ).toBeInTheDocument();
  },
};

/** The what-if takes tax-free cash as one lump sum at retirement (E33 S6), for a Scottish taxpayer. */
const lumpSumPlay: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await userEvent.click(canvas.getByRole("button", { name: "Show estimate: change your plan" }));
  const lump = canvas.getByRole("radio", { name: "One lump sum" });
  await userEvent.click(lump);
  await expect(lump).toBeChecked();
  await expect(canvas.getByText(/Tax-free lump sum at age 62:/)).toBeInTheDocument();
  await userEvent.click(canvas.getByRole("button", { name: /Assumptions, pots and year by year/ }));
  await expect(
    canvas.getByText(/Scottish income tax bands are used, from your saved tax region\./),
  ).toBeInTheDocument();
};

export const TaxFreeLumpSum: Story = {
  args: { ...baseArgs, planArgs: { ...planArgs, taxRegion: "SCOTLAND" } },
  play: lumpSumPlay,
};

export const TaxFreeLumpSumDark: Story = {
  args: { ...baseArgs, planArgs: { ...planArgs, taxRegion: "SCOTLAND" } },
  parameters: {
    themes: { themeOverride: "dark" },
  },
  play: lumpSumPlay,
};

/** E33 S7: a self-employed user sees both pension rules sections, closed until opened. */
const selfEmployedPlay: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const iht = canvas.getByRole("button", { name: /What happens to unused pension savings/ });
  await expect(iht).toHaveAttribute("aria-expanded", "false");
  await userEvent.click(iht);
  await expect(
    canvas.getByText(
      "These rules apply to deaths on or after 6 April 2027. They do not apply before that date.",
    ),
  ).toBeInTheDocument();
  await userEvent.click(
    canvas.getByRole("button", { name: /Pensions when you are self-employed/ }),
  );
  await expect(
    canvas.getByText("Pension contributions do not reduce Class 4 National Insurance."),
  ).toBeInTheDocument();
};

export const SelfEmployed: Story = {
  args: { ...baseArgs, isSelfEmployed: true },
  play: selfEmployedPlay,
};

export const SelfEmployedDark: Story = {
  args: { ...baseArgs, isSelfEmployed: true },
  parameters: {
    themes: { themeOverride: "dark" },
  },
  play: selfEmployedPlay,
};
