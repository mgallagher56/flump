import { css } from "@repo/ui/styled-system/css";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { CheckInSummary } from "./CheckInSummary";

const meta: Meta<typeof CheckInSummary> = {
  title: "3. Patterns/Snapshot/CheckInSummary",
  component: CheckInSummary,
  parameters: { layout: "padded" },
  args: {
    month: "2026-11",
    onDone: fn(),
    onChangeBalance: fn(),
    summary: {
      changed: [
        {
          accountId: "a",
          name: "Everyday account",
          value: 3412.5,
          previous: 3360,
          calculated: false,
        },
        {
          accountId: "b",
          name: "Residential mortgage",
          value: 185_999.56,
          previous: 186_550,
          calculated: true,
        },
      ],
      netWorth: 231_400,
      change: 1250,
      previousMonth: "2026-10",
      debtsChange: -320,
      accountsAdded: 1,
    },
  },
};

export default meta;
type Story = StoryObj<typeof CheckInSummary>;

/** The colour a token paints, read from a probe in the story's own theme scope. */
const paintOf = (scope: HTMLElement, className: string, prop: "backgroundColor" | "color") => {
  const probe = document.createElement("div");
  probe.className = className;
  scope.append(probe);
  const value = getComputedStyle(probe)[prop];
  probe.remove();
  return value;
};

export const Saved: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("£3,360 to £3,413")).toBeDefined();
    await expect(canvas.getByText("£231,400")).toBeDefined();
    await expect(canvas.getByText("Up £1,250 on October 2026.")).toBeDefined();
    // Net worth sits on the solid mint card (surface.mintCard: mint in light, the overlay step in
    // Midnight), not the paler primary.subtle, with the inks its contrast rows prove.
    const card = canvas.getAllByTestId("checkin-net-worth")[0];
    if (!card) throw new Error("Net worth card missing");
    const cardFill = getComputedStyle(card).backgroundColor;
    await expect(cardFill).toBe(
      paintOf(canvasElement, css({ bg: "surface.mintCard" }), "backgroundColor"),
    );
    await expect(cardFill).not.toBe(
      paintOf(canvasElement, css({ bg: "primary.subtle" }), "backgroundColor"),
    );
    const primaryInk = paintOf(canvasElement, css({ color: "text.primary" }), "color");
    const secondaryInk = paintOf(canvasElement, css({ color: "text.secondary" }), "color");
    await expect(getComputedStyle(canvas.getByText("£231,400")).color).toBe(primaryInk);
    await expect(getComputedStyle(within(card).getByText("Net worth")).color).toBe(secondaryInk);
    await expect(getComputedStyle(canvas.getByText("Up £1,250 on October 2026.")).color).toBe(
      secondaryInk,
    );
    await userEvent.click(canvas.getByRole("button", { name: "Done" }));
    await expect(args.onDone).toHaveBeenCalled();
  },
};

export const SavedDark: Story = { ...Saved, globals: { theme: "dark" } };

export const NothingChanged: Story = {
  args: {
    summary: { changed: [], netWorth: 231_400, change: 0, previousMonth: "2026-10" },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByRole("heading", { name: "What changed" })).toBeNull();
    await expect(canvas.getByText("The same as October 2026.")).toBeDefined();
  },
};

export const NothingChangedDark: Story = { ...NothingChanged, globals: { theme: "dark" } };

/**
 * A 320px phone: the bottom sheet leaves 278px inside its 20px padding and 1px border. The picture
 * takes that room instead of its 280px floor, so nothing scrolls sideways, and the slip and the
 * net worth card stay left-aligned at full width.
 */
export const Phone320: Story = {
  decorators: [
    (Story) => (
      <div className={css({ width: "278px" })} data-testid="phone-sheet-width">
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const frame = canvas.getAllByTestId("phone-sheet-width")[0];
    const picture = canvas.getAllByTestId("checkin-summary-scene")[0];
    const card = canvas.getAllByTestId("checkin-net-worth")[0];
    if (!frame || !picture || !card) throw new Error("Summary missing");
    await expect(frame.scrollWidth).toBeLessThanOrEqual(frame.clientWidth);
    const width = picture.getBoundingClientRect().width;
    await expect(width).toBeLessThanOrEqual(278);
    await expect(width).toBeGreaterThanOrEqual(277);
    await expect(card.getBoundingClientRect().width).toBeCloseTo(278, 0);
    await expect(getComputedStyle(card).textAlign).toBe("left");
  },
};

export const Phone320Dark: Story = { ...Phone320, globals: { theme: "dark" } };
