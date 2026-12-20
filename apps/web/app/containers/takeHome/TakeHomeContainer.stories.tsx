import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import TakeHomeContainer from "./TakeHomeContainer";

const loaderData = {
  userProfile: {
    annualSalary: 62_000,
    employmentType: "employed",
    taxRegion: "ENGLAND",
    pensionPercent: 5,
    isSalarySacrifice: false,
    studentLoanPlans: [],
    hasResetFinancialData: true,
  },
};

const meta: Meta<typeof TakeHomeContainer> = {
  title: "6. Pages/Take-home",
  tags: ["visual"],
  component: TakeHomeContainer,
  parameters: { layout: "fullscreen", router: { loaderData } },
};

export default meta;
type Story = StoryObj<typeof TakeHomeContainer>;

// The Storybook decorator renders light and dark side by side, so queries use the first match.
export const Overview: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByRole("heading", { name: "Income" })[0]).toBeDefined();
    await expect(canvas.getAllByRole("button", { name: "Show details" })[0]).toBeDefined();
    // The what-if zone starts closed; opening it mounts the change your pay tool.
    await userEvent.click(
      canvas.getAllByRole("button", { name: "Show estimate: change your pay" })[0],
    );
    await expect(
      (await canvas.findAllByLabelText("Increase or decrease in pay a year, before tax input"))[0],
    ).toBeDefined();
    await expect(canvas.queryAllByRole("tab")).toEqual([]);
  },
};

export const NoSalary: Story = {
  parameters: {
    router: { loaderData: { userProfile: { ...loaderData.userProfile, annualSalary: null } } },
  },
};
