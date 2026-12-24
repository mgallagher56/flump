import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import { ESTIMATE_ONLY, SAVINGS_RANGES, SAVINGS_YEAR } from "./__fixtures__/accountLineChart";
import { AccountLineChart } from "./AccountLineChart";

const meta: Meta<typeof AccountLineChart> = {
  title: "3. Patterns/Charts/AccountLineChart",
  tags: ["visual"],
  component: AccountLineChart,
  parameters: { layout: "padded" },
  args: { id: "savings-over-time", domain: "savings", ranges: SAVINGS_RANGES },
};

export default meta;
type Story = StoryObj<typeof AccountLineChart>;

export const Savings: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("radio", { name: "All" }));
    await expect(canvas.getByRole("figure", { name: /March 2024/ })).toBeTruthy();
    await userEvent.click(canvas.getByRole("radio", { name: "Past year" }));
  },
};

/** The line falls, so each amount moves to the side it leaves free. */
export const Mortgage: Story = {
  args: {
    domain: "mortgage",
    ranges: {
      year: {
        ...SAVINGS_YEAR,
        title: "Down £3,221 over the past year",
        summary:
          "Estimate: £144,836 a year from now, if you keep paying the same each month at the interest rate you saved.",
        recorded: [
          [0, 30],
          [25, 40],
          [50, 50],
        ],
        carried: [false, false, false],
        ahead: [
          [50, 50],
          [100, 72],
        ],
        amounts: [
          {
            text: "£151,421",
            x: 0,
            y: 30,
            wideOnly: false,
            side: "above",
            anchor: "start",
            now: false,
          },
          {
            text: "£148,200",
            x: 50,
            y: 50,
            wideOnly: false,
            side: "above",
            anchor: "start",
            now: true,
          },
          {
            text: "£144,836",
            x: 100,
            y: 72,
            wideOnly: false,
            side: "below",
            anchor: "end",
            now: false,
          },
        ],
      },
      all: null,
    },
  },
};

export const EstimateOnly: Story = { args: { ranges: ESTIMATE_ONLY } };
