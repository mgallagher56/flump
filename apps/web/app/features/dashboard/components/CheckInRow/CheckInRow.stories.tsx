import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { CheckInRow } from "./CheckInRow";

const meta: Meta<typeof CheckInRow> = {
  title: "3. Patterns/Dashboard/CheckInRow",
  component: CheckInRow,
  parameters: { layout: "padded" },
  args: { currentMonth: "2026-11", lastCheckInMonth: "2026-10" },
};

export default meta;
type Story = StoryObj<typeof CheckInRow>;

// The Storybook decorator renders light and dark side by side, so queries use the first match.
export const Due: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByText("Last check-in: October 2026")[0]).toBeVisible();
    await expect(canvas.getAllByRole("link", { name: "Start monthly check-in" })[0]).toBeVisible();
  },
};

export const NothingRecorded: Story = { args: { lastCheckInMonth: null } };

// This month's check-in saved some balances and some accounts are still to do (CH-3).
export const PartDone: Story = {
  args: { partDone: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByRole("link", { name: "Continue check-in" })[0]).toBeVisible();
    await expect(canvas.queryAllByRole("link", { name: "Start monthly check-in" })).toHaveLength(0);
  },
};

export const PointerLit: Story = {
  play: async ({ canvasElement }) => {
    const rows = Array.from(
      canvasElement.querySelectorAll<HTMLElement>("[data-testid='monthly-check-in-card']"),
    );
    await expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      await expect(getComputedStyle(row, "::before").opacity).toBe("0");
      row.style.setProperty("--light-x", "68%");
      row.style.setProperty("--light-y", "30%");
      row.dataset.pointerLit = "true";
      await expect(row.dataset.pointerLit).toBe("true");
      await waitFor(() => expect(getComputedStyle(row, "::before").opacity).toBe("1"));
    }
  },
};

export const FocusLit: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const row = canvasElement.querySelector<HTMLElement>("[data-testid='monthly-check-in-card']");
    await expect(row).toBeTruthy();
    await userEvent.tab();
    const link = canvas.getAllByRole("link", { name: "Start monthly check-in" })[0];
    await expect(document.activeElement).toBe(link);
    await expect(row?.dataset.pointerLit).toBeUndefined();
    await expect(row?.matches(":has(:focus-visible)")).toBe(true);
  },
};

export const ForcedColours: Story = {
  parameters: { chromatic: { forcedColors: "active" } },
  play: async ({ canvasElement }) => {
    const row = canvasElement.querySelector<HTMLElement>(
      "[data-testid='monthly-check-in-card']",
    ) as HTMLElement;
    await expect(row).not.toBeNull();
    row.dataset.pointerLit = "true";
    await userEvent.tab();
    await expect(row.getAttribute("class")).toContain("highContrast:[&[data-card]]:bg-i_none");
    const forced = window.matchMedia("(forced-colors: active)").matches;
    await expect(getComputedStyle(row).backgroundImage === "none").toBe(forced);
    await expect(getComputedStyle(row, "::before").display === "none").toBe(forced);
  },
};
