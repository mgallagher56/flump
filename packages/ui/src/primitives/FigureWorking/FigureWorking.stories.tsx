import type { FigureWorking as FigureWorkingModel } from "@flump/finance-engine";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, waitFor, within } from "@storybook/test";
import { css } from "../../../styled-system/css";
import { isTransparentColour } from "../../testing";
import { FigureWorking } from "./FigureWorking";

const netWorthWorking: FigureWorkingModel = {
  kind: "sum",
  figureLabel: "net worth",
  parts: [
    { labelKey: "own", label: "what you own", sign: "+", amount: 952_650 },
    { labelKey: "owe", label: "what you owe", sign: "-", amount: 310_950 },
  ],
  total: 641_700,
  notes: ["Accounts you have chosen not to count, such as a student loan, are left out."],
};

const budgetLeftOverWorking: FigureWorkingModel = {
  kind: "sum",
  figureLabel: "left over each month",
  parts: [
    { labelKey: "moneyIn", label: "money in", sign: "+", amount: 6560 },
    { labelKey: "goingOut", label: "going out", sign: "-", amount: 5640 },
    { labelKey: "saved", label: "saved", sign: "-", amount: 500 },
  ],
  // 6,560 - 5,640 - 500 = 420. Going out is spending only; savings are Saved (owner answer 3B).
  total: 420,
  resultLabel: "left over each month",
  notes: [
    "Money in is your income after tax. Going out is the bills and spending in your budget. Saved is the savings in your budget.",
  ],
};

const penceFallbackWorking: FigureWorkingModel = {
  kind: "sum",
  figureLabel: "paying each month",
  parts: [
    { labelKey: "a", label: "Rewards credit card", sign: "+", amount: 100.4 },
    { labelKey: "b", label: "Car finance", sign: "+", amount: 100.4 },
  ],
  total: 200.8,
  resultLabel: "a month",
};

const formulaWorking: FigureWorkingModel = {
  kind: "formula",
  figureLabel: "paid into ISAs this tax year",
  sentence: "£500 a month \u00d7 8 months since 6 April = £4,000 paid into adult ISAs.",
  notes: ["Lump sums, transfers and Junior ISAs are not counted."],
};

/** A sentence working laid out: its lines, its answer and its short notes (the ISA allowance). */
const formulaLinesWorking: FigureWorkingModel = {
  ...formulaWorking,
  lines: [
    { label: "Saved into adult ISAs each month", amount: "£500" },
    { op: "\u00d7", label: "Months since 6 April", amount: "8" },
  ],
  result: { label: "Paid into ISAs this tax year", amount: "£4,000" },
  layoutNotes: ["Lump sums, transfers and Junior ISAs are not counted."],
};

/** A working whose answer is a date, the longest amount a working shows. */
const debtFreeWorking: FigureWorkingModel = {
  kind: "formula",
  figureLabel: "debt-free date",
  sentence: "Estimated payoff in September 2031 at minimum payments of £305 a month.",
  lines: [{ label: "Minimum payments a month", amount: "£305" }],
  result: { label: "Estimated debt-free by", amount: "September 2031" },
  layoutNotes: [
    "This is worked out each month from your balances and APRs. It assumes no new borrowing.",
  ],
};

