import { selectDebtsOverTime, selectSavedNetWorthSeries } from "@flump/finance-engine";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import { HOLDINGS_ACCOUNTS, HOLDINGS_MONTHS, holdingsDetails } from "../../fixtures";
import { DebtsOverTimeSection } from "./DebtsOverTimeSection";

/** Net worth here counts the student loan, so it is drawn as its own series. */
const debts = selectDebtsOverTime(
  selectSavedNetWorthSeries(HOLDINGS_ACCOUNTS, holdingsDetails(HOLDINGS_MONTHS), "2026-11", {
    countProperty: true,
    countStudentLoan: true,
    countPension: true,
  }),
  HOLDINGS_ACCOUNTS,
);

const meta: Meta<typeof DebtsOverTimeSection> = {
  title: "4. Charts/Snapshot/DebtsOverTimeSection",
  tags: ["visual"],
  component: DebtsOverTimeSection,
  parameters: { layout: "padded" },
  args: { debts, currentMonth: "2026-11" },
};

export default meta;
type Story = StoryObj<typeof DebtsOverTimeSection>;

export const WithStudentLoan: Story = {
  globals: { theme: "light" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByText(/^What you owe went down by £/)[0]).toBeDefined();
    await userEvent.click(canvas.getByRole("button", { name: "How what you owe is worked out" }));
    const body = within(canvasElement.ownerDocument.body);
    await expect(
      await body.findByRole("dialog", { name: "How this is worked out" }),
    ).toHaveTextContent("in student loans");
    await userEvent.keyboard("{Escape}");
  },
};

export const WithStudentLoanDark: Story = { ...WithStudentLoan, globals: { theme: "dark" } };
