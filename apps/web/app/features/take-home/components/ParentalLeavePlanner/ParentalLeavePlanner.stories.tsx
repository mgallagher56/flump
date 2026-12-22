import { selectPayPage } from "@flump/finance-engine";
import type { StoredProfile } from "@flump/finance-engine";
import type { Meta, StoryObj } from "@storybook/react";
import { createRoutesStub } from "react-router";
import { expect, userEvent, within } from "storybook/test";
import { ParentalLeavePlanner } from "./ParentalLeavePlanner";

const page = (overrides: StoredProfile = {}) =>
  selectPayPage({
    profile: {
      employmentType: "employed",
      pensionPercent: 5,
      isSalarySacrifice: false,
      taxRegion: "ENGLAND",
      studentLoanPlans: [],
      ...overrides,
    },
    annualSalary: 32_000,
    taxYear: "2026/27",
  });

const meta: Meta<typeof ParentalLeavePlanner> = {
  title: "5. Calculators/Take-home/ParentalLeavePlanner",
  tags: ["visual"],
  component: ParentalLeavePlanner,
  parameters: { layout: "padded" },
  decorators: [
    (Story) => {
      const Stub = createRoutesStub([{ path: "/", Component: () => <Story /> }]);
      return <Stub initialEntries={["/"]} />;
    },
  ],
  args: { page: page(), today: "2026-12-22", goalsOpen: true },
};

export default meta;
type Story = StoryObj<typeof ParentalLeavePlanner>;

export const Closed: Story = {};

/** The Storybook decorator renders light and dark side by side, so both are opened. */
const openAll: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  for (const toggle of canvas.getAllByRole("button", { name: /parental leave pay/ })) {
    await userEvent.click(toggle);
  }
  await expect(canvas.getAllByLabelText("Weeks off").length).toBeGreaterThan(0);
};

export const Open: Story = { play: openAll };

export const SelfEmployed: Story = {
  args: { page: page({ employmentType: "self-employed" }) },
  play: openAll,
};

/** No Scottish rates for 2027/28 yet, so every month is before tax. */
export const BeforeTax: Story = {
  args: { page: page({ taxRegion: "SCOTLAND" }) },
  play: openAll,
};

/** The employer's own scheme, with its two runs still to fill in. */
export const EmployerPaysMore: Story = {
  play: async (context) => {
    await openAll(context);
    const canvas = within(context.canvasElement);
    for (const toggle of canvas.getAllByLabelText(/^My employer pays more/)) {
      await userEvent.click(toggle);
    }
    await expect(canvas.getAllByLabelText("Weeks after that").length).toBeGreaterThan(0);
  },
};
