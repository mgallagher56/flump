import { selectNetWorthTrend } from "@flump/finance-engine";
import type { NetWorthWorkings } from "@flump/finance-engine";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { AccountsGroupList } from "./AccountsGroupList";

const meta: Meta<typeof AccountsGroupList> = {
  title: "3. Patterns/Accounts/AccountsGroupList",
  component: AccountsGroupList,
  parameters: { router: { loaderData: { accounts: [], bankConnectionsEnabled: false } } },
  args: {
    rows: [
      {
        id: "a1",
        name: "Monzo current",
        type: "Current",
        balance: 2450,
        changePercent: 4,
        favourable: true,
      },
      {
        id: "a2",
        name: "Marcus easy access",
        type: "Saving",
        balance: 12_400,
        changePercent: 1,
        favourable: true,
      },
      {
        id: "a3",
        name: "Barclaycard",
        type: "Credit Card",
        balance: 640,
        changePercent: -12,
        favourable: true,
      },
      {
        id: "a4",
        name: "Nationwide mortgage",
        type: "Mortgage",
        balance: 182_000,
        changePercent: 0,
        favourable: true,
      },
    ],
    totalOwn: 14_850,
    totalOwe: 182_640,
    netWorth: -167_790,
    leftOut: [],
  },
};

export default meta;
type Story = StoryObj<typeof AccountsGroupList>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("link", { name: "Monzo current" })).toBeDefined();
    await expect(canvas.getByRole("heading", { name: "What you own" })).toBeDefined();
    await expect(canvas.getByRole("heading", { name: "What you owe" })).toBeDefined();
    await expect(canvas.getByText("Total of the accounts listed")).toBeDefined();
  },
};

export const NotCountedInNetWorth: Story = {
  args: {
    leftOut: ["property", "mortgage"],
    totalOwn: 14_850,
    totalOwe: 640,
    netWorth: 14_210,
    rows: [
      {
        id: "a1",
        name: "Monzo current",
        type: "Current",
        balance: 2450,
        changePercent: 4,
        favourable: true,
      },
      {
        id: "a3",
        name: "Barclaycard",
        type: "Credit Card",
        balance: 640,
        changePercent: -12,
        favourable: true,
      },
      {
        id: "a4",
        name: "Nationwide mortgage",
        type: "Mortgage",
        balance: 182_000,
        changePercent: 0,
        favourable: true,
      },
    ],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const notCounted = canvas.getByRole("list", { name: "Not counted in net worth" });
    await expect(
      within(notCounted).getByRole("link", { name: "Nationwide mortgage" }),
    ).toBeDefined();
    await expect(canvas.getByRole("link", { name: "See how it has changed" })).toBeDefined();
  },
};

const accountsWorkings: NetWorthWorkings = {
  netWorth: {
    kind: "sum",
    figureLabel: "net worth",
    parts: [
      { labelKey: "own", label: "what you own", sign: "+", amount: 14_850 },
      { labelKey: "owe", label: "what you owe", sign: "-", amount: 182_640 },
    ],
    total: -167_790,
  },
  totalAssets: {
    kind: "sum",
    figureLabel: "total you own",
    parts: [
      { labelKey: "a1", label: "Monzo current", sign: "+", amount: 2450 },
      { labelKey: "a2", label: "Marcus easy access", sign: "+", amount: 12_400 },
    ],
    total: 14_850,
    resultLabel: "you own in total",
  },
  totalLiabilities: {
    kind: "sum",
    figureLabel: "total you owe",
    parts: [
      { labelKey: "a3", label: "Barclaycard", sign: "+", amount: 640 },
      { labelKey: "a4", label: "Nationwide mortgage", sign: "+", amount: 182_000 },
    ],
    total: 182_640,
    resultLabel: "you owe in total",
  },
};

const workingPlay: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const body = within(canvasElement.ownerDocument.body);
  const trigger = canvas.getAllByRole("button", { name: "How net worth is worked out" })[0];
  await expect(trigger).toHaveAttribute("data-working-id", "accounts-net-worth-working");
  if (!trigger) {
    throw new Error("Working trigger missing");
  }
  await userEvent.click(trigger);
  const dialog = await body.findByRole("dialog", { name: "How this is worked out" });
  await expect(dialog).toHaveTextContent("What you own £14,850");
  // Each row is the label then the amount. The text content includes the spoken "minus" and
  // "equals" beside each sign, and a negative result is spoken with "minus" too.
  await expect(dialog).toHaveTextContent(
    "What you own £14,850−minus What you owe £182,640=equals Net worth − minus £167,790",
  );
  await userEvent.keyboard("{Escape}");
  await waitFor(() => expect(body.queryByRole("dialog")).toBeNull());
};

/** Accounts marked as a child's money: their own group and total, in no figure above. */
export const ChildrensSavings: Story = {
  args: {
    leftOut: ["childSavings"],
    totalOwn: 2450,
    totalOwe: 0,
    netWorth: 2450,
    rows: [
      {
        id: "a1",
        name: "Monzo current",
        type: "Current",
        balance: 2450,
        changePercent: null,
        favourable: null,
      },
      {
        id: "c1",
        name: "Junior ISA for Sam",
        type: "Saving",
        accountSubtype: "junior_isa",
        childMoney: true,
        balance: 2000,
        changePercent: null,
        favourable: null,
      },
      {
        id: "c2",
        name: "Ali's savings",
        type: "Saving",
        childMoney: true,
        balance: 850,
        changePercent: null,
        favourable: null,
      },
    ],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("heading", { name: "Children's savings" })).toBeDefined();
  },
};

export const WithWorking: Story = {
  args: { workings: accountsWorkings },
  globals: { theme: "light" },
  play: workingPlay,
};

export const WithWorkingDark: Story = { ...WithWorking, globals: { theme: "dark" } };

/** The header's trend bars (Trello backlog, 18 Dec 2026): Home's bars beside the figure. */
const headerTrend = selectNetWorthTrend(
  [
    { month: "2026-07", netWorth: -171_200, allCarried: false },
    { month: "2026-08", netWorth: -170_400, allCarried: false },
    { month: "2026-09", netWorth: -169_900, allCarried: false },
    { month: "2026-10", netWorth: -169_100, allCarried: false },
    { month: "2026-11", netWorth: -168_300, allCarried: false },
  ],
  { now: { month: "2026-12", netWorth: -167_790 } },
);

export const WithTrend: Story = {
  args: { netWorthTrend: headerTrend },
  globals: { theme: "light" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const trend = canvas.getByTestId("accounts-net-worth-trend");
    await expect(within(trend).getByText(/last 5 monthly check-ins/)).toBeDefined();
  },
};

export const WithTrendDark: Story = { ...WithTrend, globals: { theme: "dark" } };
