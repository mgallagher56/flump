import { DEFAULT_NET_WORTH_BASIS } from "@flump/finance-engine";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import {
  EXAMPLE_ACCOUNTS,
  exampleDetails,
  HOLDINGS_ACCOUNTS,
  HOLDINGS_MONTHS,
  holdingsDetails,
  ONE_MONTH,
  TREND_MONTHS,
  TWO_MONTHS,
} from "../../fixtures";
import { SnapshotHistoryPage } from "./SnapshotHistoryPage";

const meta: Meta<typeof SnapshotHistoryPage> = {
  title: "6. Pages/Snapshot/SnapshotHistoryPage",
  tags: ["visual"],
  component: SnapshotHistoryPage,
  parameters: { layout: "fullscreen" },
  args: {
    accounts: EXAMPLE_ACCOUNTS,
    accountDetails: [],
    currentMonth: "2026-11",
    onSave: fn(async () => true),
    basis: DEFAULT_NET_WORTH_BASIS,
  },
};

export default meta;
type Story = StoryObj<typeof SnapshotHistoryPage>;

export const NoHistory: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByText("No monthly balances yet")[0]).toBeDefined();
  },
};

export const OneMonth: Story = {
  args: { accountDetails: exampleDetails(ONE_MONTH) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByText(/You have one month of history/)[0]).toBeDefined();
  },
};

export const TwoMonths: Story = {
  args: { accountDetails: exampleDetails(TWO_MONTHS) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByText(/You have two months of history/)[0]).toBeDefined();
    // Today -155,390, October -159,780. November has no check-in: the hero says what changed since October and links to the check-in.
    const hero = canvas.getByTestId("hero-figure");
    await expect(hero).toHaveTextContent("£4,390 since October");
    await expect(
      within(hero).getByRole("link", { name: "November check-in not done yet" }),
    ).toBeDefined();
  },
};

export const Trend: Story = {
  args: { accountDetails: exampleDetails(TREND_MONTHS) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByText(/^Up £[\d,]+ since November 2025\./)[0]).toBeDefined();
    const toggle = canvas.getByRole("button", { name: "Show details" });
    await userEvent.click(toggle);
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(canvas.getByRole("columnheader", { name: "Effect on net worth" })).toBeDefined();
    // The charts load when the details open: wait for them, or the picture is taken without them.
    await canvas.findByRole("heading", { name: "Where your money is held over time" });
    await canvas.findByRole("heading", { name: "Debts over time" });
  },
};

/** This month's check-in is done: the button offers to see it, not to start one. */
export const CheckedIn: Story = {
  args: {
    accountDetails: exampleDetails([...TREND_MONTHS, "2026-11"]),
    lastCheckInMonth: "2026-11",
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: "See this month's check-in" })).toBeDefined();
    await expect(canvas.queryByRole("button", { name: "Start monthly check-in" })).toBeNull();
  },
};

export const CheckedInDark: Story = { ...CheckedIn, globals: { theme: "dark" } };

const workingPlay: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const body = within(canvasElement.ownerDocument.body);
  const trigger = canvas.getAllByRole("button", {
    name: "How net worth change is worked out",
  })[0];
  await expect(trigger).toHaveAttribute("data-working-id", "net-worth-change-working");
  if (!trigger) {
    throw new Error("Working trigger missing");
  }
  await userEvent.click(trigger);
  const dialog = await body.findByRole("dialog", { name: "How this is worked out" });
  await expect(dialog).toHaveTextContent("in October 2026");
  await userEvent.keyboard("{Escape}");
  await waitFor(() => expect(body.queryByRole("dialog")).toBeNull());
};

export const WithWorking: Story = {
  ...CheckedIn,
  globals: { theme: "light" },
  play: workingPlay,
};

export const WithWorkingDark: Story = { ...WithWorking, globals: { theme: "dark" } };

/**
 * A wider spread of accounts (E30 v2): below the net worth chart, where the money is held by group
 * and, behind "Show details" (opened here so visual regression covers it), what is owed, both over the same months, with a carried gap and this month's saved balances.
 */
export const HoldingsAndDebts: Story = {
  args: {
    accounts: HOLDINGS_ACCOUNTS,
    accountDetails: holdingsDetails(HOLDINGS_MONTHS),
    basis: { countProperty: true, countStudentLoan: true, countPension: true },
  },
  globals: { theme: "light" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const toggle = canvas.getByRole("button", { name: "Show details" });
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(toggle);
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    // The sections load when the drawer first opens.
    await expect(
      await canvas.findByRole("region", { name: "Where your money is held over time" }),
    ).toBeDefined();
    const debts = await canvas.findByRole("region", { name: "Debts over time" });
    await expect(within(debts).getAllByText(/^What you owe went down by £/)[0]).toBeDefined();
  },
};

export const HoldingsAndDebtsDark: Story = { ...HoldingsAndDebts, globals: { theme: "dark" } };