const meta: Meta<typeof FigureWorking> = {
  title: "2. Primitives/FigureWorking",
  component: FigureWorking,
  parameters: { layout: "centered" },
  args: {
    working: netWorthWorking,
  },
  decorators: [
    (Story) => (
      <div className={css({ paddingY: "32", paddingX: "40" })}>
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof FigureWorking>;

export const Default: Story = {
  args: { defaultOpen: true },
};

export const BudgetLeftOver: Story = {
  args: { working: budgetLeftOverWorking, defaultOpen: true },
};

export const PenceFallback: Story = {
  args: { working: penceFallbackWorking, defaultOpen: true },
};

export const FormulaSentence: Story = {
  args: { working: formulaWorking, defaultOpen: true },
};

/** A link line after the notes, to where the figure's inputs are kept. */
export const WithFooter: Story = {
  args: {
    working: formulaWorking,
    defaultOpen: true,
    footer: <a href="#savings">View your savings accounts</a>,
  },
};

export const WithFooterDark: Story = { ...WithFooter, globals: { theme: "dark" } };

export const FormulaLines: Story = {
  args: { working: formulaLinesWorking, defaultOpen: true },
};

/** 320px wide at 200% text, with a date for an answer: nothing runs off the side. */
export const NarrowLongAmount: Story = {
  args: { working: debtFreeWorking, defaultOpen: true },
  decorators: [
    (Story) => (
      <div className={css({ maxWidth: "320px", padding: "4" })}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    const root = canvasElement.ownerDocument.documentElement;
    const prevFontSize = root.style.fontSize;
    root.style.fontSize = "200%";
    try {
      const body = within(canvasElement.ownerDocument.body);
      const dialog = await body.findByRole("dialog", { name: "How this is worked out" });
      await waitFor(() => expect(dialog).toBeVisible(), { timeout: 3000 });
      await expect(dialog.scrollWidth).toBeLessThanOrEqual(dialog.clientWidth + 1);
      await expect(body.getByText("September 2031")).toBeVisible();
    } finally {
      root.style.fontSize = prevFontSize;
    }
  },
};

export const OpensAndReturnsFocus: Story = {
  args: { working: netWorthWorking, id: "net-worth-working" },
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.tab();
    const trigger = within(canvasElement).getByRole("button", {
      name: "How net worth is worked out",
    });
    await expect(trigger).toHaveFocus();
    await expect(trigger).toHaveAttribute("data-working-id", "net-worth-working");

    await userEvent.keyboard("{Enter}");
    const dialogAfterEnter = await body.findByRole("dialog", { name: "How this is worked out" });
    await expect(dialogAfterEnter).toHaveTextContent("What you own £952,650");
    await expect(dialogAfterEnter).toHaveTextContent("minus");
    await expect(dialogAfterEnter).toHaveTextContent("equals");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(body.queryByRole("dialog")).toBeNull());
    await expect(trigger).toHaveFocus();

    await userEvent.keyboard(" ");
    await body.findByRole("dialog", { name: "How this is worked out" });
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(body.queryByRole("dialog")).toBeNull());
    await expect(trigger).toHaveFocus();
  },
};

/**
 * Opening a working moves nothing: the trigger's box is the same before and after it opens, while
 * hovered and pressed. The base button lifts 2px on hover and scales on press; the stamp opts out
 * (the e2e spec failed on a 1.87px shift when the pointer came to rest on the trigger).
 * Reduced motion turns the lift and scale off anyway, so the play first asserts the runner does
 * not ask for it: if it ever did, the play fails here instead of passing without checking.
 */
export const OpensWithoutMoving: Story = {
  args: { working: netWorthWorking, id: "net-worth-working" },
  play: async ({ canvasElement }) => {
    await expect(window.matchMedia("(prefers-reduced-motion: reduce)").matches).toBe(false);
    const body = within(canvasElement.ownerDocument.body);
    const trigger = within(canvasElement).getByRole("button", {
      name: "How net worth is worked out",
    });
    // No transition, so the box read below is the settled one, not a frame part way through.
    trigger.style.transitionDuration = "0s";
    const before = trigger.getBoundingClientRect();

    // Panda's hover and active conditions also match these attributes, so this is the hovered
    // and pressed state a real pointer gives.
    trigger.setAttribute("data-hover", "");
    trigger.setAttribute("data-active", "");
    await expect(getComputedStyle(trigger).transform).toBe("none");

    await userEvent.click(trigger);
    await body.findByRole("dialog", { name: "How this is worked out" });
    await expect(trigger).toHaveAttribute("data-state", "open");
    await expect(getComputedStyle(trigger).transform).toBe("none");
    const open = trigger.getBoundingClientRect();
    await expect(Math.abs(open.x - before.x)).toBeLessThanOrEqual(0.5);
    await expect(Math.abs(open.y - before.y)).toBeLessThanOrEqual(0.5);
    await expect(Math.abs(open.width - before.width)).toBeLessThanOrEqual(0.5);
    await expect(Math.abs(open.height - before.height)).toBeLessThanOrEqual(0.5);

    trigger.removeAttribute("data-hover");
    trigger.removeAttribute("data-active");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(body.queryByRole("dialog")).toBeNull());
  },
};

/**
 * The trigger is at least 24 by 24 CSS px, the WCAG 2.2 target size, on the fine pointer the
 * Storybook runner uses (desktop Chromium, no touch). The 44px target on coarse pointers is
 * pinned by the recipe test. The play first asserts the pointer is fine and not coarse, so a
 * runner that ever emulated touch fails here instead of reading the wrong size.
 */
export const TargetSize: Story = {
  args: { working: netWorthWorking, id: "net-worth-working" },
  play: async ({ canvasElement }) => {
    await expect(window.matchMedia("(pointer: fine)").matches).toBe(true);
    await expect(window.matchMedia("(any-pointer: coarse)").matches).toBe(false);
    const trigger = within(canvasElement).getByRole("button", {
      name: "How net worth is worked out",
    });
    const box = trigger.getBoundingClientRect();
    await expect(box.width).toBeGreaterThanOrEqual(24);
    await expect(box.height).toBeGreaterThanOrEqual(24);
  },
};

export const TargetSizeDark: Story = { ...TargetSize, globals: { theme: "dark" } };

export const ForcedColours: Story = {
  args: { working: budgetLeftOverWorking, defaultOpen: true },
  parameters: {
    chromatic: { forcedColors: "active" },
  },
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const dialog = await body.findByRole("dialog", { name: "How this is worked out" });
    // The popover fades in from opacity 0; wait for the fade to finish.
    await waitFor(() => expect(dialog).toBeVisible(), { timeout: 3000 });
    const style = getComputedStyle(dialog);
    await expect(Number.parseFloat(style.borderTopWidth)).toBeGreaterThanOrEqual(1);
    if (window.matchMedia("(forced-colors: active)").matches) {
      await expect(isTransparentColour(style.borderTopColor)).toBe(false);
    }
  },
};

export const NarrowViewport: Story = {
  args: { working: budgetLeftOverWorking, defaultOpen: true },
  decorators: [
    (Story) => (
      <div className={css({ maxWidth: "320px", fontSize: "lg", padding: "4" })}>
        <Story />
      </div>
    ),
  ],
};

export const LargeText200: Story = {
  args: { working: budgetLeftOverWorking, defaultOpen: true },
  play: async ({ canvasElement }) => {
    const root = canvasElement.ownerDocument.documentElement;
    const prevFontSize = root.style.fontSize;
    root.style.fontSize = "200%";
    try {
      const body = within(canvasElement.ownerDocument.body);
      const dialog = await body.findByRole("dialog", { name: "How this is worked out" });
      // The popover fades in from opacity 0; wait for the fade to finish.
      await waitFor(() => expect(dialog).toBeVisible(), { timeout: 3000 });
      await expect(dialog.scrollWidth).toBeLessThanOrEqual(dialog.clientWidth + 1);
    } finally {
      root.style.fontSize = prevFontSize;
    }
  },
};

export const LargeText200Dark: Story = { ...LargeText200, globals: { theme: "dark" } };

export const DefaultDark: Story = { ...Default, globals: { theme: "dark" } };

export const Dark: Story = { ...OpensAndReturnsFocus, globals: { theme: "dark" } };
