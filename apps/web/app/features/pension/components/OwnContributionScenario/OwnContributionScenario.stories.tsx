import type { ProfileFacts } from "@flump/finance-engine";
import type { Meta, StoryObj } from "@storybook/react";
import type { FC } from "react";
import { expect, fireEvent, userEvent, within } from "storybook/test";
import { useScenarioState } from "~/hooks/useScenarioState";
import { OwnContributionScenario } from "./OwnContributionScenario";

/** £60,000 of self-employed income, paying in £200 a month (£250 with the top-up). */
const FACTS: ProfileFacts = {
  annualSalary: 60_000,
  employmentType: "self-employed",
  taxRegion: "ENGLAND",
  studentLoanPlans: [],
  pensionPercent: null,
  isSalarySacrifice: null,
};
const TODAY = new Date("2026-12-04T12:00:00Z");

const Harness: FC<{ hasIncome?: boolean }> = ({ hasIncome = true }) => {
  const scenario = useScenarioState({ monthly: 200 });
  return (
    <OwnContributionScenario
      hasIncome={hasIncome}
      own={{ savedMonthly: 200, maxMonthly: 4000 }}
      scenario={scenario}
      takeHomeFacts={FACTS}
      today={TODAY}
    />
  );
};

/** The Storybook preview renders every story side by side in light and dark. */
const meta: Meta<typeof Harness> = {
  title: "3. Patterns/Pension/OwnContributionScenario",
  tags: ["visual"],
  component: Harness,
  parameters: { layout: "padded" },
};

export default meta;
type Story = StoryObj<typeof Harness>;

export const WithIncome: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getAllByRole("button", { name: "Show estimate: change what you pay in" })[0],
    );
    await fireEvent.change(canvas.getAllByLabelText("You pay in each month")[0], {
      target: { value: "400" },
    });
    // £400 with the basic rate added is £500.
    await expect(canvas.getAllByText(/That makes £500 a month with it/)[0]).toBeDefined();
  },
};

export const NoIncome: Story = { args: { hasIncome: false } };
