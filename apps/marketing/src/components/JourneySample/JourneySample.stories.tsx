import { css } from "@repo/ui/styled-system/css";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import { StillMotionProvider } from "../../context/StillMotionContext";
import { JourneySample } from "./JourneySample";

const column = css({ display: "grid", gap: "6", maxWidth: "560px" });

const STOPS = [
  "accounts",
  "budget",
  "pay",
  "savings-and-pension",
  "debt-and-borrowing",
  "picture",
] as const;

/** All six samples, one below the other, at a sample column's width. */
const AllSamples = () => (
  <div className={column}>
    {STOPS.map((stop) => (
      <JourneySample key={stop} stop={stop} />
    ))}
  </div>
);

const meta: Meta<typeof AllSamples> = {
  title: "3. Patterns/Marketing/JourneySample",
  component: AllSamples,
  // The rest state, as with reduced motion: axe checks what a reader sees once a moment ends.
  decorators: [
    (Story) => (
      <StillMotionProvider>
        <Story />
      </StillMotionProvider>
    ),
  ],
  parameters: { layout: "padded" },
  tags: ["visual"],
};

export default meta;
type Story = StoryObj<typeof AllSamples>;

const assertSamples: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getAllByText("Example")).toHaveLength(6);
  await expect(canvas.getByRole("article", { name: "Example payslip" })).toBeVisible();
};

export const Light: Story = { globals: { theme: "light" }, play: assertSamples };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: assertSamples,
};

/** The budget sample alone, at a sample column's width. */
const BudgetOnly = () => (
  <div className={column}>
    <JourneySample stop="budget" />
  </div>
);

/**
 * Pointing at a legend row lights its part of the bar and shows its readout; the dashed box is
 * named "Left over" in the legend. The rows are plain list items, never tab stops.
 */
const assertBudgetHover: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getByText("Left over")).toBeVisible();
  await expect(canvas.queryAllByRole("button")).toHaveLength(0);
  const groceries = canvas.getByText("Groceries").parentElement;
  if (groceries) {
    await userEvent.hover(groceries);
  }
  const readout = canvasElement.querySelector("[data-budget-readout]");
  await expect(readout?.textContent).toMatch(/^Groceries, £/);
};

export const BudgetHoveredLight: Story = {
  globals: { theme: "light" },
  render: () => <BudgetOnly />,
  play: assertBudgetHover,
};

export const BudgetHoveredDark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  render: () => <BudgetOnly />,
  play: assertBudgetHover,
};
