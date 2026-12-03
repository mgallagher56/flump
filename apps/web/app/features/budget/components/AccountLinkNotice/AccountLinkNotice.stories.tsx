import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { AccountLinkNotice } from "./AccountLinkNotice";

const meta: Meta<typeof AccountLinkNotice> = {
  title: "3. Patterns/Budget/AccountLinkNotice",
  component: AccountLinkNotice,
  parameters: { layout: "padded" },
  args: {
    offer: {
      rowId: ["row", "car", "loan"].join("-"),
      rowName: "Car loan payment",
      accountName: "Car loan",
      monthly: 265,
      link: "debt",
    },
    onLink: fn(async () => undefined),
    onKeep: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof AccountLinkNotice>;

// The Storybook decorator renders light and dark side by side, so queries use the first match.
export const Default: Story = {
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    const note = canvas.getAllByRole("note")[0];
    if (!note) {
      throw new Error("Note missing");
    }
    await expect(note).toHaveTextContent("£265 a month on Car loan");
    const link = canvas.getAllByRole("button", { name: "Link to Car loan" })[0];
    if (!link) {
      throw new Error("Link button missing");
    }
    await expect(link).toHaveAttribute("data-variant", "outline");
    await userEvent.click(link);
    await expect(args.onLink).toHaveBeenCalled();
    const keep = canvas.getAllByRole("button", { name: "Keep my own figure" })[0];
    if (!keep) {
      throw new Error("Keep button missing");
    }
    await expect(keep).toHaveAttribute("data-variant", "ghost");
    await expect(getComputedStyle(keep).color).not.toBe(getComputedStyle(note).color);
    await expect(getComputedStyle(keep).color).toBe(getComputedStyle(link).color);
    await userEvent.click(keep);
    await expect(args.onKeep).toHaveBeenCalled();
  },
};

export const DefaultDark: Story = { ...Default, globals: { theme: "dark" } };

/** A savings entry. */
export const Savings: Story = {
  args: {
    offer: {
      rowId: ["row", "savings"].join("-"),
      rowName: "Savings",
      accountName: "Easy access saver",
      monthly: 250,
      link: "savings",
    },
  },
  play: async ({ canvasElement }) => {
    const note = within(canvasElement).getAllByRole("note")[0];
    if (!note) {
      throw new Error("Note missing");
    }
    const buttons = Array.from(note.querySelectorAll("button"));
    await expect(buttons.map((b) => b.textContent)).toEqual([
      "Link to Easy access saver",
      "Keep my own figure",
    ]);
  },
};

/**
 * A long account name wraps inside the note while the actions stay on one line from md. The story
 * runs at the tablet viewport (834px), so the one-line check always runs.
 */
export const LongName: Story = {
  parameters: { viewport: { defaultViewport: "tablet" } },
  args: {
    offer: {
      rowId: ["row", "card"].join("-"),
      rowName: "Barclaycard Platinum balance transfer card direct debit",
      accountName: "Barclaycard Platinum balance transfer card",
      monthly: 1250,
      link: "debt",
    },
  },
  play: async ({ canvasElement }) => {
    const note = within(canvasElement).getAllByRole("note")[0];
    if (!note) {
      throw new Error("Note missing");
    }
    const buttons = Array.from(note.querySelectorAll("button"));
    await expect(buttons.map((b) => b.textContent)).toEqual([
      "Link to Barclaycard Platinum balance transfer card",
      "Keep my own figure",
    ]);
    const [link, keep] = buttons;
    if (!link || !keep) {
      throw new Error("Actions missing");
    }
    await expect(window.innerWidth).toBeGreaterThanOrEqual(768);
    await expect(
      Math.abs(link.getBoundingClientRect().top - keep.getBoundingClientRect().top),
    ).toBeLessThan(8);
  },
};
