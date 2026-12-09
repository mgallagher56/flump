import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import {
  EXAMPLE_CURRENT as CURRENT,
  EXAMPLE_MORTGAGE as MORTGAGE,
  EXAMPLE_PROPERTY as PROPERTY,
  EXAMPLE_SAVER as SAVER,
  exampleMortgageHistory,
} from "../../mortgageHistoryFixtures";
import { MortgageRecordedHistory } from "./MortgageRecordedHistory";

/**
 * Open the collapsible section, closed by default for the page's figure budget. The Storybook
 * decorator can render light and dark side by side, so every match is opened.
 */
const openSection = async (canvasElement: HTMLElement) => {
  const canvas = within(canvasElement);
  for (const button of canvas.getAllByRole("button", { name: "Your recorded balances" })) {
    await userEvent.click(button);
  }
  return canvas;
};

const meta: Meta<typeof MortgageRecordedHistory> = {
  title: "6. Pages/Mortgage/MortgageRecordedHistory",
  tags: ["visual"],
  component: MortgageRecordedHistory,
  parameters: { layout: "padded" },
  args: { history: exampleMortgageHistory() },
  play: async ({ canvasElement }) => {
    await openSection(canvasElement);
  },
};

export default meta;
type Story = StoryObj<typeof MortgageRecordedHistory>;

/** As the page first shows it: the heading and a closed section, no figures. */
export const Closed: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getAllByRole("button", { name: "Your recorded balances" })[0],
    ).toHaveAttribute("aria-expanded", "false");
    // Closed content stays in the page for print, hidden on screen.
    await expect(canvas.getAllByText("£108 above the schedule")[0]).not.toBeVisible();
  },
};

export const AllThree: Story = {
  play: async ({ canvasElement }) => {
    const canvas = await openSection(canvasElement);
    await expect(canvas.getAllByText("£108 above the schedule")[0]).toBeInTheDocument();
    const drawer = canvas.getAllByRole("button", { name: "Show balances by month" })[0];
    if (!drawer) {
      throw new Error("Drawer button missing");
    }
    await userEvent.click(drawer);
    await expect(canvas.getAllByText("Carried")[0]).toBeInTheDocument();
  },
};

/** A joint mortgage: the schedule is the whole loan, equity and savings are at the user's share. */
export const JointMortgage: Story = {
  args: {
    history: exampleMortgageHistory({
      accounts: [{ ...MORTGAGE, ownership: "joint", sharePercent: 50 }, PROPERTY, CURRENT, SAVER],
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = await openSection(canvasElement);
    const drawer = canvas.getAllByRole("button", { name: "Show equity by month" })[0];
    if (!drawer) {
      throw new Error("Drawer button missing");
    }
    await userEvent.click(drawer);
    await expect(
      canvas.getAllByRole("columnheader", { name: "Your share of the mortgage" })[0],
    ).toBeInTheDocument();
  },
};

export const NoRateSaved: Story = {
  args: {
    history: exampleMortgageHistory({
      accounts: [{ ...MORTGAGE, interestRate: null }, PROPERTY, CURRENT, SAVER],
    }),
  },
};

export const InterestOnly: Story = {
  args: {
    history: exampleMortgageHistory({
      accounts: [
        { ...MORTGAGE, repaymentType: "interest-only" as const },
        PROPERTY,
        CURRENT,
        SAVER,
      ],
    }),
  },
};

export const Dark: Story = { globals: { theme: "dark" } };
