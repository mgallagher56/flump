import type { ReadReceiptResponse } from "@flump/api-contract";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import type { ReceiptReadingClient } from "../../receiptReading";
import { ReceiptReader } from "./ReceiptReader";

const clientFor = (
  optedIn: boolean,
  read: () => Promise<ReadReceiptResponse>,
): ReceiptReadingClient => ({
  status: async () => ({ enabled: true, optedIn }),
  setConsent: async (enabled) => ({ enabled: true, optedIn: enabled }),
  read,
});
const answered = async (): Promise<ReadReceiptResponse> => ({
  status: "read",
  reading: {
    merchant: "Bell Hardware",
    date: "2026-07-14",
    amount: 29.74,
    currency: "GBP",
    category: "office_costs",
  },
});
const FILLED = "Filled in the name, amount, date and category. Check them before you save.";

const meta: Meta<typeof ReceiptReader> = {
  title: "3. Patterns/Tax/ReceiptReader",
  component: ReceiptReader,
  parameters: { layout: "padded" },
  args: {
    file: new File(["receipt"], "till.jpg", { type: "image/jpeg" }),
    source: "self-employed",
    client: clientFor(false, answered),
    onReadingChange: fn(),
    onRead: fn(() => FILLED),
  },
};
export default meta;
type Story = StoryObj<typeof ReceiptReader>;

/** The first press asks, and says what is sent and to whom. */
const askPlay: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await userEvent.click(await canvas.findByRole("button", { name: "Fill in from receipt" }));
  await expect(canvas.getByRole("heading", { name: "Turn on receipt reading" })).toHaveFocus();
};
export const FirstTime: Story = { play: askPlay };
export const FirstTimeDark: Story = { globals: { theme: "dark" }, play: askPlay };

const filledPlay: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await userEvent.click(await canvas.findByRole("button", { name: "Fill in from receipt" }));
  await expect(await canvas.findByText(FILLED)).toBeVisible();
};
export const Filled: Story = { args: { client: clientFor(true, answered) }, play: filledPlay };
export const FilledDark: Story = { ...Filled, globals: { theme: "dark" } };

export const Reading: Story = {
  args: {
    client: clientFor(
      true,
      () =>
        new Promise(() => {
          // Never settles, so the story holds while it reads.
        }),
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(await canvas.findByRole("button", { name: "Fill in from receipt" }));
    await expect(await canvas.findByText("Reading your receipt")).toBeVisible();
  },
};
